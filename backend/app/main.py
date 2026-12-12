import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.expiry import expiry_loop
from app.init_db import init_db
from app.routers import auth, reservations, slots


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    task = asyncio.create_task(expiry_loop())
    yield
    task.cancel()


app = FastAPI(title="Smart Parking", lifespan=lifespan)

app.include_router(auth.router)
app.include_router(slots.router)
app.include_router(reservations.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}