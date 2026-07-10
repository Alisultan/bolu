import os
import random
import string
from datetime import datetime, timezone
from typing import Literal, Optional, Union

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, text
from sqlalchemy.orm import Session
from pydantic import BaseModel

from backend.database import Base, engine, SessionLocal
from backend.models import Activity, User, Group, GroupMember, Expense, ExpenseParticipant, Settlement

app = FastAPI(title="Bolu API")

default_origins = ["http://localhost:3000", "http://127.0.0.1:3000"]
frontend_url = os.environ.get("FRONTEND_URL")
extra_origins = os.environ.get("CORS_ORIGINS", "")
allowed_origins = default_origins + [
    origin.strip()
    for origin in ",".join(filter(None, [frontend_url, extra_origins])).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Base.metadata.create_all(bind=engine)

def ensure_runtime_columns():
    with engine.begin() as connection:
        connection.execute(
            text(
                "ALTER TABLE expenses "
                "ADD COLUMN IF NOT EXISTS split_type VARCHAR NOT NULL DEFAULT 'equal'"
            )
        )
        connection.execute(
            text(
                "ALTER TABLE expenses "
                "ADD COLUMN IF NOT EXISTS category VARCHAR NOT NULL DEFAULT 'Other'"
            )
        )
        connection.execute(
            text(
                "ALTER TABLE expenses "
                "ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP"
            )
        )
        connection.execute(
            text(
                "ALTER TABLE settlements "
                "ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP"
            )
        )
        connection.execute(
            text(
                "ALTER TABLE groups "
                "ADD COLUMN IF NOT EXISTS categories_enabled BOOLEAN NOT NULL DEFAULT FALSE"
            )
        )
        connection.execute(
            text(
                "ALTER TABLE groups "
                "ADD COLUMN IF NOT EXISTS invite_code VARCHAR"
            )
        )
        connection.execute(
            text(
                "ALTER TABLE expense_participants "
                "ADD COLUMN IF NOT EXISTS share_amount DOUBLE PRECISION NOT NULL DEFAULT 0"
            )
        )
        connection.execute(
            text(
                """
                UPDATE expense_participants ep
                SET share_amount = e.amount / participant_counts.count
                FROM expenses e
                JOIN (
                    SELECT expense_id, COUNT(*) AS count
                    FROM expense_participants
                    GROUP BY expense_id
                ) participant_counts ON participant_counts.expense_id = e.id
                WHERE ep.expense_id = e.id
                AND e.split_type = 'equal'
                AND ep.share_amount = 0
                AND participant_counts.count > 0
                """
            )
        )


ensure_runtime_columns()


class ExpenseParticipantInput(BaseModel):
    user_id: int
    amount: Optional[float] = None
    percentage: Optional[float] = None


class ExpenseCreate(BaseModel):
    group_id: int
    paid_by: int
    amount: float
    description: str
    category: str = "Other"
    split_type: Literal["equal", "percentage", "exact"] = "equal"
    participants: list[Union[int, ExpenseParticipantInput]]

class ExpenseUpdate(BaseModel):
    paid_by: int
    amount: float
    description: str
    category: str = "Other"
    split_type: Literal["equal", "percentage", "exact"] = "equal"
    participants: list[Union[int, ExpenseParticipantInput]]

class GroupSettingsUpdate(BaseModel):
    name: Optional[str] = None
    categories_enabled: Optional[bool] = None

class JoinGroupRequest(BaseModel):
    user_name: str

class SettlementCreate(BaseModel):
    group_id: int
    from_user: int
    to_user: int
    amount: float

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_user_name(db: Session, user_id: int):
    user = db.query(User).filter(User.id == user_id).first()
    return user.name if user else f"User #{user_id}"


def record_activity(
    db: Session,
    group_id: int,
    action_type: str,
    actor_name: str,
    description: str,
    details: Optional[dict] = None
):
    activity = Activity(
        group_id=group_id,
        action_type=action_type,
        actor_name=actor_name,
        description=description,
        details=details or {},
        created_at=datetime.now(timezone.utc),
    )
    db.add(activity)
    return activity


def serialize_activity(activity: Activity):
    created_at = activity.created_at

    if created_at and created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)

    return {
        "id": activity.id,
        "action_type": activity.action_type,
        "actor_name": activity.actor_name,
        "description": activity.description,
        "metadata": activity.details or {},
        "created_at": created_at.isoformat() if created_at else None,
    }


