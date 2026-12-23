// Shared helper: one Gemini API call (free tier) that returns JSON matching `schema`.
// Docs: POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
// Key: GEMINI_API_KEY (Google AI Studio). No npm packages needed (uses built-in fetch).

const API = "https://generativelanguage.googleapis.com/v1beta/models";
// Two free-tier models: if the first one hits its rate limit (429), try the second.
const MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.8-flash",
  process.env.GEMINI_FALLBACK_MODEL || "gemini-3.6-flash",
];

class AIError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

// One Gemini call may not take longer than this; the whole request has its own deadline below.
const CALL_TIMEOUT_MS = 30000;
const TOTAL_DEADLINE_MS = 50000;

async function generate(model, { system, messages, schema, maxTokens, useSchema, thinking, timeoutMs }) {
  // Flash models may "think" before answering, which uses output tokens too, so leave room.
  const generationConfig = { responseMimeType: "application/json", maxOutputTokens: Math.max(maxTokens, 8192) };
  // Short, simple answers: keep thinking short so replies come back in seconds, not minutes.
  if (thinking) generationConfig.thinkingConfig = { thinkingLevel: thinking };
  let sys = system;
  if (useSchema) generationConfig.responseJsonSchema = schema;
  else sys += `\n\nReply with ONLY a JSON object matching this JSON Schema:\n${JSON.stringify(schema)}`;

  const t0 = Date.now();
  let r;
  try {
    r = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY || "" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    console.error(`Gemini ${model} timeout/network after ${Date.now() - t0}ms: ${err && err.name}`);
    throw new AIError("timeout");
  }
  console.log(`Gemini ${model} ${r.status} in ${Date.now() - t0}ms (schema=${useSchema}, thinking=${thinking || "default"})`);
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    console.error(`Gemini ${model} ${r.status}: ${detail.slice(0, 500)}`);
    throw new AIError(r.status === 429 ? "busy" : r.status === 400 ? "bad_request" : (r.status === 401 || r.status === 403) ? "server_key" : "api", r.status);
  }
  // The time limit also covers reading the answer, which can be cut off mid-way.
  const data = await r.json().catch(() => { throw new AIError("timeout"); });
  if (data.promptFeedback && data.promptFeedback.blockReason) throw new AIError("blocked");
  const cand = (data.candidates || [])[0];
  if (!cand || cand.finishReason !== "STOP") throw new AIError("no_answer");
  const text = ((cand.content && cand.content.parts) || []).map((p) => p.text || "").join("");
  // Some models wrap JSON in ``` fences in plain JSON mode; strip them.
  return JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ""));
}

// Fill in anything missing so the page never crashes on a partial answer.
function fill(schema, v) {
  if (schema.type === "object") {
    const o = v && typeof v === "object" && !Array.isArray(v) ? v : {};
    for (const [k, s] of Object.entries(schema.properties || {})) o[k] = fill(s, o[k]);
    return o;
  }
  if (schema.type === "array") return Array.isArray(v) ? v.map((x) => fill(schema.items, x)) : [];
  if (schema.type === "boolean") return typeof v === "boolean" ? v : false;
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

export async function callJSON({ system, messages, schema, maxTokens = 4000 }) {
  if (!process.env.GEMINI_API_KEY) throw new AIError("server_key");
  const start = Date.now();
  // Per model: fastest thinking first. If the API rejects a setting (400) or the JSON is bad,
  // try the next, slower setting, and finally plain JSON mode without the schema.
  const ATTEMPTS = [
    { useSchema: true, thinking: "minimal" },
    { useSchema: true, thinking: "low" },
    { useSchema: true, thinking: null },
    { useSchema: false, thinking: null },
  ];
  // Every attempt (model, setting, result, seconds) is returned as "_debug", so slow or failing
  // calls can be checked in the browser's Network tab without opening the Vercel logs.
  const log = [];
  let lastErr;
  for (const model of MODELS) {
    for (const a of ATTEMPTS) {
      const left = TOTAL_DEADLINE_MS - (Date.now() - start);
      if (left < 5000) { lastErr = lastErr || new AIError("timeout"); break; }
      const t0 = Date.now();
      const tag = `${model} ${a.thinking || "default"}${a.useSchema ? "" : " noschema"}`;
      try {
        const out = fill(schema, await generate(model, { system, messages, schema, maxTokens, ...a, timeoutMs: Math.min(CALL_TIMEOUT_MS, left) }));
        log.push(`${tag}: ok ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        out._debug = log;
        return out;
      } catch (err) {
        log.push(`${tag}: ${err.code || err.name}${err.status ? " " + err.status : ""} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        lastErr = err;
        if (err.code === "bad_request" || err instanceof SyntaxError) continue;
        break;
      }
    }
    // Move to the next model only when this one is rate-limited, slow or unavailable.
    if (!(lastErr && (lastErr.code === "busy" || lastErr.code === "timeout" || lastErr.status === 404 || lastErr.status >= 500))) break;
  }
  if (lastErr && typeof lastErr === "object") lastErr.debug = log;
  throw lastErr;
}

export function readBody(req) {
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  return req.body || {};
}

export function cleanLang(v) {
  return String(v || "English").replace(/[^\p{L}\s()-]/gu, "").slice(0, 40) || "English";
}

export function clip(v, n = 600) {
  return String(v ?? "").slice(0, n);
}

export function sendError(res, err) {
  const code = err && err.code;
  const _debug = err && err.debug;
  if (code === "busy") return res.status(429).json({ error: "busy", _debug });
  if (code === "server_key") return res.status(500).json({ error: "server_key" });
  if (code) return res.status(502).json({ error: code, status: err.status, _debug });
  console.error(err);
  return res.status(500).json({ error: "server" });
}
