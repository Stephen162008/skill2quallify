import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  ExternalLink,
  FileText,
  Award,
  Bell,
  CheckCircle2,
  ShieldAlert,
  HelpCircle,
  AlertTriangle,
  ArrowRight,
  Send,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  INDIA_STATES_AND_DISTRICTS,
  INDIA_STATES_SORTED,
} from '../../data/indiaLocations';
import { downloadPdfReport, runSemanticQualificationMatching } from '../../services/api';
import { AssessmentStatusBadge } from '../../components/StatusBadges';
import type {
  Assessment,
  AwardingBody,
  AssessmentAgency,
  CandidateIdentifiedSkill,
  CertificateRecord,
  CompetencyGap,
  ExperienceRecord,
  ExtendedProfile,
  ExtendedQualificationFramework,
  NotificationRecord,
  QualificationMatch,
  ReferralRecord,
} from '../../types/platform';

export function CandidateReportsSection({
  userId,
  experiences,
  skills,
  matches,
  gaps,
  assessments,
  onBanner,
}: {
  userId: string;
  experiences: ExperienceRecord[];
  skills: CandidateIdentifiedSkill[];
  matches: QualificationMatch[];
  gaps: CompetencyGap[];
  assessments: Assessment[];
  onBanner: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const [downloading, setDownloading] = useState<string | null>(null);

  const handleDownload = async (type: 'candidate-competency' | 'qualification-matching' | 'competency-gap') => {
    setDownloading(type);
    onBanner(null);
    try {
      await downloadPdfReport(type, { target_user_id: userId });
      onBanner({ type: 'success', text: `Downloaded ${type}.pdf.` });
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'PDF generation failed.' });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
        <div>
          <h2 className="text-[16px] font-medium text-[#111827]">My Competency &amp; RPL Reports (PDF)</h2>
          <p className="text-[13px] text-[#475569] mt-1">
            Every PDF report clearly distinguishes AI-identified potential skills, semantic qualification matches, assessor-verified decisions, and external Awarding Body certification status.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            ['candidate-competency', 'Candidate Competency Report', 'Complete profile, submitted experience, AI potential skills, matches, gaps, and assessor decisions.'],
            ['qualification-matching', 'Qualification Matching Report', 'Detailed MiniLM semantic similarity breakdown across qualification competencies.'],
            ['competency-gap', 'Competency Gap Report', 'Skills yet to be demonstrated and evidence required for practical assessment.'],
          ].map(([key, title, desc]) => (
            <div key={key} className="p-4 rounded-[10px] bg-[#F4F6F9] border border-[#111827]/10 flex flex-col justify-between space-y-3">
              <div>
                <div className="text-[14px] font-medium text-[#111827]">{title}</div>
                <p className="text-[12px] text-[#475569] mt-1 leading-relaxed">{desc}</p>
              </div>
              <button
                type="button"
                disabled={downloading === key}
                onClick={() => handleDownload(key as 'candidate-competency' | 'qualification-matching' | 'competency-gap')}
                className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] disabled:opacity-50 text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{downloading === key ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
        {[
          ['Experiences', experiences.length],
          ['AI Potential Skills', skills.length],
          ['Matches Computed', matches.length],
          ['Gaps Identified', gaps.length],
          ['Human Assessments', assessments.length],
        ].map(([label, val]) => (
          <div key={label as string} className="p-3 rounded-[8px] bg-[#F4F6F9]">
            <div className="text-[22px] font-medium text-[#0B2545] tabular-nums">{val}</div>
            <div className="text-[12px] text-[#64748B] mt-0.5">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CandidateAssessmentsSection({
  assessments,
  frameworks,
}: {
  assessments: Assessment[];
  frameworks: ExtendedQualificationFramework[];
}) {
  const fwMap = new Map(frameworks.map((f) => [f.id, f]));
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6">
        <h2 className="text-[16px] font-medium text-[#111827]">My Assessments</h2>
        <p className="text-[13px] text-[#475569] mt-1">
          Track practical assessment schedules, assessor instructions, and view signed-off competency profiles.
        </p>
      </div>
      {assessments.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
          No assessment scheduled yet. Once an administrator assigns an approved assessor, your assessment details will appear here.
        </div>
      ) : (
        assessments.map((a) => {
          const fw = fwMap.get(a.framework_id);
          const ext = a as Assessment & {
            scheduled_at?: string;
            schedule_location?: string;
            assessment_instructions?: string;
            ab_decision_status?: string;
          };
          return (
            <div key={a.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3 text-[13px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-medium text-[#111827]">{fw?.title || 'RPL Assessment'}</h3>
                  <div className="text-[12px] text-[#64748B] font-mono">
                    {fw?.qualification_code || 'Illustrative framework'} · {fw?.level_label || ''}
                  </div>
                </div>
                <AssessmentStatusBadge status={a.status} />
              </div>
              {ext.scheduled_at && (
                <div className="p-3 rounded-[8px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] text-[12px]">
                  <strong>Scheduled:</strong> {new Date(ext.scheduled_at).toLocaleString()} {ext.schedule_location ? `· ${ext.schedule_location}` : ''}
                  {ext.assessment_instructions && <div className="mt-1">{ext.assessment_instructions}</div>}
                </div>
              )}
              {a.overall_recommendation && (
                <div className="text-[#334155]"><strong>Assessor recommendation:</strong> {a.overall_recommendation}</div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#111827]/10">
                <span className="text-[12px] text-[#64748B]">
                  External AB status: <strong className="text-[#111827]">{(ext.ab_decision_status || 'not_submitted').replace(/_/g, ' ')}</strong>
                </span>
                {(a.visible_to_candidate || a.signed_off) && (
                  <Link to={`/profile/${a.id}`} className="inline-flex items-center gap-1.5 text-[#1D5FA7] font-medium hover:underline">
                    <FileText className="w-4 h-4" strokeWidth={1.5} />
                    <span>Open Competency Profile</span>
                  </Link>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export function CandidateReferralsSection({
  referrals,
  frameworks,
  awardingBodies,
  agencies,
  onBanner,
}: {
  referrals: ReferralRecord[];
  frameworks: ExtendedQualificationFramework[];
  awardingBodies: AwardingBody[];
  agencies: AssessmentAgency[];
  onBanner: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const fwMap = new Map(frameworks.map((f) => [f.id, f]));
  const abMap = new Map(awardingBodies.map((a) => [a.id, a]));
  const aaMap = new Map(agencies.map((a) => [a.id, a]));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-medium text-[#111827]">My External Referrals (AB / AA)</h2>
          <p className="text-[13px] text-[#475569] mt-0.5">
            Track referrals initiated to recognised Awarding Bodies and Assessment Agencies.
          </p>
        </div>
        {referrals.length > 0 && (
          <button
            type="button"
            onClick={async () => {
              try {
                await downloadPdfReport('referral-report');
              } catch (err) {
                onBanner({ type: 'error', text: err instanceof Error ? err.message : 'PDF failed' });
              }
            }}
            className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] text-white text-[12px] font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Referral Report PDF</span>
          </button>
        )}
      </div>

      {referrals.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
          No external AB/AA referral has been initiated yet.
        </div>
      ) : (
        referrals.map((r) => (
          <div key={r.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-2 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-medium text-[#0B2545]">{r.referral_reference}</span>
              <span className="px-2.5 py-0.5 rounded-[6px] bg-[#EEF3F9] text-[#0B2545] text-[11px] font-medium capitalize">
                {r.status.replace(/_/g, ' ')}
              </span>
            </div>
            <div><strong>Qualification:</strong> {r.framework_id ? fwMap.get(r.framework_id)?.title : '—'}</div>
            <div><strong>Awarding Body:</strong> {r.awarding_body_id ? abMap.get(r.awarding_body_id)?.name : 'Pending'}</div>
            <div><strong>Assessment Agency:</strong> {r.assessment_agency_id ? aaMap.get(r.assessment_agency_id)?.name : 'Not assigned'}</div>
            {r.external_update && <div><strong>External update:</strong> {r.external_update}</div>}
            {r.next_action && <div className="text-[#1D5FA7]"><strong>Next action:</strong> {r.next_action}</div>}
          </div>
        ))
      )}
    </div>
  );
}

export function CandidateCertificatesSection({
  certificates,
  frameworks,
  awardingBodies,
  onBanner,
}: {
  certificates: CertificateRecord[];
  frameworks: ExtendedQualificationFramework[];
  awardingBodies: AwardingBody[];
  onBanner: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const fwMap = new Map(frameworks.map((f) => [f.id, f]));
  const abMap = new Map(awardingBodies.map((a) => [a.id, a]));

  const handleDownloadOriginalPdf = async (cert: CertificateRecord) => {
    if (!cert.storage_path) return;
    const { data, error } = await supabase.storage
      .from('certificate-documents')
      .createSignedUrl(cert.storage_path, 300);
    if (error || !data?.signedUrl) {
      onBanner({ type: 'error', text: 'Could not open certificate document.' });
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-2">
        <h2 className="text-[16px] font-medium text-[#111827] flex items-center gap-2">
          <Award className="w-4 h-4 text-[#D99B16]" strokeWidth={1.75} />
          <span>My Certificates (Verified Awarding Body Access)</span>
        </h2>
        <p className="text-[13px] text-[#475569]">
          Skill2Qualify never generates fabricated certificates. When an Awarding Body confirms certification, you can access the verified original AB PDF, open the official AB portal link, or track AB API availability.
        </p>
      </div>

      {certificates.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
          No certificate records are currently issued for your account. Official certificates appear here once confirmed by the recognised Awarding Body.
        </div>
      ) : (
        certificates.map((c) => {
          const fw = c.framework_id ? fwMap.get(c.framework_id) : null;
          const ab = c.awarding_body_id ? abMap.get(c.awarding_body_id) : null;
          return (
            <div key={c.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3 text-[13px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-medium text-[#111827]">{fw?.title || 'Qualification Certificate Record'}</h3>
                  <div className="text-[12px] text-[#64748B] font-mono">
                    Ref: {c.certificate_number || 'Pending'} · {fw?.level_label || 'NSQF N/A'} · Issued: {c.issue_date || 'Pending'}
                  </div>
                </div>
                <span className={`px-2.5 py-0.5 rounded-[6px] text-[11px] font-medium border ${
                  c.certification_decision_status === 'approved_by_ab'
                    ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                    : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                }`}>
                  AB Decision: {c.certification_decision_status.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px] bg-[#F4F6F9] p-3 rounded-[8px]">
                <div><strong>Issuing AB:</strong> {ab?.name || 'Not specified'}</div>
                <div><strong>Document availability:</strong> {c.document_availability.replace(/_/g, ' ')}</div>
                <div><strong>Source verification:</strong> {c.source_verification_status.replace(/_/g, ' ')}</div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {c.storage_path && (
                  <button
                    type="button"
                    onClick={() => handleDownloadOriginalPdf(c)}
                    className="h-9 px-3.5 rounded-[8px] bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-medium inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Download Verified AB PDF</span>
                  </button>
                )}
                {c.official_portal_url && (
                  <a
                    href={c.official_portal_url}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 px-3.5 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[12px] font-medium inline-flex items-center gap-1.5"
                  >
                    <span>Open Official AB Portal</span>
                    <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadPdfReport('certificate-access', { certificate_id: c.id });
                    } catch (err) {
                      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'PDF failed' });
                    }
                  }}
                  className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Access Record PDF</span>
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export function CandidateNotificationsSection({
  notifications,
  onReload,
}: {
  notifications: NotificationRecord[];
  onReload: () => Promise<void>;
}) {
  const markRead = async (id: string) => {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    await onReload();
  };

  return (
    <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
      <div className="px-5 py-4 border-b border-[#111827]/10 flex items-center gap-2 text-[15px] font-medium text-[#111827]">
        <Bell className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
        <span>My Notifications ({notifications.length})</span>
      </div>
      {notifications.length === 0 ? (
        <div className="p-6 text-[13px] text-[#475569]">No notifications yet.</div>
      ) : (
        <div className="divide-y divide-[#111827]/10">
          {notifications.map((n) => (
            <div key={n.id} className={`px-5 py-4 flex items-start justify-between gap-3 ${n.is_read ? 'bg-white' : 'bg-[#EFF6FF]/50'}`}>
              <div className="space-y-1">
                <div className="text-[14px] font-medium text-[#111827]">{n.title}</div>
                <p className="text-[13px] text-[#475569]">{n.message}</p>
                <div className="text-[11px] text-[#64748B] font-mono">{new Date(n.created_at).toLocaleString()}</div>
              </div>
              {!n.is_read && (
                <button type="button" onClick={() => markRead(n.id)} className="h-8 px-2.5 rounded-[6px] border border-[#111827]/15 bg-white text-[12px] shrink-0">
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CandidateProfileSection({
  userId,
  profile,
  trade,
  yearsExperience,
  experiences = [],
  hasExistingMatches = false,
  onReload,
  onBanner,
}: {
  userId: string;
  profile: ExtendedProfile | null;
  trade: string;
  yearsExperience: number;
  experiences?: ExperienceRecord[];
  hasExistingMatches?: boolean;
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [stateVal, setStateVal] = useState(profile?.state || '');
  const [district, setDistrict] = useState(profile?.district || '');
  const [location, setLocation] = useState(profile?.location || '');
  const [education, setEducation] = useState(profile?.education_background || '');
  const [occupation, setOccupation] = useState(profile?.occupational_background || trade || '');
  const [language, setLanguage] = useState(profile?.preferred_language || 'English');
  const [primaryTrade, setPrimaryTrade] = useState(trade || 'Electrician');
  const [years, setYears] = useState(yearsExperience || 0);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [pendingTradeConfirm, setPendingTradeConfirm] = useState(false);

  const submittedMonths = experiences.reduce((acc, e) => acc + Math.max(0, Number(e.duration_months || 0)), 0);
  const submittedYears = Math.round((submittedMonths / 12) * 10) / 10;
  const durationMismatch =
    experiences.length > 0 && Math.abs(submittedYears - Number(years || 0)) >= 0.5;

  const latestExpLocation = experiences.find((e) => e.location)?.location || '';

  const performSave = async (recalculateMatches: boolean) => {
    setSaving(true);
    setValidationError(null);
    onBanner(null);
    try {
      const { error: pErr } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          phone: phone.trim(),
          state: stateVal.trim(),
          district: district.trim(),
          location: location.trim(),
          education_background: education.trim(),
          occupational_background: occupation.trim() || primaryTrade,
          preferred_language: language,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);
      if (pErr) throw pErr;

      const { error: cpErr } = await supabase.from('candidate_profiles').upsert(
        {
          user_id: userId,
          trade: primaryTrade,
          years_experience: Number(years) || 0,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (cpErr) throw cpErr;

      if (recalculateMatches) {
        await supabase
          .from('qualification_matches')
          .update({ is_stale: true })
          .eq('user_id', userId);
        try {
          await runSemanticQualificationMatching();
          await onReload();
          onBanner({
            type: 'success',
            text: `Profile updated to "${primaryTrade}" and qualification matches & competency gaps were recalculated.`,
          });
          return;
        } catch {
          await onReload();
          onBanner({
            type: 'info',
            text: `Profile updated to "${primaryTrade}". Re-run Semantic Matching in Qualification Options when the local backend is running.`,
          });
          return;
        }
      }

      await onReload();
      onBanner({ type: 'success', text: 'Candidate profile updated.' });
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update profile.' });
    } finally {
      setSaving(false);
      setPendingTradeConfirm(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (fullName.trim().length < 2) {
      setValidationError('Please enter your full name (at least 2 characters).');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (phone.trim() && (digits.length < 10 || digits.length > 13)) {
      setValidationError('Please enter a valid 10-digit Indian mobile number (or leave blank).');
      return;
    }
    if (Number(years) < 0 || Number(years) > 60) {
      setValidationError('Total years of experience must be between 0 and 60.');
      return;
    }

    const tradeChanged = primaryTrade.trim().toLowerCase() !== (trade || '').trim().toLowerCase();
    if (tradeChanged && hasExistingMatches && !pendingTradeConfirm) {
      setPendingTradeConfirm(true);
      return;
    }

    await performSave(tradeChanged && hasExistingMatches);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-5">
      <div>
        <h2 className="text-[16px] font-medium text-[#111827]">My Profile</h2>
        <p className="text-[13px] text-[#475569] mt-0.5">Keep your personal, contact, and occupational background consistent with your submitted experience.</p>
      </div>

      {validationError && (
        <div className="p-3 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#B91C1C]">
          {validationError}
        </div>
      )}

      {durationMismatch && (
        <div className="p-3.5 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
            <span>
              Your submitted experience totals <strong>{submittedYears} years ({submittedMonths} months)</strong>, while your profile currently shows <strong>{years} years</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setYears(submittedYears)}
            className="h-8 px-3 rounded-[6px] bg-white border border-[#FDE68A] text-[12px] font-medium text-[#92400E] hover:bg-[#FEF3C7]"
          >
            Use {submittedYears} years
          </button>
        </div>
      )}

      {pendingTradeConfirm && (
        <div className="p-4 rounded-[10px] bg-[#EFF6FF] border border-[#BFDBFE] text-[13px] text-[#1E3A8A] space-y-2.5">
          <div className="font-medium">Confirm Primary Trade Change</div>
          <p className="text-[12px]">
            You changed your primary trade from <strong>{trade || 'unset'}</strong> to <strong>{primaryTrade}</strong>. Confirming will recalculate your qualification options and competency gaps for <strong>{primaryTrade}</strong>.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => performSave(true)}
              className="h-8 px-3.5 rounded-[6px] bg-[#1D5FA7] text-white text-[12px] font-medium"
            >
              {saving ? 'Updating & recalculating...' : 'Confirm & Recalculate'}
            </button>
            <button
              type="button"
              onClick={() => setPendingTradeConfirm(false)}
              className="h-8 px-3 rounded-[6px] bg-white border border-[#111827]/15 text-[#475569] text-[12px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Full name *</label>
          <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Email (registered — read-only)</label>
          <input type="email" disabled value={profile?.email || ''} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/10 bg-[#F4F6F9] text-[14px] text-[#64748B]" />
          <p className="text-[11px] text-[#64748B] mt-1">Linked to your login credentials and cannot be edited here.</p>
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Mobile number</label>
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Select State (India)</label>
          <select
            value={stateVal}
            onChange={(e) => {
              setStateVal(e.target.value);
              setDistrict('');
            }}
            className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white"
          >
            <option value="">Select State / UT...</option>
            {INDIA_STATES_SORTED.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">District</label>
          <select
            value={district}
            disabled={!stateVal}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white disabled:bg-[#F4F6F9] disabled:text-[#94A3B8]"
          >
            <option value="">
              {stateVal ? `Select District in ${stateVal}...` : 'Select State first'}
            </option>
            {(stateVal ? INDIA_STATES_AND_DISTRICTS[stateVal] || [] : []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Town / Village / Location</label>
          <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder={latestExpLocation || 'e.g. Gajuwaka'} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Primary Trade</label>
          <select value={primaryTrade} onChange={(e) => setPrimaryTrade(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white">
            {['Tailor', 'Electrician', 'Plumber', 'Automotive', 'Welder', 'Carpenter', 'Mason', 'Solar', 'Other'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Total years of experience</label>
          <input type="number" step="0.5" min={0} max={60} value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] tabular-nums" />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Preferred language</label>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white">
            <option value="English">English</option>
            <option value="Hindi">Hindi (voice dictation supported)</option>
            <option value="Telugu">Telugu (voice dictation supported)</option>
          </select>
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Educational background</label>
          <input type="text" value={education} onChange={(e) => setEducation(e.target.value)} placeholder="e.g. 10th Pass / ITI / Self-taught" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Occupational background</label>
          <input type="text" value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="e.g. 4 years residential plumbing and pipe fitting" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
      </div>

      <button type="submit" disabled={saving} className="h-10 px-5 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] disabled:opacity-50 text-white text-[14px] font-medium">
        {saving ? 'Saving...' : 'Save Profile'}
      </button>
    </form>
  );
}

export function CandidateHelpSection({
  userId,
  onNavigate,
  onBanner,
}: {
  userId?: string;
  onNavigate?: (section: string) => void;
  onBanner?: (b: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}) {
  const [category, setCategory] = useState('experience');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [tickets, setTickets] = useState<
    { id: string; category: string; subject: string; status: string; created_at: string }[]
  >([]);

  useEffect(() => {
    if (!userId) return;
    void supabase
      .from('support_requests')
      .select('id, category, subject, status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10)
      .then(({ data }) => {
        if (data) setTickets(data);
      });
  }, [userId]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !subject.trim() || !message.trim()) return;
    setSubmitting(true);
    onBanner?.(null);
    try {
      const { data, error } = await supabase
        .from('support_requests')
        .insert({
          user_id: userId,
          category,
          subject: subject.trim(),
          message: message.trim(),
          status: 'open',
        })
        .select('id, category, subject, status, created_at')
        .single();
      if (error) throw error;
      if (data) setTickets((prev) => [data, ...prev]);
      setSubject('');
      setMessage('');
      onBanner?.({ type: 'success', text: 'Your support request has been submitted. Our team will respond soon.' });
    } catch (err) {
      onBanner?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit support request right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4 text-[14px] text-[#475569]">
        <div className="flex items-center gap-2 text-[16px] font-medium text-[#111827]">
          <HelpCircle className="w-5 h-5 text-[#1D5FA7]" strokeWidth={1.5} />
          <span>Help &amp; Support</span>
        </div>

        <div className="p-4 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[13px] flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>
            <strong>Important:</strong> Submitting work experience or seeing an AI qualification match does <strong>not</strong> give you an official certificate. A trained human assessor must check your practical skills, and only a recognised Awarding Body can issue an official certificate.
          </span>
        </div>

        {/* Functional quick-jump links */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ['experience', 'My Experience', 'Add or edit your work history in 5 simple steps.'],
            ['documents', 'My Documents', 'Upload work photos, employer letters, or records.'],
            ['skills', 'Skills Identified', 'See potential skills found by AI and mark corrections.'],
            ['qualifications', 'Qualification Options', 'Explore relevant qualifications for your trade.'],
          ].map(([target, label, desc]) => (
            <button
              key={target}
              type="button"
              onClick={() => onNavigate?.(target)}
              className="text-left p-3.5 rounded-[10px] bg-[#F4F6F9] hover:bg-[#EAF1F8] border border-[#111827]/10 transition-colors space-y-1"
            >
              <div className="text-[13px] font-medium text-[#0B2545] flex items-center justify-between">
                <span>{label}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#1D5FA7]" strokeWidth={1.5} />
              </div>
              <p className="text-[12px] text-[#475569]">{desc}</p>
            </button>
          ))}
        </div>

        {/* Plain-language FAQs */}
        <div className="space-y-3 pt-2 border-t border-[#111827]/10">
          <h3 className="text-[14px] font-medium text-[#111827]">Frequently Asked Questions (Simple Guide)</h3>
          <div className="space-y-2.5 text-[13px]">
            <div className="p-3.5 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/8">
              <div className="font-medium text-[#111827]">1. What is the difference between AI Skills, Practical Assessment, and Official Certification?</div>
              <p className="text-[#475569] mt-1">
                <strong>AI Skill Identification</strong> only reads your story and suggests potential skills. <strong>Practical Assessment</strong> is done in person by an authorised human assessor who watches your work and asks oral questions. <strong>Official Certification</strong> is decided and issued only by a recognised Awarding Body.
              </p>
            </div>
            <div className="p-3.5 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/8">
              <div className="font-medium text-[#111827]">2. Who is an Authorised Assessor and what is an Awarding Body?</div>
              <p className="text-[#475569] mt-1">
                An <strong>Authorised Assessor</strong> is a qualified person approved to evaluate your hands-on skills against a standard. An <strong>Awarding Body</strong> (such as a Sector Skill Council) is the recognised organisation that reviews assessment results and issues official certificates.
              </p>
            </div>
            <div className="p-3.5 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/8">
              <div className="font-medium text-[#111827]">3. What if AI lists a skill wrongly or misses something?</div>
              <p className="text-[#475569] mt-1">
                Open <strong>Skills Identified</strong> and click <strong>Needs correction</strong> on that skill to add a short note. You can also update your work details in <strong>My Experience</strong> and refresh your skills anytime.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Support Request Form */}
      <form onSubmit={handleSubmitTicket} className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
        <div>
          <h3 className="text-[15px] font-medium text-[#111827]">Need help? Send a Support Request</h3>
          <p className="text-[12px] text-[#64748B] mt-0.5">
            Write your question in simple words. Our support coordinator will review your request.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white"
          >
            <option value="experience">Experience &amp; Documents</option>
            <option value="skills">AI Skills &amp; Matching</option>
            <option value="assessment">Assessment &amp; Assessor</option>
            <option value="account">Account &amp; Profile</option>
            <option value="other">Other Question</option>
          </select>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Short topic (e.g. Unable to upload photo) *"
            className="sm:col-span-2 h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
          />
        </div>
        <textarea
          rows={3}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe what help you need..."
          className="w-full p-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
        />
        <button
          type="submit"
          disabled={submitting || !subject.trim() || !message.trim()}
          className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5"
        >
          <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>{submitting ? 'Sending...' : 'Submit Support Request'}</span>
        </button>

        {tickets.length > 0 && (
          <div className="pt-3 border-t border-[#111827]/10 space-y-2">
            <div className="text-[12px] font-medium text-[#475569]">Your recent support requests ({tickets.length})</div>
            {tickets.map((t) => (
              <div key={t.id} className="p-3 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/8 flex items-center justify-between gap-2 text-[12px]">
                <div>
                  <span className="font-medium text-[#111827]">{t.subject}</span>
                  <span className="text-[#64748B] ml-2">({t.category})</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D5FA7] text-[11px] font-medium capitalize">
                  {t.status.replace(/_/g, ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
