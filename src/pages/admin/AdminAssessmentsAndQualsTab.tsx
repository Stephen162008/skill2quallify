import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  ExternalLink,
  Download,
  Lock,
  Plus,
  Layers,
  Upload,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { AssessmentStatusBadge } from '../../components/StatusBadges';
import { downloadPdfReport, importQualificationsBatch } from '../../services/api';
import { AdminConfirmModal } from './AdminConfirmModal';
import type {
  Assessment,
  AwardingBody,
  ExtendedFrameworkCompetency,
  ExtendedProfile,
  ExtendedQualificationFramework,
  FrameworkVersionRecord,
} from '../../types/platform';

export type AssessmentFilterKey =
  | 'all'
  | 'in_progress'
  | 'completed'
  | 'awaiting_review'
  | 'more_evidence_needed'
  | 'not_started';

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getSourceBadge(fw: ExtendedQualificationFramework | undefined) {
  if (!fw) {
    return {
      label: 'Unspecified',
      cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
    };
  }
  if (fw.verification_status === 'ab_verified') {
    return {
      label: 'Verified AB framework',
      cls: 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]',
    };
  }
  if (fw.verification_status === 'public_reference_verified' || fw.is_verified) {
    return {
      label: 'Public NQR/SSC reference (rubric illustrative)',
      cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    };
  }
  return {
    label: 'Illustrative demo criteria',
    cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  };
}

