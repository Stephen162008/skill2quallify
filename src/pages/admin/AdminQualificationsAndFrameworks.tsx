import React, { useState } from 'react';
import { Plus, RefreshCw, Upload, Layers } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { importQualificationsBatch, reindexMiniLmEmbeddings } from '../../services/api';
import type {
  AwardingBody,
  ExtendedFrameworkCompetency,
  ExtendedQualificationFramework,
} from '../../types/platform';

export function AdminQualificationsSection({
  adminId,
  mode,
  frameworks,
  competencies,
  awardingBodies,
  onReload,
  onBanner,
}: {
  adminId: string;
  mode: 'repository' | 'requirements' | 'frameworks' | 'rubrics';
  frameworks: ExtendedQualificationFramework[];
  competencies: ExtendedFrameworkCompetency[];
  awardingBodies: AwardingBody[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [reindexing, setReindexing] = useState(false);
  const [importJson, setImportJson] = useState('');

  // New qualification form
  const [title, setTitle] = useState('');
  const [trade, setTrade] = useState('Tailor');
  const [sector, setSector] = useState('');
  const [qpCode, setQpCode] = useState('');
  const [nsqf, setNsqf] = useState('');
  const [abId, setAbId] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [verStatus, setVerStatus] = useState<'illustrative_demo' | 'public_reference_verified' | 'ab_verified'>('illustrative_demo');
  const [keywords, setKeywords] = useState('');

  // New competency / rubric form
  const [targetFwId, setTargetFwId] = useState(frameworks[0]?.id || '');
  const [compCode, setCompCode] = useState('');
  const [compTitle, setCompTitle] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [compPcs, setCompPcs] = useState('');
  const [compMaxMarks, setCompMaxMarks] = useState(4);
  const [compWeight, setCompWeight] = useState(1);
  const [compGuidance, setCompGuidance] = useState('');

  const handleReindex = async () => {
    setReindexing(true);
    onBanner(null);
    try {
      const res = await reindexMiniLmEmbeddings();
      onBanner({ type: 'success', text: `Reindexed ${res.indexed_count} competencies using ${res.model_name}.` });
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Reindex failed.' });
    } finally {
      setReindexing(false);
    }
  };

  const handleCreateQualification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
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
      matching_keywords: keywords.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean),
      is_active: true,
    });
    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }
    await supabase.from('audit_logs').insert({
      actor_id: adminId,
      actor_role: 'admin',
      action: 'qualification_created',
      entity_type: 'qualification_frameworks',
      summary: `Created qualification "${title.trim()}" (${verStatus})`,
    });
    setTitle('');
    setQpCode('');
    setKeywords('');
    onBanner({ type: 'success', text: 'Qualification saved. Click "Refresh MiniLM Embeddings" after adding competencies.' });
    await onReload();
  };

  const handleImportJson = async () => {
    try {
      const parsed = JSON.parse(importJson);
      const items = Array.isArray(parsed) ? parsed : parsed.qualifications || parsed.items || [];
      const res = await importQualificationsBatch(items);
      setImportJson('');
      onBanner({ type: 'success', text: `Imported ${res.imported} qualification(s); skipped ${res.skipped_duplicates} duplicate(s).` });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Invalid JSON format.' });
    }
  };

  const handleAddCompetency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetFwId || !compTitle.trim()) return;
    const existingCount = competencies.filter((c) => c.framework_id === targetFwId).length;
    const { error } = await supabase.from('framework_competencies').insert({
      framework_id: targetFwId,
      code: compCode.trim() || `UNIT-${existingCount + 1}`,
      unit_code: compCode.trim() || `UNIT-${existingCount + 1}`,
      title: compTitle.trim(),
      description: compDesc.trim(),
      sort_order: existingCount + 1,
      performance_criteria: compPcs.split('\n').map((l) => l.trim()).filter(Boolean),
      max_marks: Number(compMaxMarks) || 4,
      weight: Number(compWeight) || 1,
      rubric_guidance: compGuidance.trim(),
    });
    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }
    await supabase.from('audit_logs').insert({
      actor_id: adminId,
      actor_role: 'admin',
      action: 'competency_rubric_added',
      entity_type: 'framework_competencies',
      summary: `Added competency ${compCode} ${compTitle}`,
    });
    setCompCode('');
    setCompTitle('');
    setCompDesc('');
    setCompPcs('');
    setCompGuidance('');
    onBanner({ type: 'success', text: 'Competency & rubric criterion added.' });
    await onReload();
  };

  const handleCreateVersionSnapshot = async (fw: ExtendedQualificationFramework) => {
    const fwComps = competencies.filter((c) => c.framework_id === fw.id);
    const nextVer = `${fw.framework_version || '1.0'}-rev-${Date.now().toString().slice(-3)}`;
    await supabase.from('framework_versions').update({ is_current: false }).eq('framework_id', fw.id);
    await supabase.from('framework_versions').insert({
      framework_id: fw.id,
      version_label: nextVer,
      change_summary: 'Admin snapshot saved',
      rubric_snapshot: fw.rubric_config || {},
      competencies_snapshot: fwComps,
      source_url: fw.source_url || '',
      is_current: true,
      created_by: adminId,
    });
    await supabase.from('qualification_frameworks').update({ framework_version: nextVer }).eq('id', fw.id);
    onBanner({ type: 'success', text: `Created framework version snapshot ${nextVer}.` });
    await onReload();
  };

  return (
    <div className="space-y-6">
      {/* Top toolbar */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-medium text-[#111827]">
            {mode === 'repository'
              ? 'Qualification Repository'
              : mode === 'requirements'
              ? 'Qualification Requirements & NOS Units'
              : mode === 'frameworks'
              ? 'Assessment Framework & Version Management'
              : 'Rubric & Scoring Scale Management'}
          </h2>
          <p className="text-[12px] text-[#475569] mt-0.5">
            Preserve official NQR/SSC wording. Never fabricate official qualification codes or NSQF levels.
          </p>
        </div>
        <button
          type="button"
          disabled={reindexing}
          onClick={handleReindex}
          className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] disabled:opacity-50 text-white text-[12px] font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${reindexing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
          <span>{reindexing ? 'Indexing MiniLM...' : 'Refresh MiniLM Embeddings'}</span>
        </button>
      </div>

      {mode === 'repository' && (
        <>
          <form onSubmit={handleCreateQualification} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
            <div className="text-[14px] font-medium text-[#111827]">Add Qualification Record</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Qualification title *" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <input type="text" required value={trade} onChange={(e) => setTrade(e.target.value)} placeholder="Trade *" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <input type="text" value={sector} onChange={(e) => setSector(e.target.value)} placeholder="Sector" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <input type="text" value={qpCode} onChange={(e) => setQpCode(e.target.value)} placeholder="Verified QP code (leave blank if demo)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <input type="text" value={nsqf} onChange={(e) => setNsqf(e.target.value)} placeholder="Verified NSQF level (optional)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <select value={abId} onChange={(e) => setAbId(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
                <option value="">Associated Awarding Body...</option>
                {awardingBodies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <select value={verStatus} onChange={(e) => setVerStatus(e.target.value as typeof verStatus)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
                <option value="illustrative_demo">Illustrative demo criteria</option>
                <option value="public_reference_verified">Public NQR/SSC reference</option>
                <option value="ab_verified">Verified AB framework</option>
              </select>
              <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="Official source URL" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            </div>
            <input type="text" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Matching keywords (comma-separated)" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <button type="submit" className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] text-white text-[13px] font-medium inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Save Qualification</span>
            </button>
          </form>

          {/* Structured JSON Import */}
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
            <div className="flex items-center gap-2 text-[14px] font-medium text-[#111827]">
              <Upload className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
              <span>Structured Qualification JSON Import (Duplicate-Safe)</span>
            </div>
            <textarea rows={3} value={importJson} onChange={(e) => setImportJson(e.target.value)} placeholder='Paste JSON array: [{"slug":"custom-carpenter","title":"...","trade":"Carpenter","verification_status":"illustrative_demo","competencies":[...]}]' className="w-full p-3 rounded-[8px] border border-[#111827]/15 font-mono text-[12px]" />
            <button type="button" disabled={!importJson.trim()} onClick={handleImportJson} className="h-9 px-4 rounded-[8px] bg-[#0B2545] disabled:opacity-50 text-white text-[12px] font-medium">
              Import Qualifications via FastAPI
            </button>
          </div>
        </>
      )}

      {(mode === 'requirements' || mode === 'rubrics') && (
        <form onSubmit={handleAddCompetency} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
          <div className="text-[14px] font-medium text-[#111827]">Add Competency Unit / Rubric Criterion</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select value={targetFwId} onChange={(e) => setTargetFwId(e.target.value)} className="sm:col-span-2 h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              {frameworks.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
            </select>
            <input type="text" value={compCode} onChange={(e) => setCompCode(e.target.value)} placeholder="NOS / Unit code" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <div className="flex gap-2">
              <input type="number" min={1} max={100} value={compMaxMarks} onChange={(e) => setCompMaxMarks(Number(e.target.value))} placeholder="Max marks" className="w-1/2 h-10 px-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]" />
              <input type="number" step="0.25" min={0.25} max={10} value={compWeight} onChange={(e) => setCompWeight(Number(e.target.value))} placeholder="Weight" className="w-1/2 h-10 px-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            </div>
          </div>
          <input type="text" required value={compTitle} onChange={(e) => setCompTitle(e.target.value)} placeholder="Competency / NOS title *" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          <textarea rows={2} value={compDesc} onChange={(e) => setCompDesc(e.target.value)} placeholder="Competency description" className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          <textarea rows={2} value={compPcs} onChange={(e) => setCompPcs(e.target.value)} placeholder="Performance criteria (one per line)" className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          <input type="text" value={compGuidance} onChange={(e) => setCompGuidance(e.target.value)} placeholder="Rubric evaluation instructions / guidance" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          <button type="submit" className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] text-white text-[13px] font-medium">Add Competency Criterion</button>
        </form>
      )}

      {/* Existing Qualifications & Frameworks List */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
        {frameworks.map((fw) => {
          const fwComps = competencies.filter((c) => c.framework_id === fw.id);
          return (
            <div key={fw.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <div>
                <div className="font-medium text-[#111827]">{fw.title}</div>
                <div className="text-[12px] text-[#64748B] font-mono">
                  {fw.qualification_code || 'Demo'} · {fw.level_label || 'No NSQF'} · v{fw.framework_version || '1.0'} · {fwComps.length} unit(s) · {fw.source_status_label}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {mode === 'frameworks' && (
                  <button type="button" onClick={() => handleCreateVersionSnapshot(fw)} className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Save Version Snapshot</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await supabase.from('qualification_frameworks').update({ is_active: !fw.is_active }).eq('id', fw.id);
                    await onReload();
                  }}
                  className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px]"
                >
                  {fw.is_active ? 'Archive' : 'Activate'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
