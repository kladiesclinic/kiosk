/* 来院用の問診票：チャットの形（2026-12-28 から標準。intake.html は ?chat=0 のときだけ読み込まない）

   作り：チャットは「見た目の層」。
   ・答えは、今のフォーム（#intake-form）の欄にそのまま入れる。質問の言葉・選択肢・必須・省く決まりは、フォームから読む。
   ・送信・端末への途中保存・受付の作成（create_self_checkin）・進み具合の記録・ガイドの表示は、intake.html の今の処理を呼ぶ。
   ・チャットだけの答え（どこまで進んだか、「妊娠したかもしれない」の流れ など）は、別のキーで端末に控える。

   今の本番と中身が変わる所は、下の SW で1つずつ入れる・切るを決める。
   localhost では、アドレスに kc_<名前>=1 / 0 を付けると切り替えて試せる（本番のアドレスでは効かない）。 */
(function () {
  "use strict";
  if (window.__kcChatLoaded) return;
  window.__kcChatLoaded = true;
  var P = new URLSearchParams(window.location.search);
  if (P.get("chat") === "0" || P.get("guide") === "1") return;
  var form = document.getElementById("intake-form");
  if (!form) return;

  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  function sw(name, def) {
    if (!LOCAL) return def;
    var v = P.get("kc_" + name);
    return v === "1" ? true : v === "0" ? false : def;
  }
  var SW = {
    // ── 入れる（2026-12-27 ユーザーが決めた）──
    NATIONALITY_EN_ONLY: sw("nat", true),     // 国籍は、英語で開いた人にだけ聞く
    EN_VISITOR_STAY: sw("stay", true),        // 英語で「旅行・短期滞在」の人は、ホテル名と地域の1欄だけ
    MAYBE_PREGNANT: sw("preg", true),         // 受診理由に「妊娠したかもしれない」と、その先の流れ
    SPLIT_ADDRESS_BODY: sw("split", true),    // 住所と体のこと（身長・体重・血圧）を別の1枚に
    REFILL_HIDE_SKIPPABLE: sw("refill", true),// 追加処方だけの人には、記入不要の章を出さない
    QUESTION_MARK: sw("qmark", true),         // 質問の文の終わりの「？」（表示だけ。保存する言葉は変えない）
    // ── 切っておく（医師の確認待ち）──
    LIGHT_SKIP: sw("light", false),           // 膀胱炎・内診だけの人の質問を、さらに省く
    EC_NUDGE: sw("nudge", false),             // 妊娠の可能性「はい」の人へ、アフターピルの一言
    // ── 入れる（2026-12-28。サーバーの側の入口＝097_kiosk_intake_prefill を本番に入れた）──
    BOOKING_PREFILL: sw("prefill", true) // 予約した人の名前などを最初から入れる（入口が答えないときは、今までどおり全部聞く）
  };

  var EN = window.PAGE_LANG === "en";
  var IMG = "https://www.klcs.jp/wp-content/uploads/2026/11/column-doctor-guide.png";
  var MY_BOOKINGS_URL = "https://booking.klcs.jp/my";
  var EC = "Morning-after pill / Plan B";
  var MP = "Possibly pregnant";
  var REFILL = "Refill of a medication prescribed here before";
  var AS_BOOKED = "As booked ／ ご予約のときの内容";
  var KC = (window.KC_CHAT = { active: true, dobFromBooking: false, sw: SW });

  function L(ja, en) { return EN ? en : ja; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fire(el, type) { el.dispatchEvent(new Event(type, { bubbles: true })); }
  function setVal(el, v) { if (el && el.value !== v) { el.value = v; fire(el, "input"); } }
  function qm(s) { return SW.QUESTION_MARK && !EN && /か$/.test(s) ? s + "？" : s; }
  // 「英語<span class=ja>日本語</span>」の組から、いま表示している言葉のほうを取り出す（言語の入れ替えは intake.html が済ませている）
  function ptext(el) {
    if (!el) return "";
    var s = "";
    [].forEach.call(el.childNodes, function (n) {
      if (n.nodeType === 3) s += n.textContent;
      else if (n.nodeType === 1 && !/^(INPUT|SELECT|TEXTAREA|SVG)$/i.test(n.tagName) &&
               !n.classList.contains("ja") && !n.classList.contains("skip-tag")) s += n.textContent;
    });
    return s.replace(/\s+/g, " ").trim();
  }

  /* ---------- チャットだけの答え（端末に控える） ---------- */
  var STORE = "klcs_visit_intake_chat";
  var CTX = (window.BOOKING_ID || "") + "|" + (window.SELF_CHECKIN ? "self" : P.get("checkin") || "");
  var DRAFT = "klcs_visit_intake_draft";
  // touched：この入口で、前に何か入力したか（「前回の続きから」の帯を出すかどうかに使う）
  var a = {}, touched = false, storeOk = false, hadDraft = false;
  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || "null");
    if (saved && saved.ctx === CTX && Date.now() - (saved.ts || 0) < 3 * 24 * 3600 * 1000 && saved.a) { a = saved.a; touched = !!saved.touched; storeOk = true; }
    hadDraft = !!localStorage.getItem(DRAFT);
  } catch (e) { /* no-op */ }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ ctx: CTX, ts: Date.now(), a: a, touched: touched })); } catch (e) { /* no-op */ } }
  // フォームの途中保存（intake.html）は、誰の答えかを区別しない。チャットの控えがこの入口（この予約・この受付）のものでないときは、
  // 前の人の答えなので使わない。フォームにはもう入れてあるので、控えを消して開き直す（続けて2回はしない）
  if (hadDraft && !storeOk) {
    var lastReset = 0;
    try { lastReset = +sessionStorage.getItem("kc_draft_reset") || 0; sessionStorage.setItem("kc_draft_reset", String(Date.now())); } catch (e) { /* no-op */ }
    try { localStorage.removeItem(DRAFT); localStorage.removeItem(STORE); } catch (e) { /* no-op */ }
    if (Date.now() - lastReset > 10000) { window.location.reload(); return; }
  }
  // この入口の控えを、開いた時点で作っておく（最初の1枚を書いている途中で読み込み直しても、自分の答えだと分かるように）
  save();
  function touch() { if (!touched) { touched = true; save(); } }
  function clearStore() { try { localStorage.removeItem(STORE); } catch (e) { /* no-op */ } }

  /* ---------- 受診理由に「妊娠したかもしれない」を足す ---------- */
  var reasonBox = function (v) { return form.querySelector('input[name="reason"][value="' + v + '"]'); };
  if (SW.MAYBE_PREGNANT && reasonBox(EC) && !reasonBox(MP)) {
    var mpLabel = document.createElement("label");
    mpLabel.className = "choice";
    mpLabel.innerHTML = '<input type="checkbox" name="reason" value="' + MP + '" /> ' +
      (EN ? 'Possibly pregnant<span class="ja">妊娠したかもしれない</span>' : '妊娠したかもしれない<span class="ja">Possibly pregnant</span>');
    var ecCell = reasonBox(EC).closest(".reason-cell") || reasonBox(EC).closest("label");
    ecCell.parentNode.insertBefore(mpLabel, ecCell.nextSibling);
    if (window.JA_ANSWERS) window.JA_ANSWERS[MP] = "妊娠したかもしれない";
  }
  function reasonBoxes() { return [].slice.call(form.querySelectorAll('input[name="reason"]')); }
  function allReasons() { return (a.reason || []).concat(a.reason_more || []); }
  function has(v) { return allReasons().indexOf(v) !== -1; }
  function wantsEc() { return has(EC) || a.ec_want === "yes" || a.ec_add === "yes"; }

  /* ---------- 予約のときの内容（get_booking_intake_prefill。伏せた値だけが来る） ---------- */
  var PRE = null;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function preMask(k) {
    if (!PRE) return "";
    if (k === "dob") return PRE.dob_month ? L("＊＊＊＊年" + PRE.dob_month + "月" + PRE.dob_day + "日", PRE.dob_day + " " + MONTHS[PRE.dob_month - 1] + " ****") : "";
    if (k === "phone") return PRE.phone_tail ? (PRE.phone_head || "") + L("-＊＊＊＊-", "-****-") + PRE.phone_tail : "";
    if (k === "email") return PRE.email_domain ? (PRE.email_head || "") + L("＊＊＊＊@", "****@") + PRE.email_domain : "";
    return "";
  }
  // 予約の内容をそのまま使う欄（画面には伏せた値しか来ないので、送信のときにサーバーの側で入れる）
  function kept(k) {
    if (!PRE || !a.pre_ok) return false;
    if (k === "dob") return !!PRE.dob_month && !$("if-dob").value && !$("if-dob-y").value && !$("if-dob-m").value && !$("if-dob-d").value;
    if (k === "phone") return !!PRE.phone_tail && !$("if-phone").value.trim();
    if (k === "email") return !!PRE.email_domain && !$("if-email").value.trim();
    return false;
  }
  function loadPre(cb) {
    if (!SW.BOOKING_PREFILL || !window.BOOKING_ID) return cb();
    var over = false;
    var timer = setTimeout(function () { if (!over) { over = true; cb(); } }, 3000);
    fetch(window.SUPABASE_URL + "/rest/v1/rpc/get_booking_intake_prefill", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: window.SUPABASE_ANON_KEY, Authorization: "Bearer " + window.SUPABASE_ANON_KEY },
      body: JSON.stringify({ p_booking_id: window.BOOKING_ID })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (over) return;
      over = true; clearTimeout(timer);
      if (d && d.ok && d.name) PRE = d;
      cb();
    }).catch(function () { if (!over) { over = true; clearTimeout(timer); cb(); } });
  }

  /* ---------- フォームの欄を「質問」として読む ---------- */
  function sectionLabel(el) {
    var n = el;
    while (n && n.parentNode !== form) n = n.parentNode;
    while (n && !(n.classList && n.classList.contains("section-label"))) n = n.previousElementSibling;
    return n || null;
  }
  function tItem(id, opt) {
    var el = $(id);
    if (!el || !form.contains(el)) return null;
    var lab = form.querySelector('label[for="' + id + '"]');
    var box = el.closest(".addr-cell") || el.closest(".field") || el.parentNode;
    var hint = box.querySelector(":scope > .hint");
    var it = { ref: "#" + id, kind: "text", el: el, label: lab ? ptext(lab) : el.getAttribute("aria-label") || "", hint: hint ? ptext(hint) : "" };
    var row = el.closest(".unit-row");
    if (row) {
      it.kind = "units";
      it.units = [].map.call(row.querySelectorAll(".unit-cell"), function (c) { return { el: c.querySelector("input"), unit: ptext(c.querySelector(".unit")) }; });
      if (!EN) it.units = it.units.slice(0, 1);
      it.hint = EN ? it.hint : "";
    }
    if (id === "if-postal") it.hint = L("7桁入れると、住所が自動で入ります。", "Enter the 7 digits and we will fill in the address.");
    for (var k in opt || {}) it[k] = opt[k];
    return it;
  }
  var SUBS = {
    cycle: { ids: ["if-cycle-detail"] },
    bleeding: { ids: ["if-bleeding-since"], when: ["Yes"] },
    ever_pregnant: { ids: ["if-preg-times", "if-birth-times"], when: ["Yes"] },
    smoke: { ids: ["if-smoke-count", "if-smoke-years"], when: ["Yes"] },
    in_treatment: { ids: ["if-treatment-detail"], when: ["Yes"] },
    hospitalized: { ids: ["if-hosp-detail"], when: ["Yes"] },
    meds: { ids: ["if-meds-detail"], when: ["Yes"] },
    oc_history: { ids: ["if-oc-detail"], when: ["Yes"] },
    allergy: { ids: ["if-allergy-detail"], when: ["Yes"] }
  };
  var OPT_SUBS = {
    found_us: { "Internet search": "if-found-search", "AI assistant": "if-found-ai", "Other social media": "if-found-sns", "Referred by another clinic": "if-found-clinic", "Other": "if-found-other" }
  };
  function gItem(name) {
    var ins = [].slice.call(form.querySelectorAll('input[name="' + name + '"]'));
    if (!ins.length) return null;
    var box = ins[0].closest(".field");
    var lab = box && box.querySelector(":scope > label");
    var hint = box && box.querySelector(":scope > .hint");
    var it = { ref: "@" + name, kind: ins[0].type === "radio" ? "radio" : "multi", name: name, inputs: ins,
               label: lab ? ptext(lab) : (name === "found_us" ? ptext(sectionLabel(ins[0])) : ""), hint: hint ? ptext(hint) : "",
               options: ins.map(function (i) { return { input: i, val: i.value, text: ptext(i.closest("label")) }; }) };
    var s = SUBS[name];
    it.subs = s ? s.ids.map(function (id) { var x = tItem(id); if (x) x.when = s.when || null; return x; }).filter(Boolean) : [];
    it.optSubs = {};
    for (var v in OPT_SUBS[name] || {}) { var y = tItem(OPT_SUBS[name][v]); if (y) it.optSubs[v] = y; }
    return it;
  }
  function dobItem() {
    var y = $("if-dob-y"), m = $("if-dob-m"), d = $("if-dob-d");
    if (!y || !m || !d) return null;
    var box = y.closest(".field");
    return { ref: "dob", kind: "dob", els: [y, m, d], label: ptext(box.querySelector(":scope > label")),
             units: [L("年", "Year"), L("月", "Month"), L("日", "Day")] };
  }
  function checkItem(id) {
    var el = $(id);
    if (!el || !form.contains(el)) return null;
    return { ref: "#" + id, kind: "check", el: el, label: ptext(el.closest("label")) };
  }
  function stayItem() {
    return { ref: "stay", kind: "vradio", id: "stay", label: "Do you live in Japan?",
             options: [{ val: "resident", text: "Yes, I live in Japan" }, { val: "visitor", text: "No, I'm visiting / staying short-term" }] };
  }

  var LIGHT_EXAM = ["#if-height", "#if-weight", "#if-bp", "@oc_history"];
  var LIGHT = {
    "Bladder infection (cystitis)": ["#if-height", "#if-weight", "#if-bp", "#if-lmp-days", "@cycle", "@oc_history"],
    "Pap smear (cervical cancer screening)": LIGHT_EXAM, "Discharge / itching": LIGHT_EXAM, "STD testing": LIGHT_EXAM
  };
  function lightSkips() {
    if (!SW.LIGHT_SKIP) return [];
    var rs = allReasons().filter(function (v) { return v !== MP; });
    if (!rs.length || wantsEc() || !rs.every(function (v) { return LIGHT[v]; })) return [];
    return LIGHT[rs[0]].filter(function (ref) { return rs.every(function (v) { return LIGHT[v].indexOf(ref) !== -1; }); });
  }
  function ctl(it) { return it.el || (it.inputs && it.inputs[0]) || (it.els && it.els[0]) || null; }
  function hiddenByForm(it) {
    var el = ctl(it);
    if (!el) return false;
    if (el.closest(".oc-hide")) return true; // ピル系の受診理由がない人（intake.html の決まりのまま）
    var lab = sectionLabel(el);
    if (lab && lab.classList.contains("oc-hide")) return true;
    // 追加処方だけの人：intake.html は「記入不要（任意）」にする。チャットでは出さない
    if (SW.REFILL_HIDE_SKIPPABLE && lab && lab.classList.contains("skippable") && allReasons().length === 1) return true;
    return false;
  }
  var GROUPS = {
    about1: { title: ["お名前・ご連絡先", "Your name & contact details"], intro: ["まず、お名前とご連絡先を教えてください。", "First, your name and contact details."] },
    about2: { title: ["ご住所", "Your address"], intro: ["次は、ご住所です。", "Next, your address."] },
    body: { title: ["お体のこと", "Your body"], intro: ["ここからは、お体のことをうかがいます。まず、身長と体重です。", "From here, a few questions about your health. First, your height and weight."], num: true },
    menstruation: { title: ["月経について", "Your period"], intro: ["次は、月経についてです。", "Next, your period."], num: true },
    pregnancy: { title: ["妊娠・性交渉について", "Pregnancy & sexual health"], intro: ["次は、妊娠・性交渉についてです。", "Next, pregnancy and sexual health."], num: true },
    lifestyle: { title: ["生活習慣・症状", "Lifestyle & symptoms"], intro: ["次は、安全にお薬をお出しするための確認です。", "Next, a few checks so we can prescribe safely."], num: true },
    history: { title: ["これまでの病気", "Your medical history"], intro: ["次は、これまでの病気についてです。", "Next, your medical history."], num: true },
    meds: { title: ["お薬・アレルギー", "Medicines & allergies"], intro: ["次は、お薬とアレルギーについてです。", "Next, your medicines and allergies."], num: true },
    found: { title: ["そのほか", "Anything else"], intro: ["最後に、少しだけ教えてください。", "Finally, just a few more questions."], num: true }
  };
  var ORDER = ["about1", "about2", "body", "menstruation", "pregnancy", "lifestyle", "history", "meds", "found"];
  function rawItems(gid) {
    var natHere = EN || !SW.NATIONALITY_EN_ONLY;
    var body = [tItem("if-height"), tItem("if-weight"), tItem("if-bp")];
    switch (gid) {
      case "about1":
        return [tItem("if-name"), tItem("if-kana"), dobItem(), tItem("if-email"), tItem("if-phone"),
                natHere && !EN ? tItem("if-nationality") : null, gItem("checkin_insurance"), checkItem("if-english")];
      case "about2":
        var visitor = EN && SW.EN_VISITOR_STAY && a.stay === "visitor";
        var addr = visitor
          ? [tItem("if-town", { label: "Where are you staying? (hotel name and area)", placeholder: "e.g. ABC Hotel, Shinjuku" })]
          : [tItem("if-postal", { label: L("郵便番号", "Postal code") }), tItem("if-pref"), tItem("if-city"), tItem("if-town"), tItem("if-building")];
        return [natHere && EN ? tItem("if-nationality") : null, EN && SW.EN_VISITOR_STAY ? stayItem() : null]
          .concat(EN && SW.EN_VISITOR_STAY && !a.stay ? [] : addr).concat(SW.SPLIT_ADDRESS_BODY ? [] : body);
      case "body": return SW.SPLIT_ADDRESS_BODY ? body : [];
      case "menstruation": return [tItem("if-lmp"), tItem("if-lmp-days"), gItem("cycle"), gItem("bleeding")];
      case "pregnancy": return [gItem("pregnant"), gItem("breastfeeding"), gItem("ever_pregnant"), gItem("intercourse")];
      case "lifestyle": return [gItem("smoke"), gItem("migraine"), gItem("aches")];
      case "history": return [gItem("in_treatment"), gItem("hospitalized"), gItem("cond"), gItem("miscarriage"), gItem("preeclampsia")];
      case "meds": return [gItem("meds"), gItem("oc_history"), gItem("allergy"), gItem("surgery"), gItem("family_clots"), gItem("family_breast_cancer")];
      case "found": return [gItem("found_us"), tItem("if-notes")];
    }
    return [];
  }
  var PRE_KEY = { "#if-name": "name", "#if-kana": "kana", dob: "dob", "#if-email": "email", "#if-phone": "phone" };
  function items(gid) {
    var skip = lightSkips();
    return rawItems(gid).filter(function (it) {
      if (!it) return false;
      if (hiddenByForm(it) || skip.indexOf(it.ref) !== -1) return false;
      // 予約した人：「合っている」なら、予約のときに聞いてある欄は出さない。「直す」なら、伏せた欄は直すときだけ書く
      var pk = gid === "about1" && PRE && PRE_KEY[it.ref];
      if (pk) {
        var have = pk === "name" ? true : pk === "kana" ? !!PRE.kana : !!preMask(pk);
        if (a.pre_ok === "yes" && have) return false;
        if (a.pre_ok === "no" && have && pk !== "name" && pk !== "kana") { it.keep = true; it.placeholder = preMask(pk); }
      }
      return true;
    });
  }

  /* ---------- 1枚の中の決まり（必須かどうかは、フォームの欄から読む） ---------- */
  function radioVal(it) { var c = it.inputs.filter(function (i) { return i.checked; })[0]; return c ? c.value : ""; }
  function subOn(it, s) { return !s.when || s.when.indexOf(radioVal(it)) !== -1; }
  function itemOk(it) {
    if (it.kind === "text" || it.kind === "units") {
      // 電話番号：数字が足りないときは通さない（日本語は10けた以上。英語は海外の番号もあるので7けた以上）。前は何を書いても通った
      if (it.el.id === "if-phone" && it.el.value.trim() && it.el.value.replace(/[^0-9０-９]/g, "").length < (EN ? 7 : 10)) return false;
      if (it.keep) return !it.el.value.trim() || it.el.checkValidity();
      if (it.el.required && !it.el.value.trim()) return false;
      return !it.el.value || it.el.checkValidity();
    }
    if (it.kind === "dob") {
      var any = it.els.some(function (e) { return e.value; });
      if (it.keep && !any) return true;
      return !!$("if-dob").value;
    }
    if (it.kind === "vradio") return !!a[it.id];
    if (it.kind === "check") return true;
    if (it.kind === "radio") {
      if (it.inputs.some(function (i) { return i.required; }) && !radioVal(it)) return false;
      return it.subs.every(function (s) { return !subOn(it, s) || !s.el.required || !!s.el.value.trim(); });
    }
    if (it.kind === "multi") {
      if (it.name === "found_us") return it.inputs.some(function (i) { return i.checked; });
      return true;
    }
    return true;
  }
  function cardOk(its) { return its.every(itemOk); }
  function secDone(gid, its) {
    var s = a["sec_" + gid];
    return !!s && its.every(function (it) { return s.indexOf(it.ref) !== -1; }) && cardOk(its);
  }
  function itemRows(it) {
    var dash = it.keep ? L("ご予約のときのまま", "As booked") : "—";
    if (it.kind === "text") return [[it.label, it.el.value.trim() || dash]];
    if (it.kind === "units") return [[it.label, it.el.value.trim() ? it.el.value.trim() + " " + it.units[0].unit : "—"]];
    if (it.kind === "dob") { var v = $("if-dob").value; return [[it.label, v ? v.replace(/-/g, "/") : dash]]; }
    if (it.kind === "vradio") { var o = it.options.filter(function (x) { return x.val === a[it.id]; })[0]; return [[it.label, o ? o.text : "—"]]; }
    if (it.kind === "check") return [[it.label, it.el.checked ? L("はい", "Yes") : L("いいえ", "No")]];
    if (it.kind === "radio") {
      var c = it.options.filter(function (x) { return x.input.checked; })[0];
      var rows = [[it.label, c ? c.text : "—"]];
      it.subs.forEach(function (s) { if (subOn(it, s) && s.el.value.trim()) rows.push([s.label, s.el.value.trim()]); });
      return rows;
    }
    var on = it.options.filter(function (x) { return x.input.checked; });
    return [[it.label, on.length ? on.map(function (x) {
      var s = it.optSubs[x.val];
      return x.text + (s && s.el.value.trim() ? "（" + s.el.value.trim() + "）" : "");
    }).join(L("、", ", ")) : "—"]];
  }
  function itemControls(it) {
    if (it.keep) return [];
    if (it.kind === "text" || it.kind === "check") return [it.el];
    if (it.kind === "units") return it.units.map(function (u) { return u.el; });
    if (it.kind === "dob") return it.els;
    if (it.kind === "radio" || it.kind === "multi") {
      var out = it.inputs.slice();
      it.subs.forEach(function (s) { out.push(s.el); });
      for (var k in it.optSubs) out.push(it.optSubs[k].el);
      return out;
    }
    return [];
  }

  /* ---------- チャットの答えを、フォームの欄に入れる ---------- */
  var removedReq = [];
  function existingOptional(el) {
    if (el.closest(".oc-hide")) return true;
    var lab = sectionLabel(el);
    return !!lab && (lab.classList.contains("skippable") || lab.classList.contains("oc-hide"));
  }
  // チャットで聞かない欄は、必須にしない（国籍・旅行の人の住所・予約の内容を使う欄 など）。聞くことになったら元に戻す
  function syncRequired(asked) {
    removedReq = removedReq.filter(function (el) {
      if (asked.indexOf(el) === -1) return true;
      if (!existingOptional(el)) el.setAttribute("required", "");
      return false;
    });
    [].forEach.call(form.querySelectorAll("[required]"), function (el) {
      if (asked.indexOf(el) === -1) { el.removeAttribute("required"); removedReq.push(el); }
    });
  }
  function applyToForm() {
    if (a.reason) {
      var want = allReasons();
      if (wantsEc() && want.indexOf(EC) === -1) want = want.concat([EC]);
      reasonBoxes().forEach(function (b) {
        var w = want.indexOf(b.value) !== -1;
        if (b.checked !== w) { b.checked = w; fire(b, "change"); }
      });
    }
    if (PRE && a.pre_ok) {
      if (a.pre_ok === "yes" || !$("if-name").value.trim()) setVal($("if-name"), PRE.name || "");
      if (PRE.kana && (a.pre_ok === "yes" || !$("if-kana").value.trim())) setVal($("if-kana"), PRE.kana);
    }
    if (EN && SW.EN_VISITOR_STAY && a.stay === "visitor") ["if-postal", "if-pref", "if-city", "if-building"].forEach(function (id) { setVal($(id), ""); });
    KC.dobFromBooking = kept("dob");
  }
  // 「妊娠したかもしれない」の流れの答えと、予約の内容を使う欄の印を、送る行に足す（今の行の形・順番は変えない）
  var WHEN = [["within72", "3日（72時間）以内", "Within the last 3 days (72 hours)"], ["over72", "それより前", "More than 3 days ago"], ["unknown", "わからない・覚えていない", "Not sure"]];
  var origRows = window.buildVisitRows;
  window.buildVisitRows = function (data) {
    var rows = origRows(data);
    [["dob", /^Date of birth/], ["email", /^Email/], ["phone", /^Phone/]].forEach(function (p) {
      if (!kept(p[0])) return;
      rows.forEach(function (r) { if (p[1].test(r.label)) r.value = AS_BOOKED; });
    });
    if (has(MP) && a.preg_when) {
      var extra = [];
      var w = WHEN.filter(function (x) { return x[0] === a.preg_when; })[0];
      extra.push({ label: "When was the intercourse you are worried about? ／ 妊娠が心配な性行為の時期", value: w[2] + " ／ " + w[1] });
      if (a.ec_want) extra.push({ label: "Would you like the morning-after pill? ／ アフターピルの希望", value: a.ec_want === "yes" ? "Yes ／ はい" : "No ／ いいえ" });
      var at = -1;
      rows.forEach(function (r, i) { if (/^Reason for visit/.test(r.label)) at = i; });
      rows.splice.apply(rows, [at + 1, 0].concat(extra));
    }
    return rows;
  };

  /* ---------- 会話の流れ ---------- */
  function lab3(list) { return function (v) { var o = list.filter(function (x) { return x[0] === v; })[0]; return o ? o[EN ? 2 : 1] : ""; }; }
  function reasonText(vals) {
    return vals.map(function (v) { var b = reasonBox(v); return b ? ptext(b.closest("label")) : v; }).join(L("、", ", "));
  }
  var BOOKED = !!window.BOOKING_ID;
  var checkinHtml = "";
  var sent = false, sending = false, sendErr = "";
  // 開いたときに、もう答えが入っていたか（前回の続き）。最初の表示のときに決める
  var resumed = null, resumedAt = 0, askOver = false;
  function plan() {
    var n = [], stop = false, ended = false, steps = 0, stepsDone = 0, asked = [], idx = 0;
    function say(ja, en, kind, html) { if (!stop) n.push({ t: "say", text: L(ja, en), kind: kind || "", html: html || "" }); }
    function ask(id, ja, en, input) {
      steps++;
      // 前の所を「直す」で開いているとき：もう答えてある質問は、済んだ数に入れる（残りが大きく戻って見えないように）
      if (stop) { if (a[id] !== undefined) stepsDone++; return; }
      n.push({ t: "say", text: L(ja, en), kind: "q" });
      if (a[id] === undefined) { n.push({ t: "input", id: id, input: input }); stop = true; return; }
      stepsDone++;
      n.push({ t: "me", id: id, text: input.show(a[id]) });
    }
    function askText(id, elId, ja, en, skipJa, skipEn, long) {
      var el = $(elId);
      asked.push(el);
      ask(id, ja, en, { type: "text", el: el, long: !!long, skip: L(skipJa, skipEn), show: function () { return el.value.trim() || L(skipJa, skipEn); } });
    }
    var groupItems = {};
    ORDER.forEach(function (g) { groupItems[g] = items(g); });
    var total = ORDER.filter(function (g) { return GROUPS[g].num && groupItems[g].length; }).length;
    function card(gid) {
      var its = groupItems[gid], g = GROUPS[gid];
      if (!its.length) return;
      its.forEach(function (it) { asked = asked.concat(itemControls(it)); });
      if (g.num) idx++;
      // 予約した人が「合っていますか？」に答える前は、名前の1枚を数に入れない（「合っている」なら出ないので、最初の数が1つ多く見えていた）
      if (!(gid === "about1" && PRE && a.pre_ok === undefined)) steps++;
      if (stop) { if (secDone(gid, its)) stepsDone++; return; }
      var title = g.title, intro = g.intro;
      if (gid === "about1" && PRE && a.pre_ok === "no") intro = ["直す所だけ、書き直してください。空のままの所は、ご予約のときの内容を使います。", "Please correct only what needs changing. Anything left blank will stay as booked."];
      if (gid === "about1" && PRE && a.pre_ok === "yes") intro = ["ご予約のときに無かった所だけ、教えてください。", "Please fill in what we did not get when you booked."];
      if (gid === "about2" && EN && its[0].ref === "#if-nationality") { title = ["国籍・ご住所", "Nationality & address"]; intro = ["", "Next, your nationality and address."]; }
      if (gid === "about2" && !SW.SPLIT_ADDRESS_BODY) { title = ["ご住所・お体のこと", "Your address & body"]; intro = ["次は、ご住所と、身長・体重です。", "Next, your address, height and weight."]; }
      if (gid === "meds" && its.some(function (it) { return /surgery|family/.test(it.ref); })) {
        title = ["お薬・アレルギー・手術の予定・ご家族のこと", "Medicines, allergies, surgery & family history"];
        intro = ["次は、お薬・アレルギーと、手術の予定、ご家族のことです。", "Next, your medicines, allergies, any planned surgery, and your family history."];
      }
      if (gid === "pregnancy" && (has(MP) || wantsEc())) intro = ["次は、妊娠・性交渉についてです。先ほどのお答えと重なる所もありますが、確認のためお答えください。", "Next, pregnancy and sexual health. Some of this overlaps with what you have told us, but please answer so we can confirm."];
      var node = { gid: gid, title: L(title[0], title[1]), its: its, num: g.num ? idx + " / " + total : "" };
      if (secDone(gid, its)) { stepsDone++; node.t = "done"; n.push(node); return; }
      say(intro[0], intro[1]);
      node.t = "card"; n.push(node); stop = true;
    }

    say(BOOKED ? "こんにちは。ご来院の前に、いくつか教えてください。" : "こんにちは。診察の前に、いくつか教えてください。",
        BOOKED ? "Hello. Please answer a few questions before your visit." : "Hello. Please answer a few questions before your consultation.");
    if (PRE) {
      say("ご予約のときにうかがった内容を、入れてあります。", "We have filled in the details you gave us when you booked.");
      var rows = [[L("氏名", "Name"), PRE.name + L(" さま", "")]];
      if (PRE.kana) rows.push([L("カタカナ", "Katakana"), PRE.kana]);
      if (preMask("dob")) rows.push([L("生年月日", "Date of birth"), preMask("dob")]);
      if (preMask("phone")) rows.push([L("電話番号", "Phone"), preMask("phone")]);
      if (preMask("email")) rows.push([L("メール", "Email"), preMask("email")]);
      say("", "", "wide", rows.map(function (r) { return '<div class="kc-pre-row"><span>' + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b></div>"; }).join(""));
      var PREOK = [["yes", "合っている", "Yes, that is correct"], ["no", "ちがう所がある（直す）", "No, I need to change something"]];
      ask("pre_ok", "この内容で、合っていますか？", "Is this correct?", { type: "single", options: PREOK, show: lab3(PREOK) });
    }
    card("about1");
    if (checkinHtml && a.sec_about1) say("", "", "ok", checkinHtml);
    card("about2");

    var rb = reasonBoxes();
    rb.forEach(function (b) { asked.push(b); });
    ask("reason", (BOOKED ? "今回は" : "本日は") + "、どのようなご相談ですか？ 当てはまるものを、全部えらんでください。", "What would you like to see us about" + (BOOKED ? "" : " today") + "? Select all that apply.",
        { type: "multi", options: rb.map(function (b) { return [b.value, ptext(b.closest("label"))]; }), full: [REFILL], show: reasonText });
    if (SW.MAYBE_PREGNANT && has(MP)) {
      ask("preg_when", "妊娠が心配な性行為（避妊しなかった・避妊に失敗した）は、いつでしたか？", "When was the intercourse you are worried about?",
          { type: "single", options: WHEN, one: true, show: lab3(WHEN) });
      var mayEc = (a.preg_when === "within72" || a.preg_when === "unknown") && (a.reason || []).indexOf(EC) === -1;
      if (mayEc) {
        say(a.preg_when === "unknown" ? "性行為から72時間（3日）以内かもしれない場合は、アフターピル（緊急避妊ピル）が使えます。早く飲むほど効果が高いお薬です。" : "性行為から72時間（3日）以内なら、アフターピル（緊急避妊ピル）が使えます。早く飲むほど効果が高いお薬です。",
            a.preg_when === "unknown" ? "If it may have been within 72 hours (3 days), you can use the morning-after pill. The sooner you take it, the better it works." : "Within 72 hours (3 days) of intercourse, you can use the morning-after pill. The sooner you take it, the better it works.");
        var WANT = [["yes", "希望する", "Yes, I would"], ["no", "希望しない", "No, thank you"]];
        ask("ec_want", "アフターピルを、ご希望ですか？", "Would you like the morning-after pill?", { type: "single", options: WANT, show: lab3(WANT) });
      }
      if (a.preg_when === "over72" || (mayEc && a.ec_want === "no")) {
        var early = a.preg_when === "within72";
        say("当院では妊娠検診には対応しておりません。一度市販の妊娠検査薬をお試しいただき、陽性の場合は産婦人科を受診してください。" + (early ? "妊娠検査薬は、性行為から3週間たってからお使いください。" : ""),
            "We do not provide pregnancy check-ups. Please try an over-the-counter pregnancy test first. If it is positive, please see an obstetrics clinic." + (early ? " A pregnancy test can be used from 3 weeks after the intercourse." : ""), "warn");
        // ご相談がこれだけの人は、来院しても診察でできることがないので、どうするかを選んでもらう
        if ((a.reason || []).length === 1) {
          var NEXT = BOOKED
            ? [["cancel", "今回の予約を取り消す", "Cancel this appointment"], ["more", "ほかにも相談したいことがある", "I have other concerns too"]]
            : [["leave", "今回は受診しない", "I will not see the doctor today"], ["more", "ほかにも相談したいことがある", "I have other concerns too"]];
          say(BOOKED ? "申し訳ありませんが、妊娠のご相談だけの場合、ご来院いただいても、お役に立てません。" : "申し訳ありませんが、妊娠のご相談だけの場合、当院の診察ではお役に立てません。",
              BOOKED ? "We are sorry, but if this is your only concern, a visit to our clinic cannot help." : "We are sorry, but if this is your only concern, our clinic cannot help.");
          ask("preg_next", BOOKED ? "ご予約は、どうなさいますか？" : "本日は、どうなさいますか？", BOOKED ? "What would you like to do with your appointment?" : "What would you like to do today?",
              { type: "single", options: NEXT, one: true, show: lab3(NEXT) });
          if (a.preg_next === "cancel" && !stop) {
            // 問診票からは取り消せないので、今ある「予約の確認・取り消し」のページへ案内する（2026-12-27 ユーザー「案内する形でいい」）
            say("", "", "", L("ご予約の取り消しは、下の「予約の確認・取り消し」のページからお願いします。LINE でご予約の方は、そのままご予約が表示されます。それ以外の方は、予約番号（ご予約のときのメールに書いてあります）と生年月日を入れてください。",
                               "Please cancel from the booking page below. If you booked through LINE, your booking will be shown. Otherwise, enter your booking number (in your confirmation email) and date of birth.") +
                '<a class="kc-go" href="' + MY_BOOKINGS_URL + (EN ? "?lang=en" : "") + '" target="_blank" rel="noopener">' + L("予約の確認・取り消しのページを開く", "Open the booking page") + "</a>");
            say("この問診票は、送信されていません。ご相談があれば、またいつでもご予約ください。", "This questionnaire has not been sent. You are welcome to book again any time.");
            stop = true; ended = true;
          } else if (a.preg_next === "leave" && !stop) {
            say("承知しました。お手数ですが、受付のスタッフに、ひとことお声がけください。", "Understood. Please let our reception staff know before you leave.");
            stop = true; ended = true;
          } else if (a.preg_next === "more") {
            ask("reason_more", "ほかのご相談を、全部えらんでください。", "Please select your other concerns.",
                { type: "multi", options: rb.filter(function (b) { return b.value !== MP && b.value !== EC; }).map(function (b) { return [b.value, ptext(b.closest("label"))]; }), full: [REFILL], show: reasonText });
          }
        }
      }
    }
    function askEc() {
      if (has(MP) && a.preg_when) askText("ec_timing", "if-ec-timing", "その性行為の日時を、覚えている範囲で教えてください。", "Please tell us the date and time, as closely as you remember.", "覚えていない", "I don't remember");
      else askText("ec_timing", "if-ec-timing", "性交渉の日時を、教えてください。", "When did the intercourse happen?", "覚えていない", "I don't remember");
    }
    if (wantsEc() && a.ec_add !== "yes") askEc();
    if (has("Period shifting")) askText("shift_date", "if-period-shift-date", "月経と重ねたくないご予定（旅行・行事など）は、いつですか？", "When is the trip or event you want to keep your period away from?", "まだ決まっていない", "Not decided yet");
    if (has(REFILL)) askText("refill_name", "if-refill-name", "追加をご希望のお薬の名前を、教えてください。", "Which medication would you like more of?", "名前がわからない（診察で相談）", "Not sure of the name (I will ask the doctor)");
    if (has("Other")) askText("other_detail", "if-other-detail", "ご相談の内容を、教えてください。", "Please describe your concern.", "診察で伝える", "I will explain at the visit", true);
    if (a.reason && !groupItems.menstruation.length && allReasons().length === 1 && has(REFILL)) {
      say("当院で処方したお薬の追加だけの方は、月経やこれまでの病気についての質問は省きます。前回の受診から変わったことがあれば、最後の欄にご記入ください。",
          "If you are only topping up something we have prescribed before, we will skip the questions about your period and medical history. Please tell us at the end about anything that has changed since your last visit.");
    }
    card("body");
    card("menstruation");
    card("pregnancy");
    if (SW.EC_NUDGE && a.sec_pregnancy && !stop) {
      var preg = form.querySelector('input[name="pregnant"]:checked');
      if (preg && preg.value === "Yes" && (a.reason || []).indexOf(EC) === -1 && !has(MP)) {
        say("避妊しなかった、または避妊に失敗した性交渉が3日（72時間）以内にあった方は、アフターピル（緊急避妊ピル）が使えます。早く飲むほど効果が高いお薬です。",
            "If you had sex without contraception, or it failed, within the last 3 days (72 hours), you can use the morning-after pill. The sooner you take it, the better it works.");
        var ADD = [["yes", "受診理由にアフターピルも入れる", "Add the morning-after pill to my reasons"], ["no", "入れない", "No, thank you"]];
        ask("ec_add", "受診理由に、アフターピルも入れますか？", "Would you like to add the morning-after pill to your reasons for visit?", { type: "single", options: ADD, one: true, show: lab3(ADD) });
        if (a.ec_add === "yes") askEc();
      }
    }
    card("lifestyle");
    card("history");
    card("meds");
    card("found");
    steps++;
    if (!stop) {
      n.push({ t: "say", text: L("質問は、これで全部です。直したい所がなければ、送信してください。", "That is everything. If nothing needs to be changed, please send."), kind: "q" });
      n.push({ t: "submit" });
    }
    return { nodes: n, steps: steps, stepsDone: stepsDone, ended: ended, asked: asked };
  }

  /* ---------- 画面 ---------- */
  var root = document.createElement("div");
  root.className = "kc-root";
  root.innerHTML =
    '<div class="kc-head"><div class="kc-head-row"><b>' + L("問診票", "Questionnaire") + '</b><span class="kc-count" id="kc-count"></span></div>' +
    '<div class="kc-bar"><span id="kc-bar"></span></div><div class="kc-resume" id="kc-resume" hidden></div></div>' +
    '<div class="kc-log" id="kc-log"></div><div class="kc-panel" id="kc-panel" hidden></div>';
  var doneEl = $("if-done"), statusEl = $("if-status");
  var cardEl = form.closest(".card") || form;
  doneEl.parentNode.insertBefore(root, doneEl);
  root.addEventListener("input", touch, true);
  cardEl.classList.add("kc-hide-form");
  document.documentElement.classList.add("kc-on");
  // ページの上の帯（ロゴ）が画面に残る作りのときは、その下に「あと N ステップ」を出す
  var siteHead = document.querySelector("header");
  if (siteHead && /sticky|fixed/.test(window.getComputedStyle(siteHead).position)) root.style.setProperty("--kc-top", siteHead.offsetHeight + "px");
  var log = root.querySelector("#kc-log"), panel = root.querySelector("#kc-panel");
  var cur = null, lastKey = null, sel = [], selFor = null, fixSel = null, pullTimer = null, first = true;

  function sayRow(x, sameSpeaker, anchor) {
    var cls = "kc-bub" + (x.kind === "q" ? " kc-q" : "") + (x.kind === "warn" ? " kc-warn" : "") + (x.kind === "wide" ? " kc-wide" : "");
    var style = x.kind === "ok" ? ' style="background:#EAF7EF;border-color:#BFE3CD;color:#1F5B37;font-size:14px"' : "";
    return '<div class="kc-row"' + (anchor ? ' id="kc-anchor"' : "") + '><div class="kc-ava' + (sameSpeaker ? " kc-none" : "") + '"><img src="' + IMG + '" alt="' + L("女性医師のイラスト", "Illustration of a doctor") + '"></div>' +
      '<div class="kc-col">' + (sameSpeaker ? "" : '<div class="kc-who">' + L("ケイ・レディースクリニック新宿", "K Ladies Clinic Shinjuku") + "</div>") +
      '<div class="' + cls + '"' + style + ">" + (x.html || esc(x.text)) + "</div></div></div>";
  }
  function chipsHtml(inp) {
    var opts = inp.options, two = !inp.one && opts.length === 2 && inp.type === "single";
    var h = '<div class="kc-chips' + (two ? " kc-two" : inp.one ? " kc-one" : "") + '">';
    opts.forEach(function (o) {
      var text = inp.type === "multi" ? o[1] : o[EN ? 2 : 1];
      h += '<button type="button" class="kc-chip' + ((inp.full || []).indexOf(o[0]) !== -1 ? " kc-full" : "") + (sel.indexOf(o[0]) !== -1 ? " kc-sel" : "") + '" data-opt="' + esc(o[0]) + '">' + esc(text) + "</button>";
    });
    h += "</div>";
    if (inp.type === "multi") h += '<button type="button" class="kc-go" id="kc-multi-ok"' + (sel.length ? "" : " disabled") + ">" + L("これで決定", "Done") + "</button>";
    return h;
  }
  function inputAttrs(el, it) {
    var out = "";
    ["inputmode", "maxlength", "autocomplete"].forEach(function (k) { if (el.getAttribute(k)) out += " " + k + '="' + esc(el.getAttribute(k)) + '"'; });
    var ph = it && it.placeholder != null ? it.placeholder : el.getAttribute("placeholder") || "";
    if (ph) out += ' placeholder="' + esc(ph) + '"';
    return out;
  }
  function fieldHtml(el, it) {
    var id = el.id;
    if (el.tagName === "TEXTAREA" || (it && it.long)) return '<textarea class="kc-in" rows="2" data-el="' + id + '"' + inputAttrs(el, it) + ">" + esc(el.value) + "</textarea>";
    var type = /^(email|tel|date)$/.test(el.type) ? el.type : "text";
    return '<input class="kc-in" type="' + type + '" data-el="' + id + '" value="' + esc(el.value) + '"' + inputAttrs(el, it) + ">";
  }
  function cardHtml(node) {
    var h = '<div class="kc-row kc-block"><div class="kc-card" id="kc-card"><div class="kc-card-ttl"><span>' + esc(node.title) + "</span><em>" + node.num + "</em></div>";
    node.its.forEach(function (it) {
      var choose = it.kind === "radio" || it.kind === "multi";
      h += '<div class="kc-cq">' + (it.kind === "check" ? "" : '<div class="kc-cq-t">' + esc(qm(it.label)) + "</div>");
      if (choose && it.hint) h += '<div class="kc-cq-hint" style="margin:-4px 0 8px">' + esc(it.hint) + "</div>";
      if (it.kind === "text") h += fieldHtml(it.el, it);
      else if (it.kind === "units") {
        h += '<div class="kc-inrow">' + it.units.map(function (u, i) { return (i === 1 ? '<span class="kc-unit">' + L("または", "or") + "</span>" : "") + fieldHtml(u.el) + '<span class="kc-unit">' + esc(u.unit) + "</span>"; }).join("") + "</div>";
      } else if (it.kind === "dob") {
        var ph = it.keep ? ["****", PRE.dob_month, PRE.dob_day] : null; // 年の欄はせまいので半角（全角4つだと1つ切れて見えた）
        h += '<div class="kc-inrow">' + it.els.map(function (e, i) { return fieldHtml(e, ph ? { placeholder: String(ph[i]) } : null) + '<span class="kc-unit">' + it.units[i] + "</span>"; }).join("") + "</div>";
      } else if (it.kind === "check") {
        h += '<div class="kc-chips kc-one"><button type="button" class="kc-chip" data-check="' + it.el.id + '">' + esc(it.label) + "</button></div>";
      } else if (it.kind === "vradio") {
        h += '<div class="kc-chips kc-one">' + it.options.map(function (o) { return '<button type="button" class="kc-chip" data-v="' + it.id + '" data-val="' + o.val + '">' + esc(o.text) + "</button>"; }).join("") + "</div>";
      } else {
        var longest = Math.max.apply(null, it.options.map(function (o) { return o.text.length; }));
        var lim = EN ? 22 : 12;
        var two = it.options.length === 2 && longest <= lim;
        h += '<div class="kc-chips' + (two ? " kc-two" : it.kind === "radio" || longest > lim * 2 ? " kc-one" : "") + '">';
        it.options.forEach(function (o) {
          h += '<button type="button" class="kc-chip' + (o.val === "None of the above" ? " kc-center" : o.text.length > lim ? " kc-full" : "") + '" data-name="' + it.name + '" data-val="' + esc(o.val) + '">' + esc(o.text) + "</button>";
          var s = it.optSubs[o.val];
          if (s) h += '<div class="kc-sub kc-full" style="flex-basis:100%;margin-top:0" data-optsub="' + esc(o.val) + '" data-of="' + it.name + '"><label>' + esc(s.label) + "</label>" + fieldHtml(s.el, s) + "</div>";
        });
        h += "</div>";
        it.subs.forEach(function (s) { h += '<div class="kc-sub" data-sub="' + s.el.id + '" data-of="' + it.name + '"><label>' + esc(s.label) + "</label>" + fieldHtml(s.el, s) + "</div>"; });
      }
      if (it.ref === "#if-postal") h += '<div class="kc-cq-hint" id="kc-postal-msg">' + esc(it.hint) + "</div>";
      else if (it.keep) h += '<div class="kc-cq-hint">' + L("直すときだけ、書いてください。", "Fill in only if it needs changing.") + "</div>";
      else if (it.hint && !choose) h += '<div class="kc-cq-hint">' + esc(it.hint) + "</div>";
      h += "</div>";
    });
    return h + '<button type="button" class="kc-go" id="kc-next">' + L("次へ", "Next") + '</button><div class="kc-why" id="kc-why" aria-live="polite"></div></div></div>';
  }
  function doneHtml(node) {
    var rows = [];
    node.its.forEach(function (it) { rows = rows.concat(itemRows(it)); });
    return '<div class="kc-row kc-block" data-done="' + node.gid + '"><div class="kc-done"><div class="kc-done-ttl"><span>✓ ' + esc(node.title) + '</span><button type="button" class="kc-fix" data-fixsec="' + node.gid + '">' + L("直す", "Edit") + "</button></div>" +
      rows.map(function (r) { return '<div class="kc-dr"><span>' + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b></div>"; }).join("") + "</div></div>";
  }
  function itemByName(name) { return cur && cur.t === "card" ? cur.its.filter(function (it) { return it.name === name; })[0] : null; }
  // 1枚の表示を、フォームの今の値に合わせる（カタカナの自動入力・郵便番号からの住所・cm と ft の換算は、フォームの側で起きる）
  function pull() {
    var card = $("kc-card");
    if (!card || !cur || cur.t !== "card") return;
    [].forEach.call(card.querySelectorAll(".kc-in[data-el]"), function (i) {
      var el = $(i.getAttribute("data-el"));
      if (el && document.activeElement !== i && i.value !== el.value) i.value = el.value;
    });
    [].forEach.call(card.querySelectorAll(".kc-chip[data-name]"), function (c) {
      var it = itemByName(c.getAttribute("data-name"));
      var o = it && it.options.filter(function (x) { return x.val === c.getAttribute("data-val"); })[0];
      c.classList.toggle("kc-sel", !!o && o.input.checked);
    });
    [].forEach.call(card.querySelectorAll(".kc-chip[data-check]"), function (c) { c.classList.toggle("kc-sel", $(c.getAttribute("data-check")).checked); });
    [].forEach.call(card.querySelectorAll(".kc-chip[data-v]"), function (c) { c.classList.toggle("kc-sel", a[c.getAttribute("data-v")] === c.getAttribute("data-val")); });
    [].forEach.call(card.querySelectorAll(".kc-sub"), function (d) {
      var it = itemByName(d.getAttribute("data-of"));
      if (!it) return;
      var on;
      if (d.hasAttribute("data-optsub")) on = it.options.some(function (o) { return o.val === d.getAttribute("data-optsub") && o.input.checked; });
      else { var s = it.subs.filter(function (x) { return x.el.id === d.getAttribute("data-sub"); })[0]; on = subOn(it, s); if (!on) setVal(s.el, ""); }
      d.hidden = !on;
    });
    var pm = $("kc-postal-msg"), src = $("if-postal-msg");
    if (pm && src && src.textContent.trim()) pm.textContent = src.textContent;
    var nx = $("kc-next");
    if (nx) nx.disabled = !cardOk(cur.its);
    // 「次へ」が押せないとき、どこが原因かを一言出す（前は何も出ず、理由が分からなかった）
    var why = $("kc-why");
    if (why) {
      var bad = cur.its.filter(function (it) { return !itemOk(it); });
      var filled = function (it) {
        if (it.kind === "dob") return it.els.some(function (e) { return e.value; });
        return (it.kind === "text" || it.kind === "units") && !!it.el.value.trim();
      };
      var short = function (it) { var t = String(it.label || "").replace(/[？?]$/, ""); return t.length > 16 ? t.slice(0, 15) + "…" : t; };
      var wrong = bad.filter(filled)[0], msg = "";
      if (wrong) msg = L("「" + short(wrong) + "」を、もう一度お確かめください。", "Please check: " + short(wrong) + ".");
      else if (bad.length) {
        var names = bad.slice(0, 2).map(short).filter(Boolean);
        if (names.length) msg = L("まだの所：" + names.join("、") + (bad.length > 2 ? " ほか" + (bad.length - 2) + "つ" : ""),
                                  "Still to answer: " + names.join(", ") + (bad.length > 2 ? " and " + (bad.length - 2) + " more" : ""));
      }
      why.textContent = msg;
      why.className = "kc-why" + (wrong ? " kc-bad" : "");
    }
  }
  function grow(t) { if (t && t.tagName === "TEXTAREA") { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight + 2, 132) + "px"; } }

  function render(noScroll) {
    applyToForm();
    var p = plan();
    syncRequired(p.asked);
    var h = "", prevSay = false, nodes = p.nodes;
    cur = null;
    if (sent) {
      // すぐ下に「問診票を受け付けました」の表示が出るので、同じ言葉はくり返さない
      nodes = [{ t: "say", text: L("ご記入、ありがとうございました。", "Thank you for filling this in.") }];
      // 受付で書いた人：受付番号・保険証の案内は、送信のあとも見えるままにする（今の画面では送信後も上に残っている）。「このままご記入を」の一文だけ外す
      if (checkinHtml) nodes.push({ t: "say", kind: "ok", html: checkinHtml
        .replace("このまま問診票のご記入をお続けください。", "お掛けになってお待ちください。")
        .replace("Please take a seat and finish the questionnaire. ", "Please take a seat. ") });
      // 受付を済ませてから書いた人（受付番号の知らせが無い入口）：次にどうするかを一言
      else if (window.CHECKIN_ID) nodes.push({ t: "say", text: L("お掛けになってお待ちください。お名前でお呼びします。", "Please take a seat. We will call you by name.") });
    }
    var lastSay = -1;
    nodes.forEach(function (x, i) { if (x.t === "say") lastSay = i; if (x.t === "input" || x.t === "card" || x.t === "submit") cur = x; });
    // 複数えらぶ質問：最初に選んである状態を決める（直すときは前の答え。受診理由は、フォームでもう選んである分）
    if (cur && cur.t === "input" && cur.input.type === "multi" && selFor !== cur.id) {
      sel = fixSel || (cur.id === "reason" ? reasonBoxes().filter(function (b0) { return b0.checked; }).map(function (b0) { return b0.value; }) : []);
      sel = sel.filter(function (v0) { return cur.input.options.some(function (o0) { return o0[0] === v0; }); });
      selFor = cur.id; fixSel = null;
    }
    if (!cur || cur.t !== "input" || cur.input.type !== "multi") selFor = null;
    var anchorAt = -1;
    if (cur) { anchorAt = nodes.indexOf(cur) - 1; if (anchorAt < 0 || nodes[anchorAt].t !== "say") anchorAt = -1; } else anchorAt = lastSay;
    // クリニックの吹き出しが続けて出るとき（案内 → 案内 → 質問）は、いちばん上の吹き出しに画面を合わせる（前は最後の質問に合わせていて、大事な案内が上に流れて見えなかった）
    while (anchorAt > 0 && nodes[anchorAt - 1].t === "say") anchorAt--;
    nodes.forEach(function (x, i) {
      if (x.t === "say") { h += sayRow(x, prevSay, i === anchorAt); prevSay = true; return; }
      prevSay = false;
      if (x.t === "me") h += '<div class="kc-row kc-me"><div class="kc-wrap"><div class="kc-bub">' + esc(x.text) + '</div><button type="button" class="kc-fix" data-fix="' + x.id + '">' + L("直す", "Edit") + "</button></div></div>";
      else if (x.t === "done") h += doneHtml(x);
      else if (x.t === "card") h += cardHtml(x);
      else if (x.t === "input" && x.input.type !== "text") h += '<div class="kc-row kc-block" id="kc-optbox">' + chipsHtml(x.input) + "</div>";
      else if (x.t === "submit") {
        h += '<div class="kc-row kc-block">' + (sending
          ? '<button type="button" class="kc-go" disabled>' + L("送信しています…", "Sending…") + "</button>"
          : '<button type="button" class="kc-go" id="kc-submit">' + L("この内容で送信する", "Send my answers") + "</button>") +
          (sendErr ? '<div class="kc-err">' + esc(sendErr) + "</div>" : "") + "</div>";
      }
    });
    log.innerHTML = h;
    root.classList.toggle("kc-ended", p.ended);
    root.classList.toggle("kc-sent", sent);
    // 前回の続きから開いたとき：上に一言と「最初から」を出す（同じスマホを別の人が使うと、前の人の答えが済みの形で出るため）
    // 続きを1つ進めたら、帯は消す（画面をせまくしないため）
    if (resumed === null) { resumed = p.stepsDone > 0 || touched; resumedAt = p.stepsDone; }
    var rs = $("kc-resume");
    rs.hidden = !(resumed && !sent && !p.ended && p.stepsDone <= resumedAt);
    rs.innerHTML = askOver
      ? "<span>" + L("入力した内容を消して、最初からやり直しますか？", "Clear your answers and start over?") + '</span><span class="kc-resume-btns"><button type="button" data-over="yes">' + L("やり直す", "Start over") + '</button><button type="button" data-over="no">' + L("戻る", "Cancel") + "</button></span>"
      : "<span>" + L("前回の続きから表示しています。", "Resumed from your last entry.") + '</span><button type="button" data-over="ask">' + L("最初から", "Start over") + "</button>";
    // 帯のぶん、上の帯が高くなる。今の質問へ画面を動かすとき、その下に隠れないようにする
    root.style.setProperty("--kc-rs", rs.hidden ? "0px" : (rs.offsetHeight + 8) + "px");
    // 下の入力欄（書く質問のとき）
    if (cur && cur.t === "input" && cur.input.type === "text") {
      var inp = cur.input;
      panel.hidden = false;
      panel.innerHTML = '<div class="kc-line">' + fieldHtml(inp.el, { long: inp.long }).replace('class="kc-in"', 'class="kc-in" id="kc-text"') +
        '<button type="button" class="kc-go" id="kc-text-ok">' + L("決定", "OK") + "</button></div>" +
        '<button type="button" class="kc-go kc-ghost" id="kc-text-skip">' + esc(inp.skip) + "</button>";
      grow($("kc-text"));
    } else { panel.hidden = true; panel.innerHTML = ""; }
    root.classList.toggle("kc-typing", !panel.hidden);
    // 上の帯
    var left = p.steps - p.stepsDone;
    $("kc-count").textContent = sent ? L("送信しました", "Sent") : p.ended ? (BOOKED ? L("送信していません", "Not sent") : L("今回は受診しません", "No consultation today")) : L("あと " + left + " ステップ", left + (left === 1 ? " step left" : " steps left"));
    $("kc-bar").style.width = (sent ? 100 : Math.round((p.stepsDone / Math.max(p.steps, 1)) * 100)) + "%";
    clearInterval(pullTimer);
    if (cur && cur.t === "card") { pull(); [].forEach.call(log.querySelectorAll("textarea.kc-in"), grow); pullTimer = setInterval(pull, 400); }
    if (!sent && !p.ended && typeof window.reportProgress === "function") { try { window.reportProgress(p.stepsDone, p.steps, left <= 1); } catch (e) { /* no-op */ } }
    // 今の質問が見える所へ
    var key = cur ? (cur.t === "card" ? "card:" + cur.gid : cur.t === "submit" ? "submit" : "in:" + cur.id) : p.ended ? "ended" : "none";
    if (!noScroll && key !== lastKey && !(first && p.stepsDone === 0)) {
      var an = $("kc-anchor") || log.lastElementChild;
      if (an) an.scrollIntoView({ behavior: first ? "auto" : "smooth", block: "start" });
    }
    lastKey = key; first = false;
  }
  function commit() { touched = true; save(); render(); afterStep(); }
  function afterStep() {
    if (typeof window.ensureSelfCheckin !== "function") return;
    window.ensureSelfCheckin().then(function (made) { if (made) noteCheckin(); });
  }
  // 受付ができたら、その知らせを会話の中に出す（intake.html の知らせの文をそのまま使う）
  function noteCheckin() {
    var b = $("if-checkin-banner");
    if (!b || checkinHtml) return;
    checkinHtml = b.innerHTML;
    var after = log.querySelector('[data-done="about1"]');
    if (!after || $("kc-checkin-row")) return;
    var tmp = document.createElement("div");
    tmp.innerHTML = sayRow({ kind: "ok", html: checkinHtml }, false, false);
    tmp.firstChild.id = "kc-checkin-row";
    after.parentNode.insertBefore(tmp.firstChild, after.nextSibling);
    // すぐ下の吹き出しは「続けて話す」形に（アイコンと名前を2つ並べない）
    var nx = $("kc-checkin-row").nextElementSibling;
    if (nx && nx.classList.contains("kc-row")) {
      var av = nx.querySelector(".kc-ava"), who = nx.querySelector(".kc-who");
      if (av) av.classList.add("kc-none");
      if (who) who.parentNode.removeChild(who);
    }
  }

  var HEAD = ["reason", "preg_when", "ec_want", "preg_next", "reason_more"];
  $("kc-resume").addEventListener("click", function (e) {
    var b = e.target.closest("[data-over]");
    if (!b) return;
    var v = b.getAttribute("data-over");
    if (v !== "yes") { askOver = v === "ask"; return render(true); }
    // 控えを全部消して、開き直す。フォームも空にしておく（消したあとに、途中保存がもう一度走っても空で済むように）
    try { form.reset(); } catch (er) { /* no-op */ }
    clearStore();
    if (window.__clearVisitDraft) window.__clearVisitDraft();
    // 受付で書く人：この端末に控えた今日の受付も外す。別の人が書き始めたとき、前の人の受付に問診票が付かないようにするため。
    // 同じ人が同じ名前・生年月日で書き直したときは、サーバーが同じ受付（同じ番号）を返す
    if (window.SELF_CHECKIN) { try { localStorage.removeItem(window.CHECKIN_STORE || "keicuri-intake-checkin"); } catch (er) { /* no-op */ } }
    window.location.reload();
  });
  log.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t || sent) return;
    if (t.hasAttribute("data-fix")) {
      var id = t.getAttribute("data-fix"), i = HEAD.indexOf(id);
      fixSel = id === "reason" ? (a.reason || []).slice() : id === "reason_more" ? (a.reason_more || []).slice() : null;
      selFor = null;
      if (id === "pre_ok") { delete a.pre_ok; delete a.sec_about1; }
      else if (i !== -1) HEAD.slice(i).forEach(function (k) { delete a[k]; });
      else delete a[id];
      sendErr = "";
      return commit();
    }
    if (t.hasAttribute("data-fixsec")) { delete a["sec_" + t.getAttribute("data-fixsec")]; sendErr = ""; return commit(); }
    if (t.id === "kc-next") {
      if (!cur || cur.t !== "card" || !cardOk(cur.its)) return;
      a["sec_" + cur.gid] = cur.its.map(function (it) { return it.ref; });
      return commit();
    }
    if (t.id === "kc-submit") return doSubmit();
    if (!cur) return;
    if (t.hasAttribute("data-opt") && cur.t === "input") {
      var v = t.getAttribute("data-opt");
      if (cur.input.type === "single") { a[cur.id] = v; return commit(); }
      var at = sel.indexOf(v);
      if (at === -1) sel.push(v); else sel.splice(at, 1);
      t.classList.toggle("kc-sel", at === -1);
      $("kc-multi-ok").disabled = !sel.length;
      return;
    }
    if (t.id === "kc-multi-ok" && cur.t === "input" && sel.length) {
      // 選んだ順ではなく、画面の並びの順で控える
      a[cur.id] = cur.input.options.map(function (o) { return o[0]; }).filter(function (v2) { return sel.indexOf(v2) !== -1; });
      return commit();
    }
    if (cur.t !== "card") return;
    if (t.hasAttribute("data-name")) {
      var it = itemByName(t.getAttribute("data-name")), val = t.getAttribute("data-val");
      var o = it.options.filter(function (x) { return x.val === val; })[0];
      if (it.kind === "radio") { if (!o.input.checked) { o.input.checked = true; fire(o.input, "change"); } }
      else {
        o.input.checked = !o.input.checked; fire(o.input, "change");
        // 「該当なし」と、ほかの項目は、いっしょには選ばない
        if (o.input.checked && it.options.some(function (x) { return x.val === "None of the above"; })) {
          it.options.forEach(function (x) { if (x !== o && x.input.checked && (val === "None of the above" || x.val === "None of the above")) { x.input.checked = false; fire(x.input, "change"); } });
        }
      }
      return pull();
    }
    if (t.hasAttribute("data-check")) { var c = $(t.getAttribute("data-check")); c.checked = !c.checked; fire(c, "change"); return pull(); }
    if (t.hasAttribute("data-v")) { a[t.getAttribute("data-v")] = t.getAttribute("data-val"); save(); return render(true); }
  });
  function onType(e) {
    var i = e.target;
    if (!i.classList || !i.classList.contains("kc-in")) return;
    var el = $(i.getAttribute("data-el"));
    if (!el) return;
    el.value = i.value;
    fire(el, e.type === "change" ? "change" : "input");
    if (el.id === "if-dob-y" || el.id === "if-dob-m" || el.id === "if-dob-d") { if (i.value !== el.value) i.value = el.value; }
    grow(i);
    pull();
  }
  root.addEventListener("input", onType);
  root.addEventListener("change", onType);
  // 1枚の中では、Enter で次の欄へ（最後の欄ではキーボードを閉じる）。日本語の変換を決める Enter では動かさない
  root.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
    var i = e.target;
    if (!i.classList || !i.classList.contains("kc-in") || i.tagName === "TEXTAREA") return;
    e.preventDefault();
    if (i.id === "kc-text") return $("kc-text-ok").click();
    var all = [].filter.call(root.querySelectorAll("#kc-card .kc-in"), function (x) { return x.offsetParent !== null; });
    var nx = all[all.indexOf(i) + 1];
    if (nx) nx.focus(); else i.blur();
  });
  panel.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t || !cur || cur.t !== "input") return;
    if (t.id === "kc-text-skip") setVal(cur.input.el, "");
    else if (t.id !== "kc-text-ok") return;
    else if (!cur.input.el.value.trim()) return $("kc-text").focus();
    fire(cur.input.el, "change");
    a[cur.id] = 1;
    commit();
  });

  /* ---------- 送信（intake.html の今の送信を、そのまま呼ぶ） ---------- */
  function doSubmit() {
    if (sending || sent) return;
    var p = plan();
    syncRequired(p.asked);
    applyToForm();
    if (window.syncDobField) window.syncDobField();
    if (!form.checkValidity()) {
      var bad = form.querySelector(":invalid");
      var lab = bad && (form.querySelector('label[for="' + bad.id + '"]') || (bad.closest(".field") || form).querySelector("label"));
      sendErr = L("確認が必要な所があります", "Please check this item") + (lab ? "：" + ptext(lab) : "") + L("。上の「直す」から直してください。", ". Use “Edit” above to fix it.");
      return render(true);
    }
    sendErr = ""; sending = true;
    render(true);
    form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  }
  new MutationObserver(function () {
    if (!doneEl.classList.contains("show") || sent) return;
    sent = true; sending = false;
    clearStore();
    render(true);
    var more = document.createElement("button");
    more.type = "button"; more.className = "kc-reveal";
    more.textContent = L("記入した内容を表示する（印刷・PDF保存）", "Show my answers (print / save as PDF)");
    more.addEventListener("click", function () { cardEl.classList.remove("kc-hide-form"); more.remove(); cardEl.scrollIntoView({ behavior: "smooth", block: "start" }); });
    cardEl.parentNode.insertBefore(more, cardEl);
    setTimeout(function () { root.scrollIntoView({ block: "start" }); }, 60);
  }).observe(doneEl, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(function () {
    if (!sending || !/\berr\b/.test(statusEl.className)) return;
    sending = false;
    sendErr = statusEl.textContent;
    // 今の画面の文は「英語 ／ 日本語」の2つ並び。チャットでは、見ている言葉のほうだけ出す
    var two = sendErr.split(/\s*／\s*/);
    if (two.length === 2) sendErr = EN ? two[0] : two[1];
    render(true);
  }).observe(statusEl, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });

  /* ---------- はじめる ---------- */
  loadPre(function () {
    if (!PRE) { delete a.pre_ok; }
    var b = $("if-checkin-banner");
    if (b) checkinHtml = b.innerHTML;
    render();
    if (!checkinHtml) setTimeout(function () { var b2 = $("if-checkin-banner"); if (b2 && !checkinHtml) { checkinHtml = b2.innerHTML; render(true); } }, 0);
  });
})();
