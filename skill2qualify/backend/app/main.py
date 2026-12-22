from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import ALLOWED_ORIGINS
from app.database.db import init_db
from app.routes.auth import router as auth_router
from app.routes.experiences import router as experiences_router
from app.routes.skills_and_qualifications import router as skills_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Skill2Qualify Backend API",
    description="Review 2 Candidate-Facing Application Backend (FastAPI + SQLite + Local Ollama)",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(experiences_router)
app.include_router(skills_router)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "skill2qualify-backend"}
