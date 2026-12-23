from __future__ import annotations

import re
from typing import Any, Dict, List, Optional


def _tokens(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]{3,}", (text or "").lower())}


def _find_matching_evidence(
    comp_title: str,
    comp_desc: str,
    evidence_files: List[Dict[str, Any]],
) -> List[str]:
    """
    Checks candidate-submitted supporting documents to see if any uploaded
    evidence relates to this competency (or general work experience).
    Never marks uploaded evidence as verified — only detects submission.
    """
    if not evidence_files:
        return []
    comp_words = _tokens(f"{comp_title} {comp_desc}")
    matched_names: List[str] = []
    general_names: List[str] = []

    for doc in evidence_files:
        fname = str(doc.get("original_filename") or "").strip()
        desc = str(doc.get("description") or "").strip()
        etype = str(doc.get("evidence_type") or "").strip()
        doc_words = _tokens(f"{fname} {desc} {etype}")
        label = fname or desc or "Uploaded document"
        if comp_words.intersection(doc_words):
            matched_names.append(label)
        else:
            general_names.append(label)

    return matched_names if matched_names else general_names[:2]


def derive_competency_gaps(
    *,
    user_id: str,
    match_id: str,
    framework_id: str,
    competency_breakdown: List[Dict[str, Any]],
    competencies_by_id: Dict[str, Dict[str, Any]],
    evidence_files: Optional[List[Dict[str, Any]]] = None,
    framework: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Produces traceable, evidence-aware competency gap records for the candidate's
    selected/relevant qualification pathway.

    Distinguishes:
    - awaiting_human_verification: potential match + supporting document uploaded
    - missing_evidence: potential match, no supporting document uploaded yet
    - partial_match: partially matched skill, needs fuller evidence/demonstration
    - not_yet_demonstrated: weak/tangential signal, not yet demonstrated practically
    - unmatched: no aligned prior skill identified in submitted experience
    """
    docs = evidence_files or []
    is_demo = bool(
        framework
        and (
            framework.get("verification_status") == "illustrative_demo"
            or not framework.get("is_verified")
        )
    )

    gaps: List[Dict[str, Any]] = []
    for item in competency_breakdown:
        classification = item.get("classification", "unmatched")
        comp_id = item.get("competency_id")
        comp = competencies_by_id.get(comp_id, {})
        combined = round(float(item.get("combined_score", 0.0)), 4)
        sem_sim = round(float(item.get("semantic_similarity", combined)), 4)
        comp_title = item.get("competency_title", "") or comp.get("title", "")
        comp_desc = comp.get("description", "")
        best_skill = item.get("best_skill_name", "")

        relevant_docs = _find_matching_evidence(comp_title, comp_desc, docs)

        if classification == "potential_match":
            if relevant_docs:
                gap_status = "awaiting_human_verification"
                missing = (
                    f"Supporting document(s) submitted ({', '.join(relevant_docs[:2])}), "
                    "and AI detected a potential skill alignment. Practical demonstration and "
                    "human assessor verification are still required."
                )
            else:
                gap_status = "missing_evidence"
                missing = (
                    "AI detected a potential skill match from your experience description, "
                    "but no supporting workplace document (photo, work letter, or record) has "
                    "been uploaded yet. Practical demonstration and assessor verification are required."
                )
        elif classification == "partial_match":
            gap_status = "partial_match"
            doc_note = (
                f" Submitted document(s) on file: {', '.join(relevant_docs[:2])} (unverified)."
                if relevant_docs
                else " No supporting document uploaded yet."
            )
            missing = (
                f"Partial alignment ({round(combined * 100)}%) via '{best_skill or 'submitted experience'}'. "
                f"Additional workplace evidence or hands-on demonstration is needed to cover all criteria.{doc_note}"
            )
        elif sem_sim >= 0.22:
            gap_status = "not_yet_demonstrated"
            missing = (
                f"Limited alignment ({round(combined * 100)}%). This competency has not yet been "
                "demonstrated through specific submitted activities or supporting evidence."
            )
        else:
            gap_status = "unmatched"
            missing = (
                "No aligned prior skill was identified from submitted experience. "
                "Full practical demonstration and supporting evidence are required."
            )

        raw_pcs = comp.get("performance_criteria") or []
        if is_demo and raw_pcs:
            pcs = [
                pc if "[Illustrative]" in str(pc) else f"{pc} [Illustrative]"
                for pc in raw_pcs
            ]
        else:
            pcs = list(raw_pcs)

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
                "competency_code": item.get("competency_code", "") or comp.get("code", ""),
                "competency_title": comp_title,
                "performance_criteria": pcs,
                "related_experience": item.get("related_activity", ""),
                "matched_skill_name": best_skill,
                "similarity_score": combined,
                "gap_status": gap_status,
                "missing_evidence": missing,
                "demonstration_requirement": demo_req,
            }
        )
    return gaps
