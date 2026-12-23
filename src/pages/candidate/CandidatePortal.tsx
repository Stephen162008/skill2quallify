import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Briefcase,
  FolderOpen,
  Sparkles,
  Compass,
  AlertTriangle,
  FileText,
  ClipboardCheck,
  Send,
  Award,
  Bell,
  User,
  HelpCircle,
  Plus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { PortalShell, type PortalNavItem } from '../../components/PortalShell';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { offlineDb, type CandidateOfflineExperienceDraft } from '../../lib/offlineDb';
import type {
  Assessment,
  AssessmentAgency,
  AwardingBody,
  CandidateEvidenceFile,
  CandidateIdentifiedSkill,
  CandidateProfile,
  CertificateRecord,
  CompetencyGap,
  ExperienceRecord,
  ExtendedProfile,
  ExtendedQualificationFramework,
  NotificationRecord,
  QualificationMatch,
  ReferralRecord,
} from '../../types/platform';
import {
  CandidateDocumentsSection,
  CandidateExperienceSection,
} from './CandidateExperienceAndDocs';
import {
  CandidateGapsSection,
  CandidateQualificationsSection,
  CandidateSkillsSection,
} from './CandidateAiAndGaps';
import {
  CandidateAssessmentsSection,
  CandidateCertificatesSection,
  CandidateHelpSection,
  CandidateNotificationsSection,
  CandidateProfileSection,
  CandidateReferralsSection,
  CandidateReportsSection,
} from './CandidateProgressAndCerts';

