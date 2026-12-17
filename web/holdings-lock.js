// News Forum: the lock on Summary's My holdings card (news/holdlock.py). With HOLDINGS_PASSWORD in .env the server
// sends no holdings until the password. Its pass lives only in holdPass, so a reload locks; folding the card, or
// 5 minutes without a tap, key or scroll on the page, locks it too. Loaded after holdings.js and before summary.js,
// whose SUMMARY_CARDS names holdUnfold and holdRelock as it loads. Uses, at run time: app.js's el and api,
// holdings.js's lastHoldings, summaryHoldings and holdEye, news.js's setHeld, and summary.js's sumBig, summaryFolds,
// loadSummaryCard and SUMMARY_CARDS. Text goes in with textContent only.

const HOLD_IDLE_MS = 5 * 60 * 1000;
let holdPass = null;
let holdTouched = 0;
let holdWatching = false;

function holdApi(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (holdPass) headers["X-Holdings-Pass"] = holdPass;
  return api(path, { ...options, headers });
}

const holdError = (e) => String(e.message).replace(/^\d+ /, "").replace(/^\{"detail":"(.*)"\}$/, "$1");

function holdWatch() {   // started at the first unlock
  holdTouched = Date.now();
  if (holdWatching) return;
  holdWatching = true;
  for (const ev of ["pointerdown", "keydown", "scroll", "touchstart"]) {
    addEventListener(ev, () => { holdTouched = Date.now(); }, { passive: true, capture: true });
  }
  setInterval(holdIdleCheck, 15 * 1000);
  document.addEventListener("visibilitychange", holdIdleCheck);   // a phone coming back after a while
}

function holdIdleCheck() {
  if (holdPass && Date.now() - holdTouched > HOLD_IDLE_MS) holdRelock();
}

// Summary's arrow, folding (and the idle check): fold, drop the pass, redraw from the server's answer.
// With a pass, the card and the "For you" boxes are cleared at once, before any request: a phone coming back after
// 5 minutes may wait seconds for the network (or get no answer at all), and nothing may show meanwhile.
function holdRelock() {
  const token = holdPass;
  holdPass = null;
  summaryFolds.holdings?.(true);
  if (token) {
    lastHoldings = { ...(lastHoldings || {}), holdings: [], history: [], locked: true };
    summaryHoldings(lastHoldings);
    setHeld([]);   // news.js
    api("/api/holdings/lock", { method: "POST",   // not waited for: without the pass the next answer is locked anyway
      headers: { "Content-Type": "application/json", "X-Holdings-Pass": token } }).catch(() => {});
  }
  loadSummaryCard(SUMMARY_CARDS.find((c) => c.id === "holdings"));
}

// Summary's arrow, unfolding: a locked card asks for the password first; false (Cancel) keeps it folded
function holdUnfold() {
  return lastHoldings && lastHoldings.locked ? holdAsk() : Promise.resolve(true);
}

// The small password box. Resolves true once unlocked (the card redrawn with everything), false on Cancel
function holdAsk() {
  return new Promise((resolve) => {
    const box = el("dialog", "hold-lock");
    const form = el("form");
    const input = el("input", "hold-pw");
    Object.assign(input, { type: "password", required: true, autocomplete: "off" });
    input.setAttribute("aria-label", "Password");
    const msg = el("p", "hold-msg");
    msg.setAttribute("role", "alert");
    const cancel = el("button", "btn ghost", "Cancel");
    cancel.type = "button";
    const ok = el("button", "btn", "Unlock");
    ok.type = "submit";
    const buttons = el("div", "hold-lock-buttons");
    buttons.append(cancel, ok);
    form.append(el("h3", "fw-heading", "🔒 My holdings is locked"),
      el("p", "muted", "Type the password to see your amounts."), input, msg, buttons);
    box.append(form);
    let done = false;
    const finish = (opened) => {
      if (done) return;
      done = true;
      box.close();
      box.remove();
      resolve(opened);
    };
    cancel.addEventListener("click", () => finish(false));
    box.addEventListener("cancel", (e) => { e.preventDefault(); finish(false); });   // Esc
    box.addEventListener("click", (e) => { if (e.target === box) finish(false); });   // a tap outside the box
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      ok.disabled = true;
      msg.textContent = "";
      try {
        const r = await holdApi("/api/holdings/unlock", { method: "POST", body: { password: input.value } });
        holdPass = r.pass;
        if (holdPass) holdWatch();
        setHeld(r.holdings);
        if (lastHoldings) summaryHoldings({ ...lastHoldings, holdings: r.holdings, locked: false });
        finish(true);
        loadSummaryCard(SUMMARY_CARDS.find((c) => c.id === "holdings"));   // and its history, which needs the pass
      } catch (err) {
        msg.textContent = holdError(err);
        input.value = "";
        ok.disabled = false;
        input.focus();
      }
    });
    document.body.append(box);
    box.showModal();
    input.focus();
  });
}

// Locked: the card folded, with nothing in it but the lock, an Unlock button and the eye (which asks too)
function holdLockedView() {
  const open = el("button", "btn ghost hold-unlock", "Unlock");
  open.type = "button";
  open.addEventListener("click", async () => { if (await holdAsk()) summaryFolds.holdings?.(false); });
  const big = sumBig("Total value", "🔒 Locked", "muted", open);
  big.querySelector(".fw-kicker").append(holdEye(true));
  const view = el("div", "hold-view");
  view.append(big);
  return view;
}
