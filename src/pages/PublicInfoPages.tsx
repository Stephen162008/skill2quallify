import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Search, CheckCircle2, AlertCircle } from 'lucide-react';
import { PublicShell } from '../components/PublicShell';
import { supabase } from '../lib/supabase';
import type { AwardingBody, ExtendedQualificationFramework } from '../types/platform';

function InfoFrame({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <PublicShell>
      <div className="bg-[#0B2545] text-white py-10">
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="text-[28px] sm:text-[32px] font-medium leading-tight">{title}</h1>
          <p className="text-[15px] text-[#CBD5E1] mt-2 max-w-2xl leading-relaxed">{subtitle}</p>
        </div>
      </div>
      <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        {children}
      </div>
    </PublicShell>
  );
}

export function AboutPage() {
  return (
    <InfoFrame
      title="About Skill2Qualify"
      subtitle="Turning Experience into Recognised Competencies — built by Team Restart, NSRIT."
    >
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4 text-[14px] text-[#475569] leading-relaxed">
        <p>
          Skill2Qualify is an AI-assisted Recognition of Prior Learning (RPL) support platform designed for individuals who gained practical skills through informal work, apprenticeships, or self-learning.
        </p>
        <p>
          The platform combines local <strong className="text-[#111827] font-medium">Ollama (Gemma4:26B)</strong> skill extraction, <strong className="text-[#111827] font-medium">Hugging Face MiniLM</strong> semantic embeddings, a transparent <strong className="text-[#111827] font-medium">Python Matching Engine</strong>, and <strong className="text-[#111827] font-medium">Supabase</strong> PostgreSQL/Auth/Storage with Row Level Security.
        </p>
        <div className="p-4 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[13px]">
          <strong>Important boundary:</strong> Skill2Qualify is not a learning management system, Assessment Agency, or Awarding Body, and it does not independently issue official certificates. Final competency verification and certification authority remain with authorised human assessors and recognised Awarding Bodies.
        </div>
      </div>
    </InfoFrame>
  );
}

export function HowItWorksPage() {
  return (
    <InfoFrame
      title="How Skill2Qualify Works"
      subtitle="From documenting informal work experience to human practical evaluation and AB certificate access."
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {[
          ['1. Candidate Registration & Experience', 'Register as a candidate, complete your profile, and submit structured work experience with optional photos or supporting documents. Offline drafts are supported via IndexedDB.'],
          ['2. Local AI Potential Skill Extraction', 'Our FastAPI backend sends your experience text to local Ollama Gemma4:26B, validates the JSON response with Pydantic, and groups potential skills into 6 categories.'],
          ['3. Semantic Qualification Matching & Gaps', 'Hugging Face MiniLM generates 384-dim embeddings and our Python Matching Engine compares your skills against stored qualification competencies to highlight matches and gaps.'],
          ['4. Human Assessment & Rubric Scoring', 'An approved assessor assigned by the administrator reviews your evidence, accepts or corrects AI mappings, conducts practical evaluation against the framework rubric, and signs off.'],
          ['5. External AB / AA Referral Tracking', 'Platform administrators coordinate referrals to applicable Assessment Agencies and Awarding Bodies and record external progress updates.'],
          ['6. Verified Certificate Access', 'Once an Awarding Body makes an official certification decision, candidates can view status, download verified original AB PDFs, or open official AB portal links.'],
        ].map(([h, p]) => (
          <div key={h} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-2">
            <h2 className="text-[16px] font-medium text-[#111827]">{h}</h2>
            <p className="text-[14px] text-[#475569] leading-relaxed">{p}</p>
          </div>
        ))}
      </div>
    </InfoFrame>
  );
}

export function PublicQualificationsPage() {
  const [frameworks, setFrameworks] = useState<ExtendedQualificationFramework[]>([]);
  const [abMap, setAbMap] = useState<Record<string, AwardingBody>>({});
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [{ data: fws }, { data: abs }] = await Promise.all([
          supabase.from('qualification_frameworks').select('*').eq('is_active', true).order('title'),
          supabase.from('awarding_bodies').select('*'),
        ]);
        setFrameworks((fws || []) as ExtendedQualificationFramework[]);
        const map: Record<string, AwardingBody> = {};
        for (const a of (abs || []) as AwardingBody[]) map[a.id] = a;
        setAbMap(map);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = frameworks.filter((f) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      f.title.toLowerCase().includes(q) ||
      f.trade.toLowerCase().includes(q) ||
      (f.sector || '').toLowerCase().includes(q) ||
      (f.qualification_code || '').toLowerCase().includes(q)
    );
  });

  return (
    <InfoFrame
      title="Qualification Repository Explorer"
      subtitle="Browse public NQR/SSC qualification references and illustrative demo frameworks stored in Skill2Qualify."
    >
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, trade, sector, or QP code"
            className="w-full h-10 pl-9 pr-3 rounded-[8px] border border-[#111827]/15 text-[14px]"
          />
        </div>
        <Link
          to="/signup/candidate"
          className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[13px] font-medium inline-flex items-center"
        >
          Check my experience match
        </Link>
      </div>

      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#475569]">
          Loading qualification repository...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((fw) => {
            const ab = fw.awarding_body_id ? abMap[fw.awarding_body_id] : null;
            const isRef = fw.verification_status === 'public_reference_verified' || fw.is_verified;
            return (
              <div key={fw.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-medium text-[#111827]">{fw.title}</h2>
                    <div className="text-[12px] text-[#64748B] mt-0.5 font-mono tabular-nums">
                      {fw.qualification_code ? `QP: ${fw.qualification_code}` : 'Demo framework'}
                      {fw.nqr_code ? ` · NQR: ${fw.nqr_code}` : ''}
                      {fw.level_label ? ` · ${fw.level_label}` : ''}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] text-[11px] font-medium border ${
                      isRef
                        ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                        : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                    }`}
                  >
                    {isRef ? <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} /> : <AlertCircle className="w-3 h-3" strokeWidth={1.5} />}
                    <span>{fw.source_status_label || (isRef ? 'Public NQR reference' : 'Illustrative demo')}</span>
                  </span>
                </div>

                <p className="text-[13px] text-[#475569] leading-relaxed">{fw.description}</p>

                <div className="text-[12px] text-[#475569] space-y-1 pt-2 border-t border-[#111827]/10">
                  <div><strong className="font-medium text-[#111827]">Trade / Sector:</strong> {fw.trade}{fw.sector ? ` · ${fw.sector}` : ''}</div>
                  {ab && (
                    <div><strong className="font-medium text-[#111827]">Awarding Body Reference:</strong> {ab.name}</div>
                  )}
                  {fw.source_url && (
                    <div>
                      <a
                        href={fw.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#1D5FA7] hover:underline"
                      >
                        <span>Official source reference</span>
                        <ExternalLink className="w-3 h-3" strokeWidth={1.5} />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </InfoFrame>
  );
}

export function FaqPage() {
  return (
    <InfoFrame title="Frequently Asked Questions" subtitle="Clear answers about RPL, AI boundaries, offline drafts, and certificates.">
      <div className="space-y-4">
        {[
          ['Does Skill2Qualify issue official government certificates?', 'No. Skill2Qualify supports experience documentation, AI-assisted skill mapping, and assessor evaluation. Official certification decisions and certificates are issued solely by recognised Awarding Bodies (AB).'],
          ['Are AI-identified skills treated as verified competencies?', 'No. Skills extracted by Ollama Gemma4:26B and semantic matches from Hugging Face MiniLM are always labelled as potential skills for human review.'],
          ['Can I save my work experience if my internet disconnects?', 'Yes. Candidate experience drafts and assessor evaluation drafts are saved locally in IndexedDB and can be synchronized to Supabase when connectivity returns.'],
          ['How do assessors get accounts?', 'Assessor accounts require registration ID and sector verification and must be approved by a Platform Administrator before accessing assigned candidates.'],
        ].map(([q, a]) => (
          <div key={q} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-1.5">
            <h2 className="text-[15px] font-medium text-[#111827]">{q}</h2>
            <p className="text-[14px] text-[#475569] leading-relaxed">{a}</p>
          </div>
        ))}
      </div>
    </InfoFrame>
  );
}

export function ContactHelpPage() {
  return (
    <InfoFrame title="Contact & Help" subtitle="Guidance for candidates, assessors, and RPL administrators using the Skill2Qualify prototype.">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4 text-[14px] text-[#475569]">
        <div>
          <h2 className="text-[16px] font-medium text-[#111827]">Project Team</h2>
          <p className="mt-1">Team Restart · Nadimpalli Satyanarayana Raju Institute of Technology (NSRIT)</p>
        </div>
        <div>
          <h2 className="text-[16px] font-medium text-[#111827]">Technical Prerequisites</h2>
          <p className="mt-1">
            Local AI features require Ollama running with <code className="font-mono text-[12px] bg-[#F4F6F9] px-1.5 py-0.5 rounded">gemma4:26b</code> and the Python FastAPI backend running on port <code className="font-mono text-[12px] bg-[#F4F6F9] px-1.5 py-0.5 rounded">8000</code>.
          </p>
        </div>
      </div>
    </InfoFrame>
  );
}

export function PrivacyPolicyPage() {
  return (
    <InfoFrame title="Privacy Policy" subtitle="Data minimisation, Row Level Security, and private evidence storage.">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-3 text-[14px] text-[#475569] leading-relaxed">
        <p>Skill2Qualify collects only the profile, experience, and supporting document information required for RPL competency exploration and human assessment.</p>
        <p>All candidate records and uploaded evidence files are stored in Supabase PostgreSQL and private Supabase Storage buckets protected by Row Level Security. Files are never exposed via public URLs; short-lived signed URLs are issued only to authorised users.</p>
        <p>AI skill extraction runs locally on Ollama without sending candidate data to third-party cloud LLM APIs.</p>
      </div>
    </InfoFrame>
  );
}

export function TermsPage() {
  return (
    <InfoFrame title="Terms of Use" subtitle="Responsible use of the Skill2Qualify RPL support prototype.">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-3 text-[14px] text-[#475569] leading-relaxed">
        <p>Candidates must submit truthful descriptions of their prior work experience and authentic supporting documents.</p>
        <p>Assessors must evaluate practical competencies independently using approved assessment frameworks and must never treat AI similarity scores as assessment marks.</p>
        <p>Skill2Qualify does not guarantee certification eligibility or represent any government body, Assessment Agency, or Awarding Body.</p>
      </div>
    </InfoFrame>
  );
}
