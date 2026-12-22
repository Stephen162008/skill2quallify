# Inter-Assessor Agreement & Usability Evaluation Plan

> **Status:** Planned evaluation protocol. No field study has been conducted yet, and SkillBridge makes **no** unverified claims regarding real-world accuracy, assessment speed, or inter-assessor agreement improvement.

## 1. Objective

Measure whether structured rubrics and evidence-based AI assistance in SkillBridge improve **inter-assessor agreement** and affect **assessment completion time** compared to unstructured (unassisted) evaluation of Recognition of Prior Learning (RPL) cases.

## 2. Study Design

- **Cases:** Prepare a balanced set of **12–20 anonymized Electrician RPL case packets** (combining realistic work-history declarations, practical observation transcripts, and checklist records covering clear pass, borderline/missing-evidence, and clear not-yet-competent profiles).
- **Participants:** Recruit **6–10 qualified trade assessors** (minimum 3 assessors per case).
- **Conditions:**
  - **Condition A (Baseline — Unassisted):** Assessors review candidate dossiers and record competency decisions using standard free-form notes without SkillBridge rubrics or AI summaries.
  - **Condition B (Rubric-Assisted):** Assessors use SkillBridge's structured criteria, practical checklists, and evidence-stage labels without AI.
  - **Condition C (Rubric + Advisory AI):** Assessors use SkillBridge with local Ollama evidence summaries and mandatory override reasons.
- **Controlling Memory & Order Effects:**
  - Use a **counterbalanced crossover design** (Latin square) across assessors and split equivalent case sets so no assessor scores the exact same candidate twice under two conditions within a short interval.
  - Randomize case order per assessor to mitigate fatigue and learning effects.

## 3. Metrics

1. **Inter-Assessor Agreement:**
   - **Krippendorff's alpha** (primary metric for 3+ raters and ordinal/nominal competency decisions: `competent`, `more_evidence_needed`, `not_yet_competent`).
   - **Pairwise Cohen's kappa** and exact percentage agreement per criterion.
2. **Assessment Time:**
   - Median and interquartile range (IQR) of time spent per criterion and per full candidate profile.
3. **AI Override & Automation-Bias Check:**
   - Rate at which assessors override AI suggestions when deliberate edge cases (e.g., missing isolation check) are present, plus qualitative review of recorded `override_reason` entries.
4. **Offline Reliability (Field Pilot):**
   - Count of offline-captured drafts successfully synced without duplication or data loss, and rate of version conflicts cleanly resolved.

## 4. Reporting & Limitations

- Always report exact **sample size** (number of assessors, number of cases, number of criteria), confidence intervals, and any excluded/incomplete sessions.
- Acknowledge limitations: simulated or anonymized cases do not fully capture live workshop dynamics; results for the Electrician trade cannot be generalized to other trades without separate validation; illustrative demo criteria must be replaced with verified qualification packs before any formal operational study.
