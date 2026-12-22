import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  validateAssessInput,
  checkOllamaHealth,
  callLocalOllamaAssessment,
  callLocalOllamaCandidateSkills,
  type RubricContext,
} from './ai-logic.ts';

function loadLocalEnvFiles() {
  for (const filename of ['.env.local', '.env']) {
    const fullPath = path.resolve(process.cwd(), filename);
    if (fs.existsSync(fullPath)) {
      try {
        if (typeof process.loadEnvFile === 'function') {
          process.loadEnvFile(fullPath);
        }
      } catch {
        // Ignore parse errors; required vars are checked explicitly below
      }
    }
  }
}

loadLocalEnvFiles();

const HOST = process.env.AI_SERVER_HOST || '127.0.0.1';
const PORT = Number(process.env.AI_SERVER_PORT || 8787);
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'gemma4:26b';
const OLLAMA_TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS || 180_000);
const MAX_BODY_BYTES = 32 * 1024;

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'https://localhost:5173',
  'http://localhost:5174',
  'https://localhost:5174',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'https://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'https://127.0.0.1:5174',
  'http://127.0.0.1:4173',
];

const ALLOWED_ORIGINS = new Set(
  process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS
);

const rateBuckets = new Map<string, number[]>();
function isRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    rateBuckets.set(key, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  return false;
}

function getCorsHeaders(origin: string | undefined): Record<string, string> | null {
  if (!origin) {
    return {
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      Vary: 'Origin',
    };
  }
  if (!ALLOWED_ORIGINS.has(origin)) {
    return null;
  }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {}
) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

async function readJsonBody(req: http.IncomingMessage): Promise<
  | { ok: true; body: unknown }
  | { ok: false; statusCode: number; error: string }
> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        req.destroy();
        resolve({
          ok: false,
          statusCode: 413,
          error: `Request body exceeds the ${MAX_BODY_BYTES / 1024} KB limit.`,
        });
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve({ ok: true, body: raw ? JSON.parse(raw) : {} });
      } catch {
        resolve({ ok: false, statusCode: 400, error: 'Invalid JSON request body.' });
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, statusCode: 400, error: 'Failed to read request body.' });
    });
  });
}

async function authenticateApprovedAssessor(authHeader: string | undefined) {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return {
      ok: false as const,
      statusCode: 503,
      error: 'Local AI backend is missing Supabase URL or publishable key configuration.',
    };
  }

  if (!authHeader || !authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    return {
      ok: false as const,
      statusCode: 401,
      error: 'Missing or invalid Authorization Bearer token.',
    };
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authHeader } },
  });

  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) {
      return {
        ok: false as const,
        statusCode: 401,
        error: 'Invalid or expired Supabase session token.',
      };
    }

    const userId = userData.user.id;
    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('role, assessor_approved')
      .eq('id', userId)
      .single();

    if (profErr || !profile) {
      return {
        ok: false as const,
        statusCode: 403,
        error: 'Unable to verify user role. Failing closed.',
      };
    }

    if (profile.role !== 'assessor' || profile.assessor_approved !== true) {
      return {
        ok: false as const,
        statusCode: 403,
        error: 'Only approved assessors can use local AI assessment assistance.',
      };
    }

    return { ok: true as const, supabase, userId };
  } catch {
    return {
      ok: false as const,
      statusCode: 503,
      error:
        'Could not reach Supabase to verify your assessor session. Local AI requests fail closed without server-side authorization; continue with manual assessment.',
    };
  }
}

async function authenticateCandidate(authHeader: string | undefined) {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return {
      ok: false as const,
      statusCode: 503,
      error: 'Local AI backend is missing Supabase configuration.',
    };
  }
  if (!authHeader || !authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    return { ok: false as const, statusCode: 401, error: 'Missing or invalid Authorization token.' };
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authHeader } },
  });
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) {
      return { ok: false as const, statusCode: 401, error: 'Invalid or expired session token.' };
    }
    const userId = userData.user.id;
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single();
    if (!profile || profile.role !== 'candidate') {
      return { ok: false as const, statusCode: 403, error: 'Only candidates can run skill identification here.' };
    }
    return { ok: true as const, supabase, userId };
  } catch {
    return {
      ok: false as const,
      statusCode: 503,
      error: 'Could not reach Supabase to verify your session.',
    };
  }
}

