from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from backend.app.ai.calibration import evaluate_calibration_case
from backend.app.ai.embeddings.minilm import embedder, ensure_competency_embeddings
from backend.app.ai.matching_engine.matcher import run_and_persist_semantic_matching
from backend.app.ai.ollama.extractor import (
    OllamaServiceError,
    check_ollama_status,
    enhance_activity_text,
    extract_potential_skills,
    generate_assessor_feedback,
)
from backend.app.core.config import settings
from backend.app.reports.generators import SUPPORTED_REPORT_TYPES, generate_report_pdf
from backend.app.schemas.ai import (
    AssessorFeedbackRequest,
    EnhanceActivityRequest,
    IdentifySkillsRequest,
    MatchQualificationsRequest,
    OfflineExperienceSyncRequest,
    QualificationImportRequest,
)
from backend.app.security.auth import (
    AuthenticatedUser,
    ai_rate_limiter,
    get_current_user,
    require_admin,
    require_assessor,
    require_candidate,
)
from backend.app.storage.supabase_client import SupabaseError

router = APIRouter()


@router.get("/api/health")
@router.get("/api/local-ai/health")
def health_check() -> Dict[str, Any]:
    ollama = check_ollama_status()
    return {
        "ok": ollama["reachable"] and ollama["model_available"],
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "configuredModel": settings.OLLAMA_MODEL,
        "ollamaReachable": ollama["reachable"],
        "modelAvailable": ollama["model_available"],
        "configured_model": settings.OLLAMA_MODEL,
        "ollama_reachable": ollama["reachable"],
        "model_available": ollama["model_available"],
        "timeout_seconds": settings.OLLAMA_TIMEOUT_SECONDS,
        "ollama": ollama,
        "minilm": embedder.status(),
        "supabaseConfigured": bool(settings.SUPABASE_URL and settings.SUPABASE_PUBLISHABLE_KEY),
    }


