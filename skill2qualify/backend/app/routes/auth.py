from fastapi import APIRouter, Depends, HTTPException, status
from app.database.db import db_session
from app.schemas.models import LoginRequest, ProfileUpdateRequest, RegisterRequest
from app.services.auth_service import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/api", tags=["auth"])


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register_candidate(payload: RegisterRequest):
    email_norm = payload.email.strip().lower()
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email_norm,)).fetchone()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email address already exists. Please log in.",
            )

        pw_hash = hash_password(payload.password)
        cur = conn.execute(
            """
            INSERT INTO users (full_name, email, mobile, password_hash, role, state, district)
            VALUES (?, ?, ?, ?, 'candidate', ?, ?)
            """,
            (
                payload.full_name.strip(),
                email_norm,
                payload.mobile.strip(),
                pw_hash,
                payload.state.strip(),
                payload.district.strip(),
            ),
        )
        user_id = cur.lastrowid

        conn.execute(
            """
            INSERT INTO candidate_profiles (user_id, education_level, preferred_sector)
            VALUES (?, ?, ?)
            """,
            (user_id, payload.education_level.strip(), payload.preferred_sector.strip()),
        )

        user_row = dict(
            conn.execute(
                "SELECT id, full_name, email, mobile, role, state, district, created_at FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
        )

    token = create_access_token(user_id, email_norm, "candidate")
    return {
        "message": "Registration successful.",
        "access_token": token,
        "token_type": "bearer",
        "user": user_row,
    }


@router.post("/auth/login")
def login_candidate(payload: LoginRequest):
    email_norm = payload.email.strip().lower()
    with db_session() as conn:
        row = conn.execute(
            "SELECT id, full_name, email, mobile, password_hash, role, state, district, created_at FROM users WHERE email = ?",
            (email_norm,),
        ).fetchone()

    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email address or password.",
        )

    user = {k: row[k] for k in row.keys() if k != "password_hash"}
    token = create_access_token(user["id"], user["email"], user["role"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user,
    }


@router.get("/auth/me")
def get_me(current_user=Depends(get_current_user)):
    with db_session() as conn:
        cp = conn.execute(
            "SELECT education_level, preferred_sector, languages, bio, updated_at FROM candidate_profiles WHERE user_id = ?",
            (current_user["id"],),
        ).fetchone()
    return {
        "user": current_user,
        "profile": dict(cp) if cp else {
            "education_level": "",
            "preferred_sector": "",
            "languages": "",
            "bio": "",
            "updated_at": None,
        },
    }


@router.put("/profile")
def update_profile(payload: ProfileUpdateRequest, current_user=Depends(get_current_user)):
    user_id = current_user["id"]
    with db_session() as conn:
        conn.execute(
            """
            UPDATE users
            SET full_name = ?, mobile = ?, state = ?, district = ?, updated_at = datetime('now')
            WHERE id = ?
            """,
            (
                payload.full_name.strip(),
                payload.mobile.strip(),
                payload.state.strip(),
                payload.district.strip(),
                user_id,
            ),
        )
        conn.execute(
            """
            INSERT INTO candidate_profiles (user_id, education_level, preferred_sector, languages, bio, updated_at)
            VALUES (?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(user_id) DO UPDATE SET
                education_level = excluded.education_level,
                preferred_sector = excluded.preferred_sector,
                languages = excluded.languages,
                bio = excluded.bio,
                updated_at = datetime('now')
            """,
            (
                user_id,
                payload.education_level.strip(),
                payload.preferred_sector.strip(),
                payload.languages.strip(),
                payload.bio.strip(),
            ),
        )
        updated_user = dict(
            conn.execute(
                "SELECT id, full_name, email, mobile, role, state, district, created_at FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
        )
        updated_profile = dict(
            conn.execute(
                "SELECT education_level, preferred_sector, languages, bio, updated_at FROM candidate_profiles WHERE user_id = ?",
                (user_id,),
            ).fetchone()
        )
    return {"message": "Profile updated.", "user": updated_user, "profile": updated_profile}
