// Shared code for every page: languages, translations, top bar, API calls,
// voice input, and the full-screen Korean card shown to staff.
(() => {
  const LANGS = [
    { code: "zh-CN", name: "简体中文", ai: "Simplified Chinese", stt: "zh-CN" },
    { code: "ja", name: "日本語", ai: "Japanese", stt: "ja-JP" },
    { code: "en", name: "English", ai: "English", stt: "en-US" },
    { code: "zh-TW", name: "繁體中文", ai: "Traditional Chinese (Taiwan)", stt: "zh-TW" },
    { code: "vi", name: "Tiếng Việt", ai: "Vietnamese", stt: "vi-VN" },
    { code: "th", name: "ไทย", ai: "Thai", stt: "th-TH" },
    { code: "id", name: "Bahasa Indonesia", ai: "Indonesian", stt: "id-ID" },
    { code: "ms", name: "Bahasa Melayu", ai: "Malay", stt: "ms-MY" },
    { code: "ru", name: "Русский", ai: "Russian", stt: "ru-RU" },
    { code: "es", name: "Español", ai: "Spanish", stt: "es-ES" },
    { code: "ko", name: "한국어", ai: "Korean", stt: "ko-KR" },
  ];

  // Quick replies staff can tap (Korean label + key for the tourist's language)
  const STAFF_REPLIES = [
    { ko: "네", key: "staff.yes" },
    { ko: "아니요", key: "staff.no" },
    { ko: "현금만 돼요", key: "staff.cashonly" },
    { ko: "카드 돼요", key: "staff.cardok" },
    { ko: "잠시만 기다려 주세요", key: "staff.wait" },
    { ko: "저쪽으로 가세요", key: "staff.thatway" },
    { ko: "편의점에 가 보세요", key: "staff.store" },
  ];

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };

  const stored = store.get("sos.lang");
  const isHome = document.body.dataset.page === "home";
  // No language chosen yet: start in English; the user can switch any time.
  const lang = LANGS.find((l) => l.code === stored) || LANGS.find((l) => l.code === "en");

  let dict = {}, fallback = {};

  function t(key, vars) {
    let s = dict[key] ?? fallback[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
    return s;
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // Put a line icon (Tabler icon font) in front of a node's text.
  function ico(node, name) {
    const i = document.createElement("i");
    i.className = "ti ti-" + name;
    i.setAttribute("aria-hidden", "true");
    node.prepend(i);
    return node;
  }

  function applyI18n(root = document) {
    root.querySelectorAll("[data-i18n]").forEach((n) => (n.textContent = t(n.dataset.i18n)));
    root.querySelectorAll("[data-i18n-ph]").forEach((n) => (n.placeholder = t(n.dataset.i18nPh)));
  }

  function setLang(code) {
    store.set("sos.lang", code);
    location.reload();
  }

  function renderTopbar() {
    const bar = document.getElementById("topbar");
    if (!bar) return;
    bar.innerHTML = "";
    if (!isHome) {
      const home = ico(el("a", "back", t("nav.home")), "arrow-left");
      home.href = "index.html";
      bar.appendChild(home);
    } else {
      const brand = el("a", "brand-mini", "Korea SOS");
      brand.href = "index.html";
      bar.appendChild(brand);
    }
    const right = el("div", "topright");
    const about = el("a", "toplink", t("nav.about"));
    about.href = "about.html";
    if (document.body.dataset.page === "about") about.setAttribute("aria-current", "page");
    right.appendChild(about);
    const wrap = el("label", "langsel");
    ico(wrap, "world");
    const sel = el("select");
    sel.setAttribute("aria-label", t("nav.lang"));
    LANGS.forEach((l) => {
      const o = el("option", null, l.name);
      o.value = l.code;
      sel.appendChild(o);
    });
    sel.value = lang.code;
    sel.onchange = () => setLang(sel.value);
    wrap.appendChild(sel);
    right.appendChild(wrap);
    bar.appendChild(right);
  }

  async function loadJSON(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url);
    return r.json();
  }

  async function api(path, body, timeoutMs = 115000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: lang.ai, ...body }),
        signal: ctrl.signal,
      });
      if (!r.ok) throw new Error("http " + r.status);
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------- voice ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let activeRec = null;

  // Attach push-to-talk to a button. Recognised text goes into `input`.
  function attachMic(button, input, sttLang, onDone) {
    if (!SR) { button.hidden = true; return; }
    const idle = button.innerHTML; // our own markup (icon + label), restored after listening
    button.onclick = () => {
      if (activeRec) { activeRec.stop(); return; }
      const rec = new SR();
      rec.lang = sttLang;
      rec.interimResults = true;
      rec.continuous = false;
      const before = input.value ? input.value.trim() + " " : "";
      rec.onresult = (e) => {
        let s = "";
        for (const r of e.results) s += r[0].transcript;
        input.value = before + s;
      };
      rec.onerror = (e) => { if (e.error === "not-allowed") alert(t("common.noMic")); };
      rec.onend = () => {
        activeRec = null;
        button.classList.remove("rec");
        button.innerHTML = idle;
        if (onDone && input.value.trim()) onDone();
      };
      activeRec = rec;
      button.classList.add("rec");
      button.textContent = sttLang === "ko-KR" ? "듣는 중… 누르면 멈춰요" : t("common.listening");
      rec.start();
    };
  }

  function speakKorean(text) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR";
    u.rate = 0.95;
    speechSynthesis.speak(u);
  }

  // ---------- full-screen Korean card ----------
  // showKorean({ korean, meaning, context, onReply })
  //  context: earlier conversation for the interpreter API
  //  onReply({ ko, out }): called after a staff reply was translated by AI
  let overlay;
  function buildOverlay() {
    overlay = el("div", "show");
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.innerHTML = `
      <div class="show-top">
        <button type="button" class="pill play"></button>
        <button type="button" class="pill close"></button>
      </div>
      <p class="show-hello" lang="ko">안녕하세요! 외국인 관광객이에요. 도와주시겠어요?</p>
      <p class="show-ko" lang="ko"></p>
      <p class="show-meaning"></p>
      <div class="show-result" hidden></div>
      <div class="staff">
        <p class="staff-ko" lang="ko">직원분, 답을 말하거나 입력해 주세요</p>
        <form class="staff-form">
          <button type="button" class="mic" lang="ko"><i class="ti ti-microphone" aria-hidden="true"></i> 말하기</button>
          <input lang="ko" placeholder="여기에 입력해 주세요" maxlength="400" />
          <button type="submit" class="go" lang="ko">보내기</button>
        </form>
        <div class="staff-btns"></div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector(".close").onclick = hideKorean;
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !overlay.hidden) hideKorean(); });
  }

  function hideKorean() {
    overlay.hidden = true;
    document.body.style.overflow = "";
    if (activeRec) activeRec.stop();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  function showKorean({ korean, meaning, context = [], onReply }) {
    if (!overlay) buildOverlay();
    const q = (s) => overlay.querySelector(s);
    ico(Object.assign(q(".close"), { textContent: t("show.close") }), "x");
    const play = q(".play");
    ico(Object.assign(play, { textContent: t("show.play") }), "volume");
    play.hidden = !("speechSynthesis" in window);
    play.onclick = () => speakKorean(q(".show-ko").textContent);

    q(".show-ko").textContent = korean;
    q(".show-meaning").textContent = meaning && meaning !== korean ? meaning : "";
    const result = q(".show-result");
    result.hidden = true;
    result.innerHTML = "";

    const input = q(".staff-form input");
    input.value = "";
    const convo = [...context, { from: "tourist", ko: korean, text: meaning || korean }];

    async function translateStaff(text) {
      text = text.trim();
      if (!text) return;
      input.value = "";
      result.hidden = false;
      result.innerHTML = "";
      result.appendChild(el("p", "label", t("show.staffSaid")));
      result.appendChild(el("p", "said", "“" + text + "”")).lang = "ko";
      const wait = el("p", "dots", t("show.translating"));
      result.appendChild(wait);
      result.scrollIntoView({ behavior: "smooth", block: "nearest" });
      try {
        const out = await window.SOS.api("/api/interpret", { direction: "to_user", text, context: convo });
        wait.remove();
        renderStaffAnswer(result, out, (ko) => { q(".show-ko").textContent = ko; q(".show-meaning").textContent = ""; });
        convo.push({ from: "staff", ko: text, text: out.translation });
        if (onReply) onReply({ ko: text, out });
      } catch {
        wait.remove();
        result.appendChild(el("p", "err", t("common.error")));
      }
    }

    q(".staff-form").onsubmit = (e) => { e.preventDefault(); translateStaff(input.value); };
    attachMic(q(".mic"), input, "ko-KR", () => translateStaff(input.value));

    const btns = q(".staff-btns");
    btns.innerHTML = "";
    STAFF_REPLIES.forEach((r) => {
      const b = el("button", null, r.ko);
      b.type = "button";
      b.lang = "ko";
      b.onclick = () => {
        btns.querySelectorAll("button").forEach((x) => x.classList.remove("picked"));
        b.classList.add("picked");
        result.hidden = false;
        result.innerHTML = "";
        result.appendChild(el("p", "label", t("show.staffSaid")));
        result.appendChild(el("p", "big", t(r.key)));
        if (onReply) onReply({ ko: r.ko, out: { translation: t(r.key), steps: [], names: [], unclear: false, ask_again: "" } });
      };
      btns.appendChild(b);
    });

    overlay.hidden = false;
    overlay.scrollTop = 0;
    document.body.style.overflow = "hidden";
  }

  // Render an /api/interpret to_user answer into `box`.
  // onAskAgain(korean) lets the caller show the "please repeat" sentence.
  function renderStaffAnswer(box, out, onAskAgain) {
    box.appendChild(el("p", "big", out.translation));
    if (out.steps && out.steps.length) {
      box.appendChild(el("p", "label", t("show.todo")));
      const ol = el("ol");
      out.steps.forEach((s) => ol.appendChild(el("li", null, s)));
      box.appendChild(ol);
    }
    if (out.names && out.names.length) {
      box.appendChild(el("p", "label", t("show.names")));
      const ul = el("ul", "names");
      out.names.forEach((n) => {
        const li = el("li");
        li.appendChild(el("b", null, n.korean)).lang = "ko";
        li.appendChild(el("span", null, " · " + n.label));
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }
    if (out.unclear && out.ask_again) {
      box.appendChild(el("p", "label", t("show.unclear")));
      const b = el("button", "kcard small");
      b.type = "button";
      b.appendChild(el("span", "ko", out.ask_again)).lang = "ko";
      b.onclick = () => onAskAgain && onAskAgain(out.ask_again);
      box.appendChild(b);
    }
  }

  // A tappable Korean card (used in lists and chat answers)
  function koreanCard(korean, meaning, onClick) {
    const b = el("button", "kcard");
    b.type = "button";
    b.appendChild(el("span", "ko", korean)).lang = "ko";
    if (meaning && meaning !== korean) b.appendChild(el("span", "mean", meaning));
    b.appendChild(ico(el("span", "go", t("common.showStaff")), "device-mobile"));
    b.onclick = onClick || (() => showKorean({ korean, meaning }));
    return b;
  }

  const ready = (async () => {
    try { fallback = await loadJSON("i18n/en.json"); } catch {}
    try { dict = lang.code === "en" ? fallback : await loadJSON(`i18n/${lang.code}.json`); } catch { dict = fallback; }
    document.documentElement.lang = lang.code;
    applyI18n();
    renderTopbar();
    document.body.classList.add("ready");
  })();

  window.SOS = {
    LANGS, lang, hasLang: !!stored, t, el, ico, applyI18n, setLang, api, ready,
    attachMic, canListen: !!SR, speakKorean,
    showKorean, renderStaffAnswer, koreanCard,
  };
})();
