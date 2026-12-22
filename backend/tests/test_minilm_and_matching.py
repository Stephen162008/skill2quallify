import unittest

from backend.app.ai.embeddings.minilm import cosine_similarity, embedder
from backend.app.ai.gap_analysis.gaps import derive_competency_gaps
from backend.app.ai.matching_engine.matcher import (
    DEFAULT_THRESHOLDS,
    classify_score,
    match_candidate_against_frameworks,
)


class TestMiniLMAndMatchingEngine(unittest.TestCase):
    def test_minilm_semantic_similarity(self):
        texts = [
            "Operating industrial sewing machines.",
            "Demonstrate the ability to operate garment manufacturing equipment.",
            "Installing three-phase industrial electrical motor starters.",
        ]
        vecs = embedder.embed_texts(texts)
        self.assertEqual(vecs.shape, (3, 384))
        sim_related = cosine_similarity(vecs[0], vecs[1])
        sim_unrelated = cosine_similarity(vecs[0], vecs[2])
        self.assertGreater(sim_related, 0.55)
        self.assertLess(sim_unrelated, 0.35)
        self.assertGreater(sim_related, sim_unrelated + 0.25)

    def test_threshold_classification(self):
        self.assertEqual(classify_score(0.72, 0.58, 0.38), "potential_match")
        self.assertEqual(classify_score(0.45, 0.58, 0.38), "partial_match")
        self.assertEqual(classify_score(0.20, 0.58, 0.38), "unmatched")

    def test_matching_engine_and_gap_analysis(self):
        frameworks = [
            {
                "id": "fw-tailor",
                "title": "Self Employed Tailor (NQR Public Reference)",
                "trade": "Tailor",
                "framework_version": "V1.1-2024",
                "matching_keywords": ["tailor", "sewing", "fabric cutting", "alteration"],
            }
        ]
        competencies = [
            {
                "id": "c-cut",
                "framework_id": "fw-tailor",
                "code": "AMH/N1947",
                "title": "Drafting and Cutting the Fabric",
                "description": "Take body measurements and cut garment fabric accurately.",
                "sort_order": 1,
                "performance_criteria": ["Take accurate body measurements", "Cut fabric cleanly"],
                "evidence_requirement": "Cut pattern sample",
            },
            {
                "id": "c-safety",
                "framework_id": "fw-tailor",
                "code": "AMH/N1950",
                "title": "Fire evacuation and hazardous chemical disposal",
                "description": "Handle hazardous chemical waste disposal and fire alarms.",
                "sort_order": 2,
                "performance_criteria": ["Follow chemical safety rules"],
                "evidence_requirement": "Safety checklist",
            },
        ]
        comp_vecs = {
            c["id"]: embedder.embed_texts([f"{c['title']}. {c['description']}"])[0]
            for c in competencies
        }
        skills = [
            {
                "skill_name": "Fabric cutting and body measurement",
                "description": "Measuring customers and cutting dress fabric accurately.",
                "related_activity": "Tailoring garments for 5 years",
            }
        ]
        results = match_candidate_against_frameworks(
            candidate_skills=skills,
            candidate_experiences=[],
            candidate_trade="Tailor",
            frameworks=frameworks,
            competencies=competencies,
            comp_vectors=comp_vecs,
            thresholds=DEFAULT_THRESHOLDS,
        )
        self.assertEqual(len(results), 1)
        breakdown = results[0]["competency_breakdown"]
        self.assertEqual(breakdown[0]["classification"], "potential_match")
        # Never automatically marks as assessor_verified
        for item in breakdown:
            self.assertNotEqual(item["classification"], "assessor_verified")

        gaps = derive_competency_gaps(
            user_id="u-test",
            match_id="m-test",
            framework_id="fw-tailor",
            competency_breakdown=breakdown,
            competencies_by_id={c["id"]: c for c in competencies},
        )
        self.assertEqual(len(gaps), 2)
        self.assertEqual(gaps[0]["gap_status"], "missing_evidence")


if __name__ == "__main__":
    unittest.main()
