import os
import uuid
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from app.config import ALLOWED_UPLOAD_EXTS, ALLOWED_UPLOAD_MIMES, MAX_UPLOAD_BYTES, UPLOAD_DIR
from app.database.db import db_session
from app.schemas.models import ExperienceCreateRequest
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/api", tags=["experiences_and_evidence"])


def _mark_user_ai_stale(conn, user_id: int) -> None:
    conn.execute("UPDATE identified_skills SET is_stale = 1 WHERE user_id = ?", (user_id,))
    conn.execute("UPDATE qualification_matches SET is_stale = 1 WHERE user_id = ?", (user_id,))


@router.get("/experiences")
def list_experiences(current_user=Depends(get_current_user)):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM experiences WHERE user_id = ? ORDER BY updated_at DESC, id DESC",
            (current_user["id"],),
        ).fetchall()
    return {"experiences": [dict(r) for r in rows]}


@router.post("/experiences", status_code=status.HTTP_201_CREATED)
def create_experience(payload: ExperienceCreateRequest, current_user=Depends(get_current_user)):
    user_id = current_user["id"]
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO experiences (
                user_id, experience_type, title, organisation, occupation,
                duration_months, start_date, end_date, activities,
                tools_used, skills_applied, responsibilities, ai_stale
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            (
                user_id,
                payload.experience_type,
                payload.title.strip(),
                payload.organisation.strip(),
                payload.occupation.strip(),
                payload.duration_months,
                payload.start_date.strip(),
                payload.end_date.strip(),
                payload.activities.strip(),
                payload.tools_used.strip(),
                payload.skills_applied.strip(),
                payload.responsibilities.strip(),
            ),
        )
        exp_id = cur.lastrowid
        _mark_user_ai_stale(conn, user_id)
        row = dict(conn.execute("SELECT * FROM experiences WHERE id = ?", (exp_id,)).fetchone())
    return {"message": "Experience saved.", "experience": row}


@router.put("/experiences/{experience_id}")
def update_experience(
    experience_id: int,
    payload: ExperienceCreateRequest,
    current_user=Depends(get_current_user),
):
    user_id = current_user["id"]
    with db_session() as conn:
        existing = conn.execute(
            "SELECT id FROM experiences WHERE id = ? AND user_id = ?", (experience_id, user_id)
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Experience record not found.")

        conn.execute(
            """
            UPDATE experiences
            SET experience_type = ?, title = ?, organisation = ?, occupation = ?,
                duration_months = ?, start_date = ?, end_date = ?, activities = ?,
                tools_used = ?, skills_applied = ?, responsibilities = ?,
                ai_stale = 1, updated_at = datetime('now')
            WHERE id = ? AND user_id = ?
            """,
            (
                payload.experience_type,
                payload.title.strip(),
                payload.organisation.strip(),
                payload.occupation.strip(),
                payload.duration_months,
                payload.start_date.strip(),
                payload.end_date.strip(),
                payload.activities.strip(),
                payload.tools_used.strip(),
                payload.skills_applied.strip(),
                payload.responsibilities.strip(),
                experience_id,
                user_id,
            ),
        )
        _mark_user_ai_stale(conn, user_id)
        row = dict(conn.execute("SELECT * FROM experiences WHERE id = ?", (experience_id,)).fetchone())
    return {
        "message": "Experience updated. Re-run skill identification to refresh your results.",
        "experience": row,
    }


@router.delete("/experiences/{experience_id}")
def delete_experience(experience_id: int, current_user=Depends(get_current_user)):
    user_id = current_user["id"]
    with db_session() as conn:
        existing = conn.execute(
            "SELECT id FROM experiences WHERE id = ? AND user_id = ?", (experience_id, user_id)
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Experience record not found.")
        conn.execute("DELETE FROM experiences WHERE id = ? AND user_id = ?", (experience_id, user_id))
        _mark_user_ai_stale(conn, user_id)
    return {"message": "Experience deleted."}


@router.get("/evidence")
def list_evidence(current_user=Depends(get_current_user)):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT e.*, x.title AS experience_title
            FROM evidence_files e
            LEFT JOIN experiences x ON x.id = e.experience_id
            WHERE e.user_id = ?
            ORDER BY e.uploaded_at DESC, e.id DESC
            """,
            (current_user["id"],),
        ).fetchall()
    return {"evidence": [dict(r) for r in rows]}


@router.post("/evidence", status_code=status.HTTP_201_CREATED)
async def upload_evidence(
    file: UploadFile = File(...),
    experience_id: Optional[int] = Form(default=None),
    evidence_type: str = Form(default="supporting_document"),
    description: str = Form(default=""),
    current_user=Depends(get_current_user),
):
    user_id = current_user["id"]
    original_name = Path(file.filename or "document").name
    ext = Path(original_name).suffix.lower()

    if ext not in ALLOWED_UPLOAD_EXTS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Please upload PDF, JPG, PNG, or WEBP files.",
        )

    content_type = (file.content_type or "").lower()
    if content_type and content_type not in ALLOWED_UPLOAD_MIMES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format. Allowed formats: PDF, JPG, PNG, WEBP.",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File size exceeds the 5 MB maximum limit.")

    with db_session() as conn:
        if experience_id is not None:
            exp_row = conn.execute(
                "SELECT id FROM experiences WHERE id = ? AND user_id = ?", (experience_id, user_id)
            ).fetchone()
            if not exp_row:
                raise HTTPException(status_code=404, detail="Selected experience record not found.")

        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        stored_name = f"u{user_id}_{uuid.uuid4().hex}{ext}"
        dest_path = UPLOAD_DIR / stored_name
        dest_path.write_bytes(content)

        cur = conn.execute(
            """
            INSERT INTO evidence_files (
                user_id, experience_id, original_filename, stored_filename,
                mime_type, file_size, evidence_type, description, verification_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'submitted')
            """,
            (
                user_id,
                experience_id,
                original_name[:200],
                stored_name,
                content_type or "application/octet-stream",
                len(content),
                evidence_type.strip()[:60] or "supporting_document",
                description.strip()[:400],
            ),
        )
        ev_id = cur.lastrowid
        row = dict(conn.execute("SELECT * FROM evidence_files WHERE id = ?", (ev_id,)).fetchone())

    return {
        "message": "Document uploaded (status: Submitted — not yet verified).",
        "evidence": row,
    }


@router.get("/evidence/{evidence_id}/download")
def download_evidence(evidence_id: int, current_user=Depends(get_current_user)):
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM evidence_files WHERE id = ? AND user_id = ?",
            (evidence_id, current_user["id"]),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    file_path = UPLOAD_DIR / row["stored_filename"]
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Stored file is missing on disk.")
    return FileResponse(
        path=str(file_path),
        media_type=row["mime_type"],
        filename=row["original_filename"],
    )


@router.delete("/evidence/{evidence_id}")
def delete_evidence(evidence_id: int, current_user=Depends(get_current_user)):
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM evidence_files WHERE id = ? AND user_id = ?",
            (evidence_id, current_user["id"]),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Document not found.")
        conn.execute(
            "DELETE FROM evidence_files WHERE id = ? AND user_id = ?",
            (evidence_id, current_user["id"]),
        )
    file_path = UPLOAD_DIR / row["stored_filename"]
    if file_path.exists():
        try:
            os.remove(file_path)
        except OSError:
            pass
    return {"message": "Document removed."}
