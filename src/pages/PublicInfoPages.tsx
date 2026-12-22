import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';

function PublicPageFrame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#111827] flex flex-col">
      <header className="h-16 border-b border-[#111827]/10 bg-white">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Skill2Qualify" className="h-8 w-auto object-contain" />
          </Link>
          <div className="flex items-center gap-4 text-[14px]">
            <Link to="/" className="inline-flex items-center gap-1.5 text-[#4B5565] hover:text-[#111827]">
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              <span>Home</span>
            </Link>
            <Link
              to="/login"
              className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white font-medium inline-flex items-center transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-8 py-10 sm:py-14">
        <div className="bg-white rounded-[16px] border border-[#111827]/10 p-6 sm:p-10 space-y-6">
          <div>
            <h1 className="text-[28px] sm:text-[32px] font-medium text-[#111827] leading-tight">
              {title}
            </h1>
            {subtitle && <p className="mt-2 text-[15px] text-[#4B5565]">{subtitle}</p>}
          </div>
          <div className="space-y-4 text-[15px] text-[#4B5565] leading-relaxed">{children}</div>
        </div>
      </main>

      <footer className="border-t border-[#111827]/10 bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#5B6476]">
          <span>Skill2Qualify · Turning Experience into Recognised Competencies</span>
          <div className="flex flex-wrap gap-4">
            <Link to="/about" className="hover:text-[#111827]">About</Link>
            <Link to="/how-it-works" className="hover:text-[#111827]">How it works</Link>
            <Link to="/faqs" className="hover:text-[#111827]">FAQs</Link>
            <Link to="/contact" className="hover:text-[#111827]">Contact &amp; help</Link>
            <Link to="/privacy-policy" className="hover:text-[#111827]">Privacy policy</Link>
            <Link to="/terms" className="hover:text-[#111827]">Terms of use</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function AboutPage() {
  return (
    <PublicPageFrame
      title="About Skill2Qualify"
      subtitle="Turning Experience into Recognised Competencies — developed by Team Restart (NSRIT)."
    >
      <p>
        Skill2Qualify helps workers who gained practical trade skills through informal work, apprenticeships, or self-learning organise their experience and connect with human assessors for structured skill evaluation.
      </p>
      <p>
        Workers can record their practical tasks, upload supporting documents (clearly marked as submitted until verified), run local AI skill identification to discover potential skills, and explore preliminary trade frameworks across Electrician, Plumber, Automotive, and Welder pathways.
      </p>
      <div className="p-4 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[14px] text-[#92400E]">
        <strong className="font-medium text-[#111827]">Important boundary:</strong> Skill2Qualify is not an online teaching platform or an official certifying authority. Final competency verification and certification decisions remain strictly with authorised human assessors and recognised Awarding Bodies.
      </div>
    </PublicPageFrame>
  );
}

export function HowItWorksPage() {
  const steps = [
    ['1. Register & Share Experience', 'Create a worker account and use the 5-step guided form to describe your occupation, work duration, daily tasks, and tools used.'],
    ['2. Upload Supporting Documents', 'Attach work letters, apprenticeship records, or job photographs. Uploaded files remain marked as Submitted (Unverified) until reviewed.'],
    ['3. Discover Potential Skills', 'Run local AI skill identification to extract potential skills grouped into six standard categories and review or flag any item.'],
    ['4. Preliminary Qualification Matching', 'Transparent rules compare your experience and potential skills against illustrative trade frameworks and show missing areas to prepare.'],
    ['5. Human Assessor Verification & Sign-Off', 'An approved human assessor conducts practical checks (online or offline), reviews evidence, and signs off your competency profile.'],
  ];
  return (
    <PublicPageFrame
      title="How Skill2Qualify works"
      subtitle="Every stage keeps worker claims separate from practical skills verified by a human assessor."
    >
      <div className="space-y-3">
        {steps.map(([heading, desc]) => (
          <div key={heading} className="p-4 rounded-[10px] bg-[#F5F7FA] border border-[#111827]/10">
            <h2 className="text-[16px] font-medium text-[#111827]">{heading}</h2>
            <p className="text-[14px] text-[#4B5565] mt-1">{desc}</p>
          </div>
        ))}
      </div>
      <div className="pt-2">
        <Link
          to="/signup/candidate"
          className="h-10 px-5 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[14px] font-medium inline-flex items-center gap-2"
        >
          <span>Get started as a worker</span>
          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </Link>
      </div>
    </PublicPageFrame>
  );
}

