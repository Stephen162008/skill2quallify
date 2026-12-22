import assert from 'node:assert/strict';
import http from 'node:http';
import {
  validateAssessInput,
  parseAndValidateModelOutput,
  checkOllamaHealth,
  callLocalOllamaAssessment,
  type RubricContext,
} from '../server/ai-logic.ts';
import { createLocalAIServer } from '../server/ai-server.ts';

const FICTIONAL_RUBRIC: RubricContext = {
  code: 'DEMO-EL-01',
  title: 'Electrical safety, isolation and lockout practices',
  description:
    'Verify ability to safely isolate power supplies, test for dead circuits, use insulated tools, and apply personal protective practices before starting work.',
  rubric_guidance:
    'Competent requires consistent isolation verification (prove-test-prove) and safe tool handling without assessor prompting. Missing isolation checks should be marked Not yet competent or More evidence needed.',
  structured_questions: [
    {
      id: 'q1',
      prompt:
        'Walk through the exact steps you take before opening a live distribution board or replacing a faulty breaker.',
    },
    {
      id: 'q2',
      prompt: 'How do you confirm a circuit is completely dead before touching conductors?',
    },
  ],
  practical_checklist: [
    { id: 'c1', label: 'Identifies main isolator and turns off correct supply circuit', required: true },
    {
      id: 'c2',
      label: 'Tests voltage tester/multimeter on a known live source before and after checking dead',
      required: true,
    },
    { id: 'c3', label: 'Uses insulated hand tools and appropriate footwear/gloves', required: true },
    { id: 'c4', label: 'Applies clear warning tag or informs occupants before work begins', required: false },
  ],
};

const FICTIONAL_INPUT = {
  question_responses: {
    q1: 'I switch off the main breaker at the distribution board and inform the homeowner before opening the cover.',
    q2: 'I touch the phase wire with my neon tester to see if the light turns off.',
  },
  checklist_results: {
    c1: true,
    c2: false,
    c3: true,
    c4: true,
  },
  assessor_observations:
    'Fictional candidate Ravi turned off the main isolator and used insulated pliers and rubber-soled shoes. Did not perform prove-test-prove on a known live source before testing dead.',
  evidence_notes: 'Assessor recorded practical observation on bench distribution board.',
};

