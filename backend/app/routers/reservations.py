from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.expiry import expire_reservations
from app.models import ParkingSlot, Reservation, User
from app.schemas import ReservationCreate, ReservationOut

router = APIRouter(prefix="/api/reservations", tags=["reservations"])

START_TOLERANCE = timedelta(minutes=2)
MAX_ADVANCE = timedelta(days=1)


@router.post("", response_model=ReservationOut, status_code=status.HTTP_201_CREATED)
def create_reservation(
    data: ReservationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    if data.start_time < now - START_TOLERANCE:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Start time is in the past")
    if data.start_time > now + MAX_ADVANCE:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "Reservations can be made up to 24 hours ahead"
        )
    if db.get(ParkingSlot, data.slot_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Slot not found")

    expire_reservations(db)

    reservation = Reservation(
        user_id=user.id,
        slot_id=data.slot_id,
        start_time=data.start_time,
        end_time=data.start_time + timedelta(minutes=data.minutes),
    )
    db.add(reservation)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        constraint = getattr(error.orig.diag, "constraint_name", None)
        if constraint == "one_active_reservation_per_user":
            raise HTTPException(status.HTTP_409_CONFLICT, "You already have an active reservation")
        raise HTTPException(status.HTTP_409_CONFLICT, "Slot is already booked for that time")
    db.refresh(reservation)
    return reservation


@router.get("/current", response_model=ReservationOut | None)
def current_reservation(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    expire_reservations(db)
    return db.scalar(
        select(Reservation).where(
            Reservation.user_id == user.id, Reservation.status == "active"
        )
    )


@router.get("/history", response_model=list[ReservationOut])
def reservation_history(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    expire_reservations(db)
    return db.scalars(
        select(Reservation)
        .where(Reservation.user_id == user.id, Reservation.status != "active")
        .order_by(Reservation.start_time.desc())
    ).all()


@router.post("/{reservation_id}/release", response_model=ReservationOut)
def release_reservation(
    reservation_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    expire_reservations(db)
    reservation = db.scalar(
        select(Reservation).where(
            Reservation.id == reservation_id, Reservation.user_id == user.id
        )
    )
    if reservation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reservation not found")
    if reservation.status != "active":
        raise HTTPException(status.HTTP_409_CONFLICT, "Reservation is not active")

    reservation.status = "released"
    db.commit()
    db.refresh(reservation)
    return reservation