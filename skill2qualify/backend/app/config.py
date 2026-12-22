import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BASE_DIR.parent

DB_PATH = Path(os.getenv("S2Q_DB_PATH", str(BASE_DIR / "skill2qualify.db")))
UPLOAD_DIR = Path(os.getenv("S2Q_UPLOAD_DIR", str(ROOT_DIR / "uploads")))
QUALIFICATION_SEED_PATH = Path(
    os.getenv(
        "S2Q_QUALIFICATION_SEED",
        str(ROOT_DIR / "qualification_data" / "sample_qualifications.json"),
    )
)

SECRET_KEY = os.getenv("S2Q_SECRET_KEY", "dev-only-change-in-production-s2q-secret-key")
TOKEN_EXPIRE_HOURS = int(os.getenv("S2Q_TOKEN_EXPIRE_HOURS", "24"))

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5vl:7b")
OLLAMA_TIMEOUT_SECONDS = float(os.getenv("OLLAMA_TIMEOUT_SECONDS", "90"))

ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "S2Q_ALLOWED_ORIGINS",
        "http://localhost:5175,http://127.0.0.1:5175,http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
    ).split(",")
    if o.strip()
]

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_UPLOAD_MIMES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
}
ALLOWED_UPLOAD_EXTS = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}

STANDARD_SKILL_CATEGORIES = [
    ("Technical Skills", "Trade-specific technical methods, tools, equipment, and diagnostic abilities."),
    ("Practical Skills", "Hands-on execution of physical tasks, assembly, installation, and repair."),
    ("Occupational Skills", "Job-role workflows, safety compliance, quality checks, and work standards."),
    ("Operational Skills", "Day-to-day site operations, maintenance routines, and resource handling."),
    ("Communication and Coordination Skills", "Working with supervisors, customers, apprentices, and site teams."),
    ("Related Knowledge", "Foundational trade concepts, materials, safety rules, and measurements."),
]
