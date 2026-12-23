// "I'm stuck" page: quick Korean cards + AI helper chat
// Card meanings in each language live in i18n/*.json as "card.<id>".
const CARDS = [
  { id: "applepay", cat: "pay", ko: "애플페이로 결제할 수 있나요?" },
  { id: "foreigncard", cat: "pay", ko: "해외 카드로 결제할 수 있나요?" },
  { id: "counter", cat: "pay", ko: "키오스크 말고 카운터에서 결제해도 될까요?" },
  { id: "cardfail", cat: "pay", ko: "카드가 안 돼요. 다른 결제 방법이 있나요?" },
  { id: "atm", cat: "pay", ko: "해외 카드로 돈을 찾을 수 있는 ATM이 근처에 있나요?" },
  { id: "buytmoney", cat: "move", ko: "교통카드를 사고 싶어요." },
  { id: "topup", cat: "move", ko: "교통카드를 현금으로 충전하고 싶어요." },
  { id: "howto", cat: "move", ko: "{x}에 가려면 어떻게 가야 하나요?", blank: "blank.place" },
  { id: "address", cat: "move", ko: "이 주소로 가 주세요: {x}", blank: "blank.address" },
  { id: "busgo", cat: "move", ko: "이 버스(지하철)가 {x}에 가나요?", blank: "blank.place" },
  { id: "book", cat: "phone", ko: "한국 전화번호가 없어서 예약을 못 하고 있어요. 대신 예약해 주실 수 있나요?" },
  { id: "waitlist", cat: "phone", ko: "전화번호 없이 대기 등록할 수 있나요?" },
  { id: "oneperson", cat: "food", ko: "1인분도 주문할 수 있나요?" },
  { id: "notspicy", cat: "food", ko: "맵지 않게 해 주실 수 있나요?" },
  { id: "allergy", cat: "food", ko: "알레르기가 있어요. 이 음식에 {x}이(가) 들어 있나요?", blank: "blank.ingredient" },
  { id: "english", cat: "help", ko: "영어 할 수 있는 분이 계신가요?" },
  { id: "call1330", cat: "help", ko: "도와주세요. 1330(관광통역안내)에 전화해 주실 수 있나요?" },
];
const CATS = ["pay", "move", "phone", "food", "help"];
const CAT_ICONS = { pay: "credit-card", move: "train", phone: "phone-off", food: "tools-kitchen-2", help: "lifebuoy" };

// Backup answers for the 4 quick questions, shown only when the API can't be reached.
const DEMO = [
  { reply: "Some kiosks and small shops don't accept foreign cards.", steps: ["Try a Visa or Mastercard if you have one.", "Ask to pay at the counter instead of the kiosk.", "Keep some Korean won cash as a backup."], ask_staff: "키오스크 말고 카운터에서 결제해도 될까요?" },
  { reply: "Transit cards are usually topped up with cash only.", steps: ["Go to a convenience store counter (GS25, CU, 7-Eleven) or a subway recharge machine.", "Hand over the card and cash.", "Foreign credit cards generally can't be used to recharge."], ask_staff: "교통카드를 현금으로 충전하고 싶어요." },
  { reply: "'본인인증' means Korean phone verification — most tourists can't pass it.", steps: ["Look for an English/global version or email sign-up.", "Use an international booking platform instead.", "Ask your hotel front desk to book for you, or call 1330."], ask_staff: "한국 전화번호가 없어서 예약을 못 하고 있어요. 대신 예약해 주실 수 있나요?" },
  { reply: "Show the driver your destination in Korean.", steps: ["Open Naver Map or KakaoMap and show the Korean address.", "If still stuck, call 1330 and hand the phone to the driver."], ask_staff: "이 주소로 가 주세요." },
];

