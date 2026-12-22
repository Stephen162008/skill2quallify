import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface AssessRequestBody {
  assessment_id: string;
  competency_id: string;
  question_responses?: Record<string, string>;
  checklist_results?: Record<string, boolean>;
  assessor_observations?: string;
  evidence_notes?: string;
}

interface StructuredFeedback {
  summary: string;
  criteria_supported: string[];
  missing_evidence: string[];
  suggested_status: "competent" | "not_yet_competent" | "more_evidence_needed";
  reasoning: string;
  evidence_references: string[];
  model: string;
  generated_at: string;
}

function normalizeStatus(raw: unknown): StructuredFeedback["suggested_status"] {
  if (raw === "competent" || raw === "not_yet_competent" || raw === "more_evidence_needed") {
    return raw;
  }
  return "more_evidence_needed";
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((v) => String(v)).filter((s) => s.trim().length > 0);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Use caller's JWT so RLS applies directly
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Invalid or expired user session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;

    // 1. Validate caller role and approval status
    const { data: callerProfile, error: profErr } = await supabase
      .from("profiles")
      .select("role, assessor_approved")
      .eq("id", userId)
      .single();

    if (profErr || !callerProfile || callerProfile.role !== "assessor" || !callerProfile.assessor_approved) {
      return new Response(
        JSON.stringify({ error: "Only approved assessors can request AI assessment assistance" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const body = (await req.json()) as AssessRequestBody;
    if (!body.assessment_id || !body.competency_id) {
      return new Response(JSON.stringify({ error: "assessment_id and competency_id are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Verify assessor is assigned to this assessment
    const { data: assessment, error: assessErr } = await supabase
      .from("assessments")
      .select("id, assessor_id, candidate_id, framework_id")
      .eq("id", body.assessment_id)
      .single();

    if (assessErr || !assessment || assessment.assessor_id !== userId) {
      return new Response(
        JSON.stringify({ error: "You are not assigned as the assessor for this assessment" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // 3. Retrieve minimum necessary rubric data
    const { data: competency, error: compErr } = await supabase
      .from("framework_competencies")
      .select("id, code, title, description, structured_questions, practical_checklist, rubric_guidance")
      .eq("id", body.competency_id)
      .eq("framework_id", assessment.framework_id)
      .single();

    if (compErr || !competency) {
      return new Response(JSON.stringify({ error: "Competency criterion not found in framework" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. Check DeepSeek configuration
    const deepseekApiKey = Deno.env.get("DEEPSEEK_API_KEY");
    const deepseekModel = Deno.env.get("DEEPSEEK_MODEL") || "deepseek-chat";

    if (!deepseekApiKey) {
      return new Response(
        JSON.stringify({
          error:
            "DEEPSEEK_API_KEY is not configured in Supabase Edge Function secrets. Configure the secret or continue using the manual assessment workflow.",
        }),
        {
          status: 503,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // 5. Build grounded prompt using ONLY provided text evidence
    const evidenceBundle = {
      competency: {
        code: competency.code,
        title: competency.title,
        description: competency.description,
        rubric_guidance: competency.rubric_guidance,
        structured_questions: competency.structured_questions,
        practical_checklist: competency.practical_checklist,
      },
      recorded_evidence: {
        question_responses: body.question_responses || {},
        checklist_results: body.checklist_results || {},
        assessor_observations: body.assessor_observations || "",
        evidence_notes: body.evidence_notes || "",
      },
    };

    const systemPrompt = [
      "You are an advisory assistant helping a human trade assessor review Recognition of Prior Learning (RPL) evidence.",
      "STRICT RULES:",
      "1. Use ONLY the rubric and recorded evidence provided in the user message.",
      "2. Never invent observations, practical checks, scores, or official qualification details.",
      "3. If observations, answers, or required checklist items are missing or sparse, set suggested_status to \"more_evidence_needed\" and list what is missing.",
      "4. You do NOT make the final certification decision; your output is advisory for a human assessor.",
      "5. Return ONLY a valid JSON object with exact keys: summary (string), criteria_supported (string[]), missing_evidence (string[]), suggested_status (\"competent\" | \"not_yet_competent\" | \"more_evidence_needed\"), reasoning (string), evidence_references (string[]).",
    ].join("\n");

    const dsRes = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${deepseekApiKey}`,
      },
      body: JSON.stringify({
        model: deepseekModel,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(evidenceBundle) },
        ],
      }),
    });

    if (!dsRes.ok) {
      const errText = await dsRes.text();
      return new Response(
        JSON.stringify({
          error: `DeepSeek API returned HTTP ${dsRes.status}: ${errText.slice(0, 200)}`,
        }),
        {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const dsJson = await dsRes.json();
    const rawContent = dsJson?.choices?.[0]?.message?.content;
    if (typeof rawContent !== "string") {
      return new Response(JSON.stringify({ error: "DeepSeek returned an empty response" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      return new Response(JSON.stringify({ error: "DeepSeek response was not valid JSON" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const feedback: StructuredFeedback = {
      summary: typeof parsed.summary === "string" ? parsed.summary : "No summary returned.",
      criteria_supported: toStringArray(parsed.criteria_supported),
      missing_evidence: toStringArray(parsed.missing_evidence),
      suggested_status: normalizeStatus(parsed.suggested_status),
      reasoning: typeof parsed.reasoning === "string" ? parsed.reasoning : "",
      evidence_references: toStringArray(parsed.evidence_references),
      model: deepseekModel,
      generated_at: new Date().toISOString(),
    };

    // Persist AI suggestion WITHOUT touching human_decision or human_comments
    const { data: evalRow } = await supabase
      .from("competency_evaluations")
      .select("id")
      .eq("assessment_id", body.assessment_id)
      .eq("competency_id", body.competency_id)
      .maybeSingle();

    if (evalRow) {
      await supabase
        .from("competency_evaluations")
        .update({
          ai_feedback: feedback,
          ai_requested_at: feedback.generated_at,
        })
        .eq("id", evalRow.id);
    }

    await supabase.from("assessment_audit_logs").insert({
      assessment_id: body.assessment_id,
      competency_evaluation_id: evalRow?.id ?? null,
      actor_id: userId,
      actor_role: "assessor",
      event_type: "ai_feedback_generated",
      details: {
        model: deepseekModel,
        suggested_status: feedback.suggested_status,
      },
    });

    return new Response(JSON.stringify({ feedback }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unexpected server error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
