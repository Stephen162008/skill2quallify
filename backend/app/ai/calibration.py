from __future__ import annotations

from typing import Dict, List, Optional, Any

CATEGORIES = ("competent", "not_yet_competent", "not_assessed")


def compute_percentage_agreement(
    rater_a: Dict[str, str],
    rater_b: Dict[str, str],
    item_codes: List[str],
) -> float:
    if not item_codes:
        return 0.0
    matches = sum(1 for c in item_codes if rater_a.get(c) == rater_b.get(c))
    return round(matches / len(item_codes), 4)


def compute_cohens_kappa(
    rater_a: Dict[str, str],
    rater_b: Dict[str, str],
    item_codes: List[str],
) -> Optional[float]:
    """
    Computes Cohen's kappa for two assessors rating the same set of PC items
    on categorical outcomes ('competent', 'not_yet_competent', 'not_assessed').
    Returns None if insufficient items (< 1).
    """
    n = len(item_codes)
    if n == 0:
        return None
    p_o = sum(1 for c in item_codes if rater_a.get(c) == rater_b.get(c)) / n
    p_e = 0.0
    for cat in CATEGORIES:
        p_a = sum(1 for c in item_codes if rater_a.get(c) == cat) / n
        p_b = sum(1 for c in item_codes if rater_b.get(c) == cat) / n
        p_e += p_a * p_b
    if abs(1.0 - p_e) < 1e-9:
        return 1.0 if abs(p_o - 1.0) < 1e-9 else 0.0
    return round((p_o - p_e) / (1.0 - p_e), 4)


def compute_fleiss_kappa(
    submissions: List[Dict[str, str]],
    item_codes: List[str],
) -> Optional[float]:
    """
    Computes Fleiss' kappa for k >= 2 assessors rating N PC items on categorical outcomes.
    """
    k = len(submissions)
    N = len(item_codes)
    if k < 2 or N == 0:
        return None

    cat_totals = {cat: 0 for cat in CATEGORIES}
    p_i_list: List[float] = []

    for code in item_codes:
        counts = {cat: 0 for cat in CATEGORIES}
        for sub in submissions:
            val = sub.get(code, "not_assessed")
            if val not in counts:
                val = "not_assessed"
            counts[val] += 1
            cat_totals[val] += 1
        sum_sq = sum(c * c for c in counts.values())
        p_i = (sum_sq - k) / (k * (k - 1))
        p_i_list.append(p_i)

    P_bar = sum(p_i_list) / N
    P_e = sum((cat_totals[cat] / (N * k)) ** 2 for cat in CATEGORIES)
    if abs(1.0 - P_e) < 1e-9:
        return 1.0 if abs(P_bar - 1.0) < 1e-9 else 0.0
    return round((P_bar - P_e) / (1.0 - P_e), 4)


def evaluate_calibration_case(
    *,
    item_codes: List[str],
    submissions: List[Dict[str, Any]],
    reference_decisions: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    Computes PC-level agreement, disagreements, Cohen's kappa (when 2 raters or vs reference),
    and Fleiss' kappa (for multi-rater consistency).
    """
    decision_maps = [s.get("pc_decisions") or {} for s in submissions]
    n_raters = len(decision_maps)

    fleiss = compute_fleiss_kappa(decision_maps, item_codes) if n_raters >= 2 else None
    cohen_pair = (
        compute_cohens_kappa(decision_maps[0], decision_maps[1], item_codes)
        if n_raters == 2
        else None
    )
    pair_agreement = (
        compute_percentage_agreement(decision_maps[0], decision_maps[1], item_codes)
        if n_raters == 2
        else None
    )

    # Identify exact PCs where assessors disagreed
    disagreements: List[Dict[str, Any]] = []
    for code in item_codes:
        vals = [m.get(code, "not_assessed") for m in decision_maps]
        if len(set(vals)) > 1:
            disagreements.append({"pc_code": code, "decisions": vals})

    # Per-assessor agreement against reference benchmark (if provided)
    vs_reference: List[Dict[str, Any]] = []
    if reference_decisions:
        for s in submissions:
            m = s.get("pc_decisions") or {}
            vs_reference.append(
                {
                    "assessor_id": s.get("assessor_id", ""),
                    "percentage_agreement": compute_percentage_agreement(m, reference_decisions, item_codes),
                    "cohens_kappa": compute_cohens_kappa(m, reference_decisions, item_codes),
                }
            )

    return {
        "raters_count": n_raters,
        "items_count": len(item_codes),
        "pair_percentage_agreement": pair_agreement,
        "cohens_kappa": cohen_pair,
        "fleiss_kappa": fleiss,
        "disagreements": disagreements,
        "vs_reference": vs_reference,
    }
