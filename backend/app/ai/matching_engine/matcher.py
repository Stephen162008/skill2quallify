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
    "trade_alignment_bonus": 0.05,
    "engine_version": "1.1.0",
}

# General occupational families for trade-specific filtering (trade-agnostic; never hardcoded for one trade)
TRADE_FAMILIES: Dict[str, set[str]] = {
    "plumber": {"plumber", "plumbing", "pipe", "piping", "sanitary", "drainage", "water", "fittings", "pvc", "cpvc"},
    "electrician": {"electrician", "electrical", "wiring", "wireman", "switchboard", "mcb", "circuit", "conduit", "power"},
    "tailor": {"tailor", "tailoring", "sewing", "stitching", "garment", "apparel", "fabric", "dressmaker", "boutique"},
    "automotive": {"automotive", "mechanic", "vehicle", "motor", "engine", "garage", "bike", "car", "automobile"},
    "welder": {"welder", "welding", "fabrication", "arc", "mig", "tig", "metal", "steel"},
    "carpenter": {"carpenter", "carpentry", "wood", "woodwork", "furniture", "joinery", "cabinet"},
    "mason": {"mason", "masonry", "brick", "bricklaying", "plaster", "concrete", "construction"},
    "solar": {"solar", "photovoltaic", "pv", "inverter", "panel"},
    "hvac": {"hvac", "refrigeration", "air", "conditioning", "cooling", "ac"},
}

# Generic safety/PPE words that must NOT be boosted into broad trade/safety competence alone
LIMITED_EVIDENCE_GUARD_WORDS = {"glove", "gloves", "helmet", "boots", "shoes", "apron", "mask"}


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
    return {w for w in re.findall(r"[a-z0-9]{3,}", (text or "").lower())}


def _detect_trade_families(text: str) -> set[str]:
    toks = _tokenize_words(text)
    families: set[str] = set()
    for fam, terms in TRADE_FAMILIES.items():
        if toks.intersection(terms):
            families.add(fam)
    return families


