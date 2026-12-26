import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Save, WifiOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type {
  AssessmentStrategy,
  PcDecision,
  PcEvaluation,
  PerformanceCriterion,
} from '../types/platform';

function offlinePcKey(assessmentId: string, competencyId: string) {
  return `skill2qualify_pc_draft:${assessmentId}:${competencyId}`;
}

export function PcEvaluationPanel({
  assessmentId,
  competencyId,
  frameworkId,
  assessorId,
  isOnline,
}: {
  assessmentId: string;
  competencyId: string;
  frameworkId: string;
  assessorId: string;
  isOnline: boolean;
}) {
  const [pcs, setPcs] = useState<PerformanceCriterion[]>([]);
  const [strategy, setStrategy] = useState<AssessmentStrategy | null>(null);
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        decision: PcDecision;
        marks_awarded: string;
        evidence_reference: string;
        practical_observation: string;
        assessor_remarks: string;
        direct_observation_confirmed: boolean;
      }
    >
  >({});
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (!isOnline) {
          const cached = localStorage.getItem(offlinePcKey(assessmentId, competencyId));
          if (cached && active) {
            const parsed = JSON.parse(cached);
            setPcs(parsed.pcs || []);
            setStrategy(parsed.strategy || null);
            setDrafts(parsed.drafts || {});
          }
          return;
        }
        const [pcRes, stratRes, evalRes] = await Promise.all([
          supabase
            .from('performance_criteria')
            .select('*')
            .eq('competency_id', competencyId)
            .order('sort_order'),
          supabase
            .from('assessment_strategies')
            .select('*')
            .eq('framework_id', frameworkId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('pc_evaluations')
            .select('*')
            .eq('assessment_id', assessmentId)
            .eq('competency_id', competencyId),
        ]);

        if (!active) return;
        const pcRows = (pcRes.data || []) as PerformanceCriterion[];
        const stratRow = (stratRes.data as AssessmentStrategy | null) || null;
        const evalRows = (evalRes.data || []) as PcEvaluation[];
        const evalByPc = new Map(evalRows.map((e) => [e.pc_id, e]));

        const nextDrafts: typeof drafts = {};
        for (const pc of pcRows) {
          const ev = evalByPc.get(pc.id);
          nextDrafts[pc.id] = {
            decision: ev?.decision || 'not_assessed',
            marks_awarded: ev?.marks_awarded !== null && ev?.marks_awarded !== undefined ? String(ev.marks_awarded) : '',
            evidence_reference: ev?.evidence_reference || '',
            practical_observation: ev?.practical_observation || '',
            assessor_remarks: ev?.assessor_remarks || '',
            direct_observation_confirmed: Boolean(ev?.direct_observation_confirmed),
          };
        }

        setPcs(pcRows);
        setStrategy(stratRow);
        setDrafts(nextDrafts);
        // Cache offline PC pack locally so assessor can continue without internet
        localStorage.setItem(
          offlinePcKey(assessmentId, competencyId),
          JSON.stringify({ pcs: pcRows, strategy: stratRow, drafts: nextDrafts, cachedAt: new Date().toISOString() })
        );
      } catch {
        // Fallback to cached offline pack if request fails
        const cached = localStorage.getItem(offlinePcKey(assessmentId, competencyId));
        if (cached && active) {
          const parsed = JSON.parse(cached);
          setPcs(parsed.pcs || []);
          setStrategy(parsed.strategy || null);
          setDrafts(parsed.drafts || {});
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [assessmentId, competencyId, frameworkId, isOnline]);

  if (pcs.length === 0) return null;

  const useMarks = strategy?.scoring_model === 'marks_weighted' || strategy?.scoring_model === 'hybrid_pc_and_marks';

  const handleSavePcs = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    // Strategy & direct observation validation
    for (const pc of pcs) {
      const d = drafts[pc.id];
      if (!d) continue;
      if (pc.requires_direct_observation && d.decision === 'competent' && !d.direct_observation_confirmed) {
        setErrorMsg(`${pc.pc_code} requires direct practical observation confirmation before marking Competent.`);
        return;
      }
      const maxM = Number(pc.max_marks_practical || 0) + Number(pc.max_marks_theory || 0);
      if (useMarks && d.marks_awarded !== '' && (Number(d.marks_awarded) < 0 || Number(d.marks_awarded) > maxM)) {
        setErrorMsg(`${pc.pc_code} marks must be between 0 and ${maxM}.`);
        return;
      }
    }

    // Always persist offline pack locally first
    localStorage.setItem(
      offlinePcKey(assessmentId, competencyId),
      JSON.stringify({ pcs, strategy, drafts, cachedAt: new Date().toISOString(), pendingSync: !isOnline })
    );

    if (!isOnline) {
      setStatusMsg('PC evaluations saved offline locally. Click Save PC Evaluations again once internet returns to sync.');
      return;
    }

    setSaving(true);
    try {
      const rows = pcs.map((pc) => {
        const d = drafts[pc.id];
        const maxM = Number(pc.max_marks_practical || 0) + Number(pc.max_marks_theory || 0);
        return {
          assessment_id: assessmentId,
          competency_id: competencyId,
          pc_id: pc.id,
          assessor_id: assessorId,
          decision: d?.decision || 'not_assessed',
          marks_awarded: d?.marks_awarded !== '' ? Number(d.marks_awarded) : null,
          max_marks: maxM || null,
          assessment_method: pc.assessment_method,
          evidence_reference: d?.evidence_reference || '',
          practical_observation: d?.practical_observation || '',
          assessor_remarks: d?.assessor_remarks || '',
          direct_observation_confirmed: Boolean(d?.direct_observation_confirmed),
          updated_at: new Date().toISOString(),
        };
      });
      const { error } = await supabase
        .from('pc_evaluations')
        .upsert(rows, { onConflict: 'assessment_id,pc_id' });
      if (error) throw error;
      setStatusMsg(`Saved ${rows.length} Performance Criteria evaluation(s) to Supabase.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save PC evaluations.');
    } finally {
      setSaving(false);
    }
  };

  const competentCount = pcs.filter((p) => drafts[p.id]?.decision === 'competent').length;
  const nycCount = pcs.filter((p) => drafts[p.id]?.decision === 'not_yet_competent').length;

  return (
    <div className="space-y-3 pt-2 border-t border-[#111827]/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-medium text-[#111827]">
            3. Official Performance Criteria (PC-Level Evaluation)
          </h3>
          {strategy && (
            <p className="text-[11px] text-[#64748B]">
              Strategy: <span className="font-mono">{strategy.scoring_model}</span>
              {strategy.practical_weight_pct ? ` · Practical ${strategy.practical_weight_pct}%` : ''}
              {strategy.theory_weight_pct ? ` / Theory ${strategy.theory_weight_pct}%` : ''}
              {strategy.min_passing_pct ? ` · Min pass ${strategy.min_passing_pct}%` : ''}
              {' · '}
              {strategy.source_status === 'illustrative_demo' ? 'Illustrative demo rubric' : 'Public NQR/SSC reference'}
            </p>
          )}
        </div>
        <div className="text-[12px] text-[#475569] font-mono">
          Competent: {competentCount} · NYC: {nycCount} · Total: {pcs.length}
        </div>
      </div>

      {!isOnline && (
        <div className="p-2.5 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[12px] text-[#92400E] flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline PC pack active — evaluations are cached locally on this device until you reconnect.</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-[12px] text-[#B91C1C] flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div className="p-2.5 rounded-[8px] bg-[#F0FDF4] border border-[#BBF7D0] text-[12px] text-[#15803D] flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="space-y-2.5">
        {pcs.map((pc) => {
          const d = drafts[pc.id] || {
            decision: 'not_assessed' as PcDecision,
            marks_awarded: '',
            evidence_reference: '',
            practical_observation: '',
            assessor_remarks: '',
            direct_observation_confirmed: false,
          };
          const maxM = Number(pc.max_marks_practical || 0) + Number(pc.max_marks_theory || 0);
          return (
            <div key={pc.id} className="p-3.5 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/10 space-y-2 text-[12px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="font-mono font-medium text-[#0B2545] mr-1.5">{pc.pc_code}</span>
                  <span className="text-[#111827] font-medium">{pc.official_wording}</span>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    Method: {pc.assessment_method} · Evidence: {pc.evidence_requirement}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={d.decision}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [pc.id]: { ...d, decision: e.target.value as PcDecision },
                      }))
                    }
                    className="h-8 px-2 rounded border border-[#111827]/15 bg-white text-[12px]"
                  >
                    <option value="not_assessed">Not Assessed</option>
                    <option value="competent">Competent</option>
                    <option value="not_yet_competent">Not Yet Competent</option>
                  </select>
                  {useMarks && maxM > 0 && (
                    <input
                      type="number"
                      min={0}
                      max={maxM}
                      step="0.5"
                      value={d.marks_awarded}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [pc.id]: { ...d, marks_awarded: e.target.value },
                        }))
                      }
                      placeholder={`/${maxM}`}
                      className="w-16 h-8 px-2 rounded border border-[#111827]/15 bg-white text-[12px] font-mono"
                    />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={d.evidence_reference}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [pc.id]: { ...d, evidence_reference: e.target.value },
                    }))
                  }
                  placeholder="Evidence ID / reference"
                  className="h-8 px-2.5 rounded border border-[#111827]/15 bg-white text-[12px]"
                />
                <input
                  type="text"
                  value={d.assessor_remarks}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [pc.id]: { ...d, assessor_remarks: e.target.value },
                    }))
                  }
                  placeholder="Practical observation / assessor remark"
                  className="h-8 px-2.5 rounded border border-[#111827]/15 bg-white text-[12px]"
                />
              </div>
              {pc.requires_direct_observation && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#334155]">
                  <input
                    type="checkbox"
                    checked={d.direct_observation_confirmed}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [pc.id]: { ...d, direct_observation_confirmed: e.target.checked },
                      }))
                    }
                  />
                  <span>Confirmed direct practical observation (documents/photos alone do not prove hands-on task)</span>
                </label>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={handleSavePcs}
        className="h-9 px-4 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] disabled:opacity-50 text-white text-[12px] font-medium inline-flex items-center gap-1.5"
      >
        <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
        <span>{saving ? 'Saving PCs...' : isOnline ? 'Save PC Evaluations' : 'Save PC Evaluations Offline'}</span>
      </button>
    </div>
  );
}
