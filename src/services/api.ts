import { supabase } from '../lib/supabase';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/+$/, '');

async function getAuthHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return {
    Authorization: `Bearer ${session.access_token}`,
    'Content-Type': 'application/json',
  };
}

async function parseError(resp: Response): Promise<string> {
  try {
    const json = await resp.json();
    return json.detail || json.error || json.message || `Request failed (${resp.status})`;
  } catch {
    return `Request failed (${resp.status})`;
  }
}

export interface BackendHealth {
  ok: boolean;
  service: string;
  version: string;
  configuredModel: string;
  ollamaReachable: boolean;
  modelAvailable: boolean;
  minilm: {
    model_name: string;
    runtime: string;
    loaded: boolean;
    dimensions: number;
    error?: string | null;
  };
  supabaseConfigured: boolean;
}

export async function fetchBackendHealth(): Promise<BackendHealth | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4000);
  try {
    const resp = await fetch(`${API_BASE}/api/health`, { signal: controller.signal });
    if (!resp.ok) return null;
    return (await resp.json()) as BackendHealth;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function runAiSkillIdentification(options?: {
  experience_id?: string;
  auto_match?: boolean;
}) {
  const headers = await getAuthHeaders();
  const resp = await fetch(`${API_BASE}/api/v1/ai/identify-skills`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      experience_id: options?.experience_id || null,
      auto_match: options?.auto_match ?? true,
    }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return resp.json();
}

export async function runSemanticQualificationMatching(frameworkIds?: string[]) {
  const headers = await getAuthHeaders();
  const resp = await fetch(`${API_BASE}/api/v1/ai/match-qualifications`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ framework_ids: frameworkIds || null }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return resp.json();
}

export async function enhanceActivityWithAi(payload: {
  text: string;
  job_role?: string;
  occupation?: string;
}): Promise<{ enhanced_text: string; model: string; duration_ms: number }> {
  const headers = await getAuthHeaders();
  const resp = await fetch(`${API_BASE}/api/v1/ai/enhance-activity`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      text: payload.text,
      job_role: payload.job_role || '',
      occupation: payload.occupation || '',
    }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return resp.json();
}

export async function requestAssessorAiFeedback(payload: {
  assessmentId: string;
  competencyId: string;
  questionResponses: Record<string, string>;
  checklistResults: Record<string, boolean>;
  assessorObservations: string;
  evidenceNotes: string;
}) {
  const headers = await getAuthHeaders();
  const resp = await fetch(`${API_BASE}/api/v1/ai/assessor-feedback`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return resp.json();
}

export async function reindexMiniLmEmbeddings() {
  const headers = await getAuthHeaders();
  const resp = await fetch(`${API_BASE}/api/v1/ai/reindex-embeddings`, {
    method: 'POST',
    headers,
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return resp.json();
}

export async function importQualificationsBatch(items: unknown[]) {
  const headers = await getAuthHeaders();
  const resp = await fetch(`${API_BASE}/api/v1/qualifications/import`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ items }),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return resp.json();
}

export async function syncOfflineExperienceToBackend(payload: Record<string, unknown>) {
  const headers = await getAuthHeaders();
  const resp = await fetch(`${API_BASE}/api/v1/sync/experience`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(await parseError(resp));
  return resp.json();
}

export type ReportType =
  | 'candidate-competency'
  | 'qualification-matching'
  | 'competency-gap'
  | 'assessor-evaluation'
  | 'assessment-summary'
  | 'referral-report'
  | 'certificate-access'
  | 'admin-analytics';

export async function downloadPdfReport(
  reportType: ReportType,
  params?: {
    target_user_id?: string;
    assessment_id?: string;
    referral_id?: string;
    certificate_id?: string;
  }
): Promise<void> {
  const headers = await getAuthHeaders();
  const qs = new URLSearchParams();
  if (params?.target_user_id) qs.set('target_user_id', params.target_user_id);
  if (params?.assessment_id) qs.set('assessment_id', params.assessment_id);
  if (params?.referral_id) qs.set('referral_id', params.referral_id);
  if (params?.certificate_id) qs.set('certificate_id', params.certificate_id);

  const url = `${API_BASE}/api/v1/reports/${reportType}${qs.toString() ? `?${qs.toString()}` : ''}`;
  const resp = await fetch(url, { headers: { Authorization: headers.Authorization } });
  if (!resp.ok) throw new Error(await parseError(resp));

  const blob = await resp.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = `skill2qualify-${reportType}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
