import unittest

from backend.app.ai.calibration import (
    compute_cohens_kappa,
    compute_fleiss_kappa,
    compute_percentage_agreement,
    evaluate_calibration_case,
)


class TestAssessorCalibration(unittest.TestCase):
    def test_perfect_agreement_and_cohens_kappa(self):
        codes = ["PC1", "PC2", "PC3", "PC4"]
        a = {"PC1": "competent", "PC2": "competent", "PC3": "not_yet_competent", "PC4": "not_yet_competent"}
        b = dict(a)
        self.assertEqual(compute_percentage_agreement(a, b, codes), 1.0)
        self.assertEqual(compute_cohens_kappa(a, b, codes), 1.0)

    def test_partial_disagreement_and_fleiss_kappa(self):
        codes = ["PC1", "PC2", "PC3", "PC4"]
        subs = [
            {"assessor_id": "a1", "pc_decisions": {"PC1": "competent", "PC2": "competent", "PC3": "not_yet_competent", "PC4": "not_yet_competent"}},
            {"assessor_id": "a2", "pc_decisions": {"PC1": "competent", "PC2": "competent", "PC3": "not_yet_competent", "PC4": "competent"}},
            {"assessor_id": "a3", "pc_decisions": {"PC1": "competent", "PC2": "competent", "PC3": "not_yet_competent", "PC4": "not_yet_competent"}},
        ]
        ref = {"PC1": "competent", "PC2": "competent", "PC3": "not_yet_competent", "PC4": "not_yet_competent"}
        result = evaluate_calibration_case(item_codes=codes, submissions=subs, reference_decisions=ref)

        self.assertEqual(result["raters_count"], 3)
        self.assertIsNotNone(result["fleiss_kappa"])
        self.assertGreater(result["fleiss_kappa"], 0.6)
        # Disagreement detected specifically on PC4
        self.assertEqual(len(result["disagreements"]), 1)
        self.assertEqual(result["disagreements"][0]["pc_code"], "PC4")
        # Reference agreement for a1 and a3 is 1.0, for a2 is 0.75
        self.assertEqual(result["vs_reference"][0]["percentage_agreement"], 1.0)
        self.assertEqual(result["vs_reference"][1]["percentage_agreement"], 0.75)


if __name__ == "__main__":
    unittest.main()
