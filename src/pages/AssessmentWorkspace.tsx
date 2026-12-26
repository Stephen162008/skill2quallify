import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Sparkles,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileText,
  WifiOff,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { AppLayout } from '../components/Layout';
import { PcEvaluationPanel } from '../components/PcEvaluationPanel';
import {
  VOICE_LANGUAGES,
  VoiceDictationButton,
  appendSpokenText,
} from '../components/VoiceDictationButton';
import {
  AssessmentStatusBadge,
  EvidenceStageBadge,
  FrameworkSourceBadge,
  HumanDecisionBadge,
  SyncStateBadge,
} from '../components/StatusBadges';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  offlineDb,
  makeWorkspaceKey,
  makeDraftKey,
  type LocalEvaluationDraft,
} from '../lib/offlineDb';
import { saveEvaluationLocallyAndQueue, syncQueueForUser } from '../lib/syncEngine';
import type {
  AIFeedback,
  Assessment,
  AssessmentStatus,
  CandidateProfile,
  CompetencyEvaluation,
  EvidenceStage,
  FrameworkCompetency,
  HumanDecision,
  Profile,
  QualificationFramework,
} from '../types/database';

const LOCAL_AI_BASE_URL =
  ((import.meta.env.VITE_LOCAL_AI_URL as string | undefined) || '/api/local-ai').replace(/\/+$/, '');

type LocalAIHealthState = 'checking' | 'ready' | 'unavailable' | 'model_missing' | 'auth_required';

function isValidAIFeedback(obj: unknown): obj is AIFeedback {
  if (!obj || typeof obj !== 'object') return false;
  const o = obj as Record<string, unknown>;
  return (
    typeof o.summary === 'string' &&
    Array.isArray(o.criteria_supported) &&
    Array.isArray(o.missing_evidence) &&
    typeof o.suggested_status === 'string' &&
    typeof o.reasoning === 'string' &&
    Array.isArray(o.evidence_references)
  );
}

