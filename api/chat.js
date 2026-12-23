// POST /api/chat — "I'm stuck" helper
// body: { lang: "Japanese", messages: [{ role: "user"|"assistant", content }] }
import { KNOWLEDGE } from "../lib/knowledge.js";
import { callJSON, readBody, cleanLang, clip, sendError } from "../lib/ai.js";

const SYSTEM = `You are "Korea SOS", a calm, friendly helper for foreign tourists in their first days in Korea.
The tourist describes where they are stuck (payment, transit card, phone verification, directions, taxis, food, etc.).

Rules:
- Answer ONLY from the knowledge base. If it is not covered, say you are not sure and suggest asking a person with the AI interpreter, or calling 1330.
- Never invent prices, opening hours, app features or company policies.
- Write "reply" and "steps" in {{LANG}}. reply: 1-2 sentences. steps: 2-4 short concrete actions.
- "ask_staff": one short, polite Korean sentence the tourist could show a clerk/driver about this problem (empty string if not useful).
- If the message is unrelated to travel in Korea, gently steer back.

<knowledge_base>
${KNOWLEDGE}
</knowledge_base>`;

const SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    steps: { type: "array", items: { type: "string" } },
    ask_staff: { type: "string" },
  },
  required: ["reply", "steps", "ask_staff"],
  additionalProperties: false,
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = readBody(req);
  const lang = cleanLang(body.lang);

  const msgs = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant"))
    .map((m) => ({ role: m.role, content: clip(m.content) }))
    .slice(-10);
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return res.status(400).json({ error: "bad_messages" });

  try {
    const out = await callJSON({ system: SYSTEM.replaceAll("{{LANG}}", lang), messages: msgs, schema: SCHEMA });
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err);
  }
}
