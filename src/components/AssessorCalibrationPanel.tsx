import { useCallback, useEffect, useState } from 'react';
import { Scale, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { CalibrationCase, CalibrationSubmission, PcDecision } from '../types/platform';

function computeClientAgreement(
  a: Record<string, PcDecision>,
  b: Record<string, PcDecision>,
  codes: string[]
): { pct: number; kappa: number } {
  const n = codes.length;
  if (n === 0) return { pct: 0, kappa: 0 };
  const cats: PcDecision[] = ['competent', 'not_yet_competent', 'not_assessed'];
  const pO = codes.filter((c) => (a[c] || 'not_assessed') === (b[c] || 'not_assessed')).length / n;
  let pE = 0;
  for (const cat of cats) {
    const pA = codes.filter((c) => (a[c] || 'not_assessed') === cat).length / n;
    const pB = codes.filter((c) => (b[c] || 'not_assessed') === cat).length / n;
    pE += pA * pB;
  }
  const kappa = Math.abs(1 - pE) < 1e-9 ? (pO === 1 ? 1 : 0) : (pO - pE) / (1 - pE);
  return { pct: Math.round(pO * 100), kappa: Math.round(kappa * 100) / 100 };
}

export function AssessorCalibrationPanel({ assessorId }: { assessorId: string }) {
  const [cases, setCases] = useState<CalibrationCase[]>([]);
  const [submissions, setSubmissions] = useState<CalibrationSubmission[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Record<string, PcDecision>>>({});
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    const [cRes, sRes] = await Promise.all([
      supabase.from('calibration_cases').select('*').eq('is_active', true).order('created_at'),
      supabase.from('calibration_submissions').select('*').eq('assessor_id', assessorId),
    ]);
    const cRows = (cRes.data || []) as CalibrationCase[];
    const sRows = (sRes.data || []) as CalibrationSubmission[];
    setCases(cRows);
    setSubmissions(sRows);

    const initDrafts: Record<string, Record<string, PcDecision>> = {};
    const initRemarks: Record<string, string> = {};
    for (const c of cRows) {
      const existing = sRows.find((s) => s.case_id === c.id);
      initDrafts[c.id] = existing?.pc_decisions || {};
      initRemarks[c.id] = existing?.remarks || '';
    }
    setDrafts(initDrafts);
    setRemarks(initRemarks);
  }, [assessorId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (c: CalibrationCase) => {
    setSavingId(c.id);
    setMsg(null);
    try {
      const decisions = drafts[c.id] || {};
      const { error } = await supabase.from('calibration_submissions').upsert(
        {
          case_id: c.id,
          assessor_id: assessorId,
          pc_decisions: decisions,
          remarks: (remarks[c.id] || '').trim(),
          submitted_at: new Date().toISOString(),
        },
        { onConflict: 'case_id,assessor_id' }
      );
      if (error) throw error;
      setMsg({ type: 'success', text: `Calibration evaluation saved for "${c.title}".` });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save calibration.' });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-1">
        <h2 className="text-[16px] font-medium text-[#111827] flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
          <span>Assessor Scoring Consistency &amp; Calibration (Simulated Sample Cases)</span>
        </h2>
        <p className="text-[13px] text-[#475569]">
          Evaluate controlled sample cases against Performance Criteria to check inter-rater consistency (Percentage Agreement &amp; Cohen&apos;s kappa). Calibration exercises support scoring consistency and do not substitute for regulatory authorisation.
        </p>
      </div>

      {msg && (
        <div className={`p-3 rounded-[8px] border text-[13px] flex items-center gap-2 ${msg.type === 'success' ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'}`}>
          {msg.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{msg.text}</span>
        </div>
      )}

      {cases.map((c) => {
        const sub = submissions.find((s) => s.case_id === c.id);
        const codes = (c.pc_items || []).map((p) => p.code);
        const current = drafts[c.id] || {};
        const stats = sub ? computeClientAgreement(sub.pc_decisions || {}, c.reference_decisions || {}, codes) : null;

        return (
          <div key={c.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3 text-[13px]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <strong className="text-[15px] text-[#111827]">{c.title}</strong>
                  <span className="px-2 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[11px] font-medium">
                    DEMONSTRATION CASE
                  </span>
                </div>
                <div className="text-[12px] text-[#64748B]">Trade: {c.trade}</div>
              </div>
              {stats && (
                <div className="text-right font-mono text-[12px] bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-1.5 rounded-[8px] text-[#1E3A8A]">
                  Agreement: <strong>{stats.pct}%</strong> · Cohen&apos;s κ: <strong>{stats.kappa}</strong>
                </div>
              )}
            </div>

            <p className="text-[#334155] bg-[#F8FAFC] p-3 rounded-[8px] border border-[#111827]/8">{c.scenario_summary}</p>

            {c.sample_evidence && c.sample_evidence.length > 0 && (
              <div className="text-[12px] text-[#475569]">
                <strong>Sample evidence:</strong>
                <ul className="list-disc pl-5 mt-1 space-y-0.5">
                  {c.sample_evidence.map((ev, i) => <li key={i}>{ev}</li>)}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              {(c.pc_items || []).map((pc) => (
                <div key={pc.code} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F4F6F9] border border-[#111827]/8 text-[12px]">
                  <span><strong className="font-mono mr-1.5">{pc.code}</strong>{pc.label}</span>
                  <div className="flex items-center gap-2">
                    <select
                      value={current[pc.code] || 'not_assessed'}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [c.id]: { ...(prev[c.id] || {}), [pc.code]: e.target.value as PcDecision },
                        }))
                      }
                      className="h-8 px-2 rounded border border-[#111827]/15 bg-white text-[12px]"
                    >
                      <option value="not_assessed">Not Assessed</option>
                      <option value="competent">Competent</option>
                      <option value="not_yet_competent">Not Yet Competent</option>
                    </select>
                    {sub && c.reference_decisions?.[pc.code] && (
                      <span className="text-[11px] font-mono text-[#64748B]">
                        Ref: {c.reference_decisions[pc.code].replace(/_/g, ' ')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={remarks[c.id] || ''}
                onChange={(e) => setRemarks((p) => ({ ...p, [c.id]: e.target.value }))}
                placeholder="Calibration notes / rationale..."
                className="flex-1 min-w-[200px] h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px]"
              />
              <button
                type="button"
                disabled={savingId === c.id}
                onClick={() => handleSubmit(c)}
                className="h-9 px-4 rounded-[8px] bg-[#0B2545] text-white text-[12px] font-medium"
              >
                {savingId === c.id ? 'Saving...' : sub ? 'Update Calibration' : 'Submit Calibration'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
