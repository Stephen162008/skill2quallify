import json
import sqlite3
from typing import Any, Dict, List


def compute_qualification_matches(conn: sqlite3.Connection, user_id: int) -> List[Dict[str, Any]]:
    """
    Transparent, rule-based / keyword-based preliminary qualification matching engine.
    Modular so semantic embeddings (e.g. Sentence Transformers) can be added later.
    Scores are preliminary guidance only — never assessment marks or certification decisions.
    """
    experiences = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM experiences WHERE user_id = ?", (user_id,)
        ).fetchall()
    ]
    skills = [
        dict(r)
        for r in conn.execute(
            """
            SELECT s.skill_name, s.description, s.related_activity, c.name AS category_name
            FROM identified_skills s
            JOIN skill_categories c ON c.id = s.category_id
            WHERE s.user_id = ?
            """,
            (user_id,),
        ).fetchall()
    ]

    if not experiences and not skills:
        conn.execute("DELETE FROM qualification_matches WHERE user_id = ?", (user_id,))
        return []

    corpus_parts = []
    for exp in experiences:
        corpus_parts.extend(
            [
                exp.get("title", ""),
                exp.get("occupation", ""),
                exp.get("activities", ""),
                exp.get("tools_used", ""),
                exp.get("skills_applied", ""),
                exp.get("responsibilities", ""),
            ]
        )
    for sk in skills:
        corpus_parts.extend(
            [sk.get("skill_name", ""), sk.get("description", ""), sk.get("related_activity", "")]
        )
    corpus = " ".join(corpus_parts).lower()

    quals = [dict(r) for r in conn.execute("SELECT * FROM qualifications").fetchall()]
    results: List[Dict[str, Any]] = []

    for q in quals:
        comps = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM qualification_competencies WHERE qualification_id = ?",
                (q["id"],),
            ).fetchall()
        ]

        matched_skills: List[str] = []
        related_competencies: List[str] = []
        missing_requirements: List[str] = []

        total_reqs = 0
        matched_reqs = 0

        for comp in comps:
            req_skills = json.loads(comp["required_skills_json"] or "[]")
            req_acts = json.loads(comp["relevant_activities_json"] or "[]")
            comp_hits = []

            for rk in req_skills:
                total_reqs += 1
                rk_low = rk.lower()
                # Direct phrase match or strong token overlap
                tokens = [t for t in rk_low.split() if len(t) >= 3]
                if rk_low in corpus or (tokens and all(t in corpus for t in tokens)):
                    matched_reqs += 1
                    comp_hits.append(rk)
                    if rk not in matched_skills:
                        matched_skills.append(rk)

            # Also check activity overlap
            act_hit = any(act.lower() in corpus for act in req_acts if act)

            if comp_hits or act_hit:
                related_competencies.append(comp["competency_title"])
            else:
                missing_requirements.append(comp["competency_title"])

        # Occupation keyword bonus (up to 15 points)
        occ_tokens = [t for t in q["occupation"].lower().replace("/", " ").split() if len(t) >= 4]
        occ_bonus = 15 if any(t in corpus for t in occ_tokens) else 0

        skill_ratio = (matched_reqs / total_reqs) if total_reqs > 0 else 0.0
        score = min(100, int(round(skill_ratio * 85 + occ_bonus)))

        if score == 0:
            explanation = (
                f"No direct overlap found yet between your submitted experience/skills and the "
                f"sample {q['occupation']} requirements."
            )
        else:
            explanation = (
                f"Preliminary rule-based match found {len(matched_skills)} overlapping skill keyword(s) "
                f"across {len(related_competencies)} of {len(comps)} competency area(s) for {q['occupation']}. "
                f"Practical assessment by a human assessor is still required."
            )

        conn.execute(
            """
            INSERT INTO qualification_matches (
                user_id, qualification_id, match_score, matched_skills_json,
                related_competencies_json, missing_requirements_json, explanation,
                is_stale, computed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, datetime('now'))
            ON CONFLICT(user_id, qualification_id) DO UPDATE SET
                match_score = excluded.match_score,
                matched_skills_json = excluded.matched_skills_json,
                related_competencies_json = excluded.related_competencies_json,
                missing_requirements_json = excluded.missing_requirements_json,
                explanation = excluded.explanation,
                is_stale = 0,
                computed_at = datetime('now')
            """,
            (
                user_id,
                q["id"],
                score,
                json.dumps(matched_skills),
                json.dumps(related_competencies),
                json.dumps(missing_requirements),
                explanation,
            ),
        )

        results.append(
            {
                "qualification_id": q["id"],
                "title": q["title"],
                "qualification_code": q["qualification_code"],
                "occupation": q["occupation"],
                "nsqf_level": q["nsqf_level"],
                "description": q["description"],
                "source_reference": q["source_reference"],
                "verification_status": q["verification_status"],
                "is_sample": bool(q["is_sample"]),
                "match_score": score,
                "matched_skills": matched_skills,
                "related_competencies": related_competencies,
                "missing_requirements": missing_requirements,
                "explanation": explanation,
                "is_stale": False,
            }
        )

    results.sort(key=lambda x: x["match_score"], reverse=True)
    return results