@router.post("/api/v1/ai/identify-skills")
@router.post("/api/local-ai/identify-skills")
def api_identify_skills(
    body: IdentifySkillsRequest = IdentifySkillsRequest(),
    user: AuthenticatedUser = Depends(require_candidate),
) -> Dict[str, Any]:
    ai_rate_limiter.check(f"identify:{user.id}")
    sb = user.sb

    try:
        exps = sb.select("experiences", filters={"user_id": f"eq.{user.id}"}, order="created_at.desc")
        cp_rows = sb.select("candidate_profiles", filters={"user_id": f"eq.{user.id}"}, limit=1)
        cp = cp_rows[0] if cp_rows else {}

        # Merge legacy candidate_profiles.work_history if experiences table is empty
        exp_list: List[Dict[str, Any]] = list(exps)
        if not exp_list and isinstance(cp.get("work_history"), list):
            exp_list = cp["work_history"]

        skills, duration_ms = extract_potential_skills(
            experience_entries=exp_list,
            trade=cp.get("trade") or "",
            claimed_skills=cp.get("claimed_skills") or [],
            previous_training=cp.get("previous_training") or "",
        )

        # Record analysis run
        run_rows = sb.insert(
            "ai_analysis_history",
            {
                "user_id": user.id,
                "experience_id": body.experience_id,
                "pipeline_stage": "skill_extraction",
                "model_provider": "ollama",
                "model_name": settings.OLLAMA_MODEL,
                "status": "completed",
                "skills_count": len(skills),
                "duration_ms": duration_ms,
            },
        )
        run_id = run_rows[0]["id"] if run_rows else None

        # Preserve existing candidate feedback by normalized skill_name before refreshing
        existing_skills = sb.select(
            "candidate_identified_skills", filters={"user_id": f"eq.{user.id}"}
        )
        prev_feedback_by_key: Dict[str, Dict[str, str]] = {}
        for prev in existing_skills:
            k = " ".join(str(prev.get("skill_name") or "").lower().split())
            if k and (prev.get("candidate_feedback") or prev.get("candidate_feedback_comment")):
                prev_feedback_by_key[k] = {
                    "candidate_feedback": str(prev.get("candidate_feedback") or ""),
                    "candidate_feedback_comment": str(prev.get("candidate_feedback_comment") or ""),
                }

        # Replace previous extracted skills for this candidate (prevents duplicates on re-run)
        sb.delete("candidate_identified_skills", {"user_id": f"eq.{user.id}"})
        inserted_skills: List[Dict[str, Any]] = []
        if skills:
            rows_to_insert = []
            for s in skills:
                k = " ".join(s.skill_name.lower().split())
                saved_fb = prev_feedback_by_key.get(k, {})
                rows_to_insert.append(
                    {
                        "user_id": user.id,
                        "experience_id": body.experience_id,
                        "analysis_run_id": run_id,
                        "category": s.category,
                        "skill_name": s.skill_name,
                        "description": s.description,
                        "related_activity": s.related_activity,
                        "source_excerpt": s.source_excerpt or s.related_activity,
                        "reason": s.reason,
                        "tools_mentioned": s.tools_mentioned,
                        "model_name": settings.OLLAMA_MODEL,
                        "is_stale": False,
                        "candidate_feedback": saved_fb.get("candidate_feedback", ""),
                        "candidate_feedback_comment": saved_fb.get("candidate_feedback_comment", ""),
                        "assessor_review_status": "pending",
                    }
                )
            inserted_skills = sb.insert("candidate_identified_skills", rows_to_insert)

        match_result: Optional[Dict[str, Any]] = None
        if body.auto_match and inserted_skills:
            try:
                match_result = run_and_persist_semantic_matching(sb, user.id)
            except Exception as match_exc:
                match_result = {"error": str(match_exc)}

        return {
            "skills": inserted_skills,
            "model": settings.OLLAMA_MODEL,
            "duration_ms": duration_ms,
            "matching": match_result,
        }
    except OllamaServiceError as exc:
        try:
            sb.insert(
                "ai_analysis_history",
                {
                    "user_id": user.id,
                    "pipeline_stage": "skill_extraction",
                    "model_provider": "ollama",
                    "model_name": settings.OLLAMA_MODEL,
                    "status": "failed",
                    "error_message": exc.message[:400],
                },
            )
        except Exception:
            pass
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/api/v1/ai/match-qualifications")
def api_match_qualifications(
    body: MatchQualificationsRequest = MatchQualificationsRequest(),
    user: AuthenticatedUser = Depends(require_candidate),
) -> Dict[str, Any]:
    ai_rate_limiter.check(f"match:{user.id}")
    try:
        return run_and_persist_semantic_matching(
            user.sb, user.id, framework_ids=body.framework_ids
        )
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Semantic matching failed: {exc}")


@router.post("/api/v1/ai/enhance-activity")
def api_enhance_activity(
    body: EnhanceActivityRequest,
    user: AuthenticatedUser = Depends(require_candidate),
) -> Dict[str, Any]:
    ai_rate_limiter.check(f"enhance:{user.id}")
    try:
        enhanced, duration_ms = enhance_activity_text(
            text=body.text,
            job_role=body.job_role,
            occupation=body.occupation,
        )
        return {
            "enhanced_text": enhanced,
            "model": settings.OLLAMA_MODEL,
            "duration_ms": duration_ms,
        }
    except OllamaServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/api/v1/ai/assessor-feedback")
