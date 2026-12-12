from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.expiry import expire_reservations
from app.models import ParkingSlot, Reservation
from app.schemas import SlotOut, SlotSummary

router = APIRouter(
    prefix="/api/slots", tags=["slots"], dependencies=[Depends(get_current_user)]
)


@router.get("", response_model=SlotSummary)
def list_slots(
    start: datetime | None = None,
    end: datetime | None = None,
    db: Session = Depends(get_db),
):
    start = start or datetime.now(timezone.utc)
    end = end or start + timedelta(minutes=1)
    if end <= start:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "End must be after start")

    expire_reservations(db)

    booked = set(
        db.scalars(
            select(Reservation.slot_id).where(
                Reservation.status == "active",
                Reservation.start_time < end,
                Reservation.end_time > start,
            )
        )
    )
    slots = db.scalars(select(ParkingSlot).order_by(ParkingSlot.slot_number)).all()

    return SlotSummary(
        total=len(slots),
        available=len(slots) - len(booked),
        occupied=len(booked),
        slots=[
            SlotOut(id=s.id, slot_number=s.slot_number, occupied=s.id in booked)
            for s in slots
        ],
    )