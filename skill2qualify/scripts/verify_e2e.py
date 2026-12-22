import os
import sys
import tempfile
import time
from pathlib import Path

# Use an isolated temporary database and upload folder so tests never pollute real data
TMP_DIR = Path(tempfile.mkdtemp(prefix="s2q_e2e_"))
os.environ["S2Q_DB_PATH"] = str(TMP_DIR / "test_s2q.db")
os.environ["S2Q_UPLOAD_DIR"] = str(TMP_DIR / "uploads")
os.environ["OLLAMA_MODEL"] = os.getenv("OLLAMA_MODEL", "qwen2.5vl:7b")

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def main():
    with TestClient(app) as client:
        # Health & Ollama check
        r = client.get("/api/health")
        assert r.status_code == 200
        ai_stat = client.get("/api/ai/status").json()
        print("Ollama status:", ai_stat)
        assert ai_stat["reachable"] is True, "Ollama must be running locally"
        assert ai_stat["model_available"] is True, f"Model {ai_stat['configured_model']} must be installed"

        # Workflow A: Candidate Registration + Duplicate Prevention
        reg_payload = {
            "full_name": "Ravi Kumar",
            "email": "ravi.e2e@example.com",
            "mobile": "9876543210",
            "password": "TestPassword123",
            "state": "Andhra Pradesh",
            "district": "Visakhapatnam",
            "education_level": "10th Pass",
            "preferred_sector": "Electrical",
        }
        r = client.post("/api/auth/register", json=reg_payload)
        assert r.status_code == 201, r.text
        dup = client.post("/api/auth/register", json=reg_payload)
        assert dup.status_code == 409, "Duplicate email must be rejected"
        print("PASS Workflow A: Candidate Registration & Duplicate Prevention")

        # Workflow B: Protected route rejection + Candidate Login
        unauth = client.get("/api/dashboard")
        assert unauth.status_code == 401
        login_res = client.post(
            "/api/auth/login",
            json={"email": "ravi.e2e@example.com", "password": "TestPassword123"},
        )
        assert login_res.status_code == 200, login_res.text
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        print("PASS Workflow B: Protected Routes & Candidate Login")

        # Workflow C: Experience Submission
        exp_payload = {
            "experience_type": "employment",
            "title": "Electrician Assistant",
            "organisation": "Local Residential Electrical Contractor",
            "occupation": "Electrician",
            "duration_months": 48,
            "start_date": "2022-01",
            "end_date": "2025-12",
            "activities": "Installed single-phase concealed conduit wiring, wired lighting and 16A power sockets, mounted MCB and RCCB distribution boards, checked earthing continuity, and diagnosed open-circuit and loose-neutral faults.",
            "tools_used": "Digital multimeter, insulated pliers, wire stripper, neon tester, screwdriver set",
            "skills_applied": "Domestic wiring, MCB installation, RCCB testing, electrical safety, fault finding",
            "responsibilities": "Isolated main supply before starting repairs, tested circuits with multimeter, and explained completed repairs to homeowners.",
        }
        exp_res = client.post("/api/experiences", json=exp_payload, headers=headers)
        assert exp_res.status_code == 201, exp_res.text
        exp_id = exp_res.json()["experience"]["id"]
        print(f"PASS Workflow C: Experience Submission (id={exp_id})")

        # Workflow D: Evidence Upload (validation + authenticated download)
        bad_file = client.post(
            "/api/evidence",
            headers=headers,
            files={"file": ("script.exe", b"MZ...", "application/octet-stream")},
        )
        assert bad_file.status_code == 400, "Disallowed file type must be rejected"

        good_file = client.post(
            "/api/evidence",
            headers=headers,
            data={
                "experience_id": str(exp_id),
                "evidence_type": "experience_letter",
                "description": "Contractor work summary letter",
            },
            files={"file": ("work-letter.pdf", b"%PDF-1.4 sample test evidence", "application/pdf")},
        )
        assert good_file.status_code == 201, good_file.text
        ev = good_file.json()["evidence"]
        assert ev["verification_status"] == "submitted"
        dl_unauth = client.get(f"/api/evidence/{ev['id']}/download")
        assert dl_unauth.status_code == 401
        dl_ok = client.get(f"/api/evidence/{ev['id']}/download", headers=headers)
        assert dl_ok.status_code == 200
        print(f"PASS Workflow D: Evidence Upload & Authenticated Download (id={ev['id']})")

        # Workflow E & F: Live Ollama Skill Identification + Qualification Mapping
        t0 = time.time()
        ai_res = client.post("/api/ai/identify-skills", headers=headers)
        elapsed = time.time() - t0
        assert ai_res.status_code == 200, ai_res.text
        ai_data = ai_res.json()
        skills = ai_data["skills"]
        matches = ai_data["qualification_matches"]
        assert len(skills) >= 3, f"Expected >= 3 skills, got {len(skills)}"
        assert len(matches) >= 1
        top_match = matches[0]
        assert "electrician" in top_match["title"].lower(), f"Expected Electrician top match, got {top_match['title']}"
        print(
            f"PASS Workflow E: Live Ollama ({ai_data['model_used']}) identified {len(skills)} potential skills in {elapsed:.2f}s"
        )
        print(
            f"PASS Workflow F: Top qualification match = '{top_match['title']}' (score={top_match['match_score']}, matched={len(top_match['matched_skills'])} skills)"
        )

        # Workflow G: Candidate Dashboard aggregated real data
        dash = client.get("/api/dashboard", headers=headers)
        assert dash.status_code == 200
        dj = dash.json()
        assert dj["summary"]["experience_count"] == 1
        assert dj["summary"]["evidence_count"] == 1
        assert dj["summary"]["skills_count"] == len(skills)
        assert dj["progress"]["completed_steps"] == 5
        print("PASS Workflow G: Candidate Dashboard displays real SQLite data (5/5 steps complete)")

        # Workflow H: Experience Edit -> Stale Flag -> Skill Feedback -> Delete Evidence & Experience
        updated_payload = {**exp_payload, "duration_months": 60}
        upd = client.put(f"/api/experiences/{exp_id}", json=updated_payload, headers=headers)
        assert upd.status_code == 200
        dash_stale = client.get("/api/dashboard", headers=headers).json()
        assert dash_stale["summary"]["has_stale_results"] is True

        fb = client.patch(
            f"/api/skills/{skills[0]['id']}/feedback",
            json={"candidate_feedback": "accurate", "feedback_note": "Performed this daily"},
            headers=headers,
        )
        assert fb.status_code == 200

        del_ev = client.delete(f"/api/evidence/{ev['id']}", headers=headers)
        assert del_ev.status_code == 200
        del_exp = client.delete(f"/api/experiences/{exp_id}", headers=headers)
        assert del_exp.status_code == 200
        print("PASS Workflow H: Experience Edit, Stale Detection, Skill Feedback, and Delete")
        print("\nALL 8 WORKFLOWS (A-H) PASSED SUCCESSFULLY.")


if __name__ == "__main__":
    main()