export function FaqPage() {
  const faqs = [
    ['Does Skill2Qualify issue official certificates?', 'No. Skill2Qualify generates a structured competency profile and recommendation for human review. Official certification is issued only by recognised Awarding Bodies.'],
    ['Are AI-identified skills considered verified?', 'No. All AI-identified skills are clearly labelled as potential skills derived from your text descriptions. A human assessor must verify practical competence.'],
    ['What happens when I edit my experience later?', 'Editing or deleting a work entry automatically marks previous AI skill results as outdated so you can re-run skill identification on your latest details.'],
    ['Can assessors record evaluations without internet?', 'Yes. After opening an assigned assessment while online, assessors can save checklists and text observations offline in IndexedDB and sync when back online.'],
  ];
  return (
    <PublicPageFrame title="Frequently asked questions">
      <div className="space-y-3">
        {faqs.map(([q, a]) => (
          <div key={q} className="p-4 rounded-[10px] bg-[#F5F7FA] border border-[#111827]/10">
            <h2 className="text-[15px] font-medium text-[#111827]">{q}</h2>
            <p className="text-[14px] text-[#4B5565] mt-1">{a}</p>
          </div>
        ))}
      </div>
    </PublicPageFrame>
  );
}

export function ContactHelpPage() {
  return (
    <PublicPageFrame
      title="Contact & help"
      subtitle="Support information for workers, assessors, and evaluators."
    >
      <div className="p-4 rounded-[10px] bg-[#F5F7FA] border border-[#111827]/10 space-y-1 text-[14px]">
        <div><strong className="text-[#111827]">Project Team:</strong> Team Restart</div>
        <div><strong className="text-[#111827]">Institution:</strong> Nadimpalli Satyanarayana Raju Institute of Technology (NSRIT)</div>
        <div><strong className="text-[#111827]">Official Reference Portals:</strong> National Qualification Register (nqr.gov.in) &amp; NCVET (ncvet.gov.in)</div>
      </div>
      <p className="text-[14px]">
        For best skill identification results, describe your specific hands-on tasks, tools used, and safety steps in plain language.
      </p>
    </PublicPageFrame>
  );
}

export function PrivacyPolicyPage() {
  return (
    <PublicPageFrame title="Privacy policy">
      <ul className="list-disc pl-5 space-y-2 text-[14px]">
        <li>Access to candidate profiles, uploaded documents, and assessments is protected by PostgreSQL Row Level Security (RLS).</li>
        <li>Candidates can only view and manage their own records; assessors can only view candidates explicitly assigned to them.</li>
        <li>Supporting documents are stored in a private storage bucket and accessed via time-limited signed URLs.</li>
        <li>AI text analysis runs locally via Ollama on the host machine and does not send candidate data to external cloud AI providers.</li>
      </ul>
    </PublicPageFrame>
  );
}

export function TermsPage() {
  return (
    <PublicPageFrame title="Terms of use">
      <ul className="list-disc pl-5 space-y-2 text-[14px]">
        <li>Workers agree to provide accurate descriptions of their practical work experience and supporting documents.</li>
        <li>Skill2Qualify provides preliminary skill suggestions and assessment recommendations only; it does not promise eligibility or official certification.</li>
        <li>Seeded trade frameworks are clearly labelled as illustrative demo criteria until replaced with officially verified qualification packs.</li>
      </ul>
    </PublicPageFrame>
  );
}
