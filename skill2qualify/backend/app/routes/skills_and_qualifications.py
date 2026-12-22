import json
from fastapi import APIRouter, Depends, HTTPException
from app.ai.ollama_service import (
    OllamaServiceError,
    check_ollama_status,
    identify_skills_from_experiences,
)
from app.database.db import db_session
from app.schemas.models import SkillFeedbackRequest
from app.services.auth_service import get_current_user
from app.services.matching_service import compute_qualification_matches

router = APIRouter(prefix="/api", tags=["skills_and_qualifications"])


@router.get("/ai/status")
def ai_status():
    return check_ollama_status()


@router.post("/ai/identify-skills")
def run_skill_identification(current_user=Depends(get_current_user)):
    user_id = current_user["id"]
    with db_session() as conn:
        experiences = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM experiences WHERE user_id = ? ORDER BY id ASC", (user_id,)
            ).fetchall()
        ]

    try:
        extracted_skills, model_name = identify_skills_from_experiences(experiences)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))

    with db_session() as conn:
        cat_rows = conn.execute("SELECT id, name FROM skill_categories").fetchall()
        cat_map = {r["name"]: r["id"] for r in cat_rows}
        default_cat_id = cat_map.get("Practical Skills") or next(iter(cat_map.values()))

        # Replace previous AI-identified skills for this candidate with fresh results
        conn.execute("DELETE FROM identified_skills WHERE user_id = ?", (user_id,))
        for sk in extracted_skills:
            cat_id = cat_map.get(sk["category"], default_cat_id)
            conn.execute(
                """
                INSERT INTO identified_skills (
                    user_id, experience_id, category_id, skill_name, description,
                    related_activity, reason, model_name, is_stale
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
                """,
                (
                    user_id,
                    sk["experience_id"],
                    cat_id,
                    sk["skill_name"],
                    sk["description"],
                    sk["related_activity"],
                    sk["reason"],
                    model_name,
                ),
            )
        conn.execute("UPDATE experiences SET ai_stale = 0 WHERE user_id = ?", (user_id,))
        matches = compute_qualification_matches(conn, user_id)

        saved_skills = [
            dict(r)
            for r in conn.execute(
                """
                SELECT s.*, c.name AS category_name, x.title AS experience_title
                FROM identified_skills s
                JOIN skill_categories c ON c.id = s.category_id
                LEFT JOIN experiences x ON x.id = s.experience_id
                WHERE s.user_id = ?
                ORDER BY c.id ASC, s.id ASC
                """,
                (user_id,),
            ).fetchall()
        ]

    return {
        "message": f"Identified {len(saved_skills)} potential skills and updated preliminary qualification options.",
        "model_used": model_name,
        "skills": saved_skills,
        "qualification_matches": matches,
    }


@router.get("/skills")
def list_skills(current_user=Depends(get_current_user)):
    with db_session() as conn:
        categories = [
            dict(r)
            for r in conn.execute("SELECT id, name, description FROM skill_categories ORDER BY id ASC").fetchall()
        ]
        skills = [
            dict(r)
            for r in conn.execute(
                """
                SELECT s.*, c.name AS category_name, x.title AS experience_title
                FROM identified_skills s
                JOIN skill_categories c ON c.id = s.category_id
                LEFT JOIN experiences x ON x.id = s.experience_id
                WHERE s.user_id = ?
                ORDER BY c.id ASC, s.id ASC
                """,
                (current_user["id"],),
            ).fetchall()
        ]
    return {"categories": categories, "skills": skills}


