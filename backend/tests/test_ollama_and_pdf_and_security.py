import unittest

from backend.app.ai.ollama.extractor import (
    OllamaServiceError,
    check_ollama_status,
    extract_potential_skills,
    parse_and_validate_assessor_feedback,
    parse_and_validate_skills,
)
from backend.app.api.routes import health_check
from backend.app.reports.generators import SUPPORTED_REPORT_TYPES
from backend.app.reports.pdf_builder import InstitutionalPDFBuilder
from backend.app.security.auth import get_current_user
from fastapi import HTTPException


class TestOllamaValidationPDFAndSecurity(unittest.TestCase):
    def test_malformed_json_rejected(self):
        with self.assertRaises(OllamaServiceError):
            parse_and_validate_skills("not valid json {{{")

    def test_valid_skill_json_normalized(self):
        raw = """```json
        {
          "identified_skills": [
            {
              "skill_name": "Garment Stitching",
              "category": "Practical Skills",
              "description": "Operating sewing machines to stitch garments.",
              "related_activity": "Stitching dress materials",
              "reason": "Stated directly in work history."
            }
          ]
        }
        ```"""
        skills = parse_and_validate_skills(raw)
        self.assertEqual(len(skills), 1)
        self.assertEqual(skills[0].category, "Practical Skills")

    def test_assessor_feedback_validation(self):
        raw = """{
          "summary": "Evidence is currently insufficient.",
          "criteria_supported": [],
          "missing_evidence": ["Practical observation notes"],
          "suggested_status": "more_evidence_needed",
          "reasoning": "No checklist items completed.",
          "evidence_references": []
        }"""
        fb = parse_and_validate_assessor_feedback(raw)
        self.assertEqual(fb.suggested_status, "more_evidence_needed")

    def test_pdf_builder_and_8_report_types(self):
        self.assertEqual(len(SUPPORTED_REPORT_TYPES), 8)
        pdf = InstitutionalPDFBuilder("Candidate Competency Report")
        pdf.add_notice_box("Not an official certificate. Awarding Body authority preserved.")
        pdf.add_section("1. Profile")
        pdf.add_kv_pairs([("Candidate", "Ravi"), ("Trade", "Tailor")])
        pdf.add_bullet("AI potential skill: Body measurement (unverified)")
        data = pdf.build_bytes()
        self.assertTrue(data.startswith(b"%PDF-1.4"))
        self.assertIn(b"Awarding Bodies", data)

    def test_auth_rejects_missing_bearer(self):
        with self.assertRaises(HTTPException) as ctx:
            get_current_user(authorization=None)
        self.assertEqual(ctx.exception.status_code, 401)

    def test_health_and_live_ollama_tailor_extraction(self):
        h = health_check()
        self.assertIn("ollama", h)
        self.assertIn("minilm", h)
        status = check_ollama_status()
        if status.get("reachable") and status.get("model_available"):
            skills, duration_ms = extract_potential_skills(
                experience_entries=[
                    {
                        "experience_type": "informal_work",
                        "job_role": "Tailor",
                        "duration_months": 60,
                        "activities": (
                            "I have worked as a tailor for five years. I take body measurements, "
                            "cut fabrics, operate sewing machines, stitch garments and perform alterations."
                        ),
                    }
                ],
                trade="Tailor",
            )
            self.assertGreaterEqual(len(skills), 3)
            self.assertGreater(duration_ms, 0)


if __name__ == "__main__":
    unittest.main()
