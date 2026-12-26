from __future__ import annotations

from datetime import datetime, timezone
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


def _resolve_candidate_summary(
    prof: Dict[str, Any],
    cp: Dict[str, Any],
    exps: List[Dict[str, Any]],
) -> Dict[str, str]:
    """
    Single consistent candidate summary resolver used across all candidate PDF reports
    so duration, trade, and location always reconcile with the Dashboard.
    """
    total_months = sum(max(0, int(e.get("duration_months") or 0)) for e in exps)
    cp_years = float(cp.get("years_experience") or 0)
    if total_months > 0:
        years_val = round(total_months / 12.0, 1)
        duration_label = f"{years_val} years ({total_months} months from {len(exps)} experience record(s))"
    elif cp_years > 0:
        duration_label = f"{cp_years} years (from profile declaration)"
    else:
        duration_label = "0 years (not yet declared)"

    # Location: combine profile fields, falling back to latest submitted experience location
    prof_loc_parts = [
        str(prof.get("location") or "").strip(),
        str(prof.get("district") or "").strip(),
        str(prof.get("state") or "").strip(),
    ]
    prof_loc = ", ".join(p for p in prof_loc_parts if p)
    exp_loc = next((str(e.get("location") or "").strip() for e in exps if str(e.get("location") or "").strip()), "")
    effective_loc = prof_loc or exp_loc or "Not provided"

    trade = str(cp.get("trade") or "").strip()
    if not trade and exps:
        trade = str(exps[0].get("occupation") or exps[0].get("job_role") or "").strip()

    return {
        "full_name": str(prof.get("full_name") or "Not provided"),
        "email": str(prof.get("email") or "Not provided"),
        "phone": str(prof.get("phone") or "Not provided"),
        "trade": trade or "Not specified",
        "location": effective_loc,
        "duration": duration_label,
    }