export function createLocalAIServer() {
  return http.createServer(async (req, res) => {
    const started = Date.now();
    const method = req.method || 'GET';
    const urlPath = (req.url || '/').split('?')[0];
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;

    const cors = getCorsHeaders(origin);
    if (!cors) {
      sendJson(res, 403, { error: 'Origin not permitted by local AI server policy.' });
      console.log(`[local-ai] ${method} ${urlPath} -> 403 (blocked origin)`);
      return;
    }

    if (method === 'OPTIONS') {
      res.writeHead(204, cors);
      res.end();
      return;
    }

    const remoteKey = req.socket.remoteAddress || 'unknown';

    if (method === 'GET' && urlPath === '/api/local-ai/health') {
      if (isRateLimited(`health:${remoteKey}`, 60, 60_000)) {
        sendJson(res, 429, { error: 'Rate limit exceeded.' }, cors);
        return;
      }

      const auth = await authenticateApprovedAssessor(req.headers.authorization);
      if (!auth.ok) {
        sendJson(res, auth.statusCode, { error: auth.error }, cors);
        console.log(`[local-ai] GET /health -> ${auth.statusCode}`);
        return;
      }

      const health = await checkOllamaHealth(OLLAMA_BASE_URL, OLLAMA_MODEL, 5000);
      sendJson(
        res,
        200,
        {
          provider: 'ollama_local',
          ollama_reachable: health.ollamaReachable,
          configured_model: health.configuredModel,
          model_available: health.modelAvailable,
          timeout_seconds: Math.round(OLLAMA_TIMEOUT_MS / 1000),
          error: health.error ?? null,
        },
        cors
      );
      console.log(
        `[local-ai] GET /health -> 200 (ollama=${health.ollamaReachable}, model=${health.modelAvailable})`
      );
      return;
    }

    if (method === 'POST' && urlPath === '/api/local-ai/assess') {
      const auth = await authenticateApprovedAssessor(req.headers.authorization);
      if (!auth.ok) {
        sendJson(res, auth.statusCode, { error: auth.error }, cors);
        console.log(`[local-ai] POST /assess -> ${auth.statusCode} (auth rejected)`);
        return;
      }

      if (isRateLimited(`assess:${auth.userId}`, 15, 5 * 60_000)) {
        sendJson(
          res,
          429,
          { error: 'Too many AI requests. Wait a moment before retrying.' },
          cors
        );
        return;
      }

      const parsedBody = await readJsonBody(req);
      if (!parsedBody.ok) {
        sendJson(res, parsedBody.statusCode, { error: parsedBody.error }, cors);
        return;
      }

      const validatedInput = validateAssessInput(parsedBody.body);
      if (!validatedInput.ok) {
        sendJson(res, 400, { error: validatedInput.error }, cors);
        return;
      }

      const input = validatedInput.data;

      const { data: assessment, error: assessErr } = await auth.supabase
        .from('assessments')
        .select('id, assessor_id, framework_id')
        .eq('id', input.assessment_id)
        .single();

      if (assessErr || !assessment || assessment.assessor_id !== auth.userId) {
        sendJson(
          res,
          403,
          { error: 'You are not assigned as the assessor for this assessment.' },
          cors
        );
        console.log(`[local-ai] POST /assess -> 403 (unassigned assessor)`);
        return;
      }

      const { data: competency, error: compErr } = await auth.supabase
        .from('framework_competencies')
        .select(
          'id, code, title, description, structured_questions, practical_checklist, rubric_guidance'
        )
        .eq('id', input.competency_id)
        .eq('framework_id', assessment.framework_id)
        .single();

      if (compErr || !competency) {
        sendJson(res, 404, { error: 'Competency criterion not found in framework.' }, cors);
        return;
      }

      const rubric: RubricContext = {
        code: competency.code,
        title: competency.title,
        description: competency.description,
        rubric_guidance: competency.rubric_guidance || '',
        structured_questions: Array.isArray(competency.structured_questions)
          ? competency.structured_questions
          : [],
        practical_checklist: Array.isArray(competency.practical_checklist)
          ? competency.practical_checklist
          : [],
      };

      const aiRes = await callLocalOllamaAssessment({
        ollamaBaseUrl: OLLAMA_BASE_URL,
        model: OLLAMA_MODEL,
        timeoutMs: OLLAMA_TIMEOUT_MS,
        rubric,
        input,
      });

      if (!aiRes.ok) {
        sendJson(
          res,
          aiRes.statusCode,
          { error: aiRes.error, code: aiRes.code, model: OLLAMA_MODEL },
          cors
        );
        console.log(
          `[local-ai] POST /assess -> ${aiRes.statusCode} (${aiRes.code}, ${Date.now() - started}ms)`
        );
        return;
      }

      const { data: evalRow } = await auth.supabase
        .from('competency_evaluations')
        .select('id')
        .eq('assessment_id', input.assessment_id)
        .eq('competency_id', input.competency_id)
        .maybeSingle();

      if (evalRow) {
        await auth.supabase
          .from('competency_evaluations')
          .update({
            ai_feedback: aiRes.feedback,
            ai_requested_at: aiRes.feedback.generated_at,
          })
          .eq('id', evalRow.id);
      }

      await auth.supabase.from('assessment_audit_logs').insert({
        assessment_id: input.assessment_id,
        competency_evaluation_id: evalRow?.id ?? null,
        actor_id: auth.userId,
        actor_role: 'assessor',
        event_type: 'ai_feedback_generated',
        details: {
          provider: 'ollama_local',
          model: aiRes.feedback.model,
          suggested_status: aiRes.feedback.suggested_status,
          total_ms: aiRes.metrics.totalMs,
        },
      });

      sendJson(
        res,
        200,
        {
          feedback: aiRes.feedback,
          timing: aiRes.metrics,
        },
        cors
      );
      console.log(
        `[local-ai] POST /assess -> 200 (model=${OLLAMA_MODEL}, total=${aiRes.metrics.totalMs}ms)`
      );
      return;
    }

    if (method === 'POST' && urlPath === '/api/local-ai/identify-skills') {
      const auth = await authenticateCandidate(req.headers.authorization);
      if (!auth.ok) {
        sendJson(res, auth.statusCode, { error: auth.error }, cors);
        console.log(`[local-ai] POST /identify-skills -> ${auth.statusCode}`);
        return;
      }

      if (isRateLimited(`cand-skills:${auth.userId}`, 10, 5 * 60_000)) {
        sendJson(res, 429, { error: 'Too many requests. Please wait a moment.' }, cors);
        return;
      }

      const { data: cp, error: cpErr } = await auth.supabase
        .from('candidate_profiles')
        .select('trade, years_experience, work_history, claimed_skills, previous_training, self_declaration_notes')
        .eq('user_id', auth.userId)
        .maybeSingle();

      if (cpErr || !cp) {
        sendJson(
          res,
          400,
          { error: 'Please save your work experience profile before running skill identification.' },
          cors
        );
        return;
      }

      const aiRes = await callLocalOllamaCandidateSkills({
        ollamaBaseUrl: OLLAMA_BASE_URL,
        model: OLLAMA_MODEL,
        timeoutMs: OLLAMA_TIMEOUT_MS,
        experienceBundle: cp as Record<string, unknown>,
      });

      if (!aiRes.ok) {
        sendJson(res, aiRes.statusCode, { error: aiRes.error, code: aiRes.code, model: OLLAMA_MODEL }, cors);
        console.log(`[local-ai] POST /identify-skills -> ${aiRes.statusCode} (${aiRes.code})`);
        return;
      }

      await auth.supabase.from('candidate_identified_skills').delete().eq('user_id', auth.userId);
      const rowsToInsert = aiRes.skills.map((s) => ({
        user_id: auth.userId,
        category: s.category,
        skill_name: s.skill_name,
        description: s.description,
        related_activity: s.related_activity,
        reason: s.reason,
        model_name: OLLAMA_MODEL,
        is_stale: false,
      }));

      const { data: inserted, error: insErr } = await auth.supabase
        .from('candidate_identified_skills')
        .insert(rowsToInsert)
        .select('*');

      if (insErr) {
        sendJson(res, 500, { error: 'Skills were generated but could not be saved.' }, cors);
        return;
      }

      sendJson(res, 200, { skills: inserted || [], model: OLLAMA_MODEL, timing: aiRes.metrics }, cors);
      console.log(`[local-ai] POST /identify-skills -> 200 (count=${rowsToInsert.length}, total=${aiRes.metrics.totalMs}ms)`);
      return;
    }

    sendJson(res, 404, { error: 'Not found' }, cors);
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isDirectRun) {
  if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
    console.warn(
      `[local-ai] Warning: AI_SERVER_HOST is set to "${HOST}". Keep it on 127.0.0.1 unless intentionally configured.`
    );
  }
  const server = createLocalAIServer();
  server.listen(PORT, HOST, () => {
    console.log(
      `[local-ai] SkillBridge local AI backend listening on http://${HOST}:${PORT} (model=${OLLAMA_MODEL}, ollama=${OLLAMA_BASE_URL})`
    );
  });
}