def generate_invite_code(db: Session):
    alphabet = string.ascii_uppercase + string.digits

    while True:
        code = "".join(random.choice(alphabet) for _ in range(6))
        existing_group = db.query(Group).filter(Group.invite_code == code).first()

        if existing_group is None:
            return code


def backfill_invite_codes():
    db = SessionLocal()

    try:
        groups_without_codes = (
            db.query(Group)
            .filter((Group.invite_code == None) | (Group.invite_code == ""))
            .all()
        )

        for group in groups_without_codes:
            group.invite_code = generate_invite_code(db)

        if groups_without_codes:
            db.commit()
    finally:
        db.close()

    with engine.begin() as connection:
        connection.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS "
                "ix_groups_invite_code_unique ON groups(invite_code)"
            )
        )


backfill_invite_codes()


def normalize_participants(
    amount: float,
    split_type: str,
    participants: list[Union[int, ExpenseParticipantInput]]
):
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than 0")

    if len(participants) == 0:
        raise HTTPException(status_code=400, detail="Choose at least one participant")

    normalized = []

    for participant in participants:
        if isinstance(participant, int):
            normalized.append({
                "user_id": participant,
                "amount": None,
                "percentage": None
            })
        else:
            normalized.append({
                "user_id": participant.user_id,
                "amount": participant.amount,
                "percentage": participant.percentage
            })

    user_ids = [participant["user_id"] for participant in normalized]

    if len(user_ids) != len(set(user_ids)):
        raise HTTPException(status_code=400, detail="Participants must be unique")

    if split_type == "equal":
        share_amount = amount / len(normalized)
        return [
            {"user_id": participant["user_id"], "share_amount": share_amount}
            for participant in normalized
        ]

    if split_type == "exact":
        exact_total = 0
        exact_splits = []

        for participant in normalized:
            participant_amount = participant["amount"]

            if participant_amount is None or participant_amount < 0:
                raise HTTPException(
                    status_code=400,
                    detail="Exact split amounts must be zero or greater"
                )

            exact_total += participant_amount
            exact_splits.append({
                "user_id": participant["user_id"],
                "share_amount": participant_amount
            })

        if round(exact_total, 2) != round(amount, 2):
            raise HTTPException(
                status_code=400,
                detail="Exact split amounts must add up to the expense amount"
            )

        return exact_splits

    percentage_total = 0
    percentage_splits = []

    for participant in normalized:
        percentage = participant["percentage"]

        if percentage is None or percentage < 0:
            raise HTTPException(
                status_code=400,
                detail="Percentages must be zero or greater"
            )

        percentage_total += percentage
        percentage_splits.append({
            "user_id": participant["user_id"],
            "share_amount": amount * percentage / 100
        })

    if round(percentage_total, 2) != 100:
        raise HTTPException(
            status_code=400,
            detail="Percentages must add up to 100"
        )

    return percentage_splits


def serialize_expense(expense: Expense, db: Session):
    participants = (
        db.query(ExpenseParticipant, User)
        .outerjoin(User, User.id == ExpenseParticipant.user_id)
        .filter(ExpenseParticipant.expense_id == expense.id)
        .all()
    )

    return {
        "id": expense.id,
        "group_id": expense.group_id,
        "paid_by": expense.paid_by,
        "amount": expense.amount,
        "description": expense.description,
        "category": expense.category or "Other",
        "split_type": expense.split_type,
        "participants": [
            {
                "user_id": participant.user_id,
                "user_name": user.name if user else None,
                "share_amount": participant.share_amount
            }
            for participant, user in participants
        ]
    }


