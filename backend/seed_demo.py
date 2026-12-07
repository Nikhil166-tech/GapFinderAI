import hashlib
from sqlalchemy.orm import Session

from database import SessionLocal, User, init_db


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def seed_demo_user(db: Session) -> User:
    demo_email = "student@demo.com"
    user = db.query(User).filter(User.email == demo_email).first()
    if not user:
        user = User(
            email=demo_email,
            name="Demo Student",
            password_hash=hash_password("demo123"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


if __name__ == "__main__":
    init_db()
    db = SessionLocal()
    try:
        u = seed_demo_user(db)
        print(f"Seeded demo user: {u.email} (id={u.id})")
    finally:
        db.close()