SOS.ready.then(() => {
  const { t, el } = SOS;
  const $ = (id) => document.getElementById(id);

  // ---------- quick Korean cards ----------
  let activeCat = "pay";
  function renderCats() {
    const box = $("cats");
    box.innerHTML = "";
    CATS.forEach((c) => {
      const b = SOS.ico(el("button", c === activeCat ? "active" : "", t("cat." + c)), CAT_ICONS[c]);
      b.type = "button";
      b.onclick = () => { activeCat = c; renderCats(); renderCards(); };
      box.appendChild(b);
    });
  }

  function renderCards() {
    const box = $("cards");
    box.innerHTML = "";
    CARDS.filter((c) => c.cat === activeCat).forEach((c) => {
      if (!c.blank) {
        box.appendChild(SOS.koreanCard(c.ko, t("card." + c.id)));
        return;
      }
      // Card with a blank: ask for the place / ingredient first.
      const card = SOS.koreanCard(c.ko.replace("{x}", "○○"), t("card." + c.id, { x: "…" }), () => {
        row.hidden = !row.hidden;
        if (!row.hidden) input.focus();
      });
      const row = el("form", "blank");
      row.hidden = true;
      const input = el("input");
      input.placeholder = t(c.blank);
      input.maxLength = 80;
      const make = el("button", null, t("blank.make"));
      make.type = "submit";
      row.append(input, make);
      row.onsubmit = async (e) => {
        e.preventDefault();
        const x = input.value.trim();
        if (!x) return;
        make.disabled = true;
        const meaning = t("card." + c.id, { x });
        let korean = c.ko.replace("{x}", x);
        try {
          // Let AI write the place/ingredient naturally in Korean.
          const out = await SOS.api("/api/interpret", { direction: "to_korean", text: meaning }, 20000);
          if (out.korean) korean = out.korean;
        } catch {}
        make.disabled = false;
        SOS.showKorean({ korean, meaning });
      };
      const wrap = el("div");
      wrap.append(card, row);
      box.appendChild(wrap);
    });
  }

  renderCats();
  renderCards();

  // ---------- AI helper chat ----------
  const history = [];
  let busy = false;
  $("log").appendChild(el("div", "msg bot", t("help.hello")));
  const chipTexts = [1, 2, 3, 4].map((i) => t("help.chip" + i));
  chipTexts.forEach((text) => {
    const b = el("button", "chip", text);
    b.type = "button";
    b.onclick = () => send(text);
    $("chips").appendChild(b);
  });

  function renderAnswer(out, question, isDemo) {
    const m = el("div", "msg bot");
    if (isDemo) m.appendChild(el("span", "tag", t("common.demo")));
    m.appendChild(el("div", null, out.reply));
    if (out.steps && out.steps.length) {
      m.appendChild(el("p", "label", t("help.steps")));
      const ol = el("ol");
      out.steps.forEach((s) => ol.appendChild(el("li", null, s)));
      m.appendChild(ol);
    }
    if (out.ask_staff) m.appendChild(SOS.koreanCard(out.ask_staff, ""));
    const link = SOS.ico(el("a", "askperson", t("help.askPerson") + " →"), "message-language");
    link.href = "interpret.html";
    link.onclick = () => { try { sessionStorage.setItem("sos.prefill", question); } catch {} };
    m.appendChild(link);
    $("log").appendChild(m);
  }

  async function send(text) {
    text = (text || "").trim();
    if (!text || busy) return;
    busy = true;
    $("send").disabled = true;
    $("input").value = "";
    $("log").appendChild(el("div", "msg user", text));
    history.push({ role: "user", content: text });
    const wait = el("div", "msg bot dots", t("common.thinking").replace("…", ""));
    $("log").appendChild(wait);
    wait.scrollIntoView({ behavior: "smooth", block: "end" });

    let out = null, isDemo = false;
    try {
      out = await SOS.api("/api/chat", { messages: history });
    } catch {
      const i = chipTexts.indexOf(text);
      if (i >= 0) { out = DEMO[i]; isDemo = true; }
    }
    wait.remove();
    if (out) {
      renderAnswer(out, text, isDemo);
      history.push({ role: "assistant", content: [out.reply, ...(out.steps || [])].join("\n") });
    } else {
      history.pop();
      $("log").appendChild(el("div", "msg bot err", t("common.error")));
    }
    busy = false;
    $("send").disabled = false;
    $("form").scrollIntoView({ behavior: "smooth", block: "end" });
  }

  $("form").onsubmit = (e) => { e.preventDefault(); send($("input").value); };
  SOS.attachMic($("mic"), $("input"), SOS.lang.stt);
});
