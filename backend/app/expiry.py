import asyncio
from datetime import datetime, timezone

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import Reservation


def expire_reservations(db: Session) -> None:
    db.execute(
        update(Reservation)
        .where(
            Reservation.status == "active",
            Reservation.end_time <= datetime.now(timezone.utc),
        )
        .values(status="expired")
    )
    db.commit()


def _run_once() -> None:
    with SessionLocal() as db:
        expire_reservations(db)


async def expiry_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(_run_once)
        except Exception:
            pass
        await asyncio.sleep(30)