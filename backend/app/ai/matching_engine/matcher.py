from __future__ import annotations

import re
import time
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from backend.app.ai.embeddings.minilm import (
    cosine_similarity,
    embedder,
    ensure_competency_embeddings,
)
from backend.app.ai.gap_analysis.gaps import derive_competency_gaps
from backend.app.core.config import settings
from backend.app.storage.supabase_client import SupabaseClient

DEFAULT_THRESHOLDS = {
    "potential_match_min": 0.58,
    "partial_match_min": 0.38,
    "keyword_boost_max": 0.12,
    "engine_version": settings.ENGINE_VERSION,
}


def load_matching_thresholds(sb: SupabaseClient) -> Dict[str, Any]:
    rows = sb.select(
        "system_settings",
        filters={"key": "eq.matching_thresholds"},
        limit=1,
    )
    if rows and isinstance(rows[0].get("value"), dict):
        merged = dict(DEFAULT_THRESHOLDS)
        merged.update(rows[0]["value"])
        return merged
    return dict(DEFAULT_THRESHOLDS)


def _tokenize_words(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]{3,}", text.lower())}


def compute_keyword_boost(
    candidate_corpus_tokens: set[str],
    framework_keywords: List[str],
    competency_text: str,
    max_boost: float = 0.12,
) -> Tuple[float, List[str]]:
    comp_tokens = _tokenize_words(competency_text)
    kw_tokens = {k.strip().lower() for k in framework_keywords if k and k.strip()}
    matched_terms: List[str] = []

    for kw in kw_tokens:
        parts = _tokenize_words(kw)
        if parts and parts.issubset(candidate_corpus_tokens):
            matched_terms.append(kw)

    overlap = candidate_corpus_tokens.intersection(comp_tokens)
    raw = min(1.0, (len(matched_terms) * 0.25) + (len(overlap) * 0.06))
    return round(raw * max_boost, 4), matched_terms[:5]


def classify_score(
    score: float,
    potential_min: float,
    partial_min: float,
) -> str:
    if score >= potential_min:
        return "potential_match"
    if score >= partial_min:
        return "partial_match"
    return "unmatched"