@router.post("/api/local-ai/feedback")
@router.post("/api/local-ai/assess")
def api_assessor_feedback(
    body: AssessorFeedbackRequest,
    user: AuthenticatedUser = Depends(require_assessor),
) -> Dict[str, Any]:
    ai_rate_limiter.check(f"feedback:{user.id}")
    sb = user.sb
    try:
        # Verify assessor owns this assessment (RLS + explicit check)
        assess_rows = sb.select(
            "assessments",
            filters={"id": f"eq.{body.assessmentId}", "assessor_id": f"eq.{user.id}"},
            limit=1,
        )
        if not assess_rows:
            raise HTTPException(
                status_code=403,
                detail="You are not assigned to this assessment.",
            )
        comp_rows = sb.select(
            "framework_competencies",
            filters={"id": f"eq.{body.competencyId}"},
            limit=1,
        )
        if not comp_rows:
            raise HTTPException(status_code=404, detail="Competency criterion not found.")

        feedback, duration_ms = generate_assessor_feedback(
            competency=comp_rows[0],
            question_responses=body.questionResponses,
            checklist_results=body.checklistResults,
            assessor_observations=body.assessorObservations,
            evidence_notes=body.evidenceNotes,
        )

        # Log non-sensitive audit entry
        try:
            sb.insert(
                "audit_logs",
                {
                    "actor_id": user.id,
                    "actor_role": "assessor",
                    "action": "ai_feedback_generated",
                    "entity_type": "assessment",
                    "entity_id": body.assessmentId,
                    "summary": f"Advisory feedback generated via {settings.OLLAMA_MODEL} ({duration_ms}ms)",
                    "details": {
                        "competency_id": body.competencyId,
                        "suggested_status": feedback.suggested_status,
                        "model": settings.OLLAMA_MODEL,
                    },
                },
            )
        except Exception:
            pass

        return {
            "feedback": {
                **feedback.model_dump(),
                "model": settings.OLLAMA_MODEL,
                "provider": "ollama-local",
                "generated_at": datetime.now(timezone.utc).isoformat(),
            },
            "duration_ms": duration_ms,
        }
    except OllamaServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/api/v1/ai/reindex-embeddings")