@router.patch("/skills/{skill_id}/feedback")
def update_skill_feedback(
    skill_id: int,
    payload: SkillFeedbackRequest,
    current_user=Depends(get_current_user),
):
    with db_session() as conn:
        row = conn.execute(
            "SELECT id FROM identified_skills WHERE id = ? AND user_id = ?",
            (skill_id, current_user["id"]),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Skill entry not found.")
        conn.execute(
            """
            UPDATE identified_skills
            SET candidate_feedback = ?, feedback_note = ?
            WHERE id = ? AND user_id = ?
            """,
            (payload.candidate_feedback, payload.feedback_note.strip(), skill_id, current_user["id"]),
        )
        updated = dict(
            conn.execute(
                """
                SELECT s.*, c.name AS category_name
                FROM identified_skills s
                JOIN skill_categories c ON c.id = s.category_id
                WHERE s.id = ?
                """,
                (skill_id,),
            ).fetchone()
        )
    return {"message": "Feedback saved.", "skill": updated}


@router.get("/qualifications")
def list_qualifications(current_user=Depends(get_current_user)):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT m.match_score, m.matched_skills_json, m.related_competencies_json,
                   m.missing_requirements_json, m.explanation, m.is_stale, m.computed_at,
                   q.id AS qualification_id, q.title, q.qualification_code, q.occupation,
                   q.nsqf_level, q.description, q.source_reference, q.verification_status, q.is_sample
            FROM qualifications q
            LEFT JOIN qualification_matches m
              ON m.qualification_id = q.id AND m.user_id = ?
            ORDER BY COALESCE(m.match_score, -1) DESC, q.id ASC
            """,
            (current_user["id"],),
        ).fetchall()

    items = []
    for r in rows:
        items.append(
            {
                "qualification_id": r["qualification_id"],
                "title": r["title"],
                "qualification_code": r["qualification_code"],
                "occupation": r["occupation"],
                "nsqf_level": r["nsqf_level"],
                "description": r["description"],
                "source_reference": r["source_reference"],
                "verification_status": r["verification_status"],
                "is_sample": bool(r["is_sample"]),
                "match_score": r["match_score"],
                "matched_skills": json.loads(r["matched_skills_json"] or "[]"),
                "related_competencies": json.loads(r["related_competencies_json"] or "[]"),
                "missing_requirements": json.loads(r["missing_requirements_json"] or "[]"),
                "explanation": r["explanation"] or "",
                "is_stale": bool(r["is_stale"]) if r["is_stale"] is not None else False,
                "computed_at": r["computed_at"],
            }
        )
    return {"qualifications": items}


@router.post("/qualifications/match")
def run_qualification_matching(current_user=Depends(get_current_user)):
    with db_session() as conn:
        matches = compute_qualification_matches(conn, current_user["id"])
    return {
        "message": "Preliminary qualification options updated.",
        "qualifications": matches,
    }


@router.get("/dashboard")
def get_dashboard(current_user=Depends(get_current_user)):
    user_id = current_user["id"]
    with db_session() as conn:
        cp = conn.execute(
            "SELECT education_level, preferred_sector, languages, bio, updated_at FROM candidate_profiles WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        experiences = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM experiences WHERE user_id = ? ORDER BY updated_at DESC, id DESC",
                (user_id,),
            ).fetchall()
        ]
        evidence = [
            dict(r)
            for r in conn.execute(
                """
                SELECT e.*, x.title AS experience_title
                FROM evidence_files e
                LEFT JOIN experiences x ON x.id = e.experience_id
                WHERE e.user_id = ?
                ORDER BY e.uploaded_at DESC, e.id DESC
                """,
                (user_id,),
            ).fetchall()
        ]
        skills = [
            dict(r)
            for r in conn.execute(
                """
                SELECT s.*, c.name AS category_name, x.title AS experience_title
                FROM identified_skills s
                JOIN skill_categories c ON c.id = s.category_id
                LEFT JOIN experiences x ON x.id = s.experience_id
                WHERE s.user_id = ?
                ORDER BY c.id ASC, s.id ASC
                """,
                (user_id,),
            ).fetchall()
        ]
        match_rows = conn.execute(
            """
            SELECT m.match_score, m.matched_skills_json, m.related_competencies_json,
                   m.missing_requirements_json, m.explanation, m.is_stale, m.computed_at,
                   q.id AS qualification_id, q.title, q.qualification_code, q.occupation,
                   q.nsqf_level, q.verification_status, q.is_sample
            FROM qualification_matches m
            JOIN qualifications q ON q.id = m.qualification_id
            WHERE m.user_id = ?
            ORDER BY m.match_score DESC
            """,
            (user_id,),
        ).fetchall()

    matches = [
        {
            "qualification_id": r["qualification_id"],
            "title": r["title"],
            "qualification_code": r["qualification_code"],
            "occupation": r["occupation"],
            "nsqf_level": r["nsqf_level"],
            "verification_status": r["verification_status"],
            "is_sample": bool(r["is_sample"]),
            "match_score": r["match_score"],
            "matched_skills": json.loads(r["matched_skills_json"] or "[]"),
            "related_competencies": json.loads(r["related_competencies_json"] or "[]"),
            "missing_requirements": json.loads(r["missing_requirements_json"] or "[]"),
            "explanation": r["explanation"],
            "is_stale": bool(r["is_stale"]),
            "computed_at": r["computed_at"],
        }
        for r in match_rows
    ]

    category_counts = {}
    for s in skills:
        cname = s["category_name"]
        category_counts[cname] = category_counts.get(cname, 0) + 1

    has_stale = any(bool(s["is_stale"]) for s in skills) or any(bool(e["ai_stale"]) for e in experiences)

    total_months = sum(int(e.get("duration_months") or 0) for e in experiences)
    progress = {
        "profile_completed": bool(current_user.get("full_name") and current_user.get("state")),
        "experience_added": len(experiences) > 0,
        "evidence_uploaded": len(evidence) > 0,
        "skills_identified": len(skills) > 0,
        "qualifications_mapped": len(matches) > 0,
    }
    completed_steps = sum(1 for v in progress.values() if v)

    recent_updates = []
    if experiences:
        recent_updates.append(
            {
                "label": f"Experience recorded: {experiences[0]['title']}",
                "timestamp": experiences[0]["updated_at"],
            }
        )
    if evidence:
        recent_updates.append(
            {
                "label": f"Document uploaded: {evidence[0]['original_filename']} (Submitted)",
                "timestamp": evidence[0]["uploaded_at"],
            }
        )
    if skills:
        recent_updates.append(
            {
                "label": f"{len(skills)} potential skills identified from your experience",
                "timestamp": skills[0]["created_at"],
            }
        )

    return {
        "user": current_user,
        "profile": dict(cp) if cp else {"education_level": "", "preferred_sector": "", "languages": "", "bio": ""},
        "summary": {
            "experience_count": len(experiences),
            "total_months": total_months,
            "evidence_count": len(evidence),
            "skills_count": len(skills),
            "matches_count": len([m for m in matches if m["match_score"] > 0]),
            "has_stale_results": has_stale,
        },
        "progress": {
            **progress,
            "completed_steps": completed_steps,
            "total_steps": len(progress),
        },
        "category_counts": category_counts,
        "experiences": experiences,
        "evidence": evidence,
        "skills": skills,
        "qualification_matches": matches,
        "recent_updates": recent_updates,
    }
