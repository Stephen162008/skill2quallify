import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Sparkles,
  Award,
  ClipboardCheck,
  FileText,
  UserCheck,
  ShieldCheck,
  Building2,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import { PublicShell } from '../components/PublicShell';
import { useAuth } from '../context/AuthContext';

const QUICK_SERVICES = [
  {
    title: 'Submit Experience',
    desc: 'Record informal jobs, apprenticeships, or self-learning in 5 guided steps.',
    icon: Briefcase,
    to: '/signup/candidate',
    cta: 'Start now',
  },
  {
    title: 'Identify Skills',
    desc: 'Extract potential skills from your work story using local Ollama Gemma4:26B.',
    icon: Sparkles,
    to: '/login/candidate',
    cta: 'Explore',
  },
  {
    title: 'Explore Qualifications',
    desc: 'Browse NQR/SSC public qualification standards and semantic match pathways.',
    icon: Award,
    to: '/qualifications',
    cta: 'Browse',
  },
  {
    title: 'Track Assessment',
    desc: 'Follow assessor reviews, practical evaluations, and external AB referrals.',
    icon: ClipboardCheck,
    to: '/login',
    cta: 'Track',
  },
  {
    title: 'Access Reports',
    desc: 'Download competency reports and access verified Awarding Body certificates.',
    icon: FileText,
    to: '/login/candidate',
    cta: 'Open',
  },
];