async function runTests() {
  console.log('--- TEST 1: Input validation ---');
  assert.equal(validateAssessInput(null).ok, false);
  assert.equal(validateAssessInput({ assessment_id: 'bad', competency_id: 'bad' }).ok, false);
  const validIn = validateAssessInput({
    assessment_id: '11111111-1111-4111-8111-111111111111',
    competency_id: '22222222-2222-4222-8222-222222222222',
    ...FICTIONAL_INPUT,
  });
  assert.equal(validIn.ok, true);
  console.log('PASS: Input validation');

  console.log('--- TEST 2: Malformed output validation ---');
  assert.equal(parseAndValidateModelOutput('', 'gemma4:26b').ok, false);
  assert.equal(parseAndValidateModelOutput('not json at all', 'gemma4:26b').ok, false);
  assert.equal(parseAndValidateModelOutput('{"summary":"only summary"}', 'gemma4:26b').ok, false);
  assert.equal(
    parseAndValidateModelOutput(
      JSON.stringify({
        summary: 'ok',
        criteria_supported: [],
        missing_evidence: [],
        suggested_status: 'certified_pass',
        reasoning: 'invalid enum',
        evidence_references: [],
      }),
      'gemma4:26b'
    ).ok,
    false
  );
  console.log('PASS: Malformed output parser rejects empty/invalid/bad-enum outputs');

  console.log('--- TEST 3: Mock Ollama malformed output, missing model (404), timeout, and unreachable ---');
  const mockServer = http.createServer((req, res) => {
    if (req.url === '/malformed/api/chat') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: { content: '{bad json' } }));
      return;
    }
    if (req.url === '/missing/api/chat') {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'model not found' }));
      return;
    }
    if (req.url === '/slow/api/chat') {
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: { content: '{}' } }));
      }, 2500);
      return;
    }
    res.writeHead(404).end();
  });

  await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const mockPort = (mockServer.address() as { port: number }).port;

  try {
    const rMalformed = await callLocalOllamaAssessment({
      ollamaBaseUrl: `http://127.0.0.1:${mockPort}/malformed`,
      model: 'gemma4:26b',
      timeoutMs: 5000,
      rubric: FICTIONAL_RUBRIC,
      input: FICTIONAL_INPUT,
    });
    assert.equal(rMalformed.ok, false);
    if (!rMalformed.ok) assert.equal(rMalformed.code, 'MALFORMED_OUTPUT');

    const rMissing = await callLocalOllamaAssessment({
      ollamaBaseUrl: `http://127.0.0.1:${mockPort}/missing`,
      model: 'gemma4:26b',
      timeoutMs: 5000,
      rubric: FICTIONAL_RUBRIC,
      input: FICTIONAL_INPUT,
    });
    assert.equal(rMissing.ok, false);
    if (!rMissing.ok) assert.equal(rMissing.code, 'MODEL_NOT_FOUND');

    const rTimeout = await callLocalOllamaAssessment({
      ollamaBaseUrl: `http://127.0.0.1:${mockPort}/slow`,
      model: 'gemma4:26b',
      timeoutMs: 300,
      rubric: FICTIONAL_RUBRIC,
      input: FICTIONAL_INPUT,
    });
    assert.equal(rTimeout.ok, false);
    if (!rTimeout.ok) assert.equal(rTimeout.code, 'OLLAMA_TIMEOUT');

    const rUnreachable = await callLocalOllamaAssessment({
      ollamaBaseUrl: 'http://127.0.0.1:1',
      model: 'gemma4:26b',
      timeoutMs: 2000,
      rubric: FICTIONAL_RUBRIC,
      input: FICTIONAL_INPUT,
    });
    assert.equal(rUnreachable.ok, false);
    if (!rUnreachable.ok) assert.equal(rUnreachable.code, 'OLLAMA_UNAVAILABLE');
  } finally {
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
  }
  console.log('PASS: Malformed (502), Missing model (503), Timeout (504), Unreachable (503) handled cleanly');

  console.log('--- TEST 4: Local AI HTTP server auth & security checks ---');
  const aiServer = createLocalAIServer();
  await new Promise<void>((resolve) => aiServer.listen(0, '127.0.0.1', resolve));
  const aiPort = (aiServer.address() as { port: number }).port;
  const base = `http://127.0.0.1:${aiPort}`;

  try {
    // 1. Disallowed CORS origin rejected with 403
    const badOriginRes = await fetch(`${base}/api/local-ai/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(badOriginRes.status, 403);

    // 2. Missing Authorization rejected with 401
    const noAuthHealth = await fetch(`${base}/api/local-ai/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(noAuthHealth.status, 401);

    const noAuthAssess = await fetch(`${base}/api/local-ai/assess`, {
      method: 'POST',
      headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(noAuthAssess.status, 401);

    // 3. Invalid JWT rejected with 401
    const badJwtRes = await fetch(`${base}/api/local-ai/assess`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.jwt.token.value.here',
      },
      body: JSON.stringify({}),
    });
    assert.equal(badJwtRes.status, 401);
  } finally {
    await new Promise<void>((resolve) => aiServer.close(() => resolve()));
  }
  console.log('PASS: Disallowed origin (403), missing auth (401), invalid JWT (401) rejected');

  console.log('--- TEST 5: Live Ollama connectivity & gemma4:26b presence ---');
  const health = await checkOllamaHealth('http://127.0.0.1:11434', 'gemma4:26b', 5000);
  console.log('Ollama health:', JSON.stringify(health));
  assert.equal(health.ollamaReachable, true, 'Ollama must be reachable on 127.0.0.1:11434');
  assert.equal(health.modelAvailable, true, 'gemma4:26b must be listed in Ollama');
  console.log('PASS: Ollama reachable and gemma4:26b available');

  console.log('--- TEST 6: Live local inference with gemma4:26b (fictional electrician data) ---');
  const live = await callLocalOllamaAssessment({
    ollamaBaseUrl: 'http://127.0.0.1:11434',
    model: 'gemma4:26b',
    timeoutMs: 180_000,
    rubric: FICTIONAL_RUBRIC,
    input: FICTIONAL_INPUT,
  });
  assert.equal(live.ok, true, `Live inference failed: ${!live.ok ? live.error : ''}`);
  if (live.ok) {
    console.log('Timing metrics:', JSON.stringify(live.metrics));
    console.log('Structured feedback:', JSON.stringify(live.feedback, null, 2));
    assert.equal(live.feedback.provider, 'ollama_local');
    assert.equal(live.feedback.model, 'gemma4:26b');
    assert.ok(live.feedback.summary.length > 0);
    assert.ok(Array.isArray(live.feedback.missing_evidence));
    console.log('PASS: Live gemma4:26b inference returned valid structured JSON');
  }
}

runTests().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
