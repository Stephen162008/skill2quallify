import { useState } from 'react';
import { Eye, CheckCircle2, XCircle, AlertCircle, BookOpen, ExternalLink } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type {
  AssessmentAgency,
  AwardingBody,
  CandidateEvidenceFile,
  CandidateIdentifiedSkill,
  ExperienceRecord,
  ExtendedFrameworkCompetency,
  ExtendedProfile,
  ExtendedQualificationFramework,
  QualificationMatch,
} from '../../types/platform';

export function AssessorExperienceReview({
  candidates,
  experiences,
  selectedCandidateId,
  onSelectCandidate,
}: {
  candidates: ExtendedProfile[];
  experiences: ExperienceRecord[];
  selectedCandidateId: string;
  onSelectCandidate: (id: string) => void;
}) {
  const filtered = selectedCandidateId
    ? experiences.filter((e) => e.user_id === selectedCandidateId)
    : experiences;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-medium text-[#111827]">Assigned Candidate Experience Review</h2>
          <p className="text-[13px] text-[#475569] mt-0.5">All experience entries remain candidate-provided claims until verified through evidence and practical assessment.</p>
        </div>
        <select
          value={selectedCandidateId}
          onChange={(e) => onSelectCandidate(e.target.value)}
          className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white"
        >
          <option value="">All assigned candidates ({candidates.length})</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>{c.full_name || c.email}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[13px] text-[#475569]">
          No structured experience records submitted yet for the selected candidate(s).
        </div>
      ) : (
        filtered.map((exp) => {
          const cand = candidates.find((c) => c.id === exp.user_id);
          return (
            <div key={exp.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-2 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-medium text-[#111827] text-[15px]">{exp.job_role}</span>
                  <span className="ml-2 text-[12px] text-[#64748B]">— {cand?.full_name || cand?.email}</span>
                </div>
                <span className="px-2 py-0.5 rounded-[6px] bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] text-[11px] font-medium">
                  Self-declared · {exp.duration_months} mo
                </span>
              </div>
              <div className="text-[12px] text-[#64748B]">
                {exp.experience_type.replace(/_/g, ' ')} · {exp.organisation || 'Independent'} {exp.location ? `· ${exp.location}` : ''}
              </div>
              <p className="text-[#334155] leading-relaxed">{exp.activities || exp.tasks_performed}</p>
              {exp.tools_used && <div className="text-[12px] text-[#475569]"><strong>Tools:</strong> {exp.tools_used}</div>}
              {exp.techniques_applied && <div className="text-[12px] text-[#475569]"><strong>Techniques:</strong> {exp.techniques_applied}</div>}
            </div>
          );
        })
      )}
    </div>
  );
}

export function AssessorEvidenceSection({
  assessorId,
  candidates,
  docs,
  competencies,
  onReload,
  onBanner,
}: {
  assessorId: string;
  candidates: ExtendedProfile[];
  docs: CandidateEvidenceFile[];
  competencies: ExtendedFrameworkCompetency[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [remarksByDoc, setRemarksByDoc] = useState<Record<string, string>>({});
  const [compByDoc, setCompByDoc] = useState<Record<string, string>>({});

  const openDoc = async (doc: CandidateEvidenceFile) => {
    const bucket = doc.storage_path.startsWith('candidate/') ? 'assessment-evidence' : 'candidate-documents';
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(doc.storage_path, 300);
    if (error || !data?.signedUrl) {
      onBanner({ type: 'error', text: 'Could not open private evidence file.' });
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const handleReviewDoc = async (doc: CandidateEvidenceFile, status: 'verified' | 'submitted', requestMore: boolean) => {
    const remarks = remarksByDoc[doc.id] || '';
    const linkedComp = compByDoc[doc.id] || null;
    const { error } = await supabase
      .from('candidate_evidence_files')
      .update({
        verification_status: status,
        assessor_remarks: remarks,
        linked_competency_id: linkedComp,
        reviewed_by: assessorId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', doc.id);

    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }

    if (requestMore) {
      await supabase.from('notifications').insert({
        user_id: doc.user_id,
        category: 'evidence_request',
        title: 'Additional evidence requested by assessor',
        message: remarks || `Your assessor requested additional clarification or evidence for "${doc.original_filename}".`,
        created_by: assessorId,
      });
    }

    await supabase.from('audit_logs').insert({
      actor_id: assessorId,
      actor_role: 'assessor',
      action: requestMore ? 'evidence_additional_requested' : 'evidence_verified',
      entity_type: 'candidate_evidence_files',
      entity_id: doc.id,
      summary: `${requestMore ? 'Requested additional evidence' : 'Verified document'} (${doc.original_filename})`,
    });

    onBanner({ type: 'success', text: requestMore ? 'Additional evidence request sent to candidate.' : 'Document verification recorded.' });
    await onReload();
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5">
        <h2 className="text-[16px] font-medium text-[#111827]">Evidence Verification</h2>
        <p className="text-[13px] text-[#475569] mt-0.5">Preview private candidate documents, link them to competency criteria, verify relevance, or request additional evidence.</p>
      </div>

      {docs.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[13px] text-[#475569]">
          No candidate documents uploaded yet.
        </div>
      ) : (
        docs.map((d) => {
          const cand = candidates.find((c) => c.id === d.user_id);
          return (
            <div key={d.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-medium text-[#111827]">{d.original_filename}</span>
                  <span className="ml-2 text-[12px] text-[#64748B]">({cand?.full_name || cand?.email})</span>
                  <span className={`ml-2 px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${d.verification_status === 'verified' ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'}`}>
                    {d.verification_status}
                  </span>
                </div>
                <button type="button" onClick={() => openDoc(d)} className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Open Preview</span>
                </button>
              </div>
              {d.description && <p className="text-[12px] text-[#475569]">{d.description}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={compByDoc[d.id] || ''}
                  onChange={(e) => setCompByDoc((p) => ({ ...p, [d.id]: e.target.value }))}
                  className="h-9 px-2.5 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white"
                >
                  <option value="">Link to competency criterion (optional)</option>
                  {competencies.map((c) => (
                    <option key={c.id} value={c.id}>{c.code} — {c.title}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={remarksByDoc[d.id] || ''}
                  onChange={(e) => setRemarksByDoc((p) => ({ ...p, [d.id]: e.target.value }))}
                  placeholder="Assessor verification remarks or additional evidence request"
                  className="h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => handleReviewDoc(d, 'verified', false)} className="h-8 px-3 rounded-[6px] bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Mark Verified</span>
                </button>
                <button type="button" onClick={() => handleReviewDoc(d, 'submitted', true)} className="h-8 px-3 rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] text-[12px] font-medium inline-flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Request Additional Evidence</span>
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export function AssessorMappingReview({
  assessorId,
  candidates,
  skills,
  matches,
  frameworks,
  onReload,
  onBanner,
}: {
  assessorId: string;
  candidates: ExtendedProfile[];
  skills: CandidateIdentifiedSkill[];
  matches: QualificationMatch[];
  frameworks: ExtendedQualificationFramework[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [notesByMatch, setNotesByMatch] = useState<Record<string, string>>({});
  const fwMap = new Map(frameworks.map((f) => [f.id, f]));

  const handleReviewMatch = async (m: QualificationMatch, decision: 'accepted' | 'corrected' | 'rejected') => {
    const note = (notesByMatch[m.id] || '').trim();
    if ((decision === 'corrected' || decision === 'rejected') && note.length < 5) {
      onBanner({ type: 'error', text: 'Please enter a brief reason (at least 5 characters) when correcting or rejecting an AI mapping.' });
      return;
    }
    const { error } = await supabase
      .from('qualification_matches')
      .update({
        assessor_review_status: decision,
        assessor_notes: note,
        reviewed_by: assessorId,
        reviewed_at: new Date().toISOString(),
        classification: decision === 'accepted' ? 'requires_human_review' : m.classification,
      })
      .eq('id', m.id);

    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }
    await supabase.from('audit_logs').insert({
      actor_id: assessorId,
      actor_role: 'assessor',
      action: `ai_mapping_${decision}`,
      entity_type: 'qualification_matches',
      entity_id: m.id,
      summary: `Assessor ${decision} AI mapping for framework ${fwMap.get(m.framework_id)?.title || m.framework_id}`,
      details: { reason: note },
    });
    onBanner({ type: 'success', text: `AI mapping marked as "${decision}" (logged in audit trail).` });
    await onReload();
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5">
        <h2 className="text-[16px] font-medium text-[#111827]">AI Skills &amp; Semantic Mapping Review</h2>
        <p className="text-[13px] text-[#475569] mt-0.5">
          Accept for assessment consideration, correct, or reject MiniLM qualification mappings with recorded reasons. AI output never automatically becomes a verified competency.
        </p>
      </div>

      {matches.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[13px] text-[#475569]">
          No AI qualification matches have been generated by your assigned candidates yet ({skills.length} raw potential skills recorded).
        </div>
      ) : (
        matches.map((m) => {
          const cand = candidates.find((c) => c.id === m.user_id);
          const fw = fwMap.get(m.framework_id);
          return (
            <div key={m.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3 text-[13px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[15px] font-medium text-[#111827]">{fw?.title || 'Qualification'}</div>
                  <div className="text-[12px] text-[#64748B]">
                    Candidate: <strong>{cand?.full_name || cand?.email}</strong> · Semantic score: <span className="font-mono">{Math.round(Number(m.overall_score) * 100)}%</span> · Review status: <strong>{m.assessor_review_status}</strong>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-[6px] bg-[#EEF3F9] text-[#0B2545] text-[11px] font-medium">
                  {m.classification.replace(/_/g, ' ')}
                </span>
              </div>
              <p className="text-[12px] text-[#475569]">{m.explanation}</p>
              <input
                type="text"
                value={notesByMatch[m.id] ?? m.assessor_notes ?? ''}
                onChange={(e) => setNotesByMatch((p) => ({ ...p, [m.id]: e.target.value }))}
                placeholder="Assessor review reason / observations (required for Correct or Reject)"
                className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px]"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => handleReviewMatch(m, 'accepted')} className="h-8 px-3 rounded-[6px] bg-[#15803D] text-white text-[12px] font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Accept for Assessment Consideration</span>
                </button>
                <button type="button" onClick={() => handleReviewMatch(m, 'corrected')} className="h-8 px-3 rounded-[6px] bg-[#1D5FA7] text-white text-[12px] font-medium">
                  Correct Mapping
                </button>
                <button type="button" onClick={() => handleReviewMatch(m, 'rejected')} className="h-8 px-3 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-[12px] font-medium inline-flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Reject</span>
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export function AssessorFrameworkSection({
  frameworks,
  competencies,
  awardingBodies,
  agencies,
  selectedFrameworkId,
  onSelectFramework,
}: {
  frameworks: ExtendedQualificationFramework[];
  competencies: ExtendedFrameworkCompetency[];
  awardingBodies: AwardingBody[];
  agencies: AssessmentAgency[];
  selectedFrameworkId: string;
  onSelectFramework: (id: string) => void;
}) {
  const activeFw = frameworks.find((f) => f.id === selectedFrameworkId) || frameworks[0] || null;
  const fwComps = activeFw
    ? competencies.filter((c) => c.framework_id === activeFw.id).sort((a, b) => a.sort_order - b.sort_order)
    : [];
  const ab = activeFw?.awarding_body_id ? awardingBodies.find((a) => a.id === activeFw.awarding_body_id) : null;
  const aa = activeFw?.assessment_agency_id ? agencies.find((a) => a.id === activeFw.assessment_agency_id) : null;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#1D5FA7]" strokeWidth={1.5} />
          <div>
            <h2 className="text-[16px] font-medium text-[#111827]">Applicable Qualification Framework &amp; Rubric</h2>
            <p className="text-[12px] text-[#475569]">Automatically loads the exact framework version, NOS units, performance criteria, and scoring rubric.</p>
          </div>
        </div>
        <select
          value={activeFw?.id || ''}
          onChange={(e) => onSelectFramework(e.target.value)}
          className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white max-w-md"
        >
          {frameworks.map((f) => (
            <option key={f.id} value={f.id}>
              {f.title} {f.qualification_code ? `(${f.qualification_code})` : ''}
            </option>
          ))}
        </select>
      </div>

      {activeFw && (
        <div className="space-y-4">
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4 text-[13px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#F4F6F9] p-4 rounded-[10px]">
              <div><div className="text-[11px] text-[#64748B]">Qualification Code</div><div className="font-mono font-medium">{activeFw.qualification_code || 'Illustrative'}</div></div>
              <div><div className="text-[11px] text-[#64748B]">NSQF Level</div><div className="font-medium">{activeFw.level_label || 'Not specified'}</div></div>
              <div><div className="text-[11px] text-[#64748B]">Version</div><div className="font-mono font-medium">{activeFw.framework_version || '1.0'}</div></div>
              <div><div className="text-[11px] text-[#64748B]">Source Verification</div><div className="font-medium">{activeFw.source_status_label}</div></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><strong>Awarding Body Reference:</strong> {ab?.name || activeFw.source_name || 'Illustrative'}</div>
              <div><strong>Assessment Agency Reference:</strong> {aa?.name || 'Not assigned'}</div>
              {activeFw.evidence_requirements && <div className="md:col-span-2"><strong>Evidence Requirements:</strong> {activeFw.evidence_requirements}</div>}
              {activeFw.sop_notes && <div className="md:col-span-2 text-[#475569]"><strong>SOP / Guidelines:</strong> {activeFw.sop_notes}</div>}
              {activeFw.source_url && (
                <div className="md:col-span-2">
                  <a href={activeFw.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#1D5FA7] hover:underline">
                    <span>Open Official Source URL</span>
                    <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </a>
                </div>
              )}
            </div>

            {activeFw.rubric_config?.levels && (
              <div className="pt-2 border-t border-[#111827]/10">
                <div className="text-[13px] font-medium text-[#111827] mb-2">Scoring Rubric Scale</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {activeFw.rubric_config.levels.map((lv) => (
                    <div key={lv.score} className="p-2.5 rounded-[8px] bg-[#F4F6F9] border border-[#111827]/10 text-center">
                      <div className="font-mono text-[15px] font-medium text-[#0B2545]">{lv.score}</div>
                      <div className="text-[11px] text-[#475569]">{lv.level}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            {fwComps.map((c) => (
              <div key={c.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-2 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium text-[#111827]">
                    <span className="font-mono text-[#1D5FA7] mr-2">{c.code}</span>
                    {c.title}
                  </div>
                  <span className="font-mono text-[11px] text-[#64748B]">Max marks: {c.max_marks ?? 4} · Weight: {c.weight ?? 1}</span>
                </div>
                <p className="text-[#475569]">{c.description}</p>
                {c.performance_criteria && c.performance_criteria.length > 0 && (
                  <ul className="list-disc pl-5 text-[12px] text-[#334155] space-y-0.5">
                    {c.performance_criteria.map((pc, i) => <li key={i}>{pc}</li>)}
                  </ul>
                )}
                <div className="text-[12px] text-[#64748B]"><strong>Method:</strong> {c.assessment_method || 'Practical & viva'} · <strong>Guidance:</strong> {c.rubric_guidance}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