export function AssessmentWorkspace() {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const { profile, user, isOnline, refreshSyncCounts } = useAuth();
  const userId = user?.id || profile?.id;

  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [candidateUser, setCandidateUser] = useState<Pick<
    Profile,
    'id' | 'full_name' | 'email' | 'location' | 'phone'
  > | null>(null);
  const [candidateProfile, setCandidateProfile] = useState<CandidateProfile | null>(null);
  const [framework, setFramework] = useState<QualificationFramework | null>(null);
  const [competencies, setCompetencies] = useState<FrameworkCompetency[]>([]);
  const [evaluations, setEvaluations] = useState<Record<string, CompetencyEvaluation>>({});
  const [dirtyCompIds, setDirtyCompIds] = useState<Set<string>>(new Set());

  const [activeCompId, setActiveCompId] = useState<string>('');
  const [showCandidatePanel, setShowCandidatePanel] = useState(false);

  // Active competency editable form state
  const [status, setStatus] = useState<AssessmentStatus>('not_started');
  const [evidenceStage, setEvidenceStage] = useState<EvidenceStage>('self_declared');
  const [questionResponses, setQuestionResponses] = useState<Record<string, string>>({});
  const [checklistResults, setChecklistResults] = useState<Record<string, boolean>>({});
  const [assessorObservations, setAssessorObservations] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [humanDecision, setHumanDecision] = useState<HumanDecision | ''>('');
  const [humanScore, setHumanScore] = useState<string>('');
  const [humanComments, setHumanComments] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [aiFeedback, setAiFeedback] = useState<AIFeedback | null>(null);
  const [voiceLang, setVoiceLang] = useState('en-IN');

  // Final sign-off state
  const [overallRecommendation, setOverallRecommendation] = useState('');
  const [summaryComments, setSummaryComments] = useState('');
  const [trainingAreasText, setTrainingAreasText] = useState('');
  const [visibleToCandidate, setVisibleToCandidate] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiHealthState, setAiHealthState] = useState<LocalAIHealthState>('checking');
  const [aiConfiguredModel, setAiConfiguredModel] = useState<string>('gemma4:26b');
  const [aiHealthMessage, setAiHealthMessage] = useState<string | null>(null);
  const [aiTimeoutSeconds, setAiTimeoutSeconds] = useState<number>(180);
  const [uploading, setUploading] = useState(false);
  const [signingOff, setSigningOff] = useState(false);
  const [syncStateLabel, setSyncStateLabel] = useState<
    'saved_offline' | 'pending_sync' | 'syncing' | 'synced' | 'sync_failed' | 'conflict'
  >('synced');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const populateFormForCompetency = useCallback(
    async (
      compId: string,
      evalMap: Record<string, CompetencyEvaluation>,
      uid: string,
      aid: string
    ) => {
      const draftKey = makeDraftKey(uid, aid, compId);
      const localDraft = await offlineDb.draftEvaluations.get(draftKey);
      const serverEval = evalMap[compId];

      if (localDraft && localDraft.dirty) {
        setStatus(localDraft.status);
        setEvidenceStage(localDraft.evidence_stage);
        setQuestionResponses(localDraft.question_responses || {});
        setChecklistResults(localDraft.checklist_results || {});
        setAssessorObservations(localDraft.assessor_observations || '');
        setEvidenceNotes(localDraft.evidence_notes || '');
        setHumanDecision(localDraft.human_decision || '');
        setHumanScore(localDraft.human_score !== null ? String(localDraft.human_score) : '');
        setHumanComments(localDraft.human_comments || '');
        setOverrideReason(localDraft.override_reason || '');
        setAiFeedback(serverEval?.ai_feedback || null);
        setSyncStateLabel(navigator.onLine ? 'pending_sync' : 'saved_offline');
        return;
      }

      if (serverEval) {
        setStatus(serverEval.status);
        setEvidenceStage(serverEval.evidence_stage);
        setQuestionResponses(serverEval.question_responses || {});
        setChecklistResults(serverEval.checklist_results || {});
        setAssessorObservations(serverEval.assessor_observations || '');
        setEvidenceNotes(serverEval.evidence_notes || '');
        setHumanDecision(serverEval.human_decision || '');
        setHumanScore(serverEval.human_score !== null ? String(serverEval.human_score) : '');
        setHumanComments(serverEval.human_comments || '');
        setOverrideReason(serverEval.override_reason || '');
        setAiFeedback(serverEval.ai_feedback || null);
        setSyncStateLabel('synced');
      } else {
        setStatus('not_started');
        setEvidenceStage('self_declared');
        setQuestionResponses({});
        setChecklistResults({});
        setAssessorObservations('');
        setEvidenceNotes('');
        setHumanDecision('');
        setHumanScore('');
        setHumanComments('');
        setOverrideReason('');
        setAiFeedback(null);
        setSyncStateLabel('synced');
      }
    },
    []
  );

  const loadWorkspace = useCallback(async () => {
    if (!assessmentId || !userId) return;
    setLoading(true);
    setFeedbackBanner(null);

    const wsKey = makeWorkspaceKey(userId, assessmentId);

    // Check which competencies have dirty local drafts for this user
    const userDrafts = await offlineDb.draftEvaluations
      .where('[ownerUserId+assessmentId]')
      .equals([userId, assessmentId])
      .toArray();
    const dirtySet = new Set(userDrafts.filter((d) => d.dirty).map((d) => d.competencyId));
    setDirtyCompIds(dirtySet);

    if (navigator.onLine) {
      try {
        const { data: assessRow, error: aErr } = await supabase
          .from('assessments')
          .select('*')
          .eq('id', assessmentId)
          .single();
        if (aErr) throw aErr;
        const a = assessRow as Assessment;

        const [
          { data: candUser },
          { data: candProf },
          { data: fwRow },
          { data: compRows },
          { data: evalRows },
        ] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, full_name, email, location, phone')
            .eq('id', a.candidate_id)
            .single(),
          supabase
            .from('candidate_profiles')
            .select('*')
            .eq('user_id', a.candidate_id)
            .maybeSingle(),
          supabase.from('qualification_frameworks').select('*').eq('id', a.framework_id).single(),
          supabase
            .from('framework_competencies')
            .select('*')
            .eq('framework_id', a.framework_id)
            .order('sort_order', { ascending: true }),
          supabase.from('competency_evaluations').select('*').eq('assessment_id', assessmentId),
        ]);

        const fw = fwRow as QualificationFramework;
        const comps = (compRows || []) as FrameworkCompetency[];
        const evalList = (evalRows || []) as CompetencyEvaluation[];
        const evalMap: Record<string, CompetencyEvaluation> = {};
        for (const ev of evalList) evalMap[ev.competency_id] = ev;

        setAssessment(a);
        setCandidateUser(candUser);
        setCandidateProfile(candProf as CandidateProfile | null);
        setFramework(fw);
        setCompetencies(comps);
        setEvaluations(evalMap);
        setOverallRecommendation(a.overall_recommendation || '');
        setSummaryComments(a.assessor_summary_comments || '');
        setTrainingAreasText((a.areas_for_further_training || []).join('\n'));
        setVisibleToCandidate(a.visible_to_candidate);

        // Cache entire workspace in IndexedDB for offline access (scoped to userId)
        await offlineDb.cachedWorkspaces.put({
          key: wsKey,
          ownerUserId: userId,
          assessmentId,
          assessment: a,
          candidateProfile: (candProf as CandidateProfile) || null,
          candidateUser: candUser || null,
          framework: fw,
          competencies: comps,
          evaluations: evalList,
          cachedAt: new Date().toISOString(),
        });

        const initialComp = activeCompId || comps[0]?.id || '';
        setActiveCompId(initialComp);
        if (initialComp) {
          await populateFormForCompetency(initialComp, evalMap, userId, assessmentId);
        }
        setLoading(false);
        return;
      } catch (err) {
        // Fall through to offline cache if available
        setFeedbackBanner({
          type: 'info',
          text:
            err instanceof Error
              ? `Loaded cached workspace (${err.message})`
              : 'Loaded cached workspace.',
        });
      }
    }

    // Offline cache load
    const cached = await offlineDb.cachedWorkspaces.get(wsKey);
    if (cached) {
      const evalMap: Record<string, CompetencyEvaluation> = {};
      for (const ev of cached.evaluations) evalMap[ev.competency_id] = ev;

      setAssessment(cached.assessment);
      setCandidateUser(cached.candidateUser);
      setCandidateProfile(cached.candidateProfile);
      setFramework(cached.framework);
      setCompetencies(cached.competencies);
      setEvaluations(evalMap);
      setOverallRecommendation(cached.assessment.overall_recommendation || '');
      setSummaryComments(cached.assessment.assessor_summary_comments || '');
      setTrainingAreasText((cached.assessment.areas_for_further_training || []).join('\n'));
      setVisibleToCandidate(cached.assessment.visible_to_candidate);

      const initialComp = activeCompId || cached.competencies[0]?.id || '';
      setActiveCompId(initialComp);
      if (initialComp) {
        await populateFormForCompetency(initialComp, evalMap, userId, assessmentId);
      }
    } else {
      setFeedbackBanner({
        type: 'error',
        text: 'This assessment is not cached offline for your account. Open it once while online first.',
      });
    }
    setLoading(false);
  }, [assessmentId, userId, activeCompId, populateFormForCompetency]);

  const checkLocalAIStatus = useCallback(async () => {
    setAiHealthState('checking');
    setAiHealthMessage(null);
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData.session?.access_token;
      if (!token) {
        setAiHealthState('auth_required');
        setAiHealthMessage('Sign in online as an approved assessor to verify local AI access.');
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`${LOCAL_AI_BASE_URL}/health`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      clearTimeout(timer);

      const payload = (await res.json().catch(() => ({}))) as {
        ollama_reachable?: boolean;
        configured_model?: string;
        model_available?: boolean;
        timeout_seconds?: number;
        error?: string;
      };

      if (payload.configured_model) setAiConfiguredModel(payload.configured_model);
      if (typeof payload.timeout_seconds === 'number') setAiTimeoutSeconds(payload.timeout_seconds);

      if (res.status === 401 || res.status === 403) {
        setAiHealthState('auth_required');
        setAiHealthMessage(payload.error || 'Approved assessor authorization required.');
        return;
      }
      if (!res.ok) {
        setAiHealthState('unavailable');
        setAiHealthMessage(payload.error || 'Local AI backend returned an error.');
        return;
      }

      if (!payload.ollama_reachable) {
        setAiHealthState('unavailable');
        setAiHealthMessage(payload.error || 'Ollama is not reachable on this laptop.');
      } else if (!payload.model_available) {
        setAiHealthState('model_missing');
        setAiHealthMessage(
          payload.error || `Configured model "${payload.configured_model || 'gemma4:26b'}" is not listed in Ollama.`
        );
      } else {
        setAiHealthState('ready');
        setAiHealthMessage(null);
      }
    } catch {
      setAiHealthState('unavailable');
      setAiHealthMessage(
        'Local AI backend is not reachable from this browser. Start "npm run ai:server" and Ollama on your laptop, or continue manually.'
      );
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [assessmentId, userId]);

  useEffect(() => {
    checkLocalAIStatus();
  }, [checkLocalAIStatus, isOnline]);

  const activeComp = competencies.find((c) => c.id === activeCompId) || null;
  const activeEval = activeCompId ? evaluations[activeCompId] : undefined;

  const didOverrideAI = Boolean(
    aiFeedback && humanDecision && aiFeedback.suggested_status !== humanDecision
  );

  const handleSelectCompetency = async (compId: string) => {
    setActiveCompId(compId);
    setFeedbackBanner(null);
    if (userId && assessmentId) {
      await populateFormForCompetency(compId, evaluations, userId, assessmentId);
    }
  };

  const handleSaveCompetency = async () => {
    if (!userId || !assessmentId || !activeCompId) return;

    if (didOverrideAI && overrideReason.trim().length < 5) {
      setFeedbackBanner({
        type: 'error',
        text: 'You selected a different status than the AI suggestion. Please enter a brief override reason for the audit log.',
      });
      return;
    }

    setSaving(true);
    setFeedbackBanner(null);

    try {
      const parsedScore =
        humanScore.trim() === '' ? null : Math.max(0, Math.min(100, Number(humanScore)));

      const computedStage: EvidenceStage = humanDecision
        ? 'assessed_by_human'
        : assessorObservations.trim() ||
          Object.values(checklistResults).some(Boolean) ||
          Object.values(questionResponses).some((v) => v.trim())
        ? 'evidence_collected'
        : evidenceStage;

      const computedStatus: AssessmentStatus =
        status === 'not_started' && computedStage !== 'self_declared'
          ? humanDecision === 'more_evidence_needed'
            ? 'more_evidence_needed'
            : humanDecision
            ? 'completed'
            : 'in_progress'
          : status;

      setEvidenceStage(computedStage);
      setStatus(computedStatus);

      const draftInput: Omit<LocalEvaluationDraft, 'key' | 'ownerUserId' | 'updatedAt' | 'dirty'> = {
        assessmentId,
        competencyId: activeCompId,
        evaluationId: activeEval?.id || null,
        baseVersion: activeEval?.version || 0,
        status: computedStatus,
        evidence_stage: computedStage,
        question_responses: questionResponses,
        checklist_results: checklistResults,
        assessor_observations: assessorObservations,
        evidence_notes: evidenceNotes,
        human_decision: (humanDecision as HumanDecision) || null,
        human_score: parsedScore,
        human_comments: humanComments,
        overrode_ai: didOverrideAI,
        override_reason: didOverrideAI ? overrideReason.trim() : '',
      };

      await saveEvaluationLocallyAndQueue({ ownerUserId: userId, draft: draftInput });
      setDirtyCompIds((prev) => new Set(prev).add(activeCompId));
      await refreshSyncCounts();

      if (!navigator.onLine) {
        setSyncStateLabel('saved_offline');
        setFeedbackBanner({
          type: 'info',
          text: 'Saved offline in IndexedDB and added to your sync queue. It will persist across reloads until you reconnect and sync.',
        });
        return;
      }

      // Online: immediately sync queue
      setSyncStateLabel('syncing');
      const syncRes = await syncQueueForUser(userId);
      await refreshSyncCounts();

      if (syncRes.conflicts > 0) {
        setSyncStateLabel('conflict');
        setFeedbackBanner({
          type: 'error',
          text: 'Version conflict detected. Your local changes are preserved — open the Assessor Dashboard to compare and resolve.',
        });
      } else if (syncRes.failed > 0) {
        setSyncStateLabel('sync_failed');
        setFeedbackBanner({
          type: 'error',
          text: 'Saved locally, but cloud sync failed. Use the Sync button to retry safely.',
        });
      } else {
        setSyncStateLabel('synced');
        // Log override or human decision audit event when online
        const { data: freshEval } = await supabase
          .from('competency_evaluations')
          .select('*')
          .eq('assessment_id', assessmentId)
          .eq('competency_id', activeCompId)
          .maybeSingle();

        if (freshEval) {
          const ev = freshEval as CompetencyEvaluation;
          setEvaluations((prev) => ({ ...prev, [activeCompId]: ev }));
          setDirtyCompIds((prev) => {
            const next = new Set(prev);
            next.delete(activeCompId);
            return next;
          });

          if (didOverrideAI) {
            await supabase.from('assessment_audit_logs').insert({
              assessment_id: assessmentId,
              competency_evaluation_id: ev.id,
              actor_id: userId,
              actor_role: 'assessor',
              event_type: 'ai_overridden',
              details: {
                ai_suggested: aiFeedback?.suggested_status,
                human_decision: humanDecision,
                override_reason: overrideReason.trim(),
              },
            });
          } else if (humanDecision) {
            await supabase.from('assessment_audit_logs').insert({
              assessment_id: assessmentId,
              competency_evaluation_id: ev.id,
              actor_id: userId,
              actor_role: 'assessor',
              event_type: 'human_decision_recorded',
              details: {
                human_decision: humanDecision,
                human_score: parsedScore,
              },
            });
          }
        }

        setFeedbackBanner({
          type: 'success',
          text: 'Competency evaluation saved and synced to Supabase.',
        });
      }
    } catch (err) {
      setSyncStateLabel('sync_failed');
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save competency.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRequestAIFeedback = async () => {
    if (!assessmentId || !activeComp) return;

    setAiLoading(true);
    setFeedbackBanner(null);
    const controller = new AbortController();
    const clientTimeoutMs = Math.max(190_000, (aiTimeoutSeconds + 15) * 1000);
    const timeout = setTimeout(() => controller.abort(), clientTimeoutMs);

    try {
      const { data: sessData } = await supabase.auth.getSession();
      const accessToken = sessData.session?.access_token;
      if (!accessToken) {
        throw new Error('Active assessor session is required to authorize local AI requests.');
      }

      // Save current text observations first so the local backend evaluates up-to-date notes
      await handleSaveCompetency();

      const res = await fetch(`${LOCAL_AI_BASE_URL}/assess`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          assessment_id: assessmentId,
          competency_id: activeComp.id,
          question_responses: questionResponses,
          checklist_results: checklistResults,
          assessor_observations: assessorObservations,
          evidence_notes: evidenceNotes,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        feedback?: unknown;
        error?: string;
        code?: string;
      };

      if (!res.ok) {
        if (data.code === 'OLLAMA_UNAVAILABLE' || data.code === 'MODEL_NOT_FOUND') {
          void checkLocalAIStatus();
        }
        throw new Error(data.error || `Local AI service returned HTTP ${res.status}.`);
      }

      if (!data?.feedback || !isValidAIFeedback(data.feedback)) {
        throw new Error('Local AI output did not match the expected structured format.');
      }

      setAiFeedback(data.feedback);
      setEvaluations((prev) =>
        prev[activeComp.id]
          ? {
              ...prev,
              [activeComp.id]: {
                ...prev[activeComp.id],
                ai_feedback: data.feedback as AIFeedback,
              },
            }
          : prev
      );
      setFeedbackBanner({
        type: 'info',
        text: 'Local AI summary generated. Review carefully — your human decision remains independent and final.',
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      const msg = isAbort
        ? `Request timed out waiting for local model "${aiConfiguredModel}".`
        : err instanceof Error
        ? err.message
        : 'Local AI service is currently unavailable.';
      setFeedbackBanner({
        type: 'error',
        text: `Local AI assistance unavailable: ${msg} You can complete the assessment manually without AI.`,
      });
    } finally {
      clearTimeout(timeout);
      setAiLoading(false);
    }
  };

  const handleUploadEvidence = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !assessmentId || !activeCompId || !isOnline) return;

    if (file.size > 5 * 1024 * 1024) {
      setFeedbackBanner({ type: 'error', text: 'File must be under 5 MB.' });
      return;
    }

    setUploading(true);
    setFeedbackBanner(null);
    try {
      // Ensure evaluation row exists first
      if (!activeEval) {
        await handleSaveCompetency();
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${assessmentId}/${activeCompId}/${Date.now()}-${safeName}`;

      const { error: upErr } = await supabase.storage
        .from('assessment-evidence')
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;

      const existingFiles = activeEval?.evidence_files || [];
      const nextFiles = [
        ...existingFiles,
        {
          path,
          name: file.name,
          size: file.size,
          mimeType: file.type,
          uploadedAt: new Date().toISOString(),
        },
      ];

      const { data: updated, error: dbErr } = await supabase
        .from('competency_evaluations')
        .update({ evidence_files: nextFiles })
        .eq('assessment_id', assessmentId)
        .eq('competency_id', activeCompId)
        .select('*')
        .single();

      if (dbErr) throw dbErr;
      setEvaluations((prev) => ({
        ...prev,
        [activeCompId]: updated as CompetencyEvaluation,
      }));
      setFeedbackBanner({
        type: 'success',
        text: `Uploaded "${file.name}". Note: Local AI evaluates text observations only — describe what you observed in this media in your assessor notes.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'File upload failed.',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSignOff = async () => {
    if (!assessment || !userId || !isOnline) return;
    setSigningOff(true);
    setFeedbackBanner(null);

    try {
      const trainingList = trainingAreasText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const { data, error } = await supabase
        .from('assessments')
        .update({
          status: 'completed',
          overall_recommendation: overallRecommendation.trim(),
          assessor_summary_comments: summaryComments.trim(),
          areas_for_further_training: trainingList,
          visible_to_candidate: visibleToCandidate,
          signed_off: true,
          signed_off_at: new Date().toISOString(),
        })
        .eq('id', assessment.id)
        .select('*')
        .single();

      if (error) throw error;

      await supabase.from('assessment_audit_logs').insert({
        assessment_id: assessment.id,
        actor_id: userId,
        actor_role: 'assessor',
        event_type: 'assessment_signed_off',
        details: {
          overall_recommendation: overallRecommendation.trim(),
          visible_to_candidate: visibleToCandidate,
        },
      });

      setAssessment(data as Assessment);
      setFeedbackBanner({
        type: 'success',
        text: 'Competency profile signed off and recorded in the audit log.',
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Sign-off failed.',
      });
    } finally {
      setSigningOff(false);
    }
  };

  const completedCount = competencies.filter(
    (c) => evaluations[c.id]?.human_decision === 'competent'
  ).length;

  return (
    <AppLayout
      title={candidateUser ? `${candidateUser.full_name || candidateUser.email}` : 'Assessment workspace'}
      subtitle={framework ? `${framework.title}` : undefined}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/assessor"
            className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[13px] text-[#111827] inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4 text-[#6B7487]" strokeWidth={1.5} />
            <span>Back</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowCandidatePanel((v) => !v)}
            className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[13px] text-[#111827]"
          >
            {showCandidatePanel ? 'Hide self-declaration' : 'View self-declaration'}
          </button>
          {assessment && (
            <Link
              to={`/profile/${assessment.id}`}
              className="h-9 px-3 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <FileText className="w-4 h-4" strokeWidth={1.5} />
              <span>Competency profile</span>
            </Link>
          )}
        </div>
      }
    >
      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#4B5565]">
          Loading assessment workspace...
        </div>
      ) : !assessment || !framework ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#B91C1C]">
          {feedbackBanner?.text || 'Assessment could not be loaded.'}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Framework & status header strip */}
          <div className="bg-white rounded-[12px] border border-[#111827]/10 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
              <FrameworkSourceBadge
                isVerified={framework.is_verified}
                label={framework.source_status_label}
              />
              <AssessmentStatusBadge status={assessment.status} />
              {assessment.signed_off && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-[12px] font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Signed off</span>
                </span>
              )}
              {framework.is_verified && framework.qualification_code && (
                <span className="font-mono text-[12px] text-[#6B7487]">
                  Code: {framework.qualification_code}
                  {framework.level_label ? ` · ${framework.level_label}` : ''}
                </span>
              )}
            </div>
            <div className="text-[13px] font-mono text-[#4B5565] tabular-nums">
              {completedCount} / {competencies.length} marked competent
            </div>
          </div>

          {feedbackBanner && (
            <div
              className={`p-3.5 rounded-[10px] border text-[13px] ${
                feedbackBanner.type === 'success'
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                  : feedbackBanner.type === 'error'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]'
              }`}
            >
              {feedbackBanner.text}
            </div>
          )}

          {/* Collapsible Candidate Self-Declaration Reference */}
          {showCandidatePanel && (
            <section className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-medium text-[#111827]">
                  Candidate self-declaration (unverified claims)
                </h2>
                <EvidenceStageBadge stage="self_declared" />
              </div>
              {candidateProfile ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px]">
                  <div>
                    <div className="text-[#6B7487]">Trade & experience</div>
                    <div className="text-[#111827] font-medium mt-0.5">
                      {candidateProfile.trade} · {candidateProfile.years_experience} years
                    </div>
                    <div className="text-[#6B7487] mt-2">Previous training</div>
                    <div className="text-[#111827] mt-0.5">
                      {candidateProfile.previous_training || 'None listed'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6B7487]">Claimed skills</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {(candidateProfile.claimed_skills || []).length > 0 ? (
                        candidateProfile.claimed_skills.map((s) => (
                          <span
                            key={s}
                            className="px-2 py-0.5 rounded-[6px] bg-[#F5F7FA] border border-[#111827]/10 text-[12px]"
                          >
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="text-[#6B7487]">None listed</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6B7487]">Work history</div>
                    <div className="mt-1 space-y-1.5">
                      {(candidateProfile.work_history || []).map((w) => (
                        <div key={w.id} className="p-2 rounded-[6px] bg-[#F5F7FA]">
                          <div className="font-medium text-[#111827]">
                            {w.role} ({w.duration_months} mo)
                          </div>
                          <div className="text-[#4B5565]">{w.tasks_performed}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[13px] text-[#4B5565]">
                  No self-declaration recorded yet.
                </div>
              )}
            </section>
          )}

          {/* Main 2-column assessment workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left competency rail */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#111827]/10 bg-[#ECEFF4]/60 text-[13px] font-medium text-[#111827]">
                  Competency criteria ({competencies.length})
                </div>
                <div className="divide-y divide-[#111827]/10">
                  {competencies.map((comp) => {
                    const ev = evaluations[comp.id];
                    const isActive = comp.id === activeCompId;
                    const isDirty = dirtyCompIds.has(comp.id);
                    const railColor =
                      ev?.human_decision === 'competent'
                        ? 'border-l-[#15803D]'
                        : ev?.human_decision === 'not_yet_competent'
                        ? 'border-l-[#B91C1C]'
                        : ev?.human_decision === 'more_evidence_needed'
                        ? 'border-l-[#B45309]'
                        : isActive
                        ? 'border-l-[#1E40AF]'
                        : 'border-l-transparent';

                    return (
                      <button
                        key={comp.id}
                        type="button"
                        onClick={() => handleSelectCompetency(comp.id)}
                        className={`w-full text-left px-4 py-3.5 rubric-rail ${railColor} transition-colors ${
                          isActive ? 'bg-[#ECEFF4]/80' : 'bg-white hover:bg-[#F5F7FA]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[12px] text-[#6B7487]">{comp.code}</span>
                          {isDirty ? (
                            <span className="text-[11px] font-medium text-[#B45309]">
                              Unsynced draft
                            </span>
                          ) : (
                            <HumanDecisionBadge decision={ev?.human_decision || null} />
                          )}
                        </div>
                        <div className="text-[14px] font-medium text-[#111827] mt-1">
                          {comp.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Final Sign-off Card */}
              <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
                <h2 className="text-[15px] font-medium text-[#111827]">
                  Final assessor sign-off
                </h2>
                <p className="text-[12px] text-[#4B5565]">
                  Only the assigned assessor can sign off this competency profile. Sign-off is logged in the audit trail.
                </p>

                <div>
                  <label className="block text-[12px] font-medium text-[#111827] mb-1">
                    Overall recommendation
                  </label>
                  <input
                    type="text"
                    value={overallRecommendation}
                    onChange={(e) => setOverallRecommendation(e.target.value)}
                    placeholder="e.g. Recommended for review with gap training in earthing"
                    className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#111827] mb-1">
                    Summary comments
                  </label>
                  <textarea
                    rows={2}
                    value={summaryComments}
                    onChange={(e) => setSummaryComments(e.target.value)}
                    placeholder="Overall synthesis of practical strengths and observed work"
                    className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#111827] mb-1">
                    Areas needing further assessment or training (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={trainingAreasText}
                    onChange={(e) => setTrainingAreasText(e.target.value)}
                    placeholder="e.g. Safe multimeter continuity procedure"
                    className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]"
                  />
                </div>

                <label className="flex items-center gap-2 text-[13px] text-[#111827]">
                  <input
                    type="checkbox"
                    checked={visibleToCandidate}
                    onChange={(e) => setVisibleToCandidate(e.target.checked)}
                    className="rounded border-[#111827]/25"
                  />
                  <span>Allow candidate to view final competency profile</span>
                </label>

                <button
                  type="button"
                  disabled={!isOnline || signingOff}
                  onClick={handleSignOff}
                  className="w-full h-9 rounded-[8px] bg-[#111827] hover:bg-[#1F2937] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                  <span>
                    {signingOff
                      ? 'Signing off...'
                      : assessment.signed_off
                      ? 'Update sign-off'
                      : 'Sign off competency profile'}
                  </span>
                </button>
                {!isOnline && (
                  <div className="text-[12px] text-[#B45309]">
                    Final sign-off requires an internet connection after syncing offline drafts.
                  </div>
                )}
              </div>
            </aside>

            {/* Right active competency editor */}
            {activeComp && (
              <div className="lg:col-span-8 space-y-6">
                <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#111827]/10">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[13px] text-[#1E40AF] font-medium">
                          {activeComp.code}
                        </span>
                        <EvidenceStageBadge stage={evidenceStage} />
                        <SyncStateBadge state={syncStateLabel} />
                      </div>
                      <h2 className="text-[19px] font-medium text-[#111827] mt-1">
                        {activeComp.title}
                      </h2>
                      <p className="text-[14px] text-[#4B5565] mt-1">{activeComp.description}</p>
                    </div>
                  </div>

                  {activeComp.rubric_guidance && (
                    <div className="p-3.5 rounded-[8px] bg-[#F5F7FA] border border-[#111827]/10 text-[13px] text-[#4B5565]">
                      <span className="font-medium text-[#111827]">Rubric guidance: </span>
                      {activeComp.rubric_guidance}
                    </div>
                  )}

                  {/* Structured questions */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[14px] font-medium text-[#111827]">
                        1. Structured oral / technical questions
                      </h3>
                      <label className="inline-flex items-center gap-1.5 text-[12px] text-[#475569]">
                        <span>Voice language:</span>
                        <select
                          value={voiceLang}
                          onChange={(e) => setVoiceLang(e.target.value)}
                          className="h-7 px-2 rounded-[6px] border border-[#111827]/15 bg-white text-[12px] text-[#111827]"
                        >
                          {VOICE_LANGUAGES.map((l) => (
                            <option key={l.code} value={l.code}>
                              {l.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {activeComp.structured_questions.map((q, idx) => (
                      <div key={q.id} className="space-y-1">
                        <label className="block text-[13px] text-[#111827]">
                          <span className="font-mono text-[#6B7487]">Q{idx + 1}.</span> {q.prompt}
                        </label>
                        <div className="relative">
                          <textarea
                            rows={3}
                            value={questionResponses[q.id] || ''}
                            onChange={(e) =>
                              setQuestionResponses((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            placeholder="Record candidate's verbal explanation or answer (type or click Speak)"
                            className="w-full p-2.5 pb-11 rounded-[8px] border border-[#111827]/15 text-[13px]"
                          />
                          <div className="absolute bottom-2 right-2">
                            <VoiceDictationButton
                              compact
                              lang={voiceLang}
                              onTranscript={(spoken) =>
                                setQuestionResponses((prev) => ({
                                  ...prev,
                                  [q.id]: appendSpokenText(prev[q.id] || '', spoken),
                                }))
                              }
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Practical checklist */}
                  <div className="space-y-2.5">
                    <h3 className="text-[14px] font-medium text-[#111827]">
                      2. Practical task checklist
                    </h3>
                    <div className="divide-y divide-[#111827]/10 border border-[#111827]/10 rounded-[8px]">
                      {activeComp.practical_checklist.map((item) => (
                        <label
                          key={item.id}
                          className="flex items-start gap-3 px-3.5 py-2.5 bg-white hover:bg-[#F5F7FA] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(checklistResults[item.id])}
                            onChange={(e) =>
                              setChecklistResults((prev) => ({
                                ...prev,
                                [item.id]: e.target.checked,
                              }))
                            }
                            className="mt-1 rounded border-[#111827]/25"
                          />
                          <span className="text-[13px] text-[#111827] flex-1">
                            {item.label}
                            {item.required && (
                              <span className="ml-1.5 text-[11px] font-mono text-[#6B7487]">
                                (required)
                              </span>
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Official Performance Criteria (PC-Level Evaluation & Offline Pack) */}
                  {assessment && activeComp && user?.id && (
                    <PcEvaluationPanel
                      assessmentId={assessment.id}
                      competencyId={activeComp.id}
                      frameworkId={assessment.framework_id}
                      assessorId={user.id}
                      isOnline={isOnline}
                    />
                  )}

                  {/* Assessor observations & evidence notes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[13px] font-medium text-[#111827] mb-1">
                        Assessor practical observations
                      </label>
                      <div className="relative">
                        <textarea
                          rows={4}
                          value={assessorObservations}
                          onChange={(e) => setAssessorObservations(e.target.value)}
                          placeholder="Describe directly observed steps, tool handling, safety habits, or mistakes"
                          className="w-full p-2.5 pb-11 rounded-[8px] border border-[#111827]/15 text-[13px]"
                        />
                        <div className="absolute bottom-2 right-2">
                          <VoiceDictationButton
                            compact
                            lang={voiceLang}
                            onTranscript={(spoken) =>
                              setAssessorObservations((prev) => appendSpokenText(prev, spoken))
                            }
                          />
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-[#111827] mb-1">
                        Additional evidence notes (e.g. photo/media summary)
                      </label>
                      <div className="relative">
                        <textarea
                          rows={4}
                          value={evidenceNotes}
                          onChange={(e) => setEvidenceNotes(e.target.value)}
                          placeholder="Note any supporting artifacts, site photos, or supervisor checks (text notes are used by AI)"
                          className="w-full p-2.5 pb-11 rounded-[8px] border border-[#111827]/15 text-[13px]"
                        />
                        <div className="absolute bottom-2 right-2">
                          <VoiceDictationButton
                            compact
                            lang={voiceLang}
                            onTranscript={(spoken) =>
                              setEvidenceNotes((prev) => appendSpokenText(prev, spoken))
                            }
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Optional file attachment */}
                  <div className="p-3.5 rounded-[8px] bg-[#F5F7FA] border border-[#111827]/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[13px] text-[#4B5565]">
                      <span className="font-medium text-[#111827]">Optional evidence file:</span>{' '}
                      {isOnline
                        ? 'Attach a small photo or PDF (max 5 MB). Describe visual details in notes above for AI review.'
                        : 'File uploads require internet. Text observations above work offline and sync automatically.'}
                    </div>
                    <label
                      className={`h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white text-[12px] font-medium inline-flex items-center gap-1.5 ${
                        isOnline ? 'cursor-pointer hover:bg-[#ECEFF4]' : 'opacity-50 cursor-not-allowed'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5 text-[#4B5565]" strokeWidth={1.5} />
                      <span>{uploading ? 'Uploading...' : 'Attach file'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        disabled={!isOnline || uploading}
                        onChange={handleUploadEvidence}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {activeEval?.evidence_files && activeEval.evidence_files.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {activeEval.evidence_files.map((f) => (
                        <span
                          key={f.path}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-white border border-[#111827]/12 text-[12px] text-[#111827]"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#6B7487]" strokeWidth={1.5} />
                          <span>{f.name}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Local AI Assistance Section */}
                  <div className="p-4 rounded-[10px] bg-[#F5F7FA] border border-[#111827]/12 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-medium text-[#111827] inline-flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-[#1E40AF]" strokeWidth={1.5} />
                            <span>Local AI assistance</span>
                          </span>
                          <span className="font-mono text-[12px] text-[#4B5565] px-2 py-0.5 rounded-[6px] bg-white border border-[#111827]/10">
                            {aiConfiguredModel}
                          </span>
                          {aiHealthState === 'ready' && (
                            <span className="text-[12px] font-medium text-[#15803D] px-2 py-0.5 rounded-[6px] bg-[#F0FDF4] border border-[#BBF7D0]">
                              Local service ready
                            </span>
                          )}
                          {aiHealthState === 'checking' && (
                            <span className="text-[12px] text-[#4B5565] px-2 py-0.5 rounded-[6px] bg-white border border-[#111827]/10">
                              Checking local service
                            </span>
                          )}
                          {aiHealthState === 'model_missing' && (
                            <span className="text-[12px] font-medium text-[#B45309] px-2 py-0.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A]">
                              Model not found in Ollama
                            </span>
                          )}
                          {(aiHealthState === 'unavailable' || aiHealthState === 'auth_required') && (
                            <span className="text-[12px] font-medium text-[#B91C1C] px-2 py-0.5 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA]">
                              {aiHealthState === 'auth_required' ? 'Authorization required' : 'Local service unavailable'}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#4B5565]">
                          Advisory text-only summary running via local Ollama on this laptop. Hosted Supabase Auth/Database are still used to verify your assessor session. Never overwrites your human decision.
                        </p>
                        {aiHealthMessage && (
                          <p className="text-[12px] text-[#B45309]">{aiHealthMessage}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void checkLocalAIStatus()}
                          disabled={aiHealthState === 'checking' || aiLoading}
                          className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] disabled:opacity-50 text-[#111827] text-[12px] font-medium transition-colors"
                        >
                          Recheck
                        </button>
                        <button
                          type="button"
                          disabled={aiLoading || aiHealthState !== 'ready'}
                          onClick={handleRequestAIFeedback}
                          className="h-9 px-3.5 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          {aiLoading ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                          ) : aiHealthState !== 'ready' ? (
                            <WifiOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
                          )}
                          <span>
                            {aiLoading
                              ? 'Running local model...'
                              : 'Request local AI feedback'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {aiLoading && (
                      <div className="p-3 rounded-[8px] bg-white border border-[#111827]/10 text-[12px] text-[#4B5565]">
                        Running <span className="font-mono text-[#111827]">{aiConfiguredModel}</span> locally via Ollama. Initial model loading on a 12 GB VRAM GPU can take 30–90 seconds. You may also skip AI and record your human decision directly below.
                      </div>
                    )}

                    {aiFeedback && (
                      <div className="bg-white rounded-[8px] border border-[#111827]/12 p-4 space-y-3 text-[13px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-[#111827]">
                            AI-suggested status (advisory only):{' '}
                            <span className="font-mono text-[#1E40AF]">
                              {aiFeedback.suggested_status}
                            </span>
                          </span>
                          {aiFeedback.model && (
                            <span className="font-mono text-[11px] text-[#6B7487]">
                              Local model: {aiFeedback.model}
                            </span>
                          )}
                        </div>
                        <p className="text-[#111827]">{aiFeedback.summary}</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <div className="text-[12px] font-medium text-[#15803D]">
                              Criteria supported by evidence
                            </div>
                            <ul className="list-disc pl-4 mt-1 text-[#4B5565] space-y-0.5">
                              {aiFeedback.criteria_supported.length > 0 ? (
                                aiFeedback.criteria_supported.map((c, i) => <li key={i}>{c}</li>)
                              ) : (
                                <li>None clearly supported yet</li>
                              )}
                            </ul>
                          </div>
                          <div>
                            <div className="text-[12px] font-medium text-[#B45309]">
                              Missing evidence / gaps
                            </div>
                            <ul className="list-disc pl-4 mt-1 text-[#4B5565] space-y-0.5">
                              {aiFeedback.missing_evidence.length > 0 ? (
                                aiFeedback.missing_evidence.map((m, i) => <li key={i}>{m}</li>)
                              ) : (
                                <li>No major gaps flagged</li>
                              )}
                            </ul>
                          </div>
                        </div>
                        <div className="text-[12px] text-[#4B5565] border-t border-[#111827]/10 pt-2">
                          <strong className="font-medium text-[#111827]">Reasoning: </strong>
                          {aiFeedback.reasoning}
                        </div>
                        {aiFeedback.evidence_references.length > 0 && (
                          <div className="text-[12px] text-[#6B7487]">
                            <strong className="font-medium text-[#4B5565]">
                              Evidence referenced:{' '}
                            </strong>
                            {aiFeedback.evidence_references.join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Human Assessor Decision & Override */}
                  <div className="pt-4 border-t border-[#111827]/10 space-y-4">
                    <h3 className="text-[15px] font-medium text-[#111827]">
                      3. Human assessor decision
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[12px] font-medium text-[#111827] mb-1">
                          Criterion status
                        </label>
                        <select
                          value={status}
                          onChange={(e) => setStatus(e.target.value as AssessmentStatus)}
                          className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                        >
                          <option value="not_started">Not started</option>
                          <option value="in_progress">In progress</option>
                          <option value="awaiting_review">Awaiting review</option>
                          <option value="completed">Completed</option>
                          <option value="more_evidence_needed">More evidence needed</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[12px] font-medium text-[#111827] mb-1">
                          Final human decision
                        </label>
                        <select
                          value={humanDecision}
                          onChange={(e) => setHumanDecision(e.target.value as HumanDecision | '')}
                          className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                        >
                          <option value="">Not decided yet</option>
                          <option value="competent">Competent (recommended)</option>
                          <option value="more_evidence_needed">More evidence needed</option>
                          <option value="not_yet_competent">Not yet competent</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[12px] font-medium text-[#111827] mb-1">
                          Score (0–100, optional)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={humanScore}
                          onChange={(e) => setHumanScore(e.target.value)}
                          placeholder="e.g. 85"
                          className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] tabular-nums"
                        />
                      </div>
                    </div>

                    {didOverrideAI && (
                      <div className="p-3.5 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#B45309]">
                          <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                          <span>
                            Overriding AI suggestion ({aiFeedback?.suggested_status} → {humanDecision})
                          </span>
                        </div>
                        <input
                          type="text"
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="Required: explain why your human assessment differs from the AI suggestion"
                          className="w-full h-9 px-3 rounded-[8px] border border-[#FDE68A] bg-white text-[13px]"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[12px] font-medium text-[#111827] mb-1">
                        Assessor decision comments
                      </label>
                      <textarea
                        rows={2}
                        value={humanComments}
                        onChange={(e) => setHumanComments(e.target.value)}
                        placeholder="Brief justification for the candidate's competency profile"
                        className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <span className="text-[12px] text-[#6B7487]">
                        {isOnline
                          ? 'Saves locally and syncs to Supabase immediately.'
                          : 'Saves locally in IndexedDB and queues for sync when back online.'}
                      </span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveCompetency}
                        className="h-10 px-5 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium inline-flex items-center gap-2 transition-colors"
                      >
                        {saving ? (
                          <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                        ) : (
                          <Save className="w-4 h-4" strokeWidth={1.5} />
                        )}
                        <span>
                          {saving
                            ? 'Saving...'
                            : isOnline
                            ? 'Save & sync criterion'
                            : 'Save offline draft'}
                        </span>
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
