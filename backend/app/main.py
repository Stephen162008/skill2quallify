from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.routes import router
from backend.app.core.config import settings

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "Skill2Qualify FastAPI backend integrating Supabase PostgreSQL/Auth/Storage (RLS-enforced), "
        "local Ollama Gemma4:26B skill extraction, Hugging Face MiniLM semantic embeddings, "
        "Python Matching Engine + gap analysis, offline sync, and institutional PDF reports."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(router)
