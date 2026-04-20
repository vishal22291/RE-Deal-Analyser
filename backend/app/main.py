import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import deals, export

app = FastAPI(title="RE Deal Analyser", version="1.0.0")

_origins_env = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")
allowed_origins = [o.strip() for o in _origins_env.split(",")]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(deals.router, prefix="/api/deals", tags=["deals"])
app.include_router(export.router, prefix="/api/export", tags=["export"])


@app.get("/health")
def health():
    return {"status": "ok"}
