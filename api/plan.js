// POST /api/plan — personal first-day plan
// body: { lang, airport: "ICN"|"GMP", phone: "sim_number"|"esim_data"|"roaming"|"none", pay: ["visa","other_card","cash","apple_pay"] }
import { KNOWLEDGE } from "../lib/knowledge.js";
import { callJSON, readBody, cleanLang, clip, sendError } from "../lib/ai.js";

const PHONE = {
  sim_number: "a SIM with a Korean phone number",
  esim_data: "a data-only eSIM (no Korean phone number)",
  roaming: "roaming from home (no Korean phone number)",
  none: "nothing yet (no data, no Korean number)",
};
const PAY = {
  visa: "Visa or Mastercard",
  other_card: "other foreign cards (Amex, UnionPay, JCB...)",
  cash: "some Korean won cash",
  apple_pay: "Apple Pay / mobile wallet",
};

const SYSTEM = `You write a personal travel checklist ("Checklist for a fun trip") for a foreign tourist arriving in Korea.
Use ONLY the knowledge base. Never invent prices, timetables, or exact routes that are not in it; when unsure, tell them to check Naver Map / KakaoMap.
LANGUAGE: write "intro", "title", "detail", "warning" and "meaning" ONLY in {{LANG}}. Never answer in English unless {{LANG}} is English. Only "korean" is in Korean.
Keep it short: output exactly 5 checklist items in the order they will matter from landing onward (e.g. phone/data, money, transit card, getting into the city, map apps, paying).
Each step: "title" (short), "detail" (1 short sentence, specific to THIS traveller's answers), "warning" (one short caution specific to their situation, or empty), "korean" (one short polite Korean sentence useful to show staff at that step, or empty), "meaning" (meaning of the Korean in {{LANG}}, or empty).
"intro": one friendly sentence summarizing their situation.

<knowledge_base>
${KNOWLEDGE}
</knowledge_base>`;

const SCHEMA = {
  type: "object",
  properties: {
    intro: { type: "string" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          detail: { type: "string" },
          warning: { type: "string" },
          korean: { type: "string" },
          meaning: { type: "string" },
        },
        required: ["title", "detail", "warning", "korean", "meaning"],
        additionalProperties: false,
      },
    },
  },
  required: ["intro", "steps"],
  additionalProperties: false,
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const b = readBody(req);
  const lang = cleanLang(b.lang);
  const airport = b.airport === "GMP" ? "Gimpo International Airport (GMP)" : "Incheon International Airport (ICN)";
  const phone = PHONE[b.phone] || PHONE.none;
  const pay = (Array.isArray(b.pay) ? b.pay : []).map((p) => PAY[p]).filter(Boolean);

  const content = `Traveller:
- Arrives at: ${airport}
- Phone/data: ${phone}
- Can pay with: ${pay.length ? pay.join(", ") : "not sure"}

Write the checklist in ${lang}.`;

  try {
    const out = await callJSON({
      system: SYSTEM.replaceAll("{{LANG}}", lang),
      messages: [{ role: "user", content }],
      schema: SCHEMA,
      maxTokens: 6000,
    });
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err);
  }
}