def filter_relevant_frameworks(
    frameworks: List[Dict[str, Any]],
    candidate_trade: str,
    candidate_experiences: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Filters active qualification frameworks to the candidate's selected primary
    trade and submitted occupational roles so unrelated trades (e.g., electrician
    qualifications for a plumber, or tailoring for a welder) are excluded.
    Works generally across all trades; if a candidate enters a custom unlisted
    trade with no direct family match, returns all frameworks so semantic
    scoring can evaluate them with a strict minimum threshold.
    """
    exp_role_text = " ".join(
        f"{e.get('job_role') or e.get('role') or ''} {e.get('occupation') or ''}"
        for e in candidate_experiences
    )
    primary_text = f"{candidate_trade} {exp_role_text}".strip()
    if not primary_text:
        return frameworks

    primary_tokens = _tokenize_words(primary_text)
    # Prioritize candidate's explicit primary trade family when set
    explicit_families = _detect_trade_families(candidate_trade) if candidate_trade else set()
    all_families = explicit_families or _detect_trade_families(primary_text)

    relevant: List[Dict[str, Any]] = []
    for fw in frameworks:
        fw_identity = " ".join(
            str(fw.get(k) or "")
            for k in ("trade", "occupation", "sector", "title")
        )
        fw_tokens = _tokenize_words(fw_identity)
        fw_families = _detect_trade_families(fw_identity)

        if all_families:
            if fw_families.intersection(all_families):
                relevant.append(fw)
                continue
            # Direct substring match on fw.trade when family dict didn't cover it
            fw_trade_low = str(fw.get("trade") or "").strip().lower()
            cand_trade_low = candidate_trade.strip().lower()
            if fw_trade_low and cand_trade_low and (
                cand_trade_low in fw_trade_low or fw_trade_low in cand_trade_low
            ):
                relevant.append(fw)
        else:
            # Custom trade outside standard families: check direct token match
            if primary_tokens.intersection(fw_tokens):
                relevant.append(fw)

    return relevant if relevant else frameworks


def compute_keyword_boost(
    skill_tokens: set[str],
    competency_text: str,
    max_boost: float = 0.12,
) -> Tuple[float, List[str]]:
    """
    Computes competency-specific keyword alignment strictly between the matched
    candidate skill/corpus and the specific competency text (not generic
    framework-wide keywords that would inflate unrelated competencies).
    """
    comp_tokens = _tokenize_words(competency_text)
    overlap = sorted(skill_tokens.intersection(comp_tokens))
    # Do not award keyword boost purely for wearing gloves/PPE against broad compliance
    meaningful = [w for w in overlap if w not in LIMITED_EVIDENCE_GUARD_WORDS]
    if not meaningful:
        return 0.0, []
    raw = min(1.0, len(meaningful) * 0.18)
    return round(raw * max_boost, 4), meaningful[:5]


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
    1. Trade-specific qualification filtering (excludes unrelated trades)
    2. Hugging Face MiniLM 384-d semantic cosine similarity per individual skill
    3. Competency-specific keyword alignment + optional trade alignment signal
    Formula:
      combined_score = min(0.99, semantic_similarity + keyword_boost + trade_alignment)
      overall_score  = mean(combined_score across all competencies in framework)
    Never automatically assigns 'assessor_verified'.
    """
    potential_min = float(thresholds.get("potential_match_min", 0.58))
    partial_min = float(thresholds.get("partial_match_min", 0.38))
    kw_boost_max = float(thresholds.get("keyword_boost_max", 0.12))
    trade_bonus_cfg = float(thresholds.get("trade_alignment_bonus", 0.05))

    # 1. Build candidate skill items (prefer individual AI-identified skills; fallback to experiences if none)
    skill_items: List[Dict[str, str]] = []
    for sk in candidate_skills:
        # Respect candidate feedback if they flagged a skill as needing correction — still include if no other
        name = str(sk.get("skill_name") or "").strip()
        desc = str(sk.get("description") or "").strip()
        act = str(sk.get("source_excerpt") or sk.get("related_activity") or "").strip()
        text = f"{name}. {desc}. {act}".strip()
        if text:
            skill_items.append(
                {
                    "name": name,
                    "activity": act,
                    "text": text,
                }
            )

    if not skill_items:
        for exp in candidate_experiences:
            exp_text = " ".join(
                str(exp.get(k) or "")
                for k in (
                    "job_role",
                    "occupation",
                    "activities",
                    "tasks_performed",
                    "tools_used",
                    "techniques_applied",
                    "description",
                )
            ).strip()
            if exp_text:
                skill_items.append(
                    {
                        "name": exp.get("job_role") or exp.get("occupation") or "Submitted work experience",
                        "activity": (exp.get("activities") or exp.get("tasks_performed") or "")[:180],
                        "text": exp_text,
                    }
                )

    if not skill_items:
        return []

    # 2. Trade-specific filtering
    relevant_frameworks = filter_relevant_frameworks(
        frameworks, candidate_trade, candidate_experiences
    )

    cand_vecs = embedder.embed_texts([s["text"] for s in skill_items])
    cand_families = _detect_trade_families(
        f"{candidate_trade} " + " ".join(str(e.get("job_role") or "") for e in candidate_experiences)
    )

    comps_by_fw: Dict[str, List[Dict[str, Any]]] = {}
    for c in competencies:
        comps_by_fw.setdefault(c["framework_id"], []).append(c)

    results: List[Dict[str, Any]] = []
    for fw in relevant_frameworks:
        fw_comps = sorted(
            comps_by_fw.get(fw["id"], []),
            key=lambda x: x.get("sort_order", 0),
        )
        if not fw_comps:
            continue

        fw_identity = f"{fw.get('trade', '')} {fw.get('occupation', '')} {fw.get('title', '')}"
        fw_families = _detect_trade_families(fw_identity)
        trade_aligned = bool(
            (cand_families and fw_families.intersection(cand_families))
            or (
                candidate_trade
                and fw.get("trade")
                and candidate_trade.strip().lower() in str(fw["trade"]).strip().lower()
            )
        )
        trade_alignment = trade_bonus_cfg if trade_aligned else 0.0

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
            best_skill_text = ""

            if c_vec is not None:
                for idx, s_item in enumerate(skill_items):
                    sim = cosine_similarity(cand_vecs[idx], c_vec)
                    if sim > best_sim:
                        best_sim = sim
                        best_skill_name = s_item["name"]
                        best_activity = s_item["activity"]
                        best_skill_text = s_item["text"]

            comp_text = f"{comp.get('title', '')} {comp.get('description', '')}"
            # Guard against inferring broad safety compliance from minimal PPE mention (e.g., wearing gloves)
            best_tokens = _tokenize_words(best_skill_text)
            comp_low = comp_text.lower()
            is_ppe_only = bool(best_tokens.intersection(LIMITED_EVIDENCE_GUARD_WORDS)) and len(best_tokens) <= 8
            if is_ppe_only and any(w in comp_low for w in ("compliance", "safety", "regulation", "hazard")):
                best_sim = min(best_sim, round(partial_min + 0.05, 4))

            kw_boost, matched_kws = compute_keyword_boost(
                best_tokens, comp_text, max_boost=kw_boost_max
            )
            # Only apply trade alignment bonus if there is actual semantic relevance (>= 0.25)
            applied_trade_bonus = trade_alignment if best_sim >= 0.25 else 0.0
            combined = round(min(0.99, max(0.0, best_sim + kw_boost + applied_trade_bonus)), 4)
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
                    "keyword_boost": round(kw_boost, 4),
                    "trade_alignment": round(applied_trade_bonus, 4),
                    "combined_score": combined,
                    "classification": label,
                    "best_skill_name": best_skill_name,
                    "related_activity": best_activity,
                    "matched_keywords": matched_kws,
                    "explanation": (
                        f"Semantic similarity {round(best_sim * 100)}% vs '{best_skill_name or 'submitted experience'}'"
                        + (f" + keyword alignment {round(kw_boost * 100)}%" if kw_boost > 0 else "")
                        + (f" + trade alignment {round(applied_trade_bonus * 100)}%" if applied_trade_bonus > 0 else "")
                        + f" = {round(combined * 100)}%. Preliminary advisory mapping only — requires human assessor verification."
                    ),
                }
            )

        # Overall score is the exact arithmetic mean of per-competency combined scores
        overall = round(sum(scores) / len(scores), 4) if scores else 0.0
        # Reconcile qualification classification strictly with the same thresholds
        fw_class = classify_score(overall, potential_min, partial_min)

        source_tag = (
            "Public NQR/SSC catalog reference (rubric illustrative)"
            if fw.get("verification_status") == "public_reference_verified"
            else (
                "Verified Awarding Body qualification"
                if fw.get("verification_status") == "ab_verified"
                else "Illustrative demo qualification"
            )
        )

        explanation = (
            f"Formula: average of {len(fw_comps)} competency scores "
            f"(each = MiniLM semantic similarity + competency keyword alignment + trade alignment). "
            f"Thresholds: Potential >= {round(potential_min * 100)}%, Partial >= {round(partial_min * 100)}%. "
            f"Counts — Potential: {matched_count}, Partial: {partial_count}, Unmatched: {unmatched_count}. "
            f"Source: {source_tag}. Preliminary advisory suggestion only — not an assessment mark or certification decision."
        )

        results.append(
            {
                "framework_id": fw["id"],
                "framework_title": fw.get("title", ""),
                "framework_version": fw.get("framework_version") or "1.0",
                "is_verified": bool(fw.get("is_verified")),
                "overall_score": overall,
                "classification": fw_class,
                "matched_count": matched_count,
                "partial_count": partial_count,
                "unmatched_count": unmatched_count,
                "competency_breakdown": breakdown,
                "explanation": explanation,
            }
        )

    # Sort verified/public-reference qualifications before illustrative demos when scores are close, then by overall_score
    results.sort(key=lambda r: (r["overall_score"], 1 if r.get("is_verified") else 0), reverse=True)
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
    evidence_files = sb.select("candidate_evidence_files", filters={"user_id": f"eq.{user_id}"})

    # Include legacy work_history entries from candidate_profiles if experiences table is empty
    if not experiences and isinstance(cp.get("work_history"), list):
        experiences = cp["work_history"]

    # Determine candidate's primary trade consistently
    effective_trade = str(cp.get("trade") or "").strip()
    if not effective_trade and experiences:
        effective_trade = str(
            experiences[0].get("occupation") or experiences[0].get("job_role") or ""
        ).strip()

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
        candidate_trade=effective_trade,
        frameworks=frameworks,
        competencies=competencies,
        comp_vectors=comp_vectors,
        thresholds=thresholds,
    )

    # Clear previous matches and gaps for this candidate so unrelated/stale trade records never linger
    sb.delete("competency_gaps", {"user_id": f"eq.{user_id}"})
    sb.delete("qualification_matches", {"user_id": f"eq.{user_id}"})

    persisted_matches: List[Dict[str, Any]] = []
    all_gaps: List[Dict[str, Any]] = []

    # Choose primary qualification pathway for competency gap generation:
    # Prefer the top verified/public-reference qualification in the candidate's trade; otherwise top 1 match.
    primary_fw_id: Optional[str] = None
    for r in ranked:
        if r.get("is_verified"):
            primary_fw_id = r["framework_id"]
            break
    if not primary_fw_id and ranked:
        primary_fw_id = ranked[0]["framework_id"]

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
            # Generate competency gaps ONLY for the candidate's selected/primary relevant qualification pathway
            if r["framework_id"] == primary_fw_id:
                gaps = derive_competency_gaps(
                    user_id=user_id,
                    match_id=m_row["id"],
                    framework_id=r["framework_id"],
                    competency_breakdown=r["competency_breakdown"],
                    competencies_by_id=competencies_by_id,
                    evidence_files=evidence_files,
                    framework=frameworks_by_id.get(r["framework_id"]),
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
                "effective_trade": effective_trade,
                "frameworks_evaluated": len(persisted_matches),
                "primary_gap_framework_id": primary_fw_id,
                "gaps_generated": len(all_gaps),
                "thresholds": thresholds,
            },
            "duration_ms": duration_ms,
        },
    )

    return {
        "matches": persisted_matches,
        "gaps_count": len(all_gaps),
        "primary_framework_id": primary_fw_id,
        "embedding_model": embedder.model_name,
        "duration_ms": duration_ms,
    }