def calculate_group_balances(group_id: int, db: Session):
    group_expenses = db.query(Expense).filter(Expense.group_id == group_id).all()

    balances = {}

    for expense in group_expenses:
        participants = (
            db.query(ExpenseParticipant)
            .filter(ExpenseParticipant.expense_id == expense.id)
            .all()
        )

        if len(participants) == 0:
            continue

        for participant in participants:
            if participant.user_id != expense.paid_by:
                key = (participant.user_id, expense.paid_by)
                balances[key] = balances.get(key, 0) + participant.share_amount

    group_settlements = db.query(Settlement).filter(Settlement.group_id == group_id).all()

    for settlement in group_settlements:
        key = (settlement.from_user, settlement.to_user)
        balances[key] = balances.get(key, 0) - settlement.amount

    simplified_balances = {}

    for (from_user, to_user), amount in balances.items():
        reverse_key = (to_user, from_user)

        if reverse_key in simplified_balances:
            simplified_balances[reverse_key] -= amount
        else:
            simplified_balances[(from_user, to_user)] = amount

    return simplified_balances


@app.get("/")
def home():
    return {"message": "Welcome to Bolu API"}


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/users")
def create_user(name: str, db: Session = Depends(get_db)):
    user = User(name=name)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.get("/users")
def get_users(db: Session = Depends(get_db)):
    return db.query(User).all()


@app.post("/groups")
def create_group(name: str, created_by: int, db: Session = Depends(get_db)):
    clean_name = name.strip()

    if len(clean_name) == 0:
        return {"error": "Group name cannot be empty"}

    existing_group = (
        db.query(Group)
        .filter(Group.created_by == created_by)
        .filter(Group.name == clean_name)
        .first()
    )

    if existing_group:
        return {"error": "You already have a group with this name"}

    group = Group(
        name=clean_name,
        created_by=created_by,
        categories_enabled=False,
        invite_code=generate_invite_code(db),
    )
    db.add(group)
    db.commit()
    db.refresh(group)

    record_activity(
        db,
        group.id,
        "group_created",
        get_user_name(db, created_by),
        f"Created group {group.name}",
        {"group_name": group.name},
    )
    db.commit()

    return group


@app.get("/groups")
def get_groups(db: Session = Depends(get_db)):
    return db.query(Group).all()

@app.get("/groups/join/{invite_code}")
def get_group_by_invite_code(invite_code: str, db: Session = Depends(get_db)):
    clean_code = invite_code.strip().upper()
    group = db.query(Group).filter(Group.invite_code == clean_code).first()

    if group is None:
        return {"error": "Invalid invite code"}

    return {
        "id": group.id,
        "name": group.name,
        "invite_code": group.invite_code,
    }

@app.post("/groups/join/{invite_code}")
def join_group_by_invite_code(
    invite_code: str,
    request: JoinGroupRequest,
    db: Session = Depends(get_db)
):
    clean_code = invite_code.strip().upper()
    clean_name = request.user_name.strip()

    if len(clean_name) == 0:
        return {"error": "User name cannot be empty"}

    group = db.query(Group).filter(Group.invite_code == clean_code).first()

    if group is None:
        return {"error": "Invalid invite code"}

    existing_named_member = (
        db.query(User)
        .join(GroupMember, User.id == GroupMember.user_id)
        .filter(GroupMember.group_id == group.id)
        .filter(func.lower(User.name) == clean_name.lower())
        .first()
    )

    if existing_named_member:
        return {
            "message": "You are already a member of this group",
            "already_member": True,
            "group": {
                "id": group.id,
                "name": group.name,
                "invite_code": group.invite_code,
            },
            "user": {
                "id": existing_named_member.id,
                "name": existing_named_member.name,
            },
        }

    user = db.query(User).filter(User.name == clean_name).first()

    if user is None:
        user = User(name=clean_name)
        db.add(user)
        db.commit()
        db.refresh(user)

    existing_member = (
        db.query(GroupMember)
        .filter(
            GroupMember.group_id == group.id,
            GroupMember.user_id == user.id
        )
        .first()
    )

    if existing_member:
        return {
            "message": "You are already a member of this group",
            "already_member": True,
            "group": {
                "id": group.id,
                "name": group.name,
                "invite_code": group.invite_code,
            },
            "user": {
                "id": user.id,
                "name": user.name,
            },
        }

    member = GroupMember(group_id=group.id, user_id=user.id)
    db.add(member)
    record_activity(
        db,
        group.id,
        "member_joined",
        user.name,
        f"{user.name} joined the group",
        {"member_name": user.name},
    )
    db.commit()

    return {
        "message": "Joined group",
        "already_member": False,
        "group": {
            "id": group.id,
            "name": group.name,
            "invite_code": group.invite_code,
        },
        "user": {
            "id": user.id,
            "name": user.name,
        },
    }

