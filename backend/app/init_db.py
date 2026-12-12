from sqlalchemy import func, select, text

from app import models
from app.database import Base, SessionLocal, engine

ROWS = "ABCD"
SLOTS_PER_ROW = 6


def init_db():
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS btree_gist"))

    Base.metadata.create_all(engine)

    with SessionLocal() as db:
        count = db.scalar(select(func.count()).select_from(models.ParkingSlot))
        if count == 0:
            db.add_all(
                models.ParkingSlot(slot_number=f"{row}{number}")
                for row in ROWS
                for number in range(1, SLOTS_PER_ROW + 1)
            )
            db.commit()