def match_candidate_against_frameworks(
    *,
    candidate_skills: List[Dict[str, Any]],
    candidate_experiences: List[Dict[str, Any]],
    candidate_trade: str,
    frameworks: List[Dict[str, Any]],
    competencies: List[Dict[str, Any]],
    comp_vectors: Dict[str, np.ndarray],
    thresholds: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """
    Pure Python Matching Engine combining:
    1. Hugging Face MiniLM 384-d semantic cosine similarity
    2. Configurable thresholds (potential_match_min, partial_match_min)
    3. Keyword/phrase overlap & trade alignment signal
    Returns ranked qualification matches with explainable per-competency breakdown.
    Never automatically assigns 'assessor_verified'.
    """
    potential_min = float(thresholds.get("potential_match_min", 0.58))
    partial_min = float(thresholds.get("partial_match_min", 0.38))
    kw_boost_max = float(thresholds.get("keyword_boost_max", 0.12))

    # Build candidate skill texts to embed
    skill_items: List[Dict[str, str]] = []
    for sk in candidate_skills:
        text = f"{sk.get('skill_name', '')}. {sk.get('description', '')}. {sk.get('related_activity', '')}".strip()
        skill_items.append(
            {
                "name": sk.get("skill_name", ""),
                "activity": sk.get("related_activity", ""),
                "text": text,
            }
        )
    for exp in candidate_experiences:
        exp_text = " ".join(
            str(exp.get(k) or "")
            for k in ("job_role", "occupation", "activities", "tasks_performed", "tools_used", "description")
        ).strip()
        if exp_text:
            skill_items.append(
                {
                    "name": exp.get("job_role") or exp.get("occupation") or "Work experience",
                    "activity": (exp.get("activities") or exp.get("tasks_performed") or "")[:180],
                    "text": exp_text,
                }
            )

    if not skill_items:
        return []

    cand_vecs = embedder.embed_texts([s["text"] for s in skill_items])
    corpus_tokens = _tokenize_words(
        candidate_trade + " " + " ".join(s["text"] for s in skill_items)
    )

    comps_by_fw: Dict[str, List[Dict[str, Any]]] = {}
    for c in competencies:
        comps_by_fw.setdefault(c["framework_id"], []).append(c)

    results: List[Dict[str, Any]] = []
    for fw in frameworks:
        fw_comps = sorted(
            comps_by_fw.get(fw["id"], []),
            key=lambda x: x.get("sort_order", 0),
        )
        if not fw_comps:
            continue

        fw_keywords = fw.get("matching_keywords") or []
        trade_bonus = (
            0.05
            if candidate_trade
            and fw.get("trade")
            and candidate_trade.strip().lower() in fw["trade"].strip().lower()
            else 0.0
        )

        breakdown: List[Dict[str, Any]] = []
        matched_count = 0
        partial_count = 0
        unmatched_count = 0
        scores: List[float] = []

        for comp in fw_comps:
            c_vec = comp_vectors.get(comp["id"])
            best_sim = 0.0
            best_skill_name = ""
            best_activity = ""

            if c_vec is not None:
                for idx, s_item in enumerate(skill_items):
                    sim = cosine_similarity(cand_vecs[idx], c_vec)
                    if sim > best_sim:
                        best_sim = sim
                        best_skill_name = s_item["name"]
                        best_activity = s_item["activity"]

            comp_text = f"{comp.get('title', '')} {comp.get('description', '')}"
            kw_boost, matched_kws = compute_keyword_boost(
                corpus_tokens, fw_keywords, comp_text, max_boost=kw_boost_max
            )
            combined = min(0.99, max(0.0, best_sim + kw_boost + trade_bonus))
            label = classify_score(combined, potential_min, partial_min)

            if label == "potential_match":
                matched_count += 1
            elif label == "partial_match":
                partial_count += 1
            else:
                unmatched_count += 1
            scores.append(combined)

            breakdown.append(
                {
                    "competency_id": comp["id"],
                    "competency_code": comp.get("code", ""),
                    "competency_title": comp.get("title", ""),
                    "semantic_similarity": round(best_sim, 4),
                    "keyword_boost": round(kw_boost + trade_bonus, 4),
                    "combined_score": round(combined, 4),
                    "classification": label,
                    "best_skill_name": best_skill_name,
                    "related_activity": best_activity,
                    "matched_keywords": matched_kws,
                    "explanation": (
                        f"MiniLM semantic similarity {round(best_sim * 100)}% "
                        f"against '{best_skill_name or 'submitted experience'}'"
                        + (f" (+keyword/trade alignment)" if (kw_boost + trade_bonus) > 0 else "")
                        + ". Advisory mapping only — requires human assessor verification."
                    ),
                }
            )

        overall = round(sum(scores) / len(scores), 4) if scores else 0.0
        if matched_count >= max(1, len(fw_comps) // 2) and overall >= potential_min:
            fw_class = "potential_match"
        elif overall >= partial_min or (matched_count + partial_count) > 0 and overall >= (partial_min - 0.05):
            fw_class = "partial_match"
        else:
            fw_class = "unmatched"

        explanation = (
            f"MiniLM + Python Matching Engine evaluated {len(fw_comps)} competencies "
            f"(thresholds: potential >= {round(potential_min * 100)}%, partial >= {round(partial_min * 100)}%). "
            f"Potential matches: {matched_count}, partial: {partial_count}, unmatched: {unmatched_count}. "
            "Preliminary suggestion only — not an assessment mark or certification decision."
        )

        results.append(
            {
                "framework_id": fw["id"],
                "framework_title": fw.get("title", ""),
                "framework_version": fw.get("framework_version") or "1.0",
                "overall_score": overall,
                "classification": fw_class,
                "matched_count": matched_count,
                "partial_count": partial_count,
                "unmatched_count": unmatched_count,
                "competency_breakdown": breakdown,
                "explanation": explanation,
            }
        )

    results.sort(key=lambda r: r["overall_score"], reverse=True)
    return results


def run_and_persist_semantic_matching(
    sb: SupabaseClient,
    user_id: str,
    framework_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    t0 = time.monotonic()
    thresholds = load_matching_thresholds(sb)

    skills = sb.select("candidate_identified_skills", filters={"user_id": f"eq.{user_id}"})
    experiences = sb.select("experiences", filters={"user_id": f"eq.{user_id}"})
    cp_rows = sb.select("candidate_profiles", filters={"user_id": f"eq.{user_id}"}, limit=1)
    cp = cp_rows[0] if cp_rows else {}

    # Also include work_history entries from candidate_profiles for backwards compatibility
    if not experiences and isinstance(cp.get("work_history"), list):
        experiences = cp["work_history"]

    fw_filters: Dict[str, str] = {"is_active": "eq.true"}
    if framework_ids:
        fw_filters["id"] = f"in.({','.join(framework_ids)})"
    frameworks = sb.select("qualification_frameworks", filters=fw_filters)
    if not frameworks:
        return {"matches": [], "gaps_count": 0, "duration_ms": 0}

    fw_ids = [f["id"] for f in frameworks]
    competencies = sb.select(
        "framework_competencies",
        filters={"framework_id": f"in.({','.join(fw_ids)})"},
        order="sort_order.asc",
    )
    frameworks_by_id = {f["id"]: f for f in frameworks}
    competencies_by_id = {c["id"]: c for c in competencies}

    comp_vectors = ensure_competency_embeddings(sb, frameworks_by_id, competencies)

    ranked = match_candidate_against_frameworks(
        candidate_skills=skills,
        candidate_experiences=experiences,
        candidate_trade=cp.get("trade") or "",
        frameworks=frameworks,
        competencies=competencies,
        comp_vectors=comp_vectors,
        thresholds=thresholds,
    )

    # Persist matches and rebuild competency_gaps for this candidate
    sb.delete("competency_gaps", {"user_id": f"eq.{user_id}"})

    persisted_matches: List[Dict[str, Any]] = []
    all_gaps: List[Dict[str, Any]] = []

    for r in ranked:
        row_payload = {
            "user_id": user_id,
            "framework_id": r["framework_id"],
            "framework_version": r["framework_version"],
            "engine_version": str(thresholds.get("engine_version", settings.ENGINE_VERSION)),
            "embedding_model": embedder.model_name,
            "overall_score": r["overall_score"],
            "classification": r["classification"],
            "matched_count": r["matched_count"],
            "partial_count": r["partial_count"],
            "unmatched_count": r["unmatched_count"],
            "competency_breakdown": r["competency_breakdown"],
            "explanation": r["explanation"],
            "is_stale": False,
        }
        upserted = sb.insert(
            "qualification_matches",
            row_payload,
            upsert=True,
            on_conflict="user_id,framework_id",
        )
        if upserted:
            m_row = upserted[0]
            persisted_matches.append(m_row)
            # Generate gaps for top 3 relevant matches (or any potential/partial match)
            if len(persisted_matches) <= 3 or r["classification"] in ("potential_match", "partial_match"):
                gaps = derive_competency_gaps(
                    user_id=user_id,
                    match_id=m_row["id"],
                    framework_id=r["framework_id"],
                    competency_breakdown=r["competency_breakdown"],
                    competencies_by_id=competencies_by_id,
                )
                all_gaps.extend(gaps)

    if all_gaps:
        sb.insert("competency_gaps", all_gaps)

    duration_ms = int((time.monotonic() - t0) * 1000)
    sb.insert(
        "ai_analysis_history",
        {
            "user_id": user_id,
            "pipeline_stage": "semantic_matching",
            "model_provider": "huggingface",
            "model_name": embedder.model_name,
            "status": "completed",
            "skills_count": len(skills),
            "raw_metadata": {
                "frameworks_evaluated": len(persisted_matches),
                "gaps_generated": len(all_gaps),
                "thresholds": thresholds,
            },
            "duration_ms": duration_ms,
        },
    )

    return {
        "matches": persisted_matches,
        "gaps_count": len(all_gaps),
        "embedding_model": embedder.model_name,
        "engine_version": thresholds.get("engine_version", settings.ENGINE_VERSION),
        "duration_ms": duration_ms,
    }
