from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from backend.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    # Registered people have an email and password. People added to a group by
    # name only ("placeholders") have neither until they join and claim the spot.
    email = Column(String, unique=True, index=True, nullable=True)
    password_hash = Column(String, nullable=True)
    # The currency this person sees all balances in (ISO code, e.g. KZT, EUR).
    currency = Column(String, nullable=False, default="KZT")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Group(Base):
    __tablename__ = "groups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"))
    categories_enabled = Column(Boolean, nullable=False, default=False)
    simplify_debts = Column(Boolean, nullable=False, default=True)
    invite_code = Column(String, unique=True, index=True, nullable=False)


class GroupMember(Base):
    __tablename__ = "group_members"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("groups.id"))
    user_id = Column(Integer, ForeignKey("users.id"))

class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("groups.id"))
    paid_by = Column(Integer, ForeignKey("users.id"))
    amount = Column(Float, nullable=False)
    description = Column(String, nullable=False)
    split_type = Column(String, nullable=False, default="equal")
    category = Column(String, nullable=False, default="Other")
    notes = Column(String, nullable=True)
    # The currency the expense was paid in; shares are in this currency too.
    currency = Column(String, nullable=False, default="KZT")
    # Recurring expenses: "none", "weekly" or "monthly". Only the latest copy in
    # a series repeats; repeat_next is when its next copy is due.
    repeat = Column(String, nullable=False, default="none")
    repeat_next = Column(DateTime(timezone=True), nullable=True)
    # Receipt photo as a compressed JPEG data URL (kept small by the app).
    receipt = Column(Text, nullable=True)
    # The day the money was spent (chosen by the user); created_at is when it was entered.
    expense_date = Column(DateTime(timezone=True), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class ExpenseParticipant(Base):
    __tablename__ = "expense_participants"

    id = Column(Integer, primary_key=True, index=True)
    expense_id = Column(Integer, ForeignKey("expenses.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    share_amount = Column(Float, nullable=False, default=0)

class Settlement(Base):
    __tablename__ = "settlements"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("groups.id"))
    from_user = Column(Integer, ForeignKey("users.id"))
    to_user = Column(Integer, ForeignKey("users.id"))
    amount = Column(Float, nullable=False)
    currency = Column(String, nullable=False, default="KZT")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class ExpenseComment(Base):
    __tablename__ = "expense_comments"

    id = Column(Integer, primary_key=True, index=True)
    expense_id = Column(Integer, ForeignKey("expenses.id"), index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    text = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Activity(Base):
    __tablename__ = "activities"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("groups.id"))
    action_type = Column(String, nullable=False)
    actor_name = Column(String, nullable=False)
    description = Column(String, nullable=False)
    details = Column("metadata", JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