export function LandingPage() {
  const { profile } = useAuth();
  const dashboardPath =
    profile?.role === 'admin'
      ? '/admin'
      : profile?.role === 'assessor'
      ? '/assessor'
      : '/candidate';

  return (
    <PublicShell>
      {/* Institutional Deep Civic Navy Hero (Passport Seva reference clarity, original Skill2Qualify identity) */}
      <section className="bg-[#0B2545] text-white">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-24 lg:pt-16 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[6px] bg-white/10 border border-white/15 text-[12px] text-[#E2E8F0]">
                <span className="w-2 h-2 rounded-full bg-[#D99B16]" aria-hidden="true" />
                <span>Recognition of Prior Learning (RPL) Support Platform</span>
              </div>

              <h1 className="text-[32px] sm:text-[42px] lg:text-[46px] font-medium leading-[1.12] tracking-[-0.02em] text-white">
                Your Experience Has Value. Discover the Skills You Already Have.
              </h1>

              <p className="text-[16px] sm:text-[18px] text-[#CBD5E1] leading-[1.55] max-w-[38rem]">
                Explore how your work experience, apprenticeship or self-learning may align with recognised qualification standards.
              </p>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <Link
                  to={profile ? dashboardPath : '/signup/candidate'}
                  className="min-h-[46px] px-6 rounded-[8px] bg-[#1D5FA7] hover:bg-[#256EBD] text-white text-[15px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{profile ? 'Open My Workspace' : 'Get Started'}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
                <Link
                  to="/how-it-works"
                  className="min-h-[46px] px-6 rounded-[8px] bg-white/10 hover:bg-white/15 border border-white/25 text-white text-[15px] font-medium inline-flex items-center justify-center transition-colors"
                >
                  How It Works
                </Link>
              </div>

              <div className="pt-4 border-t border-white/15 text-[13px] text-[#CBD5E1] flex items-start gap-2.5">
                <UserCheck className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>
                  <strong className="font-medium text-white">Human authority preserved:</strong>{' '}
                  AI identifies potential skills and semantic matches for guidance only. Authorised assessors evaluate practical competence and recognised Awarding Bodies make official certification decisions.
                </span>
              </div>
            </div>

            {/* Right visual: Real practical trade assessment photograph */}
            <div className="lg:col-span-5">
              <figure className="rounded-[12px] overflow-hidden border border-white/15 bg-[#102F56] shadow-[0_12px_32px_rgba(0,0,0,0.28)]">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <img
                    src="/images/hero-electrician.jpg"
                    alt="Skilled worker inspecting an electrical switchboard during practical work"
                    loading="eager"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <figcaption className="px-4 py-3 text-[12px] text-[#CBD5E1] flex items-center justify-between gap-2">
                  <span>Structured evidence &amp; human practical assessment</span>
                  <span className="font-mono text-[11px] text-[#94A3B8]">CC BY-SA 4.0</span>
                </figcaption>
              </figure>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Overlapping Quick Service Cards (Passport Seva inspired service desk strip) */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 -mt-14 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {QUICK_SERVICES.map((svc) => {
            const Icon = svc.icon;
            return (
              <Link
                key={svc.title}
                to={svc.to}
                className="group bg-white rounded-[12px] border border-[#111827]/10 shadow-[0_6px_18px_rgba(11,37,69,0.07)] p-5 flex flex-col items-center text-center hover:border-[#1D5FA7]/40 transition-colors"
              >
                <div className="w-12 h-12 rounded-full bg-[#D99B16] text-[#111827] flex items-center justify-center mb-3.5">
                  <Icon className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <h2 className="text-[15px] font-medium text-[#111827]">{svc.title}</h2>
                <p className="text-[12px] text-[#475569] mt-1.5 leading-relaxed flex-1">
                  {svc.desc}
                </p>
                <div className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1D5FA7] group-hover:text-[#0B2545]">
                  <span>{svc.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Know About Our Services — 4-Step End-to-End RPL Workflow */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="max-w-2xl">
          <h2 className="text-[24px] sm:text-[28px] font-medium text-[#111827]">
            Know About Our Services
          </h2>
          <p className="text-[15px] text-[#475569] mt-1.5 leading-relaxed">
            A transparent four-stage pathway that keeps self-declared experience, AI suggestions, and human-verified competencies strictly separate.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mt-8">
          {[
            {
              step: '01',
              title: 'Document Experience',
              body: 'Submit employment, apprenticeship, or self-learning history and upload supporting photos or work records — online or saved offline.',
              tag: 'Candidate-provided',
            },
            {
              step: '02',
              title: 'Local AI Skill & Semantic Match',
              body: 'Ollama Gemma4:26B extracts potential skills and Hugging Face MiniLM compares meaning against qualification requirements to show gaps.',
              tag: 'Advisory AI only',
            },
            {
              step: '03',
              title: 'Authorised Human Assessment',
              body: 'An assigned assessor reviews evidence, verifies mappings, and scores practical tasks using the applicable qualification rubric.',
              tag: 'Human-verified',
            },
            {
              step: '04',
              title: 'AB Referral & Certificate Access',
              body: 'Coordinators track referrals to recognised Awarding Bodies and provide verified access to official AB-issued certificates or portal links.',
              tag: 'Awarding Body authority',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[12px] text-[#64748B]">Stage {item.step}</span>
                  <span className="px-2 py-0.5 rounded-[6px] bg-[#EEF3F9] text-[#0B2545] text-[11px] font-medium">
                    {item.tag}
                  </span>
                </div>
                <h3 className="text-[16px] font-medium text-[#111827] mt-2.5">{item.title}</h3>
                <p className="text-[13px] text-[#475569] mt-1.5 leading-relaxed">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Role Portals Section */}
      <section className="bg-white border-y border-[#111827]/10 py-14">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-[24px] sm:text-[28px] font-medium text-[#111827]">
              Three Dedicated Role Workspaces
            </h2>
            <p className="text-[15px] text-[#475569] mt-1.5 leading-relaxed">
              Every workspace is protected by Supabase Authentication and PostgreSQL Row Level Security.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
            <div className="rounded-[12px] border border-[#111827]/10 bg-[#F4F6F9] p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-[8px] bg-[#0B2545] text-white flex items-center justify-center">
                  <Briefcase className="w-5 h-5" strokeWidth={1.5} />
                </div>
                <h3 className="text-[18px] font-medium text-[#111827]">Candidate / Worker Portal</h3>
                <p className="text-[14px] text-[#475569] leading-relaxed">
                  Built in plain language for skilled workers. Submit experience in 5 steps, upload supporting documents, explore potential skills and gaps, track referrals, and download reports.
                </p>
              </div>
              <div className="flex gap-2">
                <Link
                  to="/signup/candidate"
                  className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[13px] font-medium inline-flex items-center"
                >
                  Register
                </Link>
                <Link
                  to="/login/candidate"
                  className="h-10 px-4 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#EEF3F9] text-[#111827] text-[13px] font-medium inline-flex items-center"
                >
                  Sign in
                </Link>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#111827]/10 bg-[#F4F6F9] p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-[8px] bg-[#0B2545] text-white flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" strokeWidth={1.5} />
                </div>
                <h3 className="text-[18px] font-medium text-[#111827]">Authorised Assessor Portal</h3>
                <p className="text-[14px] text-[#475569] leading-relaxed">
                  Review assigned candidates, verify uploaded evidence, accept or reject AI mappings, load exact framework versions, record rubric-based scores offline or online, and sign off reports.
                </p>
              </div>
              <div>
                <Link
                  to="/login/assessor"
                  className="h-10 px-4 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
                >
                  <span>Assessor sign in</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#111827]/10 bg-[#F4F6F9] p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-[8px] bg-[#0B2545] text-white flex items-center justify-center">
                  <Building2 className="w-5 h-5" strokeWidth={1.5} />
                </div>
                <h3 className="text-[18px] font-medium text-[#111827]">Platform Administrator</h3>
                <p className="text-[14px] text-[#475569] leading-relaxed">
                  Coordinate users, Awarding Body and Assessment Agency directory records, qualification frameworks, rubrics, assessor assignments, referrals, certificate verification, and audit logs.
                </p>
              </div>
              <div>
                <Link
                  to="/login/admin"
                  className="h-10 px-4 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#EEF3F9] text-[#111827] text-[13px] font-medium inline-flex items-center gap-1.5"
                >
                  <span>Administrator sign in</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Key Capabilities & Safeguards Strip */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex items-start gap-3.5">
            <WifiOff className="w-5 h-5 text-[#1D5FA7] shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <h3 className="text-[15px] font-medium text-[#111827]">Offline Draft Capture &amp; Sync</h3>
              <p className="text-[13px] text-[#475569] mt-1 leading-relaxed">
                Candidates and assessors can save experience and evaluation drafts locally in IndexedDB and synchronize to Supabase with conflict detection when back online.
              </p>
            </div>
          </div>
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex items-start gap-3.5">
            <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <h3 className="text-[15px] font-medium text-[#111827]">Public NQR Reference Support</h3>
              <p className="text-[13px] text-[#475569] mt-1 leading-relaxed">
                Every qualification record displays its source URL, verification status, and clearly distinguishes public catalog references from official AB/AA-approved scoring rubrics.
              </p>
            </div>
          </div>
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex items-start gap-3.5">
            <ShieldCheck className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <h3 className="text-[15px] font-medium text-[#111827]">No Fabricated Certificates</h3>
              <p className="text-[13px] text-[#475569] mt-1 leading-relaxed">
                Skill2Qualify never generates fake certificates. It provides verified access to original AB-issued PDFs or official Awarding Body portal links after external certification.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