@app.get("/groups/{group_id}")
def get_group(group_id: int, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.id == group_id).first()

    if group is None:
        return {"error": "Group not found"}

    return group

@app.put("/groups/{group_id}/settings")
def update_group_settings(
    group_id: int,
    settings: GroupSettingsUpdate,
    db: Session = Depends(get_db)
):
    group = db.query(Group).filter(Group.id == group_id).first()

    if group is None:
        return {"error": "Group not found"}

    if settings.name is not None:
        clean_name = settings.name.strip()

        if len(clean_name) == 0:
            return {"error": "Group name cannot be empty"}

        group.name = clean_name

    if settings.categories_enabled is not None:
        group.categories_enabled = settings.categories_enabled

    record_activity(
        db,
        group.id,
        "settings_updated",
        group.name,
        "Updated group settings",
        {"categories_enabled": group.categories_enabled},
    )
    db.commit()
    db.refresh(group)

    return group

@app.delete("/groups/{group_id}")
def delete_group(group_id: int, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.id == group_id).first()

    if group is None:
        return {"error": "Group not found"}

    # Delete related expense participants first
    group_expenses = db.query(Expense).filter(Expense.group_id == group_id).all()

    for expense in group_expenses:
        db.query(ExpenseParticipant).filter(
            ExpenseParticipant.expense_id == expense.id
        ).delete()

    # Delete expenses, members, settlements, then group
    db.query(Expense).filter(Expense.group_id == group_id).delete()
    db.query(GroupMember).filter(GroupMember.group_id == group_id).delete()
    db.query(Settlement).filter(Settlement.group_id == group_id).delete()
    db.query(Activity).filter(Activity.group_id == group_id).delete()

    db.delete(group)
    db.commit()

    return {"message": "Group deleted"}

