from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=8, max_length=128)


class UserLogin(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: int
    username: str

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class SlotOut(BaseModel):
    id: int
    slot_number: str
    occupied: bool


class SlotSummary(BaseModel):
    total: int
    available: int
    occupied: int
    slots: list[SlotOut]


class SlotBrief(BaseModel):
    id: int
    slot_number: str

    model_config = ConfigDict(from_attributes=True)


class ReservationCreate(BaseModel):
    slot_id: int
    start_time: datetime
    minutes: int = Field(ge=30, le=480, multiple_of=30)

    @field_validator("start_time")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("start_time must include a timezone")
        return value


class ReservationOut(BaseModel):
    id: int
    slot: SlotBrief
    start_time: datetime
    end_time: datetime
    status: str

    model_config = ConfigDict(from_attributes=True)