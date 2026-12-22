from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from backend.app.reports.pdf_builder import InstitutionalPDFBuilder
from backend.app.security.auth import AuthenticatedUser

SUPPORTED_REPORT_TYPES = {
    "candidate-competency": "Candidate Competency Report",
    "qualification-matching": "Qualification Matching Report",
    "competency-gap": "Competency Gap Report",
    "assessor-evaluation": "Assessor Evaluation Report",
    "assessment-summary": "Assessment Summary Report",
    "referral-report": "Referral Tracking Report",
    "certificate-access": "Certificate Access Record",
    "admin-analytics": "Platform Administrator Analytics Report",
}


def generate_report_pdf(
    report_type: str,
    user: AuthenticatedUser,
    *,
    target_user_id: Optional[str] = None,
    assessment_id: Optional[str] = None,
    referral_id: Optional[str] = None,
    certificate_id: Optional[str] = None,
) -> Tuple[bytes, str]:
    """
    Generates any of the 8 institutional PDF reports using RLS-enforced Supabase data.
    Always distinguishes AI-generated potential skills, assessor-verified competencies,
    assessment outcomes, and external Awarding Body certification decisions.
    """
    sb = user.sb
    title = SUPPORTED_REPORT_TYPES[report_type]
    cand_id = target_user_id or (user.id if user.role == "candidate" else None)

    pdf = InstitutionalPDFBuilder(
        title=title,
        subtitle="Skill2Qualify — Recognition of Prior Learning (RPL) Support Record",
    )
    pdf.add_notice_box(
        "IMPORTANT BOUNDARY NOTICE: Skill2Qualify is an RPL support platform and does NOT issue official "
        "certificates. AI-identified skills and semantic matches are unverified suggestions only. "
        "Authorised human assessors verify demonstrated competencies, and recognised Awarding Bodies (AB) "
        "hold sole official certification authority."
    )

    if report_type == "candidate-competency":
        uid = cand_id or user.id
        prof = (sb.select("profiles", filters={"id": f"eq.{uid}"}, limit=1) or [{}])[0]
        cp = (sb.select("candidate_profiles", filters={"user_id": f"eq.{uid}"}, limit=1) or [{}])[0]
        exps = sb.select("experiences", filters={"user_id": f"eq.{uid}"}, order="created_at.desc")
        skills = sb.select("candidate_identified_skills", filters={"user_id": f"eq.{uid}"})
        matches = sb.select("qualification_matches", filters={"user_id": f"eq.{uid}"}, order="overall_score.desc")
        gaps = sb.select("competency_gaps", filters={"user_id": f"eq.{uid}"})
        assessments = sb.select("assessments", filters={"candidate_id": f"eq.{uid}"})
        docs = sb.select("candidate_evidence_files", filters={"user_id": f"eq.{uid}"})

        pdf.add_section("1. Candidate Profile")
        pdf.add_kv_pairs([
            ("Full Name", prof.get("full_name", "")),
            ("Email", prof.get("email", "")),
            ("Primary Trade", cp.get("trade", "Not specified")),
            ("Location", f"{prof.get('district', '')} {prof.get('state', '')} {prof.get('location', '')}".strip() or "Not provided"),
            ("Years of Experience", str(cp.get("years_experience", 0))),
            ("Supporting Documents", f"{len(docs)} uploaded file(s)"),
        ])

        pdf.add_section("2. Submitted Work Experience (Candidate-Provided / Unverified)")
        if exps:
            for e in exps[:8]:
                pdf.add_bullet(
                    f"{e.get('job_role')} ({e.get('experience_type')}, {e.get('duration_months')} months) at {e.get('organisation') or 'Independent'}: {e.get('activities') or e.get('tasks_performed')}"
                )
        else:
            pdf.add_paragraph("No structured experience entries recorded yet.")

        pdf.add_section("3. AI-Identified Potential Skills (Ollama Gemma4:26B — Unverified)")
        if skills:
            for sk in skills[:15]:
                pdf.add_bullet(
                    f"[{sk.get('category')}] {sk.get('skill_name')} — {sk.get('description')} (Assessor review: {sk.get('assessor_review_status', 'pending')})"
                )
        else:
            pdf.add_paragraph("No AI potential skills generated yet.")

        pdf.add_section("4. Semantic Qualification Matches (MiniLM + Python Engine — Preliminary)")
        if matches:
            for m in matches[:5]:
                pdf.add_bullet(
                    f"Classification: {m.get('classification')} | Similarity Score: {round(float(m.get('overall_score', 0)) * 100)}% | "
                    f"Potential: {m.get('matched_count')}, Partial: {m.get('partial_count')}, Unmatched: {m.get('unmatched_count')}"
                )
        else:
            pdf.add_paragraph("No qualification matching run recorded yet.")

        pdf.add_section("5. Competency Gaps Requiring Practical Demonstration")
        if gaps:
            for g in gaps[:10]:
                pdf.add_bullet(f"{g.get('competency_code')} {g.get('competency_title')} [{g.get('gap_status')}]: {g.get('missing_evidence')}")
        else:
            pdf.add_paragraph("No competency gaps logged yet.")

        pdf.add_section("6. Human Assessor Decisions & Outcomes")
        if assessments:
            for a in assessments:
                pdf.add_bullet(
                    f"Status: {a.get('status')} | Signed Off: {'Yes' if a.get('signed_off') else 'No'} | "
                    f"Recommendation: {a.get('overall_recommendation') or 'Pending'} | AB Decision: {a.get('ab_decision_status', 'not_submitted')}"
                )
        else:
            pdf.add_paragraph("No formal human assessment completed yet.")

    elif report_type == "qualification-matching":
        uid = cand_id or user.id
        matches = sb.select("qualification_matches", filters={"user_id": f"eq.{uid}"}, order="overall_score.desc")
        fws = {f["id"]: f for f in sb.select("qualification_frameworks")}
        pdf.add_section("Semantic Qualification Matching Results (MiniLM + Python Matching Engine)")
        pdf.add_paragraph("Note: Semantic similarity scores are preliminary exploration aids, NOT assessment marks or certification eligibility.")
        for m in matches:
            fw = fws.get(m["framework_id"], {})
            pdf.add_section(f"{fw.get('title', 'Qualification')} ({fw.get('qualification_code') or 'Illustrative'})")
            pdf.add_kv_pairs([
                ("NSQF Level", fw.get("level_label") or "Not specified"),
                ("Source Verification", fw.get("source_status_label") or fw.get("verification_status", "")),
                ("Classification", m.get("classification", "")),
                ("Overall Score", f"{round(float(m.get('overall_score', 0)) * 100)}%"),
                ("Embedding Model", m.get("embedding_model", "")),
                ("Assessor Review", m.get("assessor_review_status", "pending")),
            ])
            for comp in (m.get("competency_breakdown") or []):
                pdf.add_bullet(
                    f"{comp.get('competency_code')} {comp.get('competency_title')}: {comp.get('classification')} "
                    f"({round(float(comp.get('combined_score', 0)) * 100)}%) — {comp.get('explanation')}"
                )

    elif report_type == "competency-gap":
        uid = cand_id or user.id
        gaps = sb.select("competency_gaps", filters={"user_id": f"eq.{uid}"})
        pdf.add_section("Skills Yet to Be Demonstrated (Competency Gap Analysis)")
        if not gaps:
            pdf.add_paragraph("No competency gap records found. Run qualification matching first.")
        for g in gaps:
            pdf.add_bullet(
                f"[{g.get('gap_status')}] {g.get('competency_code')} — {g.get('competency_title')} | "
                f"Missing Evidence: {g.get('missing_evidence')} | Required Demonstration: {g.get('demonstration_requirement')}"
            )

    elif report_type in ("assessor-evaluation", "assessment-summary"):
        filt = {"id": f"eq.{assessment_id}"} if assessment_id else {}
        assessments = sb.select("assessments", filters=filt, order="updated_at.desc", limit=1 if assessment_id else 10)
        if not assessments:
            pdf.add_paragraph("No assessment records available for your account.")
        for a in assessments:
            fw = (sb.select("qualification_frameworks", filters={"id": f"eq.{a['framework_id']}"}, limit=1) or [{}])[0]
            cand = (sb.select("profiles", filters={"id": f"eq.{a['candidate_id']}"}, limit=1) or [{}])[0]
            evals = sb.select("competency_evaluations", filters={"assessment_id": f"eq.{a['id']}"})
            comps = {c["id"]: c for c in sb.select("framework_competencies", filters={"framework_id": f"eq.{a['framework_id']}"})}
            pdf.add_section(f"Assessment: {cand.get('full_name') or cand.get('email', '')} — {fw.get('title', '')}")
            pdf.add_kv_pairs([
                ("Qualification Code", fw.get("qualification_code") or "Illustrative demo"),
                ("Framework Version", fw.get("framework_version") or "1.0"),
                ("Assessment Status", a.get("status", "")),
                ("Signed Off by Human Assessor", "Yes" if a.get("signed_off") else "No"),
                ("Total Rubric Score", f"{a.get('total_score') or 'N/A'} / {a.get('max_total_score') or 'N/A'}"),
                ("Overall Recommendation", a.get("overall_recommendation") or "Pending"),
                ("Assessor Summary Comments", a.get("assessor_summary_comments") or "None"),
                ("External AB Decision Status", a.get("ab_decision_status") or "not_submitted"),
            ])
            if report_type == "assessor-evaluation" and evals:
                pdf.add_section("Criterion-Wise Human Evaluation")
                for ev in evals:
                    comp = comps.get(ev["competency_id"], {})
                    pdf.add_bullet(
                        f"{comp.get('code', '')} {comp.get('title', '')} | Human Decision: {ev.get('human_decision') or 'Pending'} | "
                        f"Rubric Level: {ev.get('rubric_level') if ev.get('rubric_level') is not None else 'N/A'}/{ev.get('max_marks', 4)} | "
                        f"Observations: {ev.get('assessor_observations') or 'None'} | Comments: {ev.get('human_comments') or 'None'}"
                    )

    elif report_type == "referral-report":
        filt = {"id": f"eq.{referral_id}"} if referral_id else ({"candidate_id": f"eq.{cand_id}"} if cand_id else {})
        refs = sb.select("referrals", filters=filt, order="referral_date.desc")
        abs_map = {a["id"]: a["name"] for a in sb.select("awarding_bodies")}
        aas_map = {a["id"]: a["name"] for a in sb.select("assessment_agencies")}
        pdf.add_section("External Awarding Body / Assessment Agency Referral Records")
        if not refs:
            pdf.add_paragraph("No referral records found.")
        for r in refs:
            pdf.add_kv_pairs([
                ("Referral Reference", r.get("referral_reference", "")),
                ("Status", r.get("status", "")),
                ("Awarding Body", abs_map.get(r.get("awarding_body_id"), "Not assigned")),
                ("Assessment Agency", aas_map.get(r.get("assessment_agency_id"), "Not assigned")),
                ("External Update", r.get("external_update") or "Awaiting external update"),
                ("Next Action", r.get("next_action") or "None specified"),
            ])

    elif report_type == "certificate-access":
        filt = {"id": f"eq.{certificate_id}"} if certificate_id else ({"candidate_id": f"eq.{cand_id}"} if cand_id else {})
        certs = sb.select("certificates", filters=filt, order="created_at.desc")
        abs_map = {a["id"]: a["name"] for a in sb.select("awarding_bodies")}
        fws_map = {f["id"]: f for f in sb.select("qualification_frameworks")}
        pdf.add_section("Certificate Access & Source Verification Record (NOT an Official Certificate)")
        if not certs:
            pdf.add_paragraph("No certificate records currently logged for this account.")
        for c in certs:
            fw = fws_map.get(c.get("framework_id"), {})
            pdf.add_kv_pairs([
                ("Qualification", f"{fw.get('title', 'N/A')} ({fw.get('level_label') or 'NSQF N/A'})"),
                ("Issuing Awarding Body", abs_map.get(c.get("awarding_body_id"), "Not specified")),
                ("Certificate Number", c.get("certificate_number") or "Pending"),
                ("Issue Date", str(c.get("issue_date") or "Pending")),
                ("AB Certification Decision", c.get("certification_decision_status", "")),
                ("Document Availability", c.get("document_availability", "")),
                ("Source Verification Status", c.get("source_verification_status", "")),
                ("Official Portal URL", c.get("official_portal_url") or "Not provided"),
            ])

    elif report_type == "admin-analytics":
        profiles = sb.select("profiles")
        fws = sb.select("qualification_frameworks")
        abs_rows = sb.select("awarding_bodies")
        aas_rows = sb.select("assessment_agencies")
        exps = sb.select("experiences")
        assessments = sb.select("assessments")
        refs = sb.select("referrals")
        certs = sb.select("certificates")
        skills = sb.select("candidate_identified_skills")

        pdf.add_section("Platform Operations Summary (Live Supabase Data)")
        pdf.add_kv_pairs([
            ("Total Candidates", str(sum(1 for p in profiles if p.get("role") == "candidate"))),
            ("Registered Assessors", str(sum(1 for p in profiles if p.get("role") == "assessor"))),
            ("Approved Active Assessors", str(sum(1 for p in profiles if p.get("role") == "assessor" and p.get("assessor_approved")))),
            ("Active Qualification Frameworks", str(sum(1 for f in fws if f.get("is_active")))),
            ("Awarding Body Records", str(len(abs_rows))),
            ("Assessment Agency Records", str(len(aas_rows))),
            ("Submitted Experience Records", str(len(exps))),
            ("AI Potential Skills Extracted", str(len(skills))),
            ("Assessments Logged", str(len(assessments))),
            ("Assessments Signed Off", str(sum(1 for a in assessments if a.get("signed_off")))),
            ("External Referrals Tracked", str(len(refs))),
            ("Certificate Records Tracked", str(len(certs))),
        ])

    pdf_bytes = pdf.build_bytes()

    # Log report generation in Supabase (best-effort)
    try:
        sb.insert(
            "generated_reports",
            {
                "report_type": report_type,
                "target_user_id": cand_id or user.id,
                "assessment_id": assessment_id,
                "referral_id": referral_id,
                "certificate_id": certificate_id,
                "generated_by": user.id,
                "title": title,
                "metadata": {"byte_size": len(pdf_bytes)},
            },
        )
    except Exception:
        pass

    filename = f"skill2qualify-{report_type}.pdf"
    return pdf_bytes, filename