@app.post("/groups/{group_id}/members/{user_id}")
def add_member_to_group(group_id: int, user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()

    if user is None:
        return {"error": "User not found"}

    existing_member = (
        db.query(GroupMember)
        .filter(
            GroupMember.group_id == group_id,
            GroupMember.user_id == user_id
        )
        .first()
    )

    if existing_member:
        return {"error": "This member is already in the group"}

    existing_named_member = (
        db.query(User)
        .join(GroupMember, User.id == GroupMember.user_id)
        .filter(GroupMember.group_id == group_id)
        .filter(func.lower(User.name) == user.name.lower())
        .first()
    )

    if existing_named_member:
        return {"error": "This member is already in the group"}

    member = GroupMember(group_id=group_id, user_id=user_id)

    db.add(member)
    record_activity(
        db,
        group_id,
        "member_added",
        user.name,
        f"{user.name} was added to the group",
        {"member_name": user.name},
    )
    db.commit()
    db.refresh(member)

    return member

@app.delete("/groups/{group_id}/members/{user_id}")
def delete_member_from_group(group_id: int, user_id: int, db: Session = Depends(get_db)):
    member = (
        db.query(GroupMember)
        .filter(
            GroupMember.group_id == group_id,
            GroupMember.user_id == user_id
        )
        .first()
    )

    if member is None:
        return {"error": "Member not found in this group"}

    # Do not allow deleting a member who paid for expenses in this group
    paid_expense = (
        db.query(Expense)
        .filter(
            Expense.group_id == group_id,
            Expense.paid_by == user_id
        )
        .first()
    )

    if paid_expense:
        return {"error": "Cannot remove member because they paid for an expense"}

    # Do not allow deleting a member who participates in expenses in this group
    group_expenses = db.query(Expense).filter(Expense.group_id == group_id).all()

    for expense in group_expenses:
        participant = (
            db.query(ExpenseParticipant)
            .filter(
                ExpenseParticipant.expense_id == expense.id,
                ExpenseParticipant.user_id == user_id
            )
            .first()
        )

        if participant:
            return {"error": "Cannot remove member because they are part of an expense"}

    removed_user = db.query(User).filter(User.id == user_id).first()
    removed_name = removed_user.name if removed_user else f"User #{user_id}"

    db.delete(member)
    record_activity(
        db,
        group_id,
        "member_removed",
        removed_name,
        f"{removed_name} was removed from the group",
        {"member_name": removed_name},
    )
    db.commit()

    return {"message": "Member removed from group"}

@app.get("/groups/{group_id}/members")
def get_group_members(group_id: int, db: Session = Depends(get_db)):
    members = (
        db.query(User)
        .join(GroupMember, User.id == GroupMember.user_id)
        .filter(GroupMember.group_id == group_id)
        .all()
    )

    return members


@app.get("/groups/{group_id}/activities")
def get_group_activities(
    group_id: int,
    limit: int = 20,
    db: Session = Depends(get_db)
):
    safe_limit = max(1, min(limit, 50))
    activities = (
        db.query(Activity)
        .filter(Activity.group_id == group_id)
        .order_by(Activity.created_at.desc(), Activity.id.desc())
        .limit(safe_limit)
        .all()
    )

    return [serialize_activity(activity) for activity in activities]


@app.post("/expenses")
def create_expense(expense: ExpenseCreate, db: Session = Depends(get_db)):
    participant_splits = normalize_participants(
        expense.amount,
        expense.split_type,
        expense.participants
    )

    new_expense = Expense(
        group_id=expense.group_id,
        paid_by=expense.paid_by,
        amount=expense.amount,
        description=expense.description.strip(),
        category=expense.category.strip() or "Other",
        split_type=expense.split_type
    )

    db.add(new_expense)
    db.commit()
    db.refresh(new_expense)

    for participant_split in participant_splits:
        participant = ExpenseParticipant(
            expense_id=new_expense.id,
            user_id=participant_split["user_id"],
            share_amount=participant_split["share_amount"]
        )
        db.add(participant)

    payer_name = get_user_name(db, expense.paid_by)
    record_activity(
        db,
        new_expense.group_id,
        "expense_added",
        payer_name,
        f'{payer_name} added expense "{new_expense.description}"',
        {
            "expense_description": new_expense.description,
            "amount": new_expense.amount,
        },
    )
    db.commit()

    return serialize_expense(new_expense, db)

@app.put("/expenses/{expense_id}")
def update_expense(
    expense_id: int,
    expense_update: ExpenseUpdate,
    db: Session = Depends(get_db)
):
    expense = (
        db.query(Expense)
        .filter(Expense.id == expense_id)
        .first()
    )

    if expense is None:
        return {"error": "Expense not found"}

    participant_splits = normalize_participants(
        expense_update.amount,
        expense_update.split_type,
        expense_update.participants
    )

    expense.description = expense_update.description
    expense.amount = expense_update.amount
    expense.paid_by = expense_update.paid_by
    expense.category = expense_update.category.strip() or "Other"
    expense.split_type = expense_update.split_type

    db.query(ExpenseParticipant).filter(
        ExpenseParticipant.expense_id == expense.id
    ).delete()

    for participant_split in participant_splits:
        participant = ExpenseParticipant(
            expense_id=expense.id,
            user_id=participant_split["user_id"],
            share_amount=participant_split["share_amount"]
        )
        db.add(participant)

    db.commit()
    db.refresh(expense)

    actor_name = get_user_name(db, expense.paid_by)
    record_activity(
        db,
        expense.group_id,
        "expense_updated",
        actor_name,
        f'{actor_name} updated expense "{expense.description}"',
        {
            "expense_description": expense.description,
            "amount": expense.amount,
        },
    )
    db.commit()

    return serialize_expense(expense, db)

@app.get("/expenses")
def get_expenses(db: Session = Depends(get_db)):
    expenses = db.query(Expense).all()
    return [serialize_expense(expense, db) for expense in expenses]

@app.delete("/expenses/{expense_id}")
def delete_expense(expense_id: int, db: Session = Depends(get_db)):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()

    if expense is None:
        return {"error": "Expense not found"}

    actor_name = get_user_name(db, expense.paid_by)
    group_id = expense.group_id
    expense_description = expense.description
    expense_amount = expense.amount

    db.query(ExpenseParticipant).filter(
        ExpenseParticipant.expense_id == expense_id
    ).delete()

    db.delete(expense)
    record_activity(
        db,
        group_id,
        "expense_deleted",
        actor_name,
        f'{actor_name} deleted expense "{expense_description}"',
        {
            "expense_description": expense_description,
            "amount": expense_amount,
        },
    )
    db.commit()

    return {"message": "Expense deleted"}

@app.get("/groups/{group_id}/balances")
def get_group_balances(group_id: int, db: Session = Depends(get_db)):
    balances = calculate_group_balances(group_id, db)

    result = []

    for (from_user_id, to_user_id), amount in balances.items():

        if round(amount, 2) <= 0:
            continue

        from_user = db.query(User).filter(User.id == from_user_id).first()
        to_user = db.query(User).filter(User.id == to_user_id).first()

        result.append({
            "from_user_id": from_user_id,
            "from_user_name": from_user.name if from_user else None,
            "to_user_id": to_user_id,
            "to_user_name": to_user.name if to_user else None,
            "amount": round(amount, 2)
        })

    return result

@app.post("/settlements")
def create_settlement(settlement: SettlementCreate, db: Session = Depends(get_db)):
    if settlement.amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="Settlement amount must be greater than 0"
        )

    balances = calculate_group_balances(settlement.group_id, db)
    outstanding_amount = round(
        balances.get((settlement.from_user, settlement.to_user), 0),
        2
    )

    if outstanding_amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="No outstanding balance exists between these users"
        )

    if round(settlement.amount, 2) > outstanding_amount:
        raise HTTPException(
            status_code=400,
            detail="Settlement amount cannot be greater than the outstanding balance"
        )

    new_settlement = Settlement(
        group_id=settlement.group_id,
        from_user=settlement.from_user,
        to_user=settlement.to_user,
        amount=settlement.amount
    )

    db.add(new_settlement)
    from_user_name = get_user_name(db, settlement.from_user)
    to_user_name = get_user_name(db, settlement.to_user)
    record_activity(
        db,
        settlement.group_id,
        "settlement_created",
        from_user_name,
        f"{from_user_name} settled {settlement.amount} with {to_user_name}",
        {
            "amount": settlement.amount,
            "other_user_name": to_user_name,
        },
    )
    db.commit()
    db.refresh(new_settlement)

    return new_settlement


@app.get("/groups/{group_id}/settlements")
def get_group_settlements(group_id: int, db: Session = Depends(get_db)):
    settlements = (
        db.query(Settlement)
        .filter(Settlement.group_id == group_id)
        .order_by(Settlement.id.desc())
        .all()
    )

    result = []

    for settlement in settlements:
        from_user = db.query(User).filter(User.id == settlement.from_user).first()
        to_user = db.query(User).filter(User.id == settlement.to_user).first()

        result.append({
            "id": settlement.id,
            "from_user_id": settlement.from_user,
            "from_user_name": from_user.name if from_user else None,
            "to_user_id": settlement.to_user,
            "to_user_name": to_user.name if to_user else None,
            "amount": settlement.amount
        })

    return result


@app.get("/settlements")
def get_settlements(db: Session = Depends(get_db)):
    return db.query(Settlement).all()