export function CandidatePortal() {
  const { profile, user, isOnline, refreshProfile, refreshSyncCounts } = useAuth();
  const userId = user?.id || profile?.id || '';

  const [section, setSection] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [fullProfile, setFullProfile] = useState<ExtendedProfile | null>(null);
  const [candProfile, setCandProfile] = useState<CandidateProfile | null>(null);
  const [experiences, setExperiences] = useState<ExperienceRecord[]>([]);
  const [docs, setDocs] = useState<CandidateEvidenceFile[]>([]);
  const [skills, setSkills] = useState<CandidateIdentifiedSkill[]>([]);
  const [matches, setMatches] = useState<QualificationMatch[]>([]);
  const [gaps, setGaps] = useState<CompetencyGap[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [frameworks, setFrameworks] = useState<ExtendedQualificationFramework[]>([]);
  const [awardingBodies, setAwardingBodies] = useState<AwardingBody[]>([]);
  const [agencies, setAgencies] = useState<AssessmentAgency[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<CandidateOfflineExperienceDraft[]>([]);

  const loadAll = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const localQ = await offlineDb.candidateExperienceQueue
        .where('ownerUserId')
        .equals(userId)
        .toArray();
      setOfflineQueue(localQ);
      await refreshSyncCounts();

      if (!navigator.onLine) {
        setLoading(false);
        return;
      }

      const [
        { data: profRow },
        { data: cpRow },
        { data: expRows },
        { data: docRows },
        { data: skRows },
        { data: matchRows },
        { data: gapRows },
        { data: assessRows },
        { data: refRows },
        { data: certRows },
        { data: notifRows },
        { data: fwRows },
        { data: abRows },
        { data: aaRows },
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase.from('candidate_profiles').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('experiences').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        supabase.from('candidate_evidence_files').select('*').eq('user_id', userId).order('uploaded_at', { ascending: false }),
        supabase.from('candidate_identified_skills').select('*').eq('user_id', userId).order('category'),
        supabase.from('qualification_matches').select('*').eq('user_id', userId).order('overall_score', { ascending: false }),
        supabase.from('competency_gaps').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        supabase.from('assessments').select('*').eq('candidate_id', userId).order('updated_at', { ascending: false }),
        supabase.from('referrals').select('*').eq('candidate_id', userId).order('referral_date', { ascending: false }),
        supabase.from('certificates').select('*').eq('candidate_id', userId).order('created_at', { ascending: false }),
        supabase.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
        supabase.from('qualification_frameworks').select('*').eq('is_active', true).order('title'),
        supabase.from('awarding_bodies').select('*').order('name'),
        supabase.from('assessment_agencies').select('*').order('name'),
      ]);

      setFullProfile((profRow as ExtendedProfile) || null);
      setCandProfile((cpRow as CandidateProfile) || null);
      setExperiences((expRows || []) as ExperienceRecord[]);
      setDocs((docRows || []) as CandidateEvidenceFile[]);
      setSkills((skRows || []) as CandidateIdentifiedSkill[]);
      setMatches((matchRows || []) as QualificationMatch[]);
      setGaps((gapRows || []) as CompetencyGap[]);
      setAssessments((assessRows || []) as Assessment[]);
      setReferrals((refRows || []) as ReferralRecord[]);
      setCertificates((certRows || []) as CertificateRecord[]);
      setNotifications((notifRows || []) as NotificationRecord[]);
      setFrameworks((fwRows || []) as ExtendedQualificationFramework[]);
      setAwardingBodies((abRows || []) as AwardingBody[]);
      setAgencies((aaRows || []) as AssessmentAgency[]);
    } finally {
      setLoading(false);
    }
  }, [userId, refreshSyncCounts]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navItems: PortalNavItem[] = [
    { id: 'dashboard', label: 'My Dashboard', icon: LayoutDashboard, group: 'Overview' },
    { id: 'experience', label: 'My Experience', icon: Briefcase, group: 'Prior Learning', badge: offlineQueue.length || undefined },
    { id: 'documents', label: 'My Documents', icon: FolderOpen, group: 'Prior Learning' },
    { id: 'skills', label: 'Skills Identified', icon: Sparkles, group: 'AI Exploration' },
    { id: 'qualifications', label: 'Qualification Options', icon: Compass, group: 'AI Exploration' },
    { id: 'gaps', label: 'Skills Yet to Be Demonstrated', icon: AlertTriangle, group: 'AI Exploration' },
    { id: 'reports', label: 'My Competency Report', icon: FileText, group: 'Assessment & Recognition' },
    { id: 'assessments', label: 'My Assessments', icon: ClipboardCheck, group: 'Assessment & Recognition' },
    { id: 'referrals', label: 'My Referrals', icon: Send, group: 'Assessment & Recognition' },
    { id: 'certificates', label: 'My Certificates', icon: Award, group: 'Assessment & Recognition' },
    { id: 'notifications', label: 'My Notifications', icon: Bell, group: 'Account', badge: unreadCount || undefined },
    { id: 'profile', label: 'My Profile', icon: User, group: 'Account' },
    { id: 'help', label: 'Help and Support', icon: HelpCircle, group: 'Account' },
  ];

  // Compute real profile completion percentage
  const profileChecks = [
    Boolean(fullProfile?.full_name),
    Boolean(fullProfile?.phone),
    Boolean(fullProfile?.state || fullProfile?.location),
    experiences.length > 0,
    docs.length > 0,
    skills.length > 0,
  ];
  const completionPct = Math.round((profileChecks.filter(Boolean).length / profileChecks.length) * 100);

  const activeNav = navItems.find((n) => n.id === section) || navItems[0];

  return (
    <PortalShell
      portalTitle="Candidate Portal"
      roleLabel="Candidate"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => {
        setSection(id);
        setBanner(null);
      }}
      pageTitle={activeNav.label}
      pageSubtitle="Document your informal experience, explore potential qualification pathways, and track human assessment."
    >
      {banner && (
        <div
          className={`mb-5 p-3.5 rounded-[10px] border text-[13px] flex items-center gap-2 ${
            banner.type === 'success'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
              : banner.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#475569]">
          Loading your RPL portal data from Supabase...
        </div>
      ) : section === 'dashboard' ? (
        <div className="space-y-6">
          {/* Profile completion & quick action */}
          <div className="bg-[#0B2545] text-white rounded-[12px] p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <div className="text-[12px] text-[#CBD5E1]">Candidate Readiness</div>
              <h2 className="text-[20px] font-medium">
                {fullProfile?.full_name || 'Complete your candidate profile'}
              </h2>
              <p className="text-[13px] text-[#CBD5E1]">
                Profile &amp; portfolio readiness: <strong className="text-white tabular-nums">{completionPct}%</strong> · Trade: {candProfile?.trade || 'Not selected'}
              </p>
              <div className="w-full max-w-sm h-2 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full bg-[#D99B16]" style={{ width: `${completionPct}%` }} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSection('experience')}
                className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#256EBD] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" strokeWidth={1.75} />
                <span>Add Experience</span>
              </button>
              <button
                type="button"
                onClick={() => setSection('skills')}
                className="h-10 px-4 rounded-[8px] bg-white/10 hover:bg-white/15 border border-white/20 text-white text-[13px] font-medium"
              >
                Identify Skills (Ollama)
              </button>
            </div>
          </div>

          {/* Real database stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              ['Experiences', experiences.length, 'experience'],
              ['Uploaded Documents', docs.length, 'documents'],
              ['Potential Skills (AI)', skills.length, 'skills'],
              ['Qualification Matches', matches.length, 'qualifications'],
              ['Competency Gaps', gaps.length, 'gaps'],
              ['Assessments', assessments.length, 'assessments'],
              ['External Referrals', referrals.length, 'referrals'],
              ['Certificates', certificates.length, 'certificates'],
            ].map(([label, value, target]) => (
              <button
                key={label as string}
                type="button"
                onClick={() => setSection(target as string)}
                className="bg-white rounded-[12px] border border-[#111827]/10 p-4 text-left hover:border-[#1D5FA7]/40 transition-colors"
              >
                <div className="text-[12px] text-[#64748B]">{label}</div>
                <div className="text-[26px] font-medium text-[#111827] tabular-nums mt-1">{value}</div>
              </button>
            ))}
          </div>

          {/* Recent notifications & top matches */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-medium text-[#111827]">Top Preliminary Qualification Matches</h3>
                <button type="button" onClick={() => setSection('qualifications')} className="text-[12px] text-[#1D5FA7] hover:underline">View all</button>
              </div>
              {matches.length === 0 ? (
                <p className="text-[13px] text-[#475569]">No matches computed yet. Submit experience and run MiniLM matching.</p>
              ) : (
                matches.slice(0, 3).map((m) => {
                  const fw = frameworks.find((f) => f.id === m.framework_id);
                  return (
                    <div key={m.id} className="p-3 rounded-[8px] bg-[#F4F6F9] border border-[#111827]/10 flex items-center justify-between gap-2 text-[13px]">
                      <div className="min-w-0">
                        <div className="font-medium text-[#111827] truncate">{fw?.title || 'Qualification'}</div>
                        <div className="text-[11px] text-[#64748B]">{m.classification.replace(/_/g, ' ')}</div>
                      </div>
                      <span className="font-mono font-medium text-[#0B2545] tabular-nums">{Math.round(Number(m.overall_score) * 100)}%</span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-medium text-[#111827]">Recent Notifications</h3>
                <button type="button" onClick={() => setSection('notifications')} className="text-[12px] text-[#1D5FA7] hover:underline">Inbox</button>
              </div>
              {notifications.length === 0 ? (
                <p className="text-[13px] text-[#475569]">No recent updates yet.</p>
              ) : (
                notifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="p-3 rounded-[8px] bg-[#F4F6F9] text-[13px]">
                    <div className="font-medium text-[#111827]">{n.title}</div>
                    <div className="text-[12px] text-[#475569] mt-0.5">{n.message}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : section === 'experience' ? (
        <CandidateExperienceSection
          userId={userId}
          isOnline={isOnline}
          experiences={experiences}
          candidateProfile={candProfile}
          offlineQueue={offlineQueue}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'documents' ? (
        <CandidateDocumentsSection
          userId={userId}
          experiences={experiences}
          docs={docs}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'skills' ? (
        <CandidateSkillsSection
          userId={userId}
          skills={skills}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'qualifications' ? (
        <CandidateQualificationsSection
          matches={matches}
          frameworks={frameworks}
          awardingBodies={awardingBodies}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'gaps' ? (
        <CandidateGapsSection gaps={gaps} frameworks={frameworks} />
      ) : section === 'reports' ? (
        <CandidateReportsSection
          userId={userId}
          experiences={experiences}
          skills={skills}
          matches={matches}
          gaps={gaps}
          assessments={assessments}
          onBanner={setBanner}
        />
      ) : section === 'assessments' ? (
        <CandidateAssessmentsSection assessments={assessments} frameworks={frameworks} />
      ) : section === 'referrals' ? (
        <CandidateReferralsSection
          referrals={referrals}
          frameworks={frameworks}
          awardingBodies={awardingBodies}
          agencies={agencies}
          onBanner={setBanner}
        />
      ) : section === 'certificates' ? (
        <CandidateCertificatesSection
          certificates={certificates}
          frameworks={frameworks}
          awardingBodies={awardingBodies}
          onBanner={setBanner}
        />
      ) : section === 'notifications' ? (
        <CandidateNotificationsSection notifications={notifications} onReload={loadAll} />
      ) : section === 'profile' ? (
        <CandidateProfileSection
          userId={userId}
          profile={fullProfile}
          trade={candProfile?.trade || 'Electrician'}
          yearsExperience={Number(candProfile?.years_experience || 0)}
          experiences={experiences}
          hasExistingMatches={matches.length > 0 || gaps.length > 0}
          onReload={async () => {
            await refreshProfile();
            await loadAll();
          }}
          onBanner={setBanner}
        />
      ) : (
        <CandidateHelpSection
          userId={userId}
          onNavigate={setSection}
          onBanner={setBanner}
        />
      )}
    </PortalShell>
  );
}