def api_reindex_embeddings(
    user: AuthenticatedUser = Depends(require_admin),
) -> Dict[str, Any]:
    sb = user.sb
    try:
        fws = sb.select("qualification_frameworks", filters={"is_active": "eq.true"})
        comps = sb.select("framework_competencies")
        fw_map = {f["id"]: f for f in fws}
        active_comps = [c for c in comps if c["framework_id"] in fw_map]
        vectors = ensure_competency_embeddings(sb, fw_map, active_comps, force_reindex=True)
        sb.insert(
            "audit_logs",
            {
                "actor_id": user.id,
                "actor_role": "admin",
                "action": "embeddings_reindexed",
                "entity_type": "qualification_embeddings",
                "summary": f"Reindexed {len(vectors)} competencies with {embedder.model_name}",
            },
        )
        return {
            "indexed_count": len(vectors),
            "model_name": embedder.model_name,
        }
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/api/v1/qualifications/import")
def api_import_qualifications(
    body: QualificationImportRequest,
    user: AuthenticatedUser = Depends(require_admin),
) -> Dict[str, Any]:
    sb = user.sb
    imported = 0
    skipped = 0
    errors: List[str] = []
    try:
        existing = {
            f["slug"] for f in sb.select("qualification_frameworks", columns="slug")
        }
        for item in body.items:
            if item.slug in existing:
                skipped += 1
                continue
            status_label = (
                "Verified AB qualification"
                if item.verification_status == "ab_verified"
                else (
                    "Public NQR/SSC catalog reference (rubric illustrative)"
                    if item.verification_status == "public_reference_verified"
                    else "Illustrative demo criteria"
                )
            )
            fw_rows = sb.insert(
                "qualification_frameworks",
                {
                    "slug": item.slug,
                    "title": item.title,
                    "trade": item.trade,
                    "sector": item.sector,
                    "occupation": item.occupation,
                    "qualification_code": item.qualification_code,
                    "nqr_code": item.nqr_code,
                    "nsqf_level": item.nsqf_level,
                    "level_label": f"NSQF Level {item.nsqf_level}" if item.nsqf_level else None,
                    "framework_version": item.framework_version,
                    "source_name": item.source_name or None,
                    "source_url": item.source_url,
                    "verification_status": item.verification_status,
                    "is_verified": item.verification_status != "illustrative_demo",
                    "source_status_label": status_label,
                    "description": item.description,
                    "matching_keywords": item.matching_keywords,
                    "learning_outcomes": item.learning_outcomes,
                    "is_active": True,
                },
            )
            if fw_rows:
                fw_id = fw_rows[0]["id"]
                comp_rows = []
                for idx, comp in enumerate(item.competencies, start=1):
                    comp_rows.append(
                        {
                            "framework_id": fw_id,
                            "code": str(comp.get("code") or f"UNIT-{idx:02d}"),
                            "unit_code": str(comp.get("unit_code") or comp.get("code") or f"UNIT-{idx:02d}"),
                            "title": str(comp.get("title") or f"Competency {idx}"),
                            "description": str(comp.get("description") or ""),
                            "sort_order": idx,
                            "performance_criteria": comp.get("performance_criteria") or [],
                            "rubric_guidance": str(comp.get("rubric_guidance") or ""),
                        }
                    )
                if comp_rows:
                    sb.insert("framework_competencies", comp_rows)
                imported += 1
                existing.add(item.slug)

        sb.insert(
            "audit_logs",
            {
                "actor_id": user.id,
                "actor_role": "admin",
                "action": "qualifications_imported",
                "entity_type": "qualification_frameworks",
                "summary": f"Imported {imported} qualifications ({skipped} duplicates skipped)",
            },
        )
        return {"imported": imported, "skipped_duplicates": skipped, "errors": errors}
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/api/v1/sync/experience")
def api_sync_experience(
    body: OfflineExperienceSyncRequest,
    user: AuthenticatedUser = Depends(require_candidate),
) -> Dict[str, Any]:
    """
    Idempotent offline candidate experience synchronization endpoint with optimistic
    version conflict detection and server-side sync_records tracking.
    """
    sb = user.sb
    try:
        # 1. Duplicate operation_id check
        dup = sb.select(
            "experiences",
            filters={"client_operation_id": f"eq.{body.operation_id}"},
            limit=1,
        )
        if dup:
            return {"status": "synced", "idempotent_replay": True, "record": dup[0]}

        # 2. Optimistic concurrency check if updating an existing record
        if body.experience_id:
            existing = sb.select(
                "experiences",
                filters={"id": f"eq.{body.experience_id}", "user_id": f"eq.{user.id}"},
                limit=1,
            )
            if existing:
                server_row = existing[0]
                server_version = int(server_row.get("version") or 1)
                if body.expected_version > 0 and server_version > body.expected_version:
                    sb.insert(
                        "sync_records",
                        {
                            "user_id": user.id,
                            "operation_id": body.operation_id,
                            "entity_type": "experience",
                            "entity_id": body.experience_id,
                            "status": "conflict",
                            "local_version": body.expected_version,
                            "server_version": server_version,
                            "conflict_details": {"server_snapshot": server_row},
                        },
                        upsert=True,
                        on_conflict="operation_id",
                    )
                    return {
                        "status": "conflict",
                        "server_version": server_version,
                        "server_snapshot": server_row,
                    }

                updated = sb.update(
                    "experiences",
                    {"id": f"eq.{body.experience_id}", "user_id": f"eq.{user.id}"},
                    {
                        "experience_type": body.experience_type,
                        "job_role": body.job_role,
                        "occupation": body.occupation,
                        "organisation": body.organisation,
                        "location": body.location,
                        "start_date": body.start_date or None,
                        "end_date": body.end_date or None,
                        "duration_months": body.duration_months,
                        "activities": body.activities,
                        "tasks_performed": body.tasks_performed,
                        "tools_used": body.tools_used,
                        "techniques_applied": body.techniques_applied,
                        "responsibilities": body.responsibilities,
                        "description": body.description,
                        "status": body.status,
                        "client_operation_id": body.operation_id,
                        "version": server_version + 1,
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    },
                )
                rec = updated[0] if updated else server_row
                sb.insert(
                    "sync_records",
                    {
                        "user_id": user.id,
                        "operation_id": body.operation_id,
                        "entity_type": "experience",
                        "entity_id": rec["id"],
                        "status": "synced",
                        "local_version": body.expected_version,
                        "server_version": rec.get("version", server_version + 1),
                    },
                    upsert=True,
                    on_conflict="operation_id",
                )
                return {"status": "synced", "record": rec}

        # 3. Insert new synced experience
        created = sb.insert(
            "experiences",
            {
                "user_id": user.id,
                "experience_type": body.experience_type,
                "job_role": body.job_role,
                "occupation": body.occupation,
                "organisation": body.organisation,
                "location": body.location,
                "start_date": body.start_date or None,
                "end_date": body.end_date or None,
                "duration_months": body.duration_months,
                "activities": body.activities,
                "tasks_performed": body.tasks_performed,
                "tools_used": body.tools_used,
                "techniques_applied": body.techniques_applied,
                "responsibilities": body.responsibilities,
                "description": body.description,
                "status": body.status,
                "client_operation_id": body.operation_id,
                "version": 1,
            },
        )
        rec = created[0]
        # Mark existing skills/matches stale
        try:
            sb.update("candidate_identified_skills", {"user_id": f"eq.{user.id}"}, {"is_stale": True})
            sb.update("qualification_matches", {"user_id": f"eq.{user.id}"}, {"is_stale": True})
        except Exception:
            pass
        sb.insert(
            "sync_records",
            {
                "user_id": user.id,
                "operation_id": body.operation_id,
                "entity_type": "experience",
                "entity_id": rec["id"],
                "status": "synced",
                "local_version": 1,
                "server_version": 1,
            },
            upsert=True,
            on_conflict="operation_id",
        )
        return {"status": "synced", "record": rec}
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/api/v1/reports/{report_type}")
def api_download_report(
    report_type: str,
    target_user_id: Optional[str] = Query(default=None),
    assessment_id: Optional[str] = Query(default=None),
    referral_id: Optional[str] = Query(default=None),
    certificate_id: Optional[str] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    if report_type not in SUPPORTED_REPORT_TYPES:
        raise HTTPException(
            status_code=404,
            detail=f"Unsupported report type. Choose from: {', '.join(sorted(SUPPORTED_REPORT_TYPES))}",
        )
    if report_type == "admin-analytics" and user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin role required for platform analytics report.")
    if report_type == "assessor-evaluation" and user.role not in ("assessor", "admin", "awarding_body", "assessment_agency"):
        raise HTTPException(status_code=403, detail="Authorised assessment role required.")

    try:
        pdf_bytes, filename = generate_report_pdf(
            report_type,
            user,
            target_user_id=target_user_id,
            assessment_id=assessment_id,
            referral_id=referral_id,
            certificate_id=certificate_id,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/api/v1/calibration/stats/{case_id}")
def api_calibration_stats(
    case_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> Dict[str, Any]:
    if user.role not in ("admin", "assessor", "assessment_agency"):
        raise HTTPException(status_code=403, detail="Admin, Assessor, or Assessment Agency role required.")
    sb = user.sb
    try:
        cases = sb.select("calibration_cases", filters={"id": f"eq.{case_id}"}, limit=1)
        if not cases:
            raise HTTPException(status_code=404, detail="Calibration case not found.")
        case = cases[0]
        subs = sb.select("calibration_submissions", filters={"case_id": f"eq.{case_id}"})
        item_codes = [str(p.get("code", "")) for p in (case.get("pc_items") or []) if p.get("code")]
        stats = evaluate_calibration_case(
            item_codes=item_codes,
            submissions=subs,
            reference_decisions=case.get("reference_decisions") or {},
        )
        return {"case_id": case_id, "title": case.get("title", ""), **stats}
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
