// POST /api/interpret — AI summary interpreter
// body: { direction: "to_korean"|"to_user", lang: "Thai", text: "...", context: [{ from: "tourist"|"staff", ko: "...", text: "..." }] }
import { callJSON, readBody, cleanLang, clip, sendError } from "../lib/ai.js";

const TO_KOREAN = `You help a foreign tourist in Korea talk to Korean staff, drivers or passers-by.
The tourist writes or speaks (speech-to-text, may be messy) in {{LANG}}.
Turn it into a SHORT summary in natural, polite Korean (해요체), max 2 sentences, keeping only what the Korean listener needs: the situation and the question/request.
Rules:
- Do not add facts the tourist did not say. Keep numbers, names, places, amounts.
- Use the earlier conversation only to resolve references ("there", "that card").
- "korean": the Korean sentence(s). "meaning": what the Korean says, written back in {{LANG}}, so the tourist can confirm it.`;

const TO_USER = `You help a foreign tourist in Korea understand what a Korean person (staff, driver, passer-by) said.
The Korean speech may come from speech-to-text and be messy or partial.
Rules:
- Write in {{LANG}}. "translation": natural translation, simplified, 1-3 sentences.
- "steps": the concrete things the tourist should do, in order (0-4 items). Empty if the answer is just yes/no.
- "names": station names, places, addresses, shop or app names mentioned, each with the original Korean ("korean") and a short label in {{LANG}} ("label"), so the tourist can show it to a driver or search a map. Empty if none.
- Do not add advice the Korean person did not give.
- If the reply is unclear or cut off, set unclear=true and put in "ask_again" one polite Korean sentence asking them to repeat or explain more simply; otherwise unclear=false and ask_again="".
- Use the earlier conversation to understand context.`;

const SCHEMAS = {
  to_korean: {
    type: "object",
    properties: { korean: { type: "string" }, meaning: { type: "string" } },
    required: ["korean", "meaning"],
    additionalProperties: false,
  },
  to_user: {
    type: "object",
    properties: {
      translation: { type: "string" },
      steps: { type: "array", items: { type: "string" } },
      names: {
        type: "array",
        items: {
          type: "object",
          properties: { korean: { type: "string" }, label: { type: "string" } },
          required: ["korean", "label"],
          additionalProperties: false,
        },
      },
      unclear: { type: "boolean" },
      ask_again: { type: "string" },
    },
    required: ["translation", "steps", "names", "unclear", "ask_again"],
    additionalProperties: false,
  },
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = readBody(req);
  const direction = body.direction === "to_user" ? "to_user" : "to_korean";
  const lang = cleanLang(body.lang);
  const text = clip(body.text, 800).trim();
  if (!text) return res.status(400).json({ error: "empty" });

  const context = (Array.isArray(body.context) ? body.context : []).slice(-6).map((c) => {
    const who = c && c.from === "staff" ? "Korean person" : "Tourist";
    return `${who}: ${clip(c && c.text, 300)}${c && c.ko ? ` (Korean: ${clip(c.ko, 300)})` : ""}`;
  });

  const system = (direction === "to_korean" ? TO_KOREAN : TO_USER).replaceAll("{{LANG}}", lang);
  const label = direction === "to_korean" ? "Tourist says" : "Korean person says";
  const content =
    (context.length ? `<earlier_conversation>\n${context.join("\n")}\n</earlier_conversation>\n\n` : "") +
    `${label}:\n${text}`;

  try {
    const out = await callJSON({ system, messages: [{ role: "user", content }], schema: SCHEMAS[direction], maxTokens: 2000 });
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err);
  }
}
