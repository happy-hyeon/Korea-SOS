// Checklist for a convenient trip: 3 questions -> checklist picked by simple rules,
// using the translated text in i18n/*.json ("ck.*"), so it is always in the chosen language.
// To change the items or their order, edit basicChecklist() below and the "ck.*" texts.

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

  function render(plan) {
    $("intro").textContent = plan.intro;
    const tl = $("timeline");
    tl.innerHTML = "";
    plan.steps.forEach((s) => {
      const li = el("li");
      li.appendChild(el("h3", null, s.title));
      li.appendChild(el("p", null, s.detail));
      if (s.warning) li.appendChild(SOS.ico(el("p", "warn", " " + t("fd.caution") + ": " + s.warning), "alert-triangle"));
      const row = el("div", "steprow");
      if (s.korean) row.appendChild(SOS.koreanCard(s.korean, s.meaning));
      const stuck = SOS.ico(el("a", "mini", t("fd.stuck")), "lifebuoy");
      stuck.href = "help.html";
      row.appendChild(stuck);
      li.appendChild(row);
      tl.appendChild(li);
    });
    $("form").hidden = true;
    $("result").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Rule-based: the checklist is built instantly from the answers (no AI call needed).
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData($("form"));
    render(basicChecklist({ airport: f.get("airport"), phone: f.get("phone"), pay: f.getAll("pay") }));
  };

  $("again").onclick = () => {
    $("result").hidden = true;
    $("form").hidden = false;
  };
});
