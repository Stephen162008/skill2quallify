from __future__ import annotations

import os
from pathlib import Path
from typing import Dict

REPO_ROOT = Path(__file__).resolve().parents[3]


def _load_dotenv_file(path: Path) -> Dict[str, str]:
    loaded: Dict[str, str] = {}
    if not path.exists():
        return loaded
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val
            loaded[key] = val
    return loaded


_load_dotenv_file(REPO_ROOT / ".env.local")
_load_dotenv_file(REPO_ROOT / ".env")

# Protect C: drive when D: drive is available for Hugging Face ONNX weights
if "HF_HOME" not in os.environ:
    d_drive = Path("D:/")
    if d_drive.exists():
        os.environ["HF_HOME"] = str(d_drive / "Skill2Qualify_Cache" / "hf")
    else:
        os.environ["HF_HOME"] = str(REPO_ROOT / ".cache" / "hf")


class Settings:
    APP_NAME: str = "Skill2Qualify API"
    APP_VERSION: str = "2.0.0"
    ENGINE_VERSION: str = "1.0.0"

    SUPABASE_URL: str = (
        os.getenv("SUPABASE_URL") or os.getenv("VITE_SUPABASE_URL") or ""
    ).rstrip("/")
    SUPABASE_PUBLISHABLE_KEY: str = (
        os.getenv("SUPABASE_PUBLISHABLE_KEY")
        or os.getenv("VITE_SUPABASE_PUBLISHABLE_KEY")
        or ""
    )

    OLLAMA_BASE_URL: str = os.getenv(
        "OLLAMA_BASE_URL", "http://127.0.0.1:11434"
    ).rstrip("/")
    OLLAMA_MODEL: str = os.getenv("OLLAMA_MODEL", "gemma4:26b")
    OLLAMA_TIMEOUT_SECONDS: int = int(os.getenv("OLLAMA_TIMEOUT_SECONDS", "120"))

    MINILM_MODEL: str = os.getenv(
        "MINILM_MODEL", "sentence-transformers/all-MiniLM-L6-v2"
    )
    HF_HOME: str = os.environ["HF_HOME"]

    ALLOWED_ORIGINS: list[str] = [
        o.strip()
        for o in os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:5174,http://127.0.0.1:5174,http://localhost:4173,http://127.0.0.1:4173",
        ).split(",")
        if o.strip()
    ]


settings = Settings()