def _fw_source_label(fw: Dict[str, Any]) -> str:
    if fw.get("source_status_label"):
        return str(fw["source_status_label"])
    vs = fw.get("verification_status")
    if vs == "ab_verified":
        return "Verified Awarding Body qualification"
    if vs == "public_reference_verified" or fw.get("is_verified"):
        return "Public NQR/SSC catalog reference (rubric illustrative)"
    return "Illustrative demo criteria (not an official qualification)"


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
    generated_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    pdf = InstitutionalPDFBuilder(
        title=title,
        subtitle="Skill2Qualify — Recognition of Prior Learning (RPL) Support Record",
    )
    pdf.add_notice_box(
        "IMPORTANT BOUNDARY NOTICE: Skill2Qualify is an RPL support platform and does NOT issue official "
        "certificates. AI-identified skills and semantic matches are preliminary unverified suggestions only. "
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
        fws_map = {f["id"]: f for f in sb.select("qualification_frameworks")}
        abs_map = {a["id"]: a["name"] for a in sb.select("awarding_bodies")}

        summary = _resolve_candidate_summary(prof, cp, exps)
        has_stale = any(s.get("is_stale") for s in skills) or any(m.get("is_stale") for m in matches)

        if has_stale:
            pdf.add_notice_box(
                "DATA FRESHNESS NOTE: Experience or profile details were updated after the last AI skill/matching run. "
                "Re-run Skills Identified and Semantic Matching in the portal for refreshed suggestions."
            )

        pdf.add_section("1. Candidate Profile & Report Metadata")
        pdf.add_kv_pairs([
            ("Report Generated", generated_iso),
            ("Full Name", summary["full_name"]),
            ("Email", summary["email"]),
            ("Primary Trade", summary["trade"]),
            ("Location", summary["location"]),
            ("Experience Duration", summary["duration"]),
            ("Supporting Documents", f"{len(docs)} uploaded file(s) (candidate-submitted, unverified unless assessor-verified)"),
            ("Summary Counts", f"{len(exps)} experience(s) | {len(skills)} AI potential skill(s) | {len(matches)} qualification match(es) | {len(gaps)} competency gap(s)"),
        ])

        pdf.add_section(f"2. Submitted Work Experience ({len(exps)} Record(s) — Candidate-Provided / Unverified)")
        if exps:
            for e in exps:
                tech = f" | Techniques: {e.get('techniques_applied')}" if e.get("techniques_applied") else ""
                tools = f" | Tools: {e.get('tools_used')}" if e.get("tools_used") else ""
                loc = f" | Location: {e.get('location')}" if e.get("location") else ""
                orig = str(e.get("original_activities") or "").strip()
                act = str(e.get("activities") or e.get("tasks_performed") or "").strip()
                orig_note = f" | Original candidate note: {orig}" if orig and orig != act else ""
                pdf.add_bullet(
                    f"{e.get('job_role')} ({e.get('experience_type')}, {e.get('duration_months')} months) "
                    f"at {e.get('organisation') or 'Independent'}{loc}: {act}{orig_note}{tools}{tech}"
                )
        else:
            pdf.add_paragraph("No structured experience entries recorded yet.")

        pdf.add_section(f"3. AI-Identified Potential Skills ({len(skills)} Skill(s) — Ollama Gemma4:26B, Unverified)")
        if skills:
            for sk in skills:
                excerpt = sk.get("source_excerpt") or sk.get("related_activity") or ""
                excerpt_txt = f" | Source statement: \"{excerpt}\"" if excerpt else ""
                fb = sk.get("candidate_feedback") or ""
                fb_txt = f" | Candidate feedback: {fb}" if fb else ""
                pdf.add_bullet(
                    f"[{sk.get('category')}] {sk.get('skill_name')} — {sk.get('description')}"
                    f"{excerpt_txt}{fb_txt} (Assessor review: {sk.get('assessor_review_status', 'pending')})"
                )
        else:
            pdf.add_paragraph("No AI potential skills generated yet.")

        pdf.add_section(f"4. Semantic Qualification Matches ({len(matches)} Pathway(s) — Preliminary Advisory Only)")
        if matches:
            for m in matches:
                fw = fws_map.get(m.get("framework_id"), {})
                fw_title = fw.get("title") or "Qualification"
                fw_code = fw.get("qualification_code") or "Illustrative Demo"
                nsqf = fw.get("level_label") or "NSQF unspecified"
                ab_name = abs_map.get(fw.get("awarding_body_id"), "Not specified")
                source_lbl = _fw_source_label(fw)
                pdf.add_bullet(
                    f"{fw_title} ({fw_code} | {nsqf} | Source: {source_lbl} | AB Ref: {ab_name}) — "
                    f"Classification: {str(m.get('classification', '')).replace('_', ' ')} | "
                    f"Overall Alignment: {round(float(m.get('overall_score', 0)) * 100)}% | "
                    f"Potential: {m.get('matched_count')}, Partial: {m.get('partial_count')}, Unmatched: {m.get('unmatched_count')}"
                )
        else:
            pdf.add_paragraph("No qualification matching run recorded yet.")

        pdf.add_section(f"5. Competency Gaps Requiring Practical Demonstration ({len(gaps)} Item(s))")
        if gaps:
            for g in gaps:
                fw = fws_map.get(g.get("framework_id"), {})
                fw_tag = f"{fw.get('title', 'Qualification')} ({fw.get('qualification_code') or 'Illustrative'})"
                pdf.add_bullet(
                    f"[{str(g.get('gap_status', '')).replace('_', ' ')}] {g.get('competency_code')} {g.get('competency_title')} "
                    f"({fw_tag}) — {g.get('missing_evidence')} | Required: {g.get('demonstration_requirement')}"
                )
        else:
            pdf.add_paragraph("No competency gaps logged yet.")

        pdf.add_section(f"6. Human Assessor Decisions & Outcomes ({len(assessments)} Assessment(s))")
        if assessments:
            for a in assessments:
                fw = fws_map.get(a.get("framework_id"), {})
                pdf.add_bullet(
                    f"{fw.get('title', 'Assessment')} | Status: {a.get('status')} | "
                    f"Signed Off by Human Assessor: {'Yes' if a.get('signed_off') else 'No'} | "
                    f"Recommendation: {a.get('overall_recommendation') or 'Pending'} | "
                    f"External AB Decision: {a.get('ab_decision_status', 'not_submitted')}"
                )
        else:
            pdf.add_paragraph("No formal human assessment completed yet.")

    elif report_type == "qualification-matching":
        uid = cand_id or user.id
        prof = (sb.select("profiles", filters={"id": f"eq.{uid}"}, limit=1) or [{}])[0]
        cp = (sb.select("candidate_profiles", filters={"user_id": f"eq.{uid}"}, limit=1) or [{}])[0]
        exps = sb.select("experiences", filters={"user_id": f"eq.{uid}"}, order="created_at.desc")
        matches = sb.select("qualification_matches", filters={"user_id": f"eq.{uid}"}, order="overall_score.desc")
        fws = {f["id"]: f for f in sb.select("qualification_frameworks")}
        abs_map = {a["id"]: a["name"] for a in sb.select("awarding_bodies")}
        summary = _resolve_candidate_summary(prof, cp, exps)

        pdf.add_section("Candidate & Matching Context")
        pdf.add_kv_pairs([
            ("Report Generated", generated_iso),
            ("Candidate", summary["full_name"]),
            ("Primary Trade", summary["trade"]),
            ("Experience Duration", summary["duration"]),
            ("Location", summary["location"]),
            ("Total Pathways Evaluated", str(len(matches))),
        ])
        pdf.add_paragraph("Note: Semantic similarity scores are preliminary exploration aids, NOT assessment marks or certification eligibility.")
        if not matches:
            pdf.add_paragraph("No semantic qualification matches recorded yet.")
        for m in matches:
            fw = fws.get(m["framework_id"], {})
            ab_name = abs_map.get(fw.get("awarding_body_id"), "Not specified")
            pdf.add_section(f"{fw.get('title', 'Qualification')} ({fw.get('qualification_code') or 'Illustrative Demo'})")
            pdf.add_kv_pairs([
                ("NSQF Level", fw.get("level_label") or "Not specified"),
                ("Awarding Body Reference", ab_name),
                ("Source Status", _fw_source_label(fw)),
                ("Classification", str(m.get("classification", "")).replace("_", " ")),
                ("Overall Score", f"{round(float(m.get('overall_score', 0)) * 100)}% (Potential: {m.get('matched_count')}, Partial: {m.get('partial_count')}, Unmatched: {m.get('unmatched_count')})"),
                ("Embedding Model", m.get("embedding_model", "")),
                ("Assessor Review", m.get("assessor_review_status", "pending")),
            ])
            for comp in (m.get("competency_breakdown") or []):
                pdf.add_bullet(
                    f"{comp.get('competency_code')} {comp.get('competency_title')}: {str(comp.get('classification', '')).replace('_', ' ')} "
                    f"({round(float(comp.get('combined_score', 0)) * 100)}%) — {comp.get('explanation')}"
                )

    elif report_type == "competency-gap":
        uid = cand_id or user.id
        prof = (sb.select("profiles", filters={"id": f"eq.{uid}"}, limit=1) or [{}])[0]
        cp = (sb.select("candidate_profiles", filters={"user_id": f"eq.{uid}"}, limit=1) or [{}])[0]
        exps = sb.select("experiences", filters={"user_id": f"eq.{uid}"}, order="created_at.desc")
        gaps = sb.select("competency_gaps", filters={"user_id": f"eq.{uid}"})
        fws = {f["id"]: f for f in sb.select("qualification_frameworks")}
        summary = _resolve_candidate_summary(prof, cp, exps)

        pdf.add_section(f"Skills Yet to Be Demonstrated ({len(gaps)} Item(s))")
        pdf.add_kv_pairs([
            ("Report Generated", generated_iso),
            ("Candidate", summary["full_name"]),
            ("Primary Trade", summary["trade"]),
            ("Experience Duration", summary["duration"]),
            ("Location", summary["location"]),
        ])
        if not gaps:
            pdf.add_paragraph("No competency gap records found. Run qualification matching first.")
        for g in gaps:
            fw = fws.get(g.get("framework_id"), {})
            fw_label = f"{fw.get('title', 'Qualification')} ({fw.get('qualification_code') or 'Illustrative Demo'} — {_fw_source_label(fw)})"
            pdf.add_bullet(
                f"[{str(g.get('gap_status', '')).replace('_', ' ')}] {g.get('competency_code')} — {g.get('competency_title')} | "
                f"Qualification: {fw_label} | Closest Skill: {g.get('matched_skill_name') or 'None'} ({round(float(g.get('similarity_score', 0)) * 100)}%) | "
                f"Gap Detail: {g.get('missing_evidence')} | Required Demonstration: {g.get('demonstration_requirement')}"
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
                ("Report Generated", generated_iso),
                ("Qualification Code", fw.get("qualification_code") or "Illustrative demo"),
                ("Source Status", _fw_source_label(fw)),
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
            pc_evals = sb.select("pc_evaluations", filters={"assessment_id": f"eq.{a['id']}"})
            if pc_evals:
                pcs_map = {p["id"]: p for p in sb.select("performance_criteria", filters={"framework_id": f"eq.{a['framework_id']}"})}
                pdf.add_section(f"Performance Criteria (PC-Level) Evaluation ({len(pc_evals)} PC(s))")
                for pe in pc_evals:
                    pc = pcs_map.get(pe.get("pc_id"), {})
                    marks_txt = f" | Marks: {pe.get('marks_awarded')}/{pe.get('max_marks')}" if pe.get("marks_awarded") is not None else ""
                    pdf.add_bullet(
                        f"{pc.get('pc_code', 'PC')} — {pc.get('official_wording', '')} | Decision: {str(pe.get('decision', '')).replace('_', ' ')}"
                        f"{marks_txt} | Evidence: {pe.get('evidence_reference') or 'Direct observation'} | Remarks: {pe.get('assessor_remarks') or 'None'}"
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
            ("Report Generated", generated_iso),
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
