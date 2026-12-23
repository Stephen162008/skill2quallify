import unittest

from backend.app.ai.embeddings.minilm import cosine_similarity, embedder
from backend.app.ai.gap_analysis.gaps import derive_competency_gaps
from backend.app.ai.matching_engine.matcher import (
    DEFAULT_THRESHOLDS,
    classify_score,
    filter_relevant_frameworks,
    match_candidate_against_frameworks,
)
from backend.app.ai.ollama.extractor import parse_and_validate_skills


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

    def test_trade_specific_filtering_multi_trade(self):
        all_frameworks = [
            {"id": "fw-plumb", "title": "Plumber – General", "trade": "Plumber", "occupation": "Plumbing Installation"},
            {"id": "fw-elec", "title": "Electrician Domestic Solutions", "trade": "Electrician", "occupation": "Electrical Wiring"},
            {"id": "fw-tailor", "title": "Self Employed Tailor", "trade": "Tailor", "occupation": "Sewing / Tailoring"},
            {"id": "fw-weld", "title": "Welder – Basic Arc", "trade": "Welder", "occupation": "Metal Fabrication"},
        ]
        # Plumber only gets Plumber
        plumber_fws = filter_relevant_frameworks(all_frameworks, "Plumber", [])
        self.assertEqual([f["id"] for f in plumber_fws], ["fw-plumb"])

        # Electrician only gets Electrician
        elec_fws = filter_relevant_frameworks(all_frameworks, "Electrician", [])
        self.assertEqual([f["id"] for f in elec_fws], ["fw-elec"])

        # Tailor only gets Tailor
        tailor_fws = filter_relevant_frameworks(all_frameworks, "Tailor", [])
        self.assertEqual([f["id"] for f in tailor_fws], ["fw-tailor"])

    def test_evidence_aware_gap_and_ppe_guard(self):
        frameworks = [
            {
                "id": "fw-plumb",
                "title": "Plumber – General (NQR Public Reference)",
                "trade": "Plumber",
                "is_verified": True,
                "verification_status": "public_reference_verified",
            }
        ]
        competencies = [
            {
                "id": "c-pipe",
                "framework_id": "fw-plumb",
                "code": "PSC/N0104",
                "title": "Install and repair PVC and CPVC water pipes",
                "description": "Measure, cut, and join domestic water supply pipes and valves.",
                "sort_order": 1,
                "performance_criteria": ["Join pipes without leaks"],
            },
            {
                "id": "c-ohs",
                "framework_id": "fw-plumb",
                "code": "PSC/N0136",
                "title": "Workplace safety compliance and hazard regulation",
                "description": "Maintain comprehensive workplace safety compliance and regulatory hazard procedures.",
                "sort_order": 2,
                "performance_criteria": ["Follow regulatory safety compliance"],
            },
        ]
        comp_vecs = {
            c["id"]: embedder.embed_texts([f"{c['title']}. {c['description']}"])[0]
            for c in competencies
        }
        skills = [
            {
                "skill_name": "PVC pipe installation and leak repair",
                "description": "Cutting and fitting PVC and CPVC plumbing pipes and valves.",
                "source_excerpt": "I install and repair PVC pipes and valves in homes.",
            },
            {
                "skill_name": "Uses protective gloves",
                "description": "Wears gloves during work.",
                "source_excerpt": "I wear gloves while working.",
            },
        ]
        results = match_candidate_against_frameworks(
            candidate_skills=skills,
            candidate_experiences=[],
            candidate_trade="Plumber",
            frameworks=frameworks,
            competencies=competencies,
            comp_vectors=comp_vecs,
            thresholds=DEFAULT_THRESHOLDS,
        )
        self.assertEqual(len(results), 1)
        breakdown = results[0]["competency_breakdown"]
        # Reconcile overall_score == exact arithmetic mean of per-competency combined_score
        expected_mean = round(sum(b["combined_score"] for b in breakdown) / len(breakdown), 4)
        self.assertAlmostEqual(results[0]["overall_score"], expected_mean, places=4)
        # Wearing gloves alone must NOT be classified as a full potential_match for broad safety compliance
        self.assertNotEqual(breakdown[1]["classification"], "potential_match")

        # When supporting document is uploaded, potential_match becomes awaiting_human_verification
        gaps_with_doc = derive_competency_gaps(
            user_id="u-plumb",
            match_id="m-plumb",
            framework_id="fw-plumb",
            competency_breakdown=breakdown,
            competencies_by_id={c["id"]: c for c in competencies},
            evidence_files=[{"original_filename": "pvc_pipe_work_photo.jpg", "description": "PVC pipe fitting"}],
            framework=frameworks[0],
        )
        self.assertEqual(gaps_with_doc[0]["gap_status"], "awaiting_human_verification")

    def test_skill_deduplication_normalization(self):
        raw = """{
          "identified_skills": [
            {"skill_name": "Pipe Fitting", "category": "Technical Skills", "description": "Fitting water pipes.", "related_activity": "Fitting pipes", "source_excerpt": "I fit pipes", "reason": "Stated"},
            {"skill_name": "pipe-fitting!", "category": "Technical Skills", "description": "Duplicate variant.", "related_activity": "Fitting pipes", "source_excerpt": "I fit pipes", "reason": "Stated"}
          ]
        }"""
        deduped = parse_and_validate_skills(raw)
        self.assertEqual(len(deduped), 1)


if __name__ == "__main__":
    unittest.main()
