import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Download,
  Search,
  ScrollText,
  Sliders,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  downloadPdfReport,
  reindexMiniLmEmbeddings,
  type BackendHealth,
} from '../../services/api';
import type { AuditLogRecord, ExtendedProfile } from '../../types/platform';

export interface AssessmentAuditRow {
  id: string;
  assessment_id: string;
  actor_id: string | null;
  actor_role: string;
  event_type: string;
  action?: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

type UnifiedAuditItem = {
  id: string;
  source: 'admin' | 'assessment';
  actorName: string;
  actorRole: string;
  action: string;
  summary: string;
  createdAt: string;
  category: 'approvals' | 'assignments' | 'qualifications' | 'assessments' | 'other';
};

function classifyAction(action: string, source: 'admin' | 'assessment'): UnifiedAuditItem['category'] {
  if (source === 'assessment') return 'assessments';
  const a = action.toLowerCase();
  if (a.includes('assessor') || a.includes('role')) return 'approvals';
  if (a.includes('assign')) return 'assignments';
  if (a.includes('qualif') || a.includes('competency') || a.includes('framework')) return 'qualifications';
  return 'other';
}

export function AdminAuditAndSettingsTab({
  adminId,
  profiles,
  auditLogs,
  assessmentAuditLogs,
  supabaseOk,
  supabaseError,
  health,
  potentialMin,
  partialMin,
  kwBoostMax,
  setPotentialMin,
  setPartialMin,
  setKwBoostMax,
  onSaveThresholds,
  onRecheckHealth,
  onBanner,
}: {
  adminId: string;
  profiles: ExtendedProfile[];
  auditLogs: AuditLogRecord[];
  assessmentAuditLogs: AssessmentAuditRow[];
  supabaseOk: boolean;
  supabaseError: string | null;
  health: BackendHealth | null;
  potentialMin: number;
  partialMin: number;
  kwBoostMax: number;
  setPotentialMin: (v: number) => void;
  setPartialMin: (v: number) => void;
  setKwBoostMax: (v: number) => void;
  onSaveThresholds: (e: React.FormEvent) => Promise<void>;
  onRecheckHealth: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [checking, setChecking] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [downloadingAnalytics, setDownloadingAnalytics] = useState(false);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | UnifiedAuditItem['category']>('all');

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const unifiedLogs = useMemo<UnifiedAuditItem[]>(() => {
    const adminItems: UnifiedAuditItem[] = auditLogs.map((row) => {
      const actor = row.actor_id ? profileMap.get(row.actor_id) : undefined;
      const actionName = row.action || 'admin_event';
      return {
        id: `app-${row.id}`,
        source: 'admin',
        actorName: actor?.full_name || actor?.email || row.actor_role || 'System',
        actorRole: row.actor_role || 'admin',
        action: actionName,
        summary: row.summary || actionName.replace(/_/g, ' '),
        createdAt: row.created_at,
        category: classifyAction(actionName, 'admin'),
      };
    });

    const assessmentItems: UnifiedAuditItem[] = assessmentAuditLogs.map((row) => {
      const actor = row.actor_id ? profileMap.get(row.actor_id) : undefined;
      const eventName = row.event_type || row.action || 'assessment_event';
      const assessmentRef = row.assessment_id ? row.assessment_id.slice(0, 8) : 'unknown';
      const detailSummary =
        typeof row.details?.summary === 'string'
          ? row.details.summary
          : typeof row.details?.override_reason === 'string'
          ? `Override reason: ${row.details.override_reason}`
          : `Assessment ${assessmentRef} · ${eventName.replace(/_/g, ' ')}`;
      return {
        id: `asmt-${row.id}`,
        source: 'assessment',
        actorName: actor?.full_name || actor?.email || row.actor_role || 'Assessor',
        actorRole: row.actor_role || 'assessor',
        action: eventName,
        summary: detailSummary,
        createdAt: row.created_at,
        category: 'assessments',
      };
    });

    return [...adminItems, ...assessmentItems].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [auditLogs, assessmentAuditLogs, profileMap]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return unifiedLogs.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.action.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.actorName.toLowerCase().includes(q)
      );
    });
  }, [unifiedLogs, categoryFilter, query]);

  const handleRecheck = async () => {
    setChecking(true);
    try {
      await onRecheckHealth();
    } finally {
      setChecking(false);
    }
  };

  const handleReindex = async () => {
    setReindexing(true);
    onBanner(null);
    try {
      const res = await reindexMiniLmEmbeddings();
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'minilm_embeddings_refreshed',
        entity_type: 'system_settings',
        summary: `Refreshed ${res.indexed_count} MiniLM competency embeddings (${res.model_name})`,
      });
      onBanner({ type: 'success', text: `Refreshed ${res.indexed_count} competencies using ${res.model_name}.` });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to refresh MiniLM embeddings (check Python backend status).',
      });
    } finally {
      setReindexing(false);
    }
  };

  const handleDownloadAnalytics = async () => {
    setDownloadingAnalytics(true);
    onBanner(null);
    try {
      await downloadPdfReport('admin-analytics');
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to download analytics PDF (check Python backend status).',
      });
    } finally {
      setDownloadingAnalytics(false);
    }
  };

  const backendReachable = Boolean(health);
  const ollamaReady = Boolean(health?.ollamaReachable && health?.modelAvailable);
  const ollamaPartial = Boolean(health?.ollamaReachable && !health?.modelAvailable);

  return (
    <div className="space-y-6">
      {/* Live Service Reachability */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-medium text-[#111827]">Service Status</h2>
            <p className="text-[12px] text-[#64748B]">
              Live connectivity checks — a service is marked ready only when its health check succeeds.
            </p>
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={handleRecheck}
            className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium text-[#111827] inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            <span>{checking ? 'Checking...' : 'Recheck services'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Supabase */}
          <div className="p-3.5 rounded-[10px] border border-[#111827]/10 bg-[#F8FAFC] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#111827]">Supabase Database</span>
              {supabaseOk ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D]">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Reachable
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B91C1C]">
                  <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} /> Error
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#64748B]">
              {supabaseOk
                ? 'Cloud PostgreSQL, Auth, and Storage responded normally.'
                : supabaseError || 'Unable to query Supabase tables.'}
            </p>
          </div>

          {/* Python FastAPI Backend */}
          <div className="p-3.5 rounded-[10px] border border-[#111827]/10 bg-[#F8FAFC] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#111827]">Python Backend (FastAPI)</span>
              {backendReachable ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D]">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Reachable
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B91C1C]">
                  <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} /> Unreachable
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#64748B]">
              {backendReachable
                ? `v${health?.version || '1.0'} · MiniLM ${health?.minilm?.loaded ? 'loaded' : 'idle'}.`
                : 'Not responding on /api/health. AI matching and PDF exports are unavailable until started.'}
            </p>
          </div>

          {/* Local Ollama */}
          <div className="p-3.5 rounded-[10px] border border-[#111827]/10 bg-[#F8FAFC] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#111827]">Local Ollama AI</span>
              {ollamaReady ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D]">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Ready
                </span>
              ) : ollamaPartial ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#92400E]">
                  <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.5} /> Model missing
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B91C1C]">
                  <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} /> Unreachable
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#64748B]">
              {ollamaReady
                ? `Model ${health?.configuredModel} detected locally.`
                : ollamaPartial
                ? `Ollama running, but ${health?.configuredModel} was not found in local models.`
                : backendReachable
                ? 'Ollama is not reachable on localhost:11434. Manual assessment remains available.'
                : 'Cannot check Ollama while Python backend is unreachable.'}
            </p>
          </div>
        </div>
      </div>

      {/* Audit Trail */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        <div className="p-5 border-b border-[#111827]/10 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-medium text-[#111827] flex items-center gap-2">
                <ScrollText className="w-4 h-4 text-[#0B2545]" strokeWidth={1.5} />
                <span>Audit Trail ({filteredLogs.length})</span>
              </h2>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Append-only for signed-in app users under Supabase Row Level Security (no update or delete policies exist for app roles; database superusers bypass RLS).
              </p>
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search action or actor..."
                className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['approvals', 'Approvals & Roles'],
                ['assignments', 'Assignments'],
                ['qualifications', 'Qualifications'],
                ['assessments', 'Assessments'],
              ] as ['all' | UnifiedAuditItem['category'], string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategoryFilter(key)}
                className={`h-7 px-2.5 rounded-[6px] text-[12px] font-medium ${
                  categoryFilter === key
                    ? 'bg-[#0B2545] text-white'
                    : 'bg-[#F4F6F9] text-[#475569] hover:text-[#111827]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#111827]/10 max-h-[420px] overflow-y-auto">
          {filteredLogs.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-[#64748B]">No matching audit records found.</div>
          ) : (
            filteredLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#0B2545]">
                      {log.action}
                    </span>
                    <span className="text-[#111827] font-medium">{log.summary}</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    By {log.actorName} ({log.actorRole})
                  </div>
                </div>
                <div className="text-[11px] text-[#64748B] shrink-0">
                  {new Date(log.createdAt).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Collapsible Advanced Technical Settings */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F8FAFC]"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#0B2545]" strokeWidth={1.5} />
            <div>
              <div className="text-[14px] font-medium text-[#111827]">Advanced Settings &amp; Technical Tools</div>
              <div className="text-[12px] text-[#64748B]">
                MiniLM matching thresholds, embedding index refresh, and platform analytics export.
              </div>
            </div>
          </div>
          {advancedOpen ? (
            <ChevronUp className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} />
          )}
        </button>

        {advancedOpen && (
          <div className="px-5 pb-5 pt-2 border-t border-[#111827]/10 space-y-5">
            <form onSubmit={onSaveThresholds} className="space-y-3">
              <div className="text-[13px] font-medium text-[#111827]">
                Semantic Matching Thresholds (MiniLM)
              </div>
              <p className="text-[12px] text-[#64748B]">
                Configurable prototype thresholds for preliminary skill-to-qualification matching — not an official NSQF cut-off.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-[12px] text-[#475569]">Potential Match min (0.1–0.99)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0.1}
                    max={0.99}
                    value={potentialMin}
                    onChange={(e) => setPotentialMin(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] text-[#475569]">Partial Match min (0.05–0.9)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0.05}
                    max={0.9}
                    value={partialMin}
                    onChange={(e) => setPartialMin(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] text-[#475569]">Keyword boost max (0–0.3)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={0.3}
                    value={kwBoostMax}
                    onChange={(e) => setKwBoostMax(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#174E8A] text-white text-[13px] font-medium"
              >
                Save thresholds
              </button>
            </form>

            <div className="pt-4 border-t border-[#111827]/10 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={reindexing || !backendReachable}
                onClick={handleReindex}
                className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] disabled:opacity-50 text-white text-[12px] font-medium inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reindexing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                <span>{reindexing ? 'Refreshing MiniLM...' : 'Refresh MiniLM embeddings'}</span>
              </button>

              <button
                type="button"
                disabled={downloadingAnalytics || !backendReachable}
                onClick={handleDownloadAnalytics}
                className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] disabled:opacity-50 text-[#111827] text-[12px] font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{downloadingAnalytics ? 'Generating PDF...' : 'Download Admin Analytics PDF'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
