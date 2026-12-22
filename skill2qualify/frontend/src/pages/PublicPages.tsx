import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ClipboardList, FileCheck, ShieldCheck, Sparkles } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';

export function LandingPage() {
  return (
    <PublicLayout>
      {/* Hero */}
      <section style={{ background: '#FFFFFF', borderBottom: '1px solid #D6DFE4', padding: '48px 0 56px' }}>
        <div className="s2q-container">
          <div style={{ maxWidth: 760 }}>
            <span className="s2q-badge s2q-badge-green">Recognition of Prior Learning · Candidate Portal</span>
            <h1 style={{ fontSize: 'clamp(28px, 4.5vw, 44px)', color: '#183B56', lineHeight: 1.15, margin: '16px 0' }}>
              Your Experience Has Value. Discover the Skills You Already Have.
            </h1>
            <p style={{ fontSize: 18, color: '#54646E', maxWidth: 640, margin: '0 0 24px' }}>
              Explore how your work experience, apprenticeship or self-learning may align with recognised qualification standards.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <Link to="/register" className="s2q-btn s2q-btn-primary">
                <span>Get Started</span>
                <ArrowRight size={18} />
              </Link>
              <Link to="/how-it-works" className="s2q-btn s2q-btn-secondary">
                How It Works
              </Link>
            </div>
            <p style={{ fontSize: 13, color: '#54646E', marginTop: 20 }}>
              <strong>Important:</strong> Skill2Qualify helps organise your experience and suggest potential qualification pathways. It does not issue official certificates — final verification and certification always remain with authorised human assessors and recognised Awarding Bodies.
            </p>
          </div>
        </div>
      </section>

      {/* Four-step explanation */}
      <section style={{ padding: '48px 0' }}>
        <div className="s2q-container">
          <h2 style={{ fontSize: 26, color: '#183B56', margin: '0 0 8px' }}>Four Simple Steps</h2>
          <p style={{ color: '#54646E', margin: '0 0 24px', maxWidth: 640 }}>
            Start from what you already do every day and see where your skills may fit.
          </p>
          <div className="s2q-grid-4">
            <div className="s2q-card">
              <ClipboardList size={24} color="#176B55" />
              <h3 style={{ fontSize: 17, color: '#183B56', margin: '12px 0 8px' }}>1. Share Your Experience</h3>
              <p style={{ fontSize: 14, color: '#54646E', margin: 0 }}>
                Describe your job, apprenticeship, self-learning, or independent practical work in plain words.
              </p>
            </div>
            <div className="s2q-card">
              <FileCheck size={24} color="#176B55" />
              <h3 style={{ fontSize: 17, color: '#183B56', margin: '12px 0 8px' }}>2. Add Supporting Documents</h3>
              <p style={{ fontSize: 14, color: '#54646E', margin: 0 }}>
                Upload work photos, contractor letters, or apprenticeship records to keep your proof organised.
              </p>
            </div>
            <div className="s2q-card">
              <Sparkles size={24} color="#176B55" />
              <h3 style={{ fontSize: 17, color: '#183B56', margin: '12px 0 8px' }}>3. Review Potential Skills</h3>
              <p style={{ fontSize: 14, color: '#54646E', margin: 0 }}>
                Our assistant reviews your work notes and suggests potential skills grouped into clear categories.
              </p>
            </div>
            <div className="s2q-card">
              <ShieldCheck size={24} color="#176B55" />
              <h3 style={{ fontSize: 17, color: '#183B56', margin: '12px 0 8px' }}>4. Explore Qualification Options</h3>
              <p style={{ fontSize: 14, color: '#54646E', margin: 0 }}>
                See preliminary qualification matches and what areas a human assessor would check next.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Who can use & Human assessment notice */}
      <section style={{ background: '#FFFFFF', borderTop: '1px solid #D6DFE4', borderBottom: '1px solid #D6DFE4', padding: '48px 0' }}>
        <div className="s2q-container s2q-grid-2" style={{ gap: 24 }}>
          <div className="s2q-card" style={{ background: '#F5F7F8' }}>
            <h2 style={{ fontSize: 22, color: '#183B56', marginTop: 0 }}>Who Can Use Skill2Qualify</h2>
            <ul style={{ paddingLeft: 20, color: '#263238', lineHeight: 1.8, marginBottom: 0 }}>
              <li>Skilled workers who learned trades through informal employment</li>
              <li>Apprentices and helpers gaining practical experience on site</li>
              <li>Self-taught technicians and independent repair workers</li>
              <li>Experienced workers preparing for formal skill assessment</li>
            </ul>
          </div>
          <div className="s2q-card-soft">
            <h2 style={{ fontSize: 22, color: '#183B56', marginTop: 0 }}>Human Assessment Comes First</h2>
            <p style={{ fontSize: 15, margin: '0 0 12px' }}>
              Submitting experience or seeing suggested skills does not automatically verify competence or grant a certificate.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <CheckCircle2 size={18} color="#176B55" /> Potential skills are clearly marked as unverified
              </span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <CheckCircle2 size={18} color="#176B55" /> Uploaded documents stay marked as "Submitted" until verified
              </span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <CheckCircle2 size={18} color="#176B55" /> Authorised human assessors make final decisions
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Quick FAQs preview */}
      <section style={{ padding: '48px 0' }}>
        <div className="s2q-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
            <h2 style={{ fontSize: 24, color: '#183B56', margin: 0 }}>Frequently Asked Questions</h2>
            <Link to="/faqs" style={{ fontWeight: 600 }}>View all FAQs</Link>
          </div>
          <div className="s2q-grid-2">
            <div className="s2q-card">
              <h3 style={{ fontSize: 16, color: '#183B56', marginTop: 0 }}>Will I receive an official certificate here?</h3>
              <p style={{ fontSize: 14, color: '#54646E', margin: 0 }}>
                No. Skill2Qualify helps you organise your experience and explore preliminary qualification options. Official certification requires practical assessment by an authorised assessor and recognised Awarding Body.
              </p>
            </div>
            <div className="s2q-card">
              <h3 style={{ fontSize: 16, color: '#183B56', marginTop: 0 }}>Do I need formal certificates to register?</h3>
              <p style={{ fontSize: 14, color: '#54646E', margin: 0 }}>
                No. You can register using your work history, apprenticeship experience, or self-learned practical skills.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function AboutPage() {
  return (
    <PublicLayout>
      <div className="s2q-container" style={{ padding: '40px 16px' }}>
        <div className="s2q-card" style={{ maxWidth: 860, margin: '0 auto' }}>
          <h1 style={{ color: '#183B56', marginTop: 0 }}>About Skill2Qualify</h1>
          <p>
            <strong>Skill2Qualify</strong> (developed by Team Restart, Nadimpalli Satyanarayana Raju Institute of Technology) helps individuals who have gained practical skills outside formal classrooms document their experience, discover potential skills, and explore relevant qualification pathways.
          </p>
          <h2 style={{ fontSize: 20, color: '#183B56' }}>What Skill2Qualify Does</h2>
          <ul style={{ lineHeight: 1.8 }}>
            <li>Collects structured work, apprenticeship, and self-learning experience records.</li>
            <li>Stores supporting documents securely while clearly marking them as submitted (not yet verified).</li>
            <li>Uses a local assistant to identify potential skills and organise them into clear categories.</li>
            <li>Provides preliminary qualification suggestions and highlights areas needing further proof.</li>
          </ul>
          <h2 style={{ fontSize: 20, color: '#183B56' }}>What Skill2Qualify Does Not Do</h2>
          <p style={{ marginBottom: 0 }}>
            Skill2Qualify is not an online teaching portal, examination board, or certifying authority. Final competency verification and official certification remain strictly with authorised human assessors and recognised Awarding Bodies.
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

export function HowItWorksPage() {
  return (
    <PublicLayout>
      <div className="s2q-container" style={{ padding: '40px 16px' }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          <h1 style={{ color: '#183B56', marginTop: 0 }}>How Skill2Qualify Works</h1>
          <p style={{ color: '#54646E', marginBottom: 24 }}>
            Follow five straightforward steps to turn your practical work background into a structured skill summary.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {[
              ['Step 1: Register Your Account', 'Create a free candidate profile with your name, contact details, state, and district.'],
              ['Step 2: Submit Work or Learning Experience', 'Use the five-step guided form to describe your occupation, duration, daily activities, and tools used.'],
              ['Step 3: Upload Supporting Documents', 'Attach work photographs, contractor letters, or apprenticeship records. Uploaded files remain marked as Submitted until reviewed by an assessor.'],
              ['Step 4: Identify Potential Skills', 'Run skill identification to extract potential skills from your experience and organise them into six clear categories.'],
              ['Step 5: Explore Preliminary Qualification Options', 'Compare your potential skills with sample qualification criteria to see possible matches and missing areas to prepare for human assessment.'],
            ].map(([heading, desc]) => (
              <div key={heading} className="s2q-card">
                <h2 style={{ fontSize: 18, color: '#183B56', margin: '0 0 8px' }}>{heading}</h2>
                <p style={{ margin: 0, color: '#54646E' }}>{desc}</p>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 24 }}>
            <Link to="/register" className="s2q-btn s2q-btn-primary">Get Started Now</Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

export function FaqPage() {
  const faqs = [
    ['Does Skill2Qualify issue an official certificate?', 'No. Skill2Qualify only helps organise your experience, identify potential skills, and show preliminary qualification matches. Official certificates are issued only by recognised Awarding Bodies after formal human assessment.'],
    ['Are the identified skills considered verified?', 'No. Identified skills are clearly labelled as potential skills based on what you wrote. A qualified human assessor must verify practical competency.'],
    ['What kinds of documents can I upload?', 'You can upload PDF, JPG, PNG, or WEBP files (up to 5 MB each), such as experience letters, apprenticeship records, or photographs of completed practical work.'],
    ['Can I update my experience later?', 'Yes. You can edit or delete your experience records anytime and re-run skill identification so your dashboard always reflects your latest information.'],
    ['Is this a course or online training platform?', 'No. Skill2Qualify focuses on recognising skills you have already learned through work, apprenticeships, or self-learning.'],
  ];

  return (
    <PublicLayout>
      <div className="s2q-container" style={{ padding: '40px 16px' }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          <h1 style={{ color: '#183B56', marginTop: 0 }}>Frequently Asked Questions</h1>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {faqs.map(([q, a]) => (
              <div key={q} className="s2q-card">
                <h2 style={{ fontSize: 17, color: '#183B56', margin: '0 0 8px' }}>{q}</h2>
                <p style={{ margin: 0, color: '#54646E' }}>{a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

export function ContactHelpPage() {
  return (
    <PublicLayout>
      <div className="s2q-container" style={{ padding: '40px 16px' }}>
        <div className="s2q-card" style={{ maxWidth: 800, margin: '0 auto' }}>
          <h1 style={{ color: '#183B56', marginTop: 0 }}>Contact &amp; Help</h1>
          <p>
            Need help filling out your experience form, uploading supporting documents, or understanding your skill summary?
          </p>
          <div className="s2q-card-soft" style={{ marginBottom: 20 }}>
            <h2 style={{ fontSize: 17, color: '#183B56', margin: '0 0 8px' }}>Project Support Desk (Academic Prototype)</h2>
            <p style={{ margin: '4px 0', fontSize: 14 }}><strong>Team:</strong> Team Restart</p>
            <p style={{ margin: '4px 0', fontSize: 14 }}><strong>Institution:</strong> Nadimpalli Satyanarayana Raju Institute of Technology (NSRIT)</p>
            <p style={{ margin: '4px 0', fontSize: 14 }}><strong>Official Qualification Reference Portals:</strong> National Qualification Register (nqr.gov.in) &amp; NCVET (ncvet.gov.in)</p>
          </div>
          <h2 style={{ fontSize: 18, color: '#183B56' }}>Tips for Best Results</h2>
          <ul style={{ color: '#54646E', lineHeight: 1.8, marginBottom: 0 }}>
            <li>Describe the exact tasks you performed (for example: wiring switchboards, testing circuits, fitting pipes, or arc welding frames).</li>
            <li>List the tools and safety equipment you used on the job.</li>
            <li>If you edit an experience later, click <strong>Re-run Skill Identification</strong> to refresh your results.</li>
          </ul>
        </div>
      </div>
    </PublicLayout>
  );
}

export function PrivacyPolicyPage() {
  return (
    <PublicLayout>
      <div className="s2q-container" style={{ padding: '40px 16px' }}>
        <div className="s2q-card" style={{ maxWidth: 820, margin: '0 auto' }}>
          <h1 style={{ color: '#183B56', marginTop: 0 }}>Privacy Policy</h1>
          <p>
            Skill2Qualify stores your account profile, experience entries, uploaded documents, and identified potential skills locally in the application's SQLite database and private uploads folder.
          </p>
          <ul style={{ lineHeight: 1.8, color: '#54646E' }}>
            <li>Your password is stored using salted cryptographic hashing and never saved in plain text.</li>
            <li>Uploaded evidence documents are protected behind your login and are not exposed as public links.</li>
            <li>Your experience descriptions are analysed locally on this machine to identify potential skills and are not sent to paid third-party AI services.</li>
            <li>You may edit or delete your experience records and uploaded documents at any time from your dashboard.</li>
          </ul>
        </div>
      </div>
    </PublicLayout>
  );
}

export function TermsPage() {
  return (
    <PublicLayout>
      <div className="s2q-container" style={{ padding: '40px 16px' }}>
        <div className="s2q-card" style={{ maxWidth: 820, margin: '0 auto' }}>
          <h1 style={{ color: '#183B56', marginTop: 0 }}>Terms of Use</h1>
          <ul style={{ lineHeight: 1.8, color: '#54646E' }}>
            <li><strong>Accuracy of Information:</strong> Candidates agree to provide truthful descriptions of their practical work, apprenticeships, and supporting documents.</li>
            <li><strong>No Official Certification:</strong> Using Skill2Qualify does not guarantee eligibility, practical pass outcomes, or official certification.</li>
            <li><strong>Preliminary Guidance Only:</strong> Identified skills and qualification matches are preliminary suggestions intended to help candidates prepare for formal human assessment.</li>
            <li><strong>Sample Qualification Data:</strong> Unverified sample qualifications are clearly marked in the interface until replaced with officially verified records.</li>
          </ul>
        </div>
      </div>
    </PublicLayout>
  );
}
