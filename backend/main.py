import os
import random
import re
import string
from datetime import datetime, timezone
from typing import Literal, Optional, Union

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from backend.auth import (
    create_token,
    get_current_user,
    get_db,
    hash_password,
    serialize_user,
    verify_password,
)
from backend.database import Base, SessionLocal, engine
from backend.models import (
    Activity,
    Expense,
    ExpenseParticipant,
    Group,
    GroupMember,
    Settlement,
    User,
)

app = FastAPI(title="Bolu API")

default_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    # The iOS and Android apps (Capacitor). They mostly use native HTTP, which
    # skips CORS, but allow their origins in case a request goes through the WebView.
    "capacitor://localhost",
    "https://localhost",
    "http://localhost",
]
frontend_url = os.environ.get("FRONTEND_URL")
extra_origins = os.environ.get("CORS_ORIGINS", "")
allowed_origins = default_origins + [
    origin.strip().rstrip("/")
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
    """Add columns introduced after the tables were first created."""
    statements = [
        "ALTER TABLE expenses ADD COLUMN IF NOT EXISTS split_type VARCHAR NOT NULL DEFAULT 'equal'",
        "ALTER TABLE expenses ADD COLUMN IF NOT EXISTS category VARCHAR NOT NULL DEFAULT 'Other'",
        "ALTER TABLE expenses ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP",
        "ALTER TABLE expenses ADD COLUMN IF NOT EXISTS notes VARCHAR",
        "ALTER TABLE expenses ADD COLUMN IF NOT EXISTS expense_date TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE expenses ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id)",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP",
        "ALTER TABLE groups ADD COLUMN IF NOT EXISTS categories_enabled BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE groups ADD COLUMN IF NOT EXISTS simplify_debts BOOLEAN NOT NULL DEFAULT TRUE",
        "ALTER TABLE groups ADD COLUMN IF NOT EXISTS invite_code VARCHAR",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP",
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email_unique ON users(email)",
        "ALTER TABLE expense_participants ADD COLUMN IF NOT EXISTS share_amount DOUBLE PRECISION NOT NULL DEFAULT 0",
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
        """,
    ]

    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))


ensure_runtime_columns()


# ---------------------------------------------------------------------------
# Request bodies
# ---------------------------------------------------------------------------


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class ProfileUpdate(BaseModel):
    name: str


class GroupCreate(BaseModel):
    name: str


class MemberCreate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None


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
    notes: Optional[str] = None
    expense_date: Optional[datetime] = None
    split_type: Literal["equal", "percentage", "exact"] = "equal"
    participants: list[Union[int, ExpenseParticipantInput]]


class ExpenseUpdate(BaseModel):
    paid_by: int
    amount: float
    description: str
    category: str = "Other"
    notes: Optional[str] = None
    expense_date: Optional[datetime] = None
    split_type: Literal["equal", "percentage", "exact"] = "equal"
    participants: list[Union[int, ExpenseParticipantInput]]


class GroupSettingsUpdate(BaseModel):
    name: Optional[str] = None
    categories_enabled: Optional[bool] = None
    simplify_debts: Optional[bool] = None


class JoinGroupRequest(BaseModel):
    # Optional: the id of a person already in the group (added by name) whose
    # place the joining account takes over, with their expenses and balances.
    claim_user_id: Optional[int] = None


class SettlementCreate(BaseModel):
    group_id: int
    from_user: int
    to_user: int
    amount: float


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def clean_email(email: str) -> str:
    return email.strip().lower()


def get_user_name(db: Session, user_id: int):
    user = db.query(User).filter(User.id == user_id).first()
    return user.name if user else f"User #{user_id}"


def as_utc(value: Optional[datetime]):
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def iso(value: Optional[datetime]):
    value = as_utc(value)
    return value.isoformat() if value else None


def is_member(db: Session, group_id: int, user_id: int) -> bool:
    return (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group_id, GroupMember.user_id == user_id)
        .first()
        is not None
    )


def get_group_for_member(db: Session, group_id: int, user: User) -> Group:
    """Return the group, or 404 if it doesn't exist or the user isn't in it."""
    group = db.query(Group).filter(Group.id == group_id).first()

    if group is None or not is_member(db, group_id, user.id):
        raise HTTPException(status_code=404, detail="Group not found")

    return group


def group_member_ids(db: Session, group_id: int) -> set[int]:
    return {
        member.user_id
        for member in db.query(GroupMember).filter(GroupMember.group_id == group_id).all()
    }


def record_activity(
    db: Session,
    group_id: int,
    action_type: str,
    actor_name: str,
    description: str,
    details: Optional[dict] = None,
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
    return {
        "id": activity.id,
        "action_type": activity.action_type,
        "actor_name": activity.actor_name,
        "description": activity.description,
        "metadata": activity.details or {},
        "created_at": iso(activity.created_at),
    }


def serialize_group(group: Group):
    return {
        "id": group.id,
        "name": group.name,
        "created_by": group.created_by,
        "categories_enabled": bool(group.categories_enabled),
        "simplify_debts": bool(group.simplify_debts),
        "invite_code": group.invite_code,
    }


def generate_invite_code(db: Session):
    alphabet = string.ascii_uppercase + string.digits

    while True:
        code = "".join(random.choice(alphabet) for _ in range(6))
        if db.query(Group).filter(Group.invite_code == code).first() is None:
            return code


def backfill_invite_codes():
    db = SessionLocal()

    try:
        groups_without_codes = (
            db.query(Group)
            .filter((Group.invite_code == None) | (Group.invite_code == ""))  # noqa: E711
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
    participants: list[Union[int, ExpenseParticipantInput]],
):
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than 0")

    if len(participants) == 0:
        raise HTTPException(status_code=400, detail="Choose at least one participant")

    normalized = []

    for participant in participants:
        if isinstance(participant, int):
            normalized.append({"user_id": participant, "amount": None, "percentage": None})
        else:
            normalized.append(
                {
                    "user_id": participant.user_id,
                    "amount": participant.amount,
                    "percentage": participant.percentage,
                }
            )

    user_ids = [participant["user_id"] for participant in normalized]

    if len(user_ids) != len(set(user_ids)):
        raise HTTPException(status_code=400, detail="Participants must be unique")

    if split_type == "equal":
        # Split to the tiyn so the shares add up exactly to the amount.
        cents = round(amount * 100)
        base, remainder = divmod(cents, len(normalized))
        return [
            {
                "user_id": participant["user_id"],
                "share_amount": (base + (1 if index < remainder else 0)) / 100,
            }
            for index, participant in enumerate(normalized)
        ]

    if split_type == "exact":
        exact_total = 0
        exact_splits = []

        for participant in normalized:
            participant_amount = participant["amount"]

            if participant_amount is None or participant_amount < 0:
                raise HTTPException(
                    status_code=400, detail="Exact split amounts must be zero or greater"
                )

            exact_total += participant_amount
            exact_splits.append(
                {"user_id": participant["user_id"], "share_amount": participant_amount}
            )

        if round(exact_total, 2) != round(amount, 2):
            raise HTTPException(
                status_code=400,
                detail="Exact split amounts must add up to the expense amount",
            )

        return [split for split in exact_splits if split["share_amount"] > 0]

    percentage_total = 0
    percentage_splits = []

    for participant in normalized:
        percentage = participant["percentage"]

        if percentage is None or percentage < 0:
            raise HTTPException(status_code=400, detail="Percentages must be zero or greater")

        percentage_total += percentage
        percentage_splits.append(
            {"user_id": participant["user_id"], "share_amount": amount * percentage / 100}
        )

    if round(percentage_total, 2) != 100:
        raise HTTPException(status_code=400, detail="Percentages must add up to 100")

    return [split for split in percentage_splits if split["share_amount"] > 0]


def validate_expense_people(db: Session, group_id: int, paid_by: int, splits: list[dict]):
    member_ids = group_member_ids(db, group_id)

    if paid_by not in member_ids:
        raise HTTPException(status_code=400, detail="The payer must be a member of this group")

    if any(split["user_id"] not in member_ids for split in splits):
        raise HTTPException(status_code=400, detail="Everyone in the split must be a group member")

    if not splits:
        raise HTTPException(status_code=400, detail="Choose at least one participant")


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
        "notes": expense.notes or "",
        "split_type": expense.split_type,
        "expense_date": iso(expense.expense_date or expense.created_at),
        "created_at": iso(expense.created_at),
        "participants": [
            {
                "user_id": participant.user_id,
                "user_name": user.name if user else None,
                "share_amount": participant.share_amount,
            }
            for participant, user in participants
        ],
    }


def calculate_net_balances(group_id: int, db: Session) -> dict[int, float]:
    """Net position per member: positive means the group owes them money."""
    net: dict[int, float] = {user_id: 0.0 for user_id in group_member_ids(db, group_id)}

    expenses = db.query(Expense).filter(Expense.group_id == group_id).all()
    expense_ids = [expense.id for expense in expenses]
    participants = (
        db.query(ExpenseParticipant)
        .filter(ExpenseParticipant.expense_id.in_(expense_ids))
        .all()
        if expense_ids
        else []
    )

    for expense in expenses:
        net[expense.paid_by] = net.get(expense.paid_by, 0) + expense.amount

    for participant in participants:
        net[participant.user_id] = net.get(participant.user_id, 0) - participant.share_amount

    for settlement in db.query(Settlement).filter(Settlement.group_id == group_id).all():
        net[settlement.from_user] = net.get(settlement.from_user, 0) + settlement.amount
        net[settlement.to_user] = net.get(settlement.to_user, 0) - settlement.amount

    return {user_id: round(amount, 2) for user_id, amount in net.items()}


def calculate_pairwise_balances(group_id: int, db: Session) -> dict[tuple[int, int], float]:
    """Who owes whom, keeping each pair of people separate."""
    balances: dict[tuple[int, int], float] = {}

    for expense in db.query(Expense).filter(Expense.group_id == group_id).all():
        participants = (
            db.query(ExpenseParticipant)
            .filter(ExpenseParticipant.expense_id == expense.id)
            .all()
        )

        for participant in participants:
            if participant.user_id != expense.paid_by:
                key = (participant.user_id, expense.paid_by)
                balances[key] = balances.get(key, 0) + participant.share_amount

    for settlement in db.query(Settlement).filter(Settlement.group_id == group_id).all():
        key = (settlement.from_user, settlement.to_user)
        balances[key] = balances.get(key, 0) - settlement.amount

    netted: dict[tuple[int, int], float] = {}

    for (from_user, to_user), amount in balances.items():
        reverse_key = (to_user, from_user)

        if reverse_key in netted:
            netted[reverse_key] -= amount
        else:
            netted[(from_user, to_user)] = amount

    result = {}

    for (from_user, to_user), amount in netted.items():
        if amount < 0:
            result[(to_user, from_user)] = -amount
        elif amount > 0:
            result[(from_user, to_user)] = amount

    return result


def calculate_simplified_balances(group_id: int, db: Session) -> dict[tuple[int, int], float]:
    """Fewest payments that settle everyone: biggest debtor pays biggest creditor."""
    net = calculate_net_balances(group_id, db)
    debtors = sorted(
        [[user_id, -amount] for user_id, amount in net.items() if amount < -0.005],
        key=lambda item: -item[1],
    )
    creditors = sorted(
        [[user_id, amount] for user_id, amount in net.items() if amount > 0.005],
        key=lambda item: -item[1],
    )

    result: dict[tuple[int, int], float] = {}
    debtor_index = creditor_index = 0

    while debtor_index < len(debtors) and creditor_index < len(creditors):
        debtor = debtors[debtor_index]
        creditor = creditors[creditor_index]
        payment = min(debtor[1], creditor[1])

        if payment > 0.005:
            result[(debtor[0], creditor[0])] = round(payment, 2)

        debtor[1] -= payment
        creditor[1] -= payment

        if debtor[1] <= 0.005:
            debtor_index += 1
        if creditor[1] <= 0.005:
            creditor_index += 1

    return result


def calculate_group_balances(group: Group, db: Session):
    if group.simplify_debts:
        return calculate_simplified_balances(group.id, db)
    return calculate_pairwise_balances(group.id, db)


def claim_placeholder(db: Session, group: Group, placeholder: User, user: User):
    """Move a by-name member's expenses, shares and payments to a real account."""
    expense_ids = [
        expense.id for expense in db.query(Expense).filter(Expense.group_id == group.id).all()
    ]

    db.query(Expense).filter(
        Expense.group_id == group.id, Expense.paid_by == placeholder.id
    ).update({Expense.paid_by: user.id}, synchronize_session=False)

    if expense_ids:
        db.query(ExpenseParticipant).filter(
            ExpenseParticipant.expense_id.in_(expense_ids),
            ExpenseParticipant.user_id == placeholder.id,
        ).update({ExpenseParticipant.user_id: user.id}, synchronize_session=False)

    db.query(Settlement).filter(
        Settlement.group_id == group.id, Settlement.from_user == placeholder.id
    ).update({Settlement.from_user: user.id}, synchronize_session=False)
    db.query(Settlement).filter(
        Settlement.group_id == group.id, Settlement.to_user == placeholder.id
    ).update({Settlement.to_user: user.id}, synchronize_session=False)

    db.query(GroupMember).filter(
        GroupMember.group_id == group.id, GroupMember.user_id == placeholder.id
    ).update({GroupMember.user_id: user.id}, synchronize_session=False)

    if group.created_by == placeholder.id:
        group.created_by = user.id


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------


@app.get("/")
def home():
    return {"message": "Welcome to Bolu API"}


@app.get("/health")
def health_check():
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Accounts
# ---------------------------------------------------------------------------


@app.post("/auth/register")
def register(request: RegisterRequest, db: Session = Depends(get_db)):
    name = request.name.strip()
    email = clean_email(request.email)

    if not name:
        return {"error": "Your name cannot be empty"}

    if not EMAIL_PATTERN.match(email):
        return {"error": "Please enter a valid email"}

    if len(request.password) < 6:
        return {"error": "Password must be at least 6 characters"}

    if db.query(User).filter(func.lower(User.email) == email).first():
        return {"error": "An account with this email already exists"}

    user = User(name=name, email=email, password_hash=hash_password(request.password))
    db.add(user)
    db.commit()
    db.refresh(user)

    return {"token": create_token(user.id), "user": serialize_user(user)}


@app.post("/auth/login")
def login(request: LoginRequest, db: Session = Depends(get_db)):
    email = clean_email(request.email)
    user = db.query(User).filter(func.lower(User.email) == email).first()

    if user is None or not verify_password(request.password, user.password_hash):
        return {"error": "Wrong email or password"}

    return {"token": create_token(user.id), "user": serialize_user(user)}


@app.get("/auth/me")
def get_me(user: User = Depends(get_current_user)):
    return serialize_user(user)


@app.put("/auth/me")
def update_me(
    update: ProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    name = update.name.strip()

    if not name:
        return {"error": "Your name cannot be empty"}

    user.name = name
    db.commit()
    db.refresh(user)
    return serialize_user(user)


# ---------------------------------------------------------------------------
# Groups
# ---------------------------------------------------------------------------


@app.post("/groups")
def create_group(
    request: GroupCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_name = request.name.strip()

    if not clean_name:
        return {"error": "Group name cannot be empty"}

    existing_group = (
        db.query(Group)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .filter(GroupMember.user_id == user.id, Group.name == clean_name)
        .first()
    )

    if existing_group:
        return {"error": "You already have a group with this name"}

    group = Group(
        name=clean_name,
        created_by=user.id,
        categories_enabled=False,
        simplify_debts=True,
        invite_code=generate_invite_code(db),
    )
    db.add(group)
    db.flush()
    db.add(GroupMember(group_id=group.id, user_id=user.id))
    record_activity(
        db, group.id, "group_created", user.name, f"Created group {group.name}",
        {"group_name": group.name},
    )
    db.commit()
    db.refresh(group)

    return {**serialize_group(group), "member_count": 1, "my_balance": 0}


@app.get("/groups")
def get_groups(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Your groups, each with your balance in it (positive: you are owed)."""
    groups = (
        db.query(Group)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .filter(GroupMember.user_id == user.id)
        .order_by(Group.id)
        .all()
    )

    result = []

    for group in groups:
        net = calculate_net_balances(group.id, db)
        result.append(
            {
                **serialize_group(group),
                "member_count": len(net),
                "my_balance": net.get(user.id, 0),
            }
        )

    return result


@app.get("/groups/join/{invite_code}")
def get_group_by_invite_code(
    invite_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = db.query(Group).filter(Group.invite_code == invite_code.strip().upper()).first()

    if group is None:
        return {"error": "Invalid invite code"}

    placeholders = (
        db.query(User)
        .join(GroupMember, User.id == GroupMember.user_id)
        .filter(GroupMember.group_id == group.id, User.email == None)  # noqa: E711
        .order_by(User.name)
        .all()
    )

    return {
        "id": group.id,
        "name": group.name,
        "invite_code": group.invite_code,
        "already_member": is_member(db, group.id, user.id),
        "placeholders": [{"id": person.id, "name": person.name} for person in placeholders],
    }


@app.post("/groups/join/{invite_code}")
def join_group_by_invite_code(
    invite_code: str,
    request: JoinGroupRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = db.query(Group).filter(Group.invite_code == invite_code.strip().upper()).first()

    if group is None:
        return {"error": "Invalid invite code"}

    group_info = {"id": group.id, "name": group.name, "invite_code": group.invite_code}

    if is_member(db, group.id, user.id):
        return {"message": "You are already a member of this group", "already_member": True, "group": group_info}

    if request.claim_user_id is not None:
        placeholder = db.query(User).filter(User.id == request.claim_user_id).first()

        if (
            placeholder is None
            or placeholder.email is not None
            or not is_member(db, group.id, placeholder.id)
        ):
            return {"error": "This person can't be claimed"}

        previous_name = placeholder.name
        claim_placeholder(db, group, placeholder, user)
        record_activity(
            db, group.id, "member_joined", user.name,
            f"{user.name} joined the group as {previous_name}",
            {"member_name": user.name, "claimed_name": previous_name},
        )
    else:
        db.add(GroupMember(group_id=group.id, user_id=user.id))
        record_activity(
            db, group.id, "member_joined", user.name, f"{user.name} joined the group",
            {"member_name": user.name},
        )

    db.commit()

    return {"message": "Joined group", "already_member": False, "group": group_info}


@app.get("/groups/{group_id}")
def get_group(group_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize_group(get_group_for_member(db, group_id, user))


@app.put("/groups/{group_id}/settings")
def update_group_settings(
    group_id: int,
    settings: GroupSettingsUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, group_id, user)

    if settings.name is not None:
        clean_name = settings.name.strip()

        if not clean_name:
            return {"error": "Group name cannot be empty"}

        group.name = clean_name

    if settings.categories_enabled is not None:
        group.categories_enabled = settings.categories_enabled

    if settings.simplify_debts is not None:
        group.simplify_debts = settings.simplify_debts

    record_activity(
        db, group.id, "settings_updated", user.name, "Updated group settings",
        {
            "group_name": group.name,
            "categories_enabled": group.categories_enabled,
            "simplify_debts": group.simplify_debts,
        },
    )
    db.commit()
    db.refresh(group)

    return serialize_group(group)


@app.delete("/groups/{group_id}")
def delete_group(group_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    group = get_group_for_member(db, group_id, user)

    expense_ids = [e.id for e in db.query(Expense).filter(Expense.group_id == group_id).all()]

    if expense_ids:
        db.query(ExpenseParticipant).filter(
            ExpenseParticipant.expense_id.in_(expense_ids)
        ).delete(synchronize_session=False)

    db.query(Expense).filter(Expense.group_id == group_id).delete()
    db.query(GroupMember).filter(GroupMember.group_id == group_id).delete()
    db.query(Settlement).filter(Settlement.group_id == group_id).delete()
    db.query(Activity).filter(Activity.group_id == group_id).delete()
    db.delete(group)
    db.commit()

    return {"message": "Group deleted"}


# ---------------------------------------------------------------------------
# Members
# ---------------------------------------------------------------------------


@app.post("/groups/{group_id}/members")
def add_member_to_group(
    group_id: int,
    request: MemberCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add someone by email (an existing Bolu account) or by name (a placeholder)."""
    group = get_group_for_member(db, group_id, user)
    email = clean_email(request.email or "")
    name = (request.name or "").strip()

    if email:
        if not EMAIL_PATTERN.match(email):
            return {"error": "Please enter a valid email"}

        new_member = db.query(User).filter(func.lower(User.email) == email).first()

        if new_member is None:
            return {"error": "No Bolu account uses this email yet. Add them by name and share the invite link."}
    elif name:
        new_member = None
    else:
        return {"error": "Member name cannot be empty"}

    member_name = new_member.name if new_member else name
    same_name = (
        db.query(User)
        .join(GroupMember, User.id == GroupMember.user_id)
        .filter(GroupMember.group_id == group.id, func.lower(User.name) == member_name.lower())
        .first()
    )

    if (new_member and is_member(db, group.id, new_member.id)) or (not new_member and same_name):
        return {"error": "This member is already in the group"}

    if new_member is None:
        new_member = User(name=name)
        db.add(new_member)
        db.flush()

    db.add(GroupMember(group_id=group.id, user_id=new_member.id))
    record_activity(
        db, group.id, "member_added", user.name, f"{new_member.name} was added to the group",
        {"member_name": new_member.name},
    )
    db.commit()

    return serialize_user(new_member)


@app.delete("/groups/{group_id}/members/{user_id}")
def delete_member_from_group(
    group_id: int,
    user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, group_id, user)
    member = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group.id, GroupMember.user_id == user_id)
        .first()
    )

    if member is None:
        return {"error": "Member not found in this group"}

    if db.query(Expense).filter(Expense.group_id == group.id, Expense.paid_by == user_id).first():
        return {"error": "Cannot remove member because they paid for an expense"}

    expense_ids = [e.id for e in db.query(Expense).filter(Expense.group_id == group.id).all()]

    if expense_ids and (
        db.query(ExpenseParticipant)
        .filter(
            ExpenseParticipant.expense_id.in_(expense_ids),
            ExpenseParticipant.user_id == user_id,
        )
        .first()
    ):
        return {"error": "Cannot remove member because they are part of an expense"}

    if (
        db.query(Settlement)
        .filter(
            Settlement.group_id == group.id,
            (Settlement.from_user == user_id) | (Settlement.to_user == user_id),
        )
        .first()
    ):
        return {"error": "Cannot remove member because they have recorded payments"}

    removed_name = get_user_name(db, user_id)
    db.delete(member)
    record_activity(
        db, group.id, "member_removed", user.name, f"{removed_name} was removed from the group",
        {"member_name": removed_name},
    )
    db.commit()

    return {"message": "Member removed from group"}


@app.get("/groups/{group_id}/members")
def get_group_members(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, group_id, user)
    net = calculate_net_balances(group.id, db)
    members = (
        db.query(User)
        .join(GroupMember, User.id == GroupMember.user_id)
        .filter(GroupMember.group_id == group.id)
        .order_by(GroupMember.id)
        .all()
    )

    return [
        {
            "id": member.id,
            "name": member.name,
            "registered": bool(member.email),
            "is_me": member.id == user.id,
            # Positive: the group owes them. Negative: they owe the group.
            "net_balance": net.get(member.id, 0),
        }
        for member in members
    ]


@app.get("/groups/{group_id}/activities")
def get_group_activities(
    group_id: int,
    limit: int = 20,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, group_id, user)
    activities = (
        db.query(Activity)
        .filter(Activity.group_id == group.id)
        .order_by(Activity.created_at.desc(), Activity.id.desc())
        .limit(max(1, min(limit, 50)))
        .all()
    )

    return [serialize_activity(activity) for activity in activities]


# ---------------------------------------------------------------------------
# Expenses
# ---------------------------------------------------------------------------


@app.get("/groups/{group_id}/expenses")
def get_group_expenses(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, group_id, user)
    expenses = (
        db.query(Expense)
        .filter(Expense.group_id == group.id)
        .order_by(
            func.coalesce(Expense.expense_date, Expense.created_at).desc(),
            Expense.id.desc(),
        )
        .all()
    )

    return [serialize_expense(expense, db) for expense in expenses]


@app.post("/expenses")
def create_expense(
    expense: ExpenseCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, expense.group_id, user)
    description = expense.description.strip()

    if not description:
        return {"error": "Description cannot be empty"}

    splits = normalize_participants(expense.amount, expense.split_type, expense.participants)
    validate_expense_people(db, group.id, expense.paid_by, splits)

    new_expense = Expense(
        group_id=group.id,
        paid_by=expense.paid_by,
        amount=expense.amount,
        description=description,
        category=expense.category.strip() or "Other",
        notes=(expense.notes or "").strip() or None,
        expense_date=as_utc(expense.expense_date) or datetime.now(timezone.utc),
        created_by=user.id,
        split_type=expense.split_type,
    )
    db.add(new_expense)
    db.flush()

    for split in splits:
        db.add(
            ExpenseParticipant(
                expense_id=new_expense.id,
                user_id=split["user_id"],
                share_amount=split["share_amount"],
            )
        )

    record_activity(
        db, group.id, "expense_added", user.name,
        f'{user.name} added expense "{new_expense.description}"',
        {"expense_description": new_expense.description, "amount": new_expense.amount},
    )
    db.commit()
    db.refresh(new_expense)

    return serialize_expense(new_expense, db)


@app.put("/expenses/{expense_id}")
def update_expense(
    expense_id: int,
    expense_update: ExpenseUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()

    if expense is None:
        raise HTTPException(status_code=404, detail="Expense not found")

    group = get_group_for_member(db, expense.group_id, user)
    description = expense_update.description.strip()

    if not description:
        return {"error": "Description cannot be empty"}

    splits = normalize_participants(
        expense_update.amount, expense_update.split_type, expense_update.participants
    )
    validate_expense_people(db, group.id, expense_update.paid_by, splits)

    expense.description = description
    expense.amount = expense_update.amount
    expense.paid_by = expense_update.paid_by
    expense.category = expense_update.category.strip() or "Other"
    expense.notes = (expense_update.notes or "").strip() or None
    if expense_update.expense_date is not None:
        expense.expense_date = as_utc(expense_update.expense_date)
    expense.split_type = expense_update.split_type

    db.query(ExpenseParticipant).filter(ExpenseParticipant.expense_id == expense.id).delete()

    for split in splits:
        db.add(
            ExpenseParticipant(
                expense_id=expense.id,
                user_id=split["user_id"],
                share_amount=split["share_amount"],
            )
        )

    record_activity(
        db, group.id, "expense_updated", user.name,
        f'{user.name} updated expense "{expense.description}"',
        {"expense_description": expense.description, "amount": expense.amount},
    )
    db.commit()
    db.refresh(expense)

    return serialize_expense(expense, db)


@app.delete("/expenses/{expense_id}")
def delete_expense(
    expense_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()

    if expense is None:
        raise HTTPException(status_code=404, detail="Expense not found")

    group = get_group_for_member(db, expense.group_id, user)
    description, amount = expense.description, expense.amount

    db.query(ExpenseParticipant).filter(ExpenseParticipant.expense_id == expense_id).delete()
    db.delete(expense)
    record_activity(
        db, group.id, "expense_deleted", user.name,
        f'{user.name} deleted expense "{description}"',
        {"expense_description": description, "amount": amount},
    )
    db.commit()

    return {"message": "Expense deleted"}


# ---------------------------------------------------------------------------
# Balances and settlements
# ---------------------------------------------------------------------------


@app.get("/groups/{group_id}/balances")
def get_group_balances(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, group_id, user)
    names = {
        member.id: member.name
        for member in db.query(User)
        .join(GroupMember, User.id == GroupMember.user_id)
        .filter(GroupMember.group_id == group.id)
        .all()
    }

    result = []

    for (from_user_id, to_user_id), amount in calculate_group_balances(group, db).items():
        if round(amount, 2) <= 0:
            continue

        result.append(
            {
                "from_user_id": from_user_id,
                "from_user_name": names.get(from_user_id) or get_user_name(db, from_user_id),
                "to_user_id": to_user_id,
                "to_user_name": names.get(to_user_id) or get_user_name(db, to_user_id),
                "amount": round(amount, 2),
            }
        )

    return sorted(result, key=lambda balance: -balance["amount"])


@app.post("/settlements")
def create_settlement(
    settlement: SettlementCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, settlement.group_id, user)

    if settlement.amount <= 0:
        raise HTTPException(status_code=400, detail="Settlement amount must be greater than 0")

    outstanding = round(
        calculate_group_balances(group, db).get((settlement.from_user, settlement.to_user), 0), 2
    )

    if outstanding <= 0:
        raise HTTPException(status_code=400, detail="No outstanding balance exists between these users")

    if round(settlement.amount, 2) > outstanding:
        raise HTTPException(
            status_code=400,
            detail="Settlement amount cannot be greater than the outstanding balance",
        )

    new_settlement = Settlement(
        group_id=group.id,
        from_user=settlement.from_user,
        to_user=settlement.to_user,
        amount=settlement.amount,
    )
    db.add(new_settlement)

    from_user_name = get_user_name(db, settlement.from_user)
    to_user_name = get_user_name(db, settlement.to_user)
    record_activity(
        db, group.id, "settlement_created", from_user_name,
        f"{from_user_name} settled {settlement.amount} with {to_user_name}",
        {"amount": settlement.amount, "other_user_name": to_user_name, "recorded_by": user.name},
    )
    db.commit()
    db.refresh(new_settlement)

    return {
        "id": new_settlement.id,
        "group_id": new_settlement.group_id,
        "from_user": new_settlement.from_user,
        "to_user": new_settlement.to_user,
        "amount": new_settlement.amount,
        "created_at": iso(new_settlement.created_at),
    }


@app.get("/groups/{group_id}/settlements")
def get_group_settlements(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    group = get_group_for_member(db, group_id, user)
    settlements = (
        db.query(Settlement)
        .filter(Settlement.group_id == group.id)
        .order_by(Settlement.id.desc())
        .all()
    )

    return [
        {
            "id": settlement.id,
            "from_user_id": settlement.from_user,
            "from_user_name": get_user_name(db, settlement.from_user),
            "to_user_id": settlement.to_user,
            "to_user_name": get_user_name(db, settlement.to_user),
            "amount": settlement.amount,
            "created_at": iso(settlement.created_at),
        }
        for settlement in settlements
    ]
