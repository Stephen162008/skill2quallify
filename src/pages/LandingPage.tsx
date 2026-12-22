import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  UserCheck,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { profile } = useAuth();

  const dashboardPath =
    profile?.role === 'admin'
      ? '/admin'
      : profile?.role === 'assessor'
      ? '/assessor'
      : '/candidate';

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#111827] flex flex-col">
      {/* Quiet navigation */}
      <header className="h-16 border-b border-[#111827]/10 bg-white">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-[8px] py-1 focus-visible:outline-2 focus-visible:outline-[#1E40AF] focus-visible:outline-offset-2"
          >
            <img src="/logo.png" alt="Skill2Qualify" className="h-9 w-auto object-contain" />
          </Link>

          <nav className="flex items-center gap-3 sm:gap-6" aria-label="Main navigation">
            <a
              href="#how-it-works"
              className="hidden md:inline text-[14px] text-[#4B5565] hover:text-[#111827] transition-colors rounded-[6px] py-1"
            >
              How it works
            </a>
            <a
              href="#sample-sheet"
              className="hidden md:inline text-[14px] text-[#4B5565] hover:text-[#111827] transition-colors rounded-[6px] py-1"
            >
              Sample skill sheet
            </a>
            <a
              href="#roles"
              className="hidden lg:inline text-[14px] text-[#4B5565] hover:text-[#111827] transition-colors rounded-[6px] py-1"
            >
              Who it is for
            </a>
            {profile ? (
              <Link
                to={dashboardPath}
                className="h-10 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Open workspace</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="h-10 px-3 rounded-[8px] text-[14px] font-medium text-[#4B5565] hover:text-[#111827] inline-flex items-center transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/signup/candidate"
                  className="h-10 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[14px] font-medium inline-flex items-center transition-colors whitespace-nowrap"
                >
                  I’m a worker
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero: Asymmetric split with real photograph */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left column: plain-language text block */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 text-[13px] font-mono text-[#4B5565]">
                <span className="w-2 h-2 rounded-full bg-[#1E40AF]" aria-hidden="true" />
                <span>Electrician pilot · Practical skill assessment</span>
              </div>

              <h1 className="text-[32px] sm:text-[44px] lg:text-[48px] font-medium text-[#111827] leading-[1.1] tracking-[-0.02em]">
                Get your hands-on trade skills assessed and documented
              </h1>

              <p className="text-[16px] sm:text-[18px] text-[#4B5565] leading-[1.55] max-w-[36rem]">
                Built for workers who learned on the job and the assessors who evaluate them. Workers share their practical experience, assessors check skills using a clear checklist online or offline, and an optional AI summary helps highlight missing proof.
              </p>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <Link
                  to="/signup/candidate"
                  className="min-h-[44px] px-5 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[15px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>I’m a worker</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
                <Link
                  to="/login/assessor"
                  className="min-h-[44px] px-5 rounded-[8px] bg-white hover:bg-[#ECEFF4] border border-[#111827]/15 text-[#111827] text-[15px] font-medium inline-flex items-center justify-center transition-colors"
                >
                  I’m an assessor
                </Link>
              </div>

              <div className="pt-4 border-t border-[#111827]/10 text-[13px] text-[#4B5565] leading-relaxed">
                <span className="font-medium text-[#111827]">Human decision first:</span>{' '}
                A human assessor always reviews the evidence and makes the final assessment decision. SkillBridge prepares a recommendation for review and does not issue official certificates.
              </div>
            </div>

            {/* Right column: Real stock photograph */}
            <div className="lg:col-span-6">
              <figure className="bg-white rounded-[16px] border border-[#111827]/10 shadow-[0_8px_24px_rgba(0,0,0,0.06)] overflow-hidden">
                <div className="aspect-[4/3] sm:aspect-[16/11] w-full overflow-hidden bg-[#ECEFF4]">
                  <img
                    src="/images/hero-electrician.jpg"
                    alt="An electrician inspecting and servicing a residential electrical switchboard with a screwdriver"
                    loading="eager"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <figcaption className="px-5 py-3 bg-white border-t border-[#111827]/10 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#5B6476]">
                  <span>Practical trade skills checked through structured observation</span>
                  <span className="font-mono">Photo: Fredericknoronha (CC BY-SA 4.0)</span>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* How SkillBridge works — with real supporting photography */}
        <section id="how-it-works" className="border-t border-[#111827]/10 bg-white">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 sm:py-16">
            <div className="max-w-2xl">
              <h2 className="text-[24px] sm:text-[28px] font-medium text-[#111827] leading-tight">
                How SkillBridge works
              </h2>
              <p className="text-[15px] text-[#4B5565] mt-2 leading-relaxed">
                Every stage keeps what a worker claims separate from what a human assessor checks in person.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
              {/* Step 1 */}
              <article className="rounded-[12px] border border-[#111827]/10 bg-[#F5F7FA] overflow-hidden flex flex-col">
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#ECEFF4]">
                  <img
                    src="/images/step-training.jpg"
                    alt="A worker discussing their practical work background during a one-on-one session"
                    loading="lazy"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="p-5 flex-1">
                  <div className="font-mono text-[12px] text-[#5B6476]">Step 01</div>
                  <h3 className="text-[16px] font-medium text-[#111827] mt-1">
                    Share work experience
                  </h3>
                  <p className="text-[14px] text-[#4B5565] mt-1.5 leading-relaxed">
                    Workers list their trade, years on the job, and everyday tasks. Entries stay clearly marked as claimed until checked.
                  </p>
                </div>
              </article>

              {/* Step 2 */}
              <article className="rounded-[12px] border border-[#111827]/10 bg-[#F5F7FA] overflow-hidden flex flex-col">
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#ECEFF4]">
                  <img
                    src="/images/step-panel.jpg"
                    alt="Electrical hand tools including wire strippers, crimpers, insulated screwdrivers, and a voltage tester"
                    loading="lazy"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="p-5 flex-1">
                  <div className="font-mono text-[12px] text-[#5B6476]">Step 02</div>
                  <h3 className="text-[16px] font-medium text-[#111827] mt-1">
                    Match a practical checklist
                  </h3>
                  <p className="text-[14px] text-[#4B5565] mt-1.5 leading-relaxed">
                    Transparent rules suggest a matching trade checklist with clear reasons. The assigned assessor reviews and confirms it.
                  </p>
                </div>
              </article>

              {/* Step 3 */}
              <article className="rounded-[12px] border border-[#111827]/10 bg-[#F5F7FA] overflow-hidden flex flex-col">
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#ECEFF4]">
                  <img
                    src="/images/step-wiring.jpg"
                    alt="A technician wearing insulated gloves wiring a breaker panel during a practical electrical task"
                    loading="lazy"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="p-5 flex-1">
                  <div className="font-mono text-[12px] text-[#5B6476]">Step 03</div>
                  <h3 className="text-[16px] font-medium text-[#111827] mt-1">
                    Observe on site, online or offline
                  </h3>
                  <p className="text-[14px] text-[#4B5565] mt-1.5 leading-relaxed">
                    Assessors record practical checks and notes on site. Prepared assessments can be saved on the device offline and synced later.
                  </p>
                </div>
              </article>
            </div>

            {/* Step 4 callout bar: Optional AI summary & human sign-off */}
            <div className="mt-6 p-5 rounded-[12px] border border-[#111827]/10 bg-[#F5F7FA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[8px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[15px] font-medium text-[#111827]">
                    Step 04 · Optional local AI assistance and human sign-off
                  </div>
                  <p className="text-[14px] text-[#4B5565] mt-0.5 leading-relaxed">
                    When running with the local Ollama AI service on the assessor’s laptop, a local model can summarize the assessor’s text notes and flag missing evidence. The human assessor accepts or overrides with a reason and signs off the final profile.
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#15803D] shrink-0">
                <UserCheck className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Human sign-off required</span>
              </div>
            </div>
          </div>
        </section>

        {/* Sample Skill Sheet — moved below the hero */}
        <section id="sample-sheet" className="border-t border-[#111827]/10 bg-[#F5F7FA]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 sm:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-5 space-y-4">
                <h2 className="text-[24px] sm:text-[28px] font-medium text-[#111827] leading-tight">
                  See how claimed skills stay separate from assessed skills
                </h2>
                <p className="text-[15px] text-[#4B5565] leading-relaxed">
                  SkillBridge never treats a worker’s self-reported job history as verified competence. Every skill moves through three visible stages so both the worker and reviewer know what has been checked.
                </p>

                <ul className="space-y-3 pt-2 text-[14px] text-[#4B5565]">
                  <li className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#B45309] mt-1.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="font-medium text-[#111827]">Claimed by worker:</strong>{' '}
                      Shared in work history; hands-on check still required.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1E40AF] mt-1.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="font-medium text-[#111827]">Evidence collected:</strong>{' '}
                      Practical checklist or observation notes recorded by the assessor.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] mt-1.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="font-medium text-[#111827]">Assessed by a human:</strong>{' '}
                      Reviewed and decided by an authorized human assessor.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-7">
                <div
                  className="bg-white rounded-[16px] border border-[#111827]/10 shadow-[0_8px_24px_rgba(0,0,0,0.05)] overflow-hidden"
                  aria-label="Sample skill assessment sheet"
                >
                  <div className="px-5 sm:px-6 py-4 border-b border-[#111827]/10 bg-[#ECEFF4]/60 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[12px] font-mono text-[#5B6476]">
                        Sample skill sheet · Example data
                      </div>
                      <div className="text-[15px] font-medium text-[#111827] mt-0.5">
                        Ravi Kumar · Electrician (5 yrs experience)
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12px] font-medium shrink-0">
                      Illustrative demo criteria
                    </span>
                  </div>

                  <div className="p-5 sm:p-6 space-y-3">
                    <div className="rubric-rail border-l-[#15803D] bg-[#F5F7FA] rounded-r-[8px] px-4 py-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#111827]">
                          Safe power shutoff and testing
                        </div>
                        <p className="text-[13px] text-[#4B5565] mt-1">
                          Assessor watched Ravi turn off the main switch and test the line before starting work.
                        </p>
                      </div>
                      <span className="self-start px-2.5 py-0.5 rounded-[6px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-[12px] font-medium shrink-0">
                        Assessed by a human
                      </span>
                    </div>

                    <div className="rubric-rail border-l-[#1E40AF] bg-[#F5F7FA] rounded-r-[8px] px-4 py-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#111827]">
                          Home wiring and switchboard setup
                        </div>
                        <p className="text-[13px] text-[#4B5565] mt-1">
                          Practical checklist completed (4 of 4 steps). Waiting for final assessor sign-off.
                        </p>
                      </div>
                      <span className="self-start px-2.5 py-0.5 rounded-[6px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] text-[12px] font-medium shrink-0">
                        Evidence collected
                      </span>
                    </div>

                    <div className="rubric-rail border-l-[#B45309] bg-[#F5F7FA] rounded-r-[8px] px-4 py-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#111827]">
                          Earthing and multimeter checks
                        </div>
                        <p className="text-[13px] text-[#4B5565] mt-1">
                          Listed by the worker in their job history. Hands-on check still needed.
                        </p>
                      </div>
                      <span className="self-start px-2.5 py-0.5 rounded-[6px] bg-white border border-[#111827]/15 text-[#4B5565] text-[12px] font-medium shrink-0">
                        Claimed by worker
                      </span>
                    </div>
                  </div>

                  <div className="px-5 sm:px-6 py-3.5 border-t border-[#111827]/10 bg-white flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#5B6476]">
                    <span>Recommendation for human review · Not an official certificate</span>
                    <span className="font-mono text-[#111827] tabular-nums">3 of 5 skills shown</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Roles summary */}
        <section id="roles" className="border-t border-[#111827]/10 bg-white">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-14">
            <h2 className="text-[22px] sm:text-[24px] font-medium text-[#111827]">
              Built for workers and assessors, with admin oversight
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
              <div className="p-6 rounded-[12px] bg-[#F5F7FA] border border-[#111827]/10 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="text-[16px] font-medium text-[#111827]">For workers</h3>
                  <ul className="mt-3 space-y-2.5 text-[14px] text-[#4B5565]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#5B6476] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>Create an account and describe your hands-on job experience</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#5B6476] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>See your assessment status and read your final skill profile</span>
                    </li>
                  </ul>
                </div>
                <Link
                  to="/signup/candidate"
                  className="text-[14px] font-medium text-[#1E40AF] hover:underline inline-flex items-center gap-1"
                >
                  <span>I’m a worker</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
              </div>

              <div className="p-6 rounded-[12px] bg-[#F5F7FA] border border-[#111827]/10 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="text-[16px] font-medium text-[#111827]">For assessors</h3>
                  <ul className="mt-3 space-y-2.5 text-[14px] text-[#4B5565]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#5B6476] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>View only candidates assigned to you after admin approval</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#5B6476] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>Record practical checks, review optional AI notes, and sign off</span>
                    </li>
                  </ul>
                </div>
                <Link
                  to="/login/assessor"
                  className="text-[14px] font-medium text-[#1E40AF] hover:underline inline-flex items-center gap-1"
                >
                  <span>I’m an assessor</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
              </div>

              <div className="p-6 rounded-[12px] bg-[#F5F7FA] border border-[#111827]/10">
                <h3 className="text-[16px] font-medium text-[#111827]">For administrators</h3>
                <ul className="mt-3 space-y-2.5 text-[14px] text-[#4B5565]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#5B6476] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Approve assessor accounts and assign workers to assessors</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#5B6476] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Manage trade skill checklists clearly marked as demo or verified</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#111827]/10 bg-[#F5F7FA]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#5B6476]">
          <span>Skill2Qualify · Turning Experience into Recognised Competencies</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/about" className="hover:text-[#111827]">About</Link>
            <Link to="/how-it-works" className="hover:text-[#111827]">How it works</Link>
            <Link to="/faqs" className="hover:text-[#111827]">FAQs</Link>
            <Link to="/contact" className="hover:text-[#111827]">Contact &amp; help</Link>
            <Link to="/privacy-policy" className="hover:text-[#111827]">Privacy</Link>
            <Link to="/terms" className="hover:text-[#111827]">Terms</Link>
          </div>
          <span>
            Not affiliated with NCVET, MSDE, or Skill India Digital. Recommendations require authorized human review.
          </span>
        </div>
      </footer>
    </div>
  );
}
