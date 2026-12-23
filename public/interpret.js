// AI summary interpreter:
// tourist speaks/types -> AI Korean summary -> staff sees it full screen ->
// staff speaks/types Korean -> AI translates into the tourist's language -> repeat.
SOS.ready.then(() => {
  const { t, el } = SOS;
  const $ = (id) => document.getElementById(id);
  const context = []; // [{ from: "tourist"|"staff", ko, text }]
  let current = null; // { korean, meaning, original }

  SOS.ico(Object.assign($("mic"), { textContent: t("common.speak") }), "microphone");
  SOS.ico(Object.assign($("show"), { textContent: t("int.show") }), "device-mobile");
  SOS.attachMic($("mic"), $("input"), SOS.lang.stt);

  try {
    const pre = sessionStorage.getItem("sos.prefill");
    if (pre) { $("input").value = pre; sessionStorage.removeItem("sos.prefill"); }
  } catch {}

  function addTurn(kind, lines) {
    const box = el("div", "turn " + kind);
    box.appendChild(el("div", "who", kind === "you" ? t("int.you") : t("int.staff")));
    lines.forEach((n) => box.appendChild(n));
    $("log").appendChild(box);
    return box;
  }

  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const text = $("input").value.trim();
    if (!text) return;
    $("make").disabled = true;
    $("err").hidden = true;
    $("summary").hidden = true;
    $("make").textContent = t("common.thinking");
    try {
      const out = await SOS.api("/api/interpret", { direction: "to_korean", text, context });
      current = { korean: out.korean, meaning: out.meaning, original: text };
      $("sum-meaning").textContent = out.meaning;
      $("sum-ko").textContent = out.korean;
      $("summary").hidden = false;
      $("summary").scrollIntoView({ behavior: "smooth", block: "center" });
    } catch {
      $("err").textContent = t("common.error");
      $("err").hidden = false;
    }
    $("make").disabled = false;
    $("make").textContent = t("int.make");
  };

  $("retry").onclick = () => {
    $("summary").hidden = true;
    $("input").focus();
  };

  $("show").onclick = () => {
    if (!current) return;
    const { korean, meaning, original } = current;
    // Move the question into the conversation log.
    const ko = el("p", "ko", korean);
    ko.lang = "ko";
    addTurn("you", [el("p", null, meaning), ko]);
    const before = context.slice();
    context.push({ from: "tourist", ko: korean, text: original });
    $("summary").hidden = true;
    $("input").value = "";
    $("make").textContent = t("int.make");
    $("input").placeholder = t("int.next") + "…";

    SOS.showKorean({
      korean,
      meaning,
      context: before,
      onReply: ({ ko: said, out }) => {
        const box = addTurn("staff", []);
        const s = el("p", "ko", "“" + said + "”");
        s.lang = "ko";
        box.appendChild(s);
        SOS.renderStaffAnswer(box, out, (askKo) => SOS.showKorean({ korean: askKo, meaning: "", context }));
        context.push({ from: "staff", ko: said, text: out.translation });
      },
    });
  };
});
