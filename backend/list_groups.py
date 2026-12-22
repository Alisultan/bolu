"""Print every group with its invite code.

Groups created before sign-in existed have no account members. To get back into
one: sign up in the app, choose "Join group", enter the code printed here, and
pick your name from the list to take over your old expenses.

    python -m backend.list_groups
"""

from backend.database import SessionLocal
from backend.models import Group, GroupMember, User


def main():
    db = SessionLocal()

    try:
        for group in db.query(Group).order_by(Group.id).all():
            names = [
                user.name
                for user in db.query(User)
                .join(GroupMember, User.id == GroupMember.user_id)
                .filter(GroupMember.group_id == group.id)
                .all()
            ]
            print(f"{group.invite_code}  {group.name}  ({', '.join(names) or 'no members'})")
    finally:
        db.close()


if __name__ == "__main__":
    main()
