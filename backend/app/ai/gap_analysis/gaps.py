from __future__ import annotations

from typing import Any, Dict, List


def derive_competency_gaps(
    *,
    user_id: str,
    match_id: str,
    framework_id: str,
    competency_breakdown: List[Dict[str, Any]],
    competencies_by_id: Dict[str, Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Produces explainable competency gap records for every competency that is
    partially matched, unmatched, or requires practical evidence demonstration.
    """
    gaps: List[Dict[str, Any]] = []
    for item in competency_breakdown:
        classification = item.get("classification", "unmatched")
        comp_id = item.get("competency_id")
        comp = competencies_by_id.get(comp_id, {})

        if classification == "potential_match":
            # Even potential matches still need practical human verification evidence
            gap_status = "missing_evidence"
            missing = (
                "AI detected a potential semantic match from candidate experience, "
                "but practical demonstration and assessor verification evidence are still required."
            )
        elif classification == "partial_match":
            gap_status = "partial_match"
            missing = (
                f"Partial semantic alignment ({round(float(item.get('combined_score', 0)) * 100)}%). "
                "Additional workplace evidence or hands-on demonstration is needed to cover all criteria."
            )
        else:
            gap_status = "unmatched"
            missing = (
                "No strongly aligned prior skill was identified from submitted experience. "
                "Full practical demonstration and supporting evidence are required."
            )

        demo_req = (
            comp.get("evidence_requirement")
            or comp.get("assessment_method")
            or "Hands-on practical demonstration and oral viva evaluated by an authorised assessor."
        )

        gaps.append(
            {
                "user_id": user_id,
                "match_id": match_id,
                "framework_id": framework_id,
                "competency_id": comp_id,
                "competency_code": item.get("competency_code", ""),
                "competency_title": item.get("competency_title", ""),
                "performance_criteria": comp.get("performance_criteria") or [],
                "related_experience": item.get("related_activity", ""),
                "matched_skill_name": item.get("best_skill_name", ""),
                "similarity_score": round(float(item.get("combined_score", 0.0)), 4),
                "gap_status": gap_status,
                "missing_evidence": missing,
                "demonstration_requirement": demo_req,
            }
        )
    return gaps
