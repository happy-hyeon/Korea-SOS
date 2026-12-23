// Checklist for a fun trip: 3 questions -> AI checklist in the tourist's language.
// If the AI can't be reached, a basic checklist is built from the answers,
// using the translated text in i18n/*.json ("ck.*"), so it is always in the chosen language.

// Korean cards that fit a checklist item (Korean text + "card.*" key for its meaning)
const CK_CARDS = {
  noNumber: { ko: "한국 전화번호가 없어서 예약을 못 하고 있어요. 대신 예약해 주실 수 있나요?", key: "card.book" },
  cash: { ko: "해외 카드로 돈을 찾을 수 있는 ATM이 근처에 있나요?", key: "card.atm" },
  tmoney: { ko: "교통카드를 현금으로 충전하고 싶어요.", key: "card.topup" },
  applepay: { ko: "애플페이로 결제할 수 있나요?", key: "card.applepay" },
  otherCard: { ko: "해외 카드로 결제할 수 있나요?", key: "card.foreigncard" },
  kiosk: { ko: "키오스크 말고 카운터에서 결제해도 될까요?", key: "card.counter" },
};

function basicChecklist({ airport, phone, pay }) {
  const ids = [];
  ids.push(phone === "sim_number" ? "sim" : phone === "none" ? "getSim" : "noNumber");
  if (phone === "none") ids.push("noNumber");
  ids.push(airport === "GMP" ? "gmp" : "icn");
  if (!pay.includes("cash")) ids.push("cash");
  ids.push("tmoney");
  if (!pay.includes("visa")) ids.push("otherCard");
  if (pay.includes("apple_pay")) ids.push("applepay");
  ids.push("kiosk", "maps", "help");

  const { t } = SOS;
  return {
    intro: t("ck.intro"),
    steps: ids.map((id) => {
      const c = CK_CARDS[id];
      return {
        title: t(`ck.${id}.t`),
        detail: t(`ck.${id}.d`),
        warning: "",
        korean: c ? c.ko : "",
        meaning: c ? t(c.key) : "",
      };
    }),
  };
}

SOS.ready.then(() => {
  const { t, el } = SOS;
  const $ = (id) => document.getElementById(id);

  function render(plan, isBasic) {
    $("intro").textContent = (isBasic ? "ℹ️ " + t("ck.basic") + " — " : "") + plan.intro;
    const tl = $("timeline");
    tl.innerHTML = "";
    plan.steps.forEach((s) => {
      const li = el("li");
      li.appendChild(el("h3", null, s.title));
      li.appendChild(el("p", null, s.detail));
      if (s.warning) li.appendChild(el("p", "warn", "⚠️ " + t("fd.caution") + ": " + s.warning));
      const row = el("div", "steprow");
      if (s.korean) row.appendChild(SOS.koreanCard(s.korean, s.meaning));
      const stuck = el("a", "mini", "🆘 " + t("fd.stuck"));
      stuck.href = "help.html";
      row.appendChild(stuck);
      li.appendChild(row);
      tl.appendChild(li);
    });
    $("form").hidden = true;
    $("result").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData($("form"));
    const body = { airport: f.get("airport"), phone: f.get("phone"), pay: f.getAll("pay") };
    $("make").disabled = true;
    $("make").textContent = t("fd.making");
    try {
      const plan = await SOS.api("/api/plan", body, 60000);
      if (!plan.steps || !plan.steps.length) throw new Error("empty");
      render(plan, false);
    } catch {
      render(basicChecklist(body), true);
    }
    $("make").disabled = false;
    $("make").textContent = t("fd.make");
  };

  $("again").onclick = () => {
    $("result").hidden = true;
    $("form").hidden = false;
  };
});
