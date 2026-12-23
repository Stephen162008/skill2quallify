import React, { useState } from 'react';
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
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  INDIA_STATES_AND_DISTRICTS,
  INDIA_STATES_SORTED,
} from '../../data/indiaLocations';
import { downloadPdfReport } from '../../services/api';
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
  onReload,
  onBanner,
}: {
  userId: string;
  profile: ExtendedProfile | null;
  trade: string;
  yearsExperience: number;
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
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
          occupational_background: occupation.trim(),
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

      await onReload();
      onBanner({ type: 'success', text: 'Candidate profile updated.' });
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-5">
      <div>
        <h2 className="text-[16px] font-medium text-[#111827]">My Profile</h2>
        <p className="text-[13px] text-[#475569] mt-0.5">Keep your personal, contact, and occupational background up to date.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Full name</label>
          <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Email (registered)</label>
          <input type="email" disabled value={profile?.email || ''} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/10 bg-[#F4F6F9] text-[14px] text-[#64748B]" />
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
          <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Primary Trade</label>
          <select value={primaryTrade} onChange={(e) => setPrimaryTrade(e.target.value)} className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] bg-white">
            {['Tailor', 'Electrician', 'Plumber', 'Automotive', 'Welder', 'Carpenter', 'Other'].map((t) => (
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
            <option value="Hindi">Hindi (planned UI translation)</option>
            <option value="Telugu">Telugu (planned UI translation)</option>
          </select>
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Educational background</label>
          <input type="text" value={education} onChange={(e) => setEducation(e.target.value)} placeholder="e.g. 10th Pass / ITI / Self-taught" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[13px] font-medium text-[#111827] mb-1">Occupational background</label>
          <input type="text" value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="e.g. 5 years informal residential wiring & tailoring" className="w-full h-11 px-3 rounded-[8px] border border-[#111827]/15 text-[14px]" />
        </div>
      </div>

      <button type="submit" disabled={saving} className="h-10 px-5 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[14px] font-medium">
        {saving ? 'Saving...' : 'Save Profile'}
      </button>
    </form>
  );
}

export function CandidateHelpSection() {
  return (
    <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4 text-[14px] text-[#475569]">
      <div className="flex items-center gap-2 text-[16px] font-medium text-[#111827]">
        <HelpCircle className="w-5 h-5 text-[#1D5FA7]" strokeWidth={1.5} />
        <span>Help &amp; Support</span>
      </div>
      <div className="p-4 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[13px] flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
        <span>
          <strong>Reminder:</strong> Submitting work experience or running AI skill identification does not automatically grant a qualification or certificate. Practical evaluation by an authorised assessor and Awarding Body review are required.
        </span>
      </div>
      <ul className="space-y-2 text-[13px]">
        <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" strokeWidth={1.5} /><span>Start in <strong>My Experience</strong> to describe your work in plain words.</span></li>
        <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" strokeWidth={1.5} /><span>Upload supporting photos or letters in <strong>My Documents</strong>.</span></li>
        <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" strokeWidth={1.5} /><span>Run <strong>Skills Identified</strong> and <strong>Qualification Options</strong> to see potential matches and gaps.</span></li>
      </ul>
    </div>
  );
}
