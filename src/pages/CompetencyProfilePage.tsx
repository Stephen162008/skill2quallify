import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Printer, ArrowLeft, ShieldCheck, AlertCircle } from 'lucide-react';
import { AppLayout } from '../components/Layout';
import {
  AssessmentStatusBadge,
  EvidenceStageBadge,
  FrameworkSourceBadge,
  HumanDecisionBadge,
} from '../components/StatusBadges';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type {
  Assessment,
  AssessmentAuditLog,
  CandidateProfile,
  CompetencyEvaluation,
  FrameworkCompetency,
  Profile,
  QualificationFramework,
} from '../types/database';

export function CompetencyProfilePage() {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const { profile } = useAuth();

  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [candidate, setCandidate] = useState<Pick<Profile, 'id' | 'full_name' | 'email' | 'location'> | null>(null);
  const [assessor, setAssessor] = useState<Pick<Profile, 'id' | 'full_name' | 'email'> | null>(null);
  const [candidateProfile, setCandidateProfile] = useState<CandidateProfile | null>(null);
  const [framework, setFramework] = useState<QualificationFramework | null>(null);
  const [competencies, setCompetencies] = useState<FrameworkCompetency[]>([]);
  const [evaluations, setEvaluations] = useState<Record<string, CompetencyEvaluation>>({});
  const [auditLogs, setAuditLogs] = useState<AssessmentAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!assessmentId) return;
      setLoading(true);
      setError(null);
      try {
        const { data: aRow, error: aErr } = await supabase
          .from('assessments')
          .select('*')
          .eq('id', assessmentId)
          .single();
        if (aErr) throw aErr;
        const a = aRow as Assessment;

        const [
          { data: cand },
          { data: assr },
          { data: cp },
          { data: fw },
          { data: comps },
          { data: evals },
          { data: logs },
        ] = await Promise.all([
          supabase.from('profiles').select('id, full_name, email, location').eq('id', a.candidate_id).maybeSingle(),
          supabase.from('profiles').select('id, full_name, email').eq('id', a.assessor_id).maybeSingle(),
          supabase.from('candidate_profiles').select('*').eq('user_id', a.candidate_id).maybeSingle(),
          supabase.from('qualification_frameworks').select('*').eq('id', a.framework_id).single(),
          supabase
            .from('framework_competencies')
            .select('*')
            .eq('framework_id', a.framework_id)
            .order('sort_order', { ascending: true }),
          supabase.from('competency_evaluations').select('*').eq('assessment_id', assessmentId),
          supabase
            .from('assessment_audit_logs')
            .select('*')
            .eq('assessment_id', assessmentId)
            .order('created_at', { ascending: false })
            .limit(20),
        ]);

        const evalMap: Record<string, CompetencyEvaluation> = {};
        for (const e of (evals || []) as CompetencyEvaluation[]) {
          evalMap[e.competency_id] = e;
        }

        setAssessment(a);
        setCandidate(cand);
        setAssessor(assr);
        setCandidateProfile(cp as CandidateProfile | null);
        setFramework(fw as QualificationFramework);
        setCompetencies((comps || []) as FrameworkCompetency[]);
        setEvaluations(evalMap);
        setAuditLogs((logs || []) as AssessmentAuditLog[]);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load this competency profile. You may not have permission to view it.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [assessmentId]);

  const backLink =
    profile?.role === 'admin'
      ? '/admin'
      : profile?.role === 'assessor'
      ? `/assessor/assessment/${assessmentId}`
      : '/candidate';

  return (
    <AppLayout
      title="Competency profile"
      actions={
        <div className="flex items-center gap-2">
          <Link
            to={backLink}
            className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[13px] text-[#111827] inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4 text-[#6B7487]" strokeWidth={1.5} />
            <span>Back</span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" strokeWidth={1.5} />
            <span>Print / Save PDF</span>
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#4B5565]">
          Loading competency profile...
        </div>
      ) : error || !assessment || !framework ? (
        <div className="bg-white rounded-[12px] border border-[#FECACA] p-6 text-[14px] text-[#B91C1C] flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>{error || 'Competency profile not found.'}</span>
        </div>
      ) : (
        <article className="print-sheet max-w-[960px] mx-auto bg-white rounded-[14px] border border-[#111827]/12 shadow-[0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden">
          {/* Mandatory non-certification banner */}
          <div className="px-6 py-3 bg-[#FFFBEB] border-b border-[#FDE68A] text-[13px] font-medium text-[#92400E]">
            Assessment recommendation for human review. This is not an official certificate.
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {/* Header metadata */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#111827]/10">
              <div>
                <div className="text-[12px] font-mono text-[#6B7487]">
                  SkillBridge RPL Competency Profile · ID {assessment.id.slice(0, 8)}
                </div>
                <h1 className="text-[24px] font-medium text-[#111827] mt-1">
                  {candidate?.full_name || candidate?.email || 'Candidate'}
                </h1>
                <div className="text-[14px] text-[#4B5565] mt-1">
                  Trade: <strong className="font-medium text-[#111827]">{candidateProfile?.trade || framework.trade}</strong>
                  {candidateProfile ? ` · ${candidateProfile.years_experience} years declared experience` : ''}
                  {candidate?.location ? ` · ${candidate.location}` : ''}
                </div>
              </div>

              <div className="text-right space-y-1.5">
                <div className="flex items-center justify-end gap-2">
                  <AssessmentStatusBadge status={assessment.status} />
                  {assessment.signed_off && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-[12px] font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Assessor signed off</span>
                    </span>
                  )}
                </div>
                <div className="text-[12px] text-[#6B7487] tabular-nums">
                  {assessment.signed_off_at
                    ? `Signed off: ${new Date(assessment.signed_off_at).toLocaleDateString()}`
                    : `Last updated: ${new Date(assessment.updated_at).toLocaleDateString()}`}
                </div>
                {assessor && (
                  <div className="text-[12px] text-[#4B5565]">
                    Assessor: {assessor.full_name || assessor.email}
                  </div>
                )}
              </div>
            </div>

            {/* Framework info */}
            <section className="p-4 rounded-[10px] bg-[#F5F7FA] border border-[#111827]/10 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[15px] font-medium text-[#111827]">{framework.title}</div>
                <FrameworkSourceBadge
                  isVerified={framework.is_verified}
                  label={framework.source_status_label}
                />
              </div>
              {framework.is_verified ? (
                <div className="text-[12px] text-[#4B5565] font-mono">
                  Source: {framework.source_name || '—'} · Code: {framework.qualification_code || '—'} · Version:{' '}
                  {framework.framework_version || '—'} · Level: {framework.level_label || '—'}
                </div>
              ) : (
                <div className="text-[12px] text-[#6B7487]">
                  Illustrative demo criteria used for prototype evaluation. Official qualification code, source, version, and level are intentionally omitted until verified framework data is configured.
                </div>
              )}
            </section>

            {/* Overall recommendation & training areas */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-[10px] border border-[#111827]/10">
                <div className="text-[13px] font-medium text-[#111827]">
                  Assessor overall recommendation
                </div>
                <p className="text-[14px] text-[#4B5565] mt-1">
                  {assessment.overall_recommendation || 'Pending final assessor recommendation.'}
                </p>
                {assessment.assessor_summary_comments && (
                  <p className="text-[13px] text-[#4B5565] mt-2 pt-2 border-t border-[#111827]/10">
                    {assessment.assessor_summary_comments}
                  </p>
                )}
              </div>

              <div className="p-4 rounded-[10px] border border-[#111827]/10">
                <div className="text-[13px] font-medium text-[#111827]">
                  Areas needing further assessment or training
                </div>
                {(assessment.areas_for_further_training || []).length > 0 ? (
                  <ul className="list-disc pl-5 mt-1.5 space-y-1 text-[13px] text-[#4B5565]">
                    {assessment.areas_for_further_training.map((area, i) => (
                      <li key={i}>{area}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[13px] text-[#6B7487] mt-1">None recorded.</p>
                )}
              </div>
            </section>

            {/* Competency breakdown */}
            <section className="space-y-4">
              <h2 className="text-[16px] font-medium text-[#111827]">
                Competency-by-competency assessment
              </h2>

              {competencies.map((comp) => {
                const ev = evaluations[comp.id];
                const totalChecks = comp.practical_checklist.length;
                const passedChecks = comp.practical_checklist.filter(
                  (item) => ev?.checklist_results?.[item.id]
                ).length;

                return (
                  <div
                    key={comp.id}
                    className="print-break-inside-avoid rubric-rail border-l-[#1E40AF] rounded-r-[10px] border border-[#111827]/10 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px] text-[#6B7487]">{comp.code}</span>
                          <EvidenceStageBadge stage={ev?.evidence_stage || 'self_declared'} />
                        </div>
                        <h3 className="text-[15px] font-medium text-[#111827] mt-0.5">
                          {comp.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        {ev?.human_score !== null && ev?.human_score !== undefined && (
                          <span className="font-mono text-[13px] text-[#111827] tabular-nums">
                            {ev.human_score}/100
                          </span>
                        )}
                        <HumanDecisionBadge decision={ev?.human_decision || null} />
                      </div>
                    </div>

                    <div className="text-[13px] text-[#4B5565] space-y-1.5">
                      <div>
                        <span className="font-medium text-[#111827]">Practical checklist: </span>
                        <span className="tabular-nums">
                          {passedChecks} of {totalChecks} items observed
                        </span>
                      </div>
                      {ev?.assessor_observations && (
                        <div>
                          <span className="font-medium text-[#111827]">Assessor observations: </span>
                          {ev.assessor_observations}
                        </div>
                      )}
                      {ev?.human_comments && (
                        <div>
                          <span className="font-medium text-[#111827]">Assessor comments: </span>
                          {ev.human_comments}
                        </div>
                      )}
                      {ev?.overrode_ai && ev.override_reason && (
                        <div className="p-2 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[12px] text-[#92400E]">
                          <strong className="font-medium">Assessor override reason: </strong>
                          {ev.override_reason}
                        </div>
                      )}
                    </div>

                    {ev?.ai_feedback && (
                      <div className="p-3 rounded-[8px] bg-[#EFF6FF]/60 border border-[#BFDBFE] text-[12px] space-y-1">
                        <div className="font-medium text-[#1E40AF]">
                          AI-assisted feedback (advisory only · suggested: {ev.ai_feedback.suggested_status})
                        </div>
                        <p className="text-[#4B5565]">{ev.ai_feedback.summary}</p>
                        {ev.ai_feedback.missing_evidence.length > 0 && (
                          <div className="text-[#92400E]">
                            Flagged gaps: {ev.ai_feedback.missing_evidence.join('; ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>

            {/* Audit trail (visible to assessor and admin) */}
            {auditLogs.length > 0 && (
              <section className="no-print pt-4 border-t border-[#111827]/10 space-y-2">
                <h2 className="text-[14px] font-medium text-[#111827]">
                  Audit log (recent events)
                </h2>
                <div className="divide-y divide-[#111827]/10 border border-[#111827]/10 rounded-[8px] text-[12px]">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[#1E40AF]">{log.event_type}</span>
                        <span className="text-[#6B7487]"> · {log.actor_role}</span>
                      </div>
                      <span className="font-mono text-[#6B7487] tabular-nums">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <footer className="pt-4 border-t border-[#111827]/10 text-[12px] text-[#6B7487] flex flex-wrap justify-between gap-2">
              <span>Assessment recommendation for human review. This is not an official certificate.</span>
              <span>SkillBridge Prototype</span>
            </footer>
          </div>
        </article>
      )}
    </AppLayout>
  );
}