export function AdminAssessmentsTab({
  initialFilter = 'all',
  assessments,
  profiles,
  frameworks,
  onBanner,
}: {
  initialFilter?: AssessmentFilterKey;
  assessments: Assessment[];
  profiles: ExtendedProfile[];
  frameworks: ExtendedQualificationFramework[];
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssessmentFilterKey>(initialFilter);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    setStatusFilter(initialFilter);
  }, [initialFilter]);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const frameworkMap = useMemo(() => new Map(frameworks.map((f) => [f.id, f])), [frameworks]);

  const counts = useMemo(() => {
    const inProgress = assessments.filter(
      (a) => a.status === 'in_progress' || a.status === 'awaiting_review' || a.status === 'more_evidence_needed'
    ).length;
    const completed = assessments.filter((a) => a.status === 'completed' || a.signed_off).length;
    return { total: assessments.length, inProgress, completed };
  }, [assessments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assessments.filter((a) => {
      if (statusFilter === 'in_progress') {
        if (a.status !== 'in_progress' && a.status !== 'awaiting_review' && a.status !== 'more_evidence_needed') {
          return false;
        }
      } else if (statusFilter === 'completed') {
        if (a.status !== 'completed' && !a.signed_off) return false;
      } else if (statusFilter !== 'all' && a.status !== statusFilter) {
        return false;
      }

      if (!q) return true;
      const cand = profileMap.get(a.candidate_id);
      const asr = a.assessor_id ? profileMap.get(a.assessor_id) : undefined;
      const fw = frameworkMap.get(a.framework_id);
      return (
        (cand?.full_name || '').toLowerCase().includes(q) ||
        (cand?.email || '').toLowerCase().includes(q) ||
        (asr?.full_name || '').toLowerCase().includes(q) ||
        (fw?.title || '').toLowerCase().includes(q) ||
        (fw?.qualification_code || '').toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    });
  }, [assessments, statusFilter, query, profileMap, frameworkMap]);

  const handleDownloadSummary = async (assessmentId: string) => {
    setDownloadingId(assessmentId);
    onBanner(null);
    try {
      await downloadPdfReport('assessment-summary', {
        assessment_id: assessmentId,
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to generate PDF summary (check Python backend status).',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Read-only governance notice */}
      <div className="bg-[#F8FAFC] rounded-[12px] border border-[#111827]/10 px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#334155]">
        <Lock className="w-4 h-4 text-[#0B2545] shrink-0 mt-0.5" strokeWidth={1.5} />
        <div>
          <span className="font-medium text-[#111827]">Read-only outcome monitoring:</span>{' '}
          Administrators can inspect assessment progress and download summaries, but cannot modify assessor scores, sign-offs, or competency decisions.
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `All (${counts.total})`],
              ['in_progress', `In progress (${counts.inProgress})`],
              ['completed', `Completed (${counts.completed})`],
              ['more_evidence_needed', 'More evidence'],
              ['not_started', 'Not started'],
            ] as [AssessmentFilterKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`h-8 px-3 rounded-[8px] text-[12px] font-medium transition-colors ${
                statusFilter === key
                  ? 'bg-[#0B2545] text-white'
                  : 'bg-[#F4F6F9] text-[#475569] hover:text-[#111827]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search candidate, assessor, trade..."
            className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
          />
        </div>
      </div>

      {/* Assessments list */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#64748B]">
            No assessments match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-[#111827]/10">
            {filtered.map((a) => {
              const cand = profileMap.get(a.candidate_id);
              const asr = a.assessor_id ? profileMap.get(a.assessor_id) : undefined;
              const fw = frameworkMap.get(a.framework_id);
              const badge = getSourceBadge(fw);
              return (
                <div
                  key={a.id}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-medium text-[#111827]">
                        {cand?.full_name || cand?.email || 'Candidate'}
                      </span>
                      <AssessmentStatusBadge status={a.status} />
                      {a.signed_off && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#DCFCE7] text-[#15803D]">
                          <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} />
                          Signed off
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#475569] flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>
                        <span className="text-[#64748B]">Qualification:</span>{' '}
                        <strong className="font-medium text-[#111827]">{fw?.title || 'Qualification'}</strong>
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#64748B] flex flex-wrap gap-x-4 gap-y-0.5">
                      <span>Assessor: {asr ? asr.full_name || asr.email : 'Unassigned'}</span>
                      <span>Started: {formatDate(a.created_at)}</span>
                      {a.signed_off_at && <span>Signed off: {formatDate(a.signed_off_at)}</span>}
                      {a.overall_recommendation && (
                        <span className="text-[#111827]">
                          Outcome: <strong>{a.overall_recommendation.replace(/_/g, ' ')}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      to={`/profile/${a.id}`}
                      className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium text-[#111827] inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>View profile</span>
                    </Link>
                    <button
                      type="button"
                      disabled={downloadingId === a.id}
                      onClick={() => handleDownloadSummary(a.id)}
                      className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] disabled:opacity-50 text-[12px] font-medium text-[#111827] inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>{downloadingId === a.id ? 'Generating...' : 'Summary PDF'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

type QualSubTab = 'list' | 'criteria' | 'versions' | 'import';

export function AdminQualificationsTab({
  adminId,
  frameworks,
  competencies,
  versions,
  assessments,
  awardingBodies,
  onReload,
  onBanner,
}: {
  adminId: string;
  frameworks: ExtendedQualificationFramework[];
  competencies: ExtendedFrameworkCompetency[];
  versions: FrameworkVersionRecord[];
  assessments: Assessment[];
  awardingBodies: AwardingBody[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [subTab, setSubTab] = useState<QualSubTab>('list');
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedFwId, setSelectedFwId] = useState(frameworks[0]?.id || '');
  const [importJson, setImportJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<ExtendedQualificationFramework | null>(null);

  useEffect(() => {
    if (!selectedFwId && frameworks.length > 0) {
      setSelectedFwId(frameworks[0].id);
    }
  }, [frameworks, selectedFwId]);

  // New qualification form
  const [title, setTitle] = useState('');
  const [trade, setTrade] = useState('');
  const [sector, setSector] = useState('');
  const [qpCode, setQpCode] = useState('');
  const [nsqf, setNsqf] = useState('');
  const [abId, setAbId] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [verStatus, setVerStatus] = useState<'illustrative_demo' | 'public_reference_verified' | 'ab_verified'>('illustrative_demo');
  const [keywords, setKeywords] = useState('');

  // New competency / rubric criterion form
  const [compCode, setCompCode] = useState('');
  const [compTitle, setCompTitle] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [compPcs, setCompPcs] = useState('');
  const [compMaxMarks, setCompMaxMarks] = useState(4);
  const [compWeight, setCompWeight] = useState(1);
  const [compGuidance, setCompGuidance] = useState('');

  const assessmentCountByFw = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assessments) {
      map.set(a.framework_id, (map.get(a.framework_id) || 0) + 1);
    }
    return map;
  }, [assessments]);

  const selectedFw = frameworks.find((f) => f.id === selectedFwId) || frameworks[0];
  const selectedComps = useMemo(
    () => competencies.filter((c) => c.framework_id === selectedFw?.id),
    [competencies, selectedFw]
  );
  const selectedVersions = useMemo(
    () => versions.filter((v) => v.framework_id === selectedFw?.id),
    [versions, selectedFw]
  );

  const handleCreateQualification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !trade.trim()) return;
    setBusy(true);
    onBanner(null);
    try {
      const slug = `${trade.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
      const { error } = await supabase.from('qualification_frameworks').insert({
        slug,
        title: title.trim(),
        trade: trade.trim(),
        sector: sector.trim(),
        qualification_code: qpCode.trim() || null,
        nsqf_level: nsqf.trim() || null,
        level_label: nsqf.trim() ? `NSQF Level ${nsqf.trim()}` : null,
        awarding_body_id: abId || null,
        source_url: sourceUrl.trim(),
        verification_status: verStatus,
        is_verified: verStatus !== 'illustrative_demo',
        source_status_label:
          verStatus === 'ab_verified'
            ? 'Verified AB qualification'
            : verStatus === 'public_reference_verified'
            ? 'Public NQR/SSC catalog reference (rubric illustrative)'
            : 'Illustrative demo criteria',
        matching_keywords: keywords
          .split(',')
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean),
        is_active: true,
      });
      if (error) throw error;
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'qualification_created',
        entity_type: 'qualification_frameworks',
        summary: `Created qualification "${title.trim()}" (${verStatus})`,
      });
      setTitle('');
      setTrade('');
      setSector('');
      setQpCode('');
      setNsqf('');
      setSourceUrl('');
      setKeywords('');
      setShowAddForm(false);
      onBanner({
        type: 'success',
        text: 'Qualification created. Refresh MiniLM embeddings in Audit & Settings → Advanced after adding criteria.',
      });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create qualification.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddCompetency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFw || !compTitle.trim()) return;
    setBusy(true);
    onBanner(null);
    try {
      const existingCount = selectedComps.length;
      const code = compCode.trim() || `UNIT-${existingCount + 1}`;
      const { error } = await supabase.from('framework_competencies').insert({
        framework_id: selectedFw.id,
        code,
        unit_code: code,
        title: compTitle.trim(),
        description: compDesc.trim(),
        sort_order: existingCount + 1,
        performance_criteria: compPcs
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        max_marks: Number(compMaxMarks) || 4,
        weight: Number(compWeight) || 1,
        rubric_guidance: compGuidance.trim(),
      });
      if (error) throw error;
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'competency_rubric_added',
        entity_type: 'framework_competencies',
        entity_id: selectedFw.id,
        summary: `Added criterion ${code} (${compTitle.trim()}) to "${selectedFw.title}"`,
      });
      setCompCode('');
      setCompTitle('');
      setCompDesc('');
      setCompPcs('');
      setCompGuidance('');
      onBanner({ type: 'success', text: 'Competency criterion added.' });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add criterion.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSnapshot = async (fw: ExtendedQualificationFramework) => {
    setBusy(true);
    onBanner(null);
    try {
      const fwComps = competencies.filter((c) => c.framework_id === fw.id);
      const baseVer = (fw.framework_version || '1.0').split('-rev-')[0];
      const nextVer = `${baseVer}-rev-${Date.now().toString().slice(-3)}`;
      await supabase.from('framework_versions').update({ is_current: false }).eq('framework_id', fw.id);
      const { error } = await supabase.from('framework_versions').insert({
        framework_id: fw.id,
        version_label: nextVer,
        change_summary: 'Admin version snapshot preserving criteria & rubric',
        rubric_snapshot: fw.rubric_config || {},
        competencies_snapshot: fwComps,
        source_url: fw.source_url || '',
        is_current: true,
        created_by: adminId,
      });
      if (error) throw error;
      await supabase.from('qualification_frameworks').update({ framework_version: nextVer }).eq('id', fw.id);
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'framework_version_saved',
        entity_type: 'framework_versions',
        entity_id: fw.id,
        summary: `Saved framework version snapshot ${nextVer} for "${fw.title}"`,
      });
      onBanner({ type: 'success', text: `Saved version snapshot ${nextVer}. Earlier snapshots remain preserved.` });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save version snapshot.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async () => {
    if (!toggleTarget) return;
    setBusy(true);
    onBanner(null);
    try {
      const nextState = !toggleTarget.is_active;
      const { error } = await supabase
        .from('qualification_frameworks')
        .update({ is_active: nextState })
        .eq('id', toggleTarget.id);
      if (error) throw error;
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: nextState ? 'qualification_activated' : 'qualification_archived',
        entity_type: 'qualification_frameworks',
        entity_id: toggleTarget.id,
        summary: `${nextState ? 'Activated' : 'Archived'} qualification "${toggleTarget.title}"`,
      });
      setToggleTarget(null);
      onBanner({ type: 'success', text: `Qualification ${nextState ? 'activated' : 'archived'}. Existing assessments are unaffected.` });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update qualification status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleImportJson = async () => {
    setBusy(true);
    onBanner(null);
    try {
      const parsed = JSON.parse(importJson);
      const items = Array.isArray(parsed) ? parsed : parsed.qualifications || parsed.items || [];
      const res = await importQualificationsBatch(items);
      setImportJson('');
      onBanner({
        type: 'success',
        text: `Imported ${res.imported} qualification(s); skipped ${res.skipped_duplicates} duplicate(s).`,
      });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Import failed (check JSON format and backend status).' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Honesty / source-labelling disclaimer */}
      <div className="bg-[#FFFBEB] rounded-[12px] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#92400E]">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
        <div>
          <span className="font-medium">Source transparency:</span> Illustrative prototype criteria are clearly tagged and do not represent official NCVET or Awarding Body certification standards. Always save a version snapshot before updating criteria used by active assessments.
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-2 flex flex-wrap gap-1.5">
        {(
          [
            ['list', `Qualifications (${frameworks.length})`],
            ['criteria', `Criteria & Rubrics (${competencies.length})`],
            ['versions', `Version Snapshots (${versions.length})`],
            ['import', 'Import JSON'],
          ] as [QualSubTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`h-9 px-3.5 rounded-[8px] text-[13px] font-medium transition-colors ${
              subTab === key
                ? 'bg-[#0B2545] text-white'
                : 'text-[#475569] hover:bg-[#F4F6F9] hover:text-[#111827]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Qualifications list + Add */}
      {subTab === 'list' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>{showAddForm ? 'Close form' : 'Add qualification'}</span>
            </button>
          </div>

          {showAddForm && (
            <form onSubmit={handleCreateQualification} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
              <div className="text-[14px] font-medium text-[#111827]">New Qualification Record</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Qualification title *" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
                <input type="text" required value={trade} onChange={(e) => setTrade(e.target.value)} placeholder="Primary trade *" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
                <input type="text" value={sector} onChange={(e) => setSector(e.target.value)} placeholder="Sector (optional)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
                <input type="text" value={qpCode} onChange={(e) => setQpCode(e.target.value)} placeholder="Verified QP code (blank if demo)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
                <input type="text" value={nsqf} onChange={(e) => setNsqf(e.target.value)} placeholder="Verified NSQF level (optional)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
                <select value={abId} onChange={(e) => setAbId(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
                  <option value="">Reference Awarding Body (optional)</option>
                  {awardingBodies.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
                <select value={verStatus} onChange={(e) => setVerStatus(e.target.value as typeof verStatus)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
                  <option value="illustrative_demo">Illustrative demo criteria</option>
                  <option value="public_reference_verified">Public NQR/SSC reference</option>
                  <option value="ab_verified">Verified AB framework</option>
                </select>
                <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="Source URL (optional)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              </div>
              <input type="text" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Matching keywords (comma-separated)" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddForm(false)} className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 text-[13px]">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] disabled:opacity-50 text-white text-[13px] font-medium">
                  {busy ? 'Saving...' : 'Save qualification'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
            {frameworks.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#64748B]">No qualifications found in the repository.</div>
            ) : (
              frameworks.map((fw) => {
                const fwComps = competencies.filter((c) => c.framework_id === fw.id);
                const usedCount = assessmentCountByFw.get(fw.id) || 0;
                const badge = getSourceBadge(fw);
                return (
                  <div key={fw.id} className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <BookOpen className="w-4 h-4 text-[#0B2545]" strokeWidth={1.5} />
                        <span className="text-[14px] font-medium text-[#111827]">{fw.title}</span>
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {!fw.is_active && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F1F5F9] text-[#64748B]">
                            Archived
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-[#64748B] flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>Trade: {fw.trade}</span>
                        <span>Code: {fw.qualification_code || 'Demo / Unassigned'}</span>
                        <span>{fw.level_label || 'NSQF unspecified'}</span>
                        <span>Version: v{fw.framework_version || '1.0'}</span>
                        <span>
                          AB:{' '}
                          {awardingBodies.find((a) => a.id === fw.awarding_body_id)?.name || 'Unassigned'}
                        </span>
                        <span>{fwComps.length} unit(s)</span>
                        <span>Used in {usedCount} assessment(s)</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFwId(fw.id);
                          setSubTab('criteria');
                        }}
                        className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium text-[#111827]"
                      >
                        Criteria ({fwComps.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setToggleTarget(fw)}
                        className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] text-[#475569]"
                      >
                        {fw.is_active ? 'Archive' : 'Activate'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Criteria & Rubrics */}
      {subTab === 'criteria' && (
        <div className="space-y-4">
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <label className="text-[13px] font-medium text-[#111827]">Qualification:</label>
              <select
                value={selectedFw?.id || ''}
                onChange={(e) => setSelectedFwId(e.target.value)}
                className="h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white"
              >
                {frameworks.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title} ({f.qualification_code || 'Demo'})
                  </option>
                ))}
              </select>
            </div>
            {selectedFw && (assessmentCountByFw.get(selectedFw.id) || 0) > 0 && (
              <div className="text-[12px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-3 py-1.5 rounded-[8px]">
                Used by {assessmentCountByFw.get(selectedFw.id)} assessment(s) — save a version snapshot before editing.
              </div>
            )}
          </div>

          {/* Existing units */}
          <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
            {selectedComps.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#64748B]">
                No competency criteria defined for this qualification yet.
              </div>
            ) : (
              selectedComps.map((c) => (
                <div key={c.id} className="px-5 py-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[13px] font-medium text-[#111827]">
                      <span className="font-mono text-[#1D5FA7] mr-1.5">{c.unit_code || c.code}</span>
                      {c.title}
                    </div>
                    <div className="text-[11px] text-[#64748B] font-mono">
                      Max marks: {c.max_marks ?? 4} · Weight: {c.weight ?? 1}
                    </div>
                  </div>
                  {c.description && <p className="text-[12px] text-[#475569]">{c.description}</p>}
                  {c.rubric_guidance && (
                    <p className="text-[11px] text-[#64748B]">Rubric guidance: {c.rubric_guidance}</p>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Add criterion */}
          {selectedFw && (
            <form onSubmit={handleAddCompetency} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
              <div className="text-[14px] font-medium text-[#111827]">
                Add Criterion to {selectedFw.title}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input type="text" value={compCode} onChange={(e) => setCompCode(e.target.value)} placeholder="Unit / NOS code (optional)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
                <input type="number" min={1} max={100} value={compMaxMarks} onChange={(e) => setCompMaxMarks(Number(e.target.value))} placeholder="Max marks" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
                <input type="number" step="0.25" min={0.25} max={10} value={compWeight} onChange={(e) => setCompWeight(Number(e.target.value))} placeholder="Weight" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              </div>
              <input type="text" required value={compTitle} onChange={(e) => setCompTitle(e.target.value)} placeholder="Competency / criterion title *" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <textarea rows={2} value={compDesc} onChange={(e) => setCompDesc(e.target.value)} placeholder="Criterion description" className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <textarea rows={2} value={compPcs} onChange={(e) => setCompPcs(e.target.value)} placeholder="Performance criteria (one per line)" className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <input type="text" value={compGuidance} onChange={(e) => setCompGuidance(e.target.value)} placeholder="Assessor rubric guidance (optional)" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <button type="submit" disabled={busy} className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] disabled:opacity-50 text-white text-[13px] font-medium">
                {busy ? 'Adding...' : 'Add criterion'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: Version Snapshots */}
      {subTab === 'versions' && (
        <div className="space-y-4">
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <label className="text-[13px] font-medium text-[#111827]">Qualification:</label>
              <select
                value={selectedFw?.id || ''}
                onChange={(e) => setSelectedFwId(e.target.value)}
                className="h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white"
              >
                {frameworks.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title} (v{f.framework_version || '1.0'})
                  </option>
                ))}
              </select>
            </div>
            {selectedFw && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveSnapshot(selectedFw)}
                className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] disabled:opacity-50 text-white text-[12px] font-medium inline-flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Save new version snapshot</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
            {selectedVersions.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#64748B]">
                No saved snapshots yet for this qualification. Click &ldquo;Save new version snapshot&rdquo; to preserve the current criteria and rubric.
              </div>
            ) : (
              selectedVersions.map((v) => (
                <div key={v.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <div>
                    <div className="font-medium text-[#111827] flex items-center gap-2">
                      <span className="font-mono">v{v.version_label}</span>
                      {v.is_current && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#DCFCE7] text-[#15803D]">Current</span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#64748B]">{v.change_summary || 'Snapshot'}</div>
                  </div>
                  <div className="text-[12px] text-[#64748B]">{formatDate(v.created_at)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Structured JSON Import */}
      {subTab === 'import' && (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
          <div className="flex items-center gap-2 text-[14px] font-medium text-[#111827]">
            <Upload className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
            <span>Structured Qualification JSON Import (Duplicate-Safe)</span>
          </div>
          <p className="text-[12px] text-[#64748B]">
            Requires the Python FastAPI backend to be running. Existing slugs are skipped automatically so existing assessments are not overwritten.
          </p>
          <textarea
            rows={5}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder='Paste JSON array: [{"slug":"custom-trade","title":"...","trade":"Electrician","verification_status":"illustrative_demo","competencies":[...]}]'
            className="w-full p-3 rounded-[8px] border border-[#111827]/15 font-mono text-[12px]"
          />
          <button
            type="button"
            disabled={busy || !importJson.trim()}
            onClick={handleImportJson}
            className="h-9 px-4 rounded-[8px] bg-[#0B2545] disabled:opacity-50 text-white text-[13px] font-medium"
          >
            {busy ? 'Importing...' : 'Import via Python backend'}
          </button>
        </div>
      )}

      <AdminConfirmModal
        open={Boolean(toggleTarget)}
        title={toggleTarget?.is_active ? 'Archive qualification?' : 'Activate qualification?'}
        description={
          toggleTarget?.is_active
            ? `Archiving "${toggleTarget?.title}" hides it from new matching runs while preserving all existing assessments and historical version snapshots.`
            : `Activating "${toggleTarget?.title}" makes it available for candidate matching and new assessments.`
        }
        confirmLabel={toggleTarget?.is_active ? 'Archive qualification' : 'Activate qualification'}
        tone={toggleTarget?.is_active ? 'danger' : 'primary'}
        busy={busy}
        onCancel={() => setToggleTarget(null)}
        onConfirm={handleToggleActive}
      />
    </div>
  );
}
