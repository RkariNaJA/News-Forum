// News Forum feed health and Source status: the health dot in the strip, the Source status pop-up, and the
// click-outside-to-close helper the pop-ups share. Loaded just before app.js, which calls checkHealth,
// showStatus and closeOnBackdrop; uses app.js's $, el, api, timeAgo and CATEGORY_LABEL at run time.

// ---- feed health: a feed is a problem when its last fetch failed or brought back no stories ----
function feedProblem(f) {
  if (f.error) return f.last_ok ? `${f.error} (last worked ${timeAgo(f.last_ok)})` : f.error;
  if (f.last_fetch && !f.last_count) return "Feed returned no stories";
  return null;
}

let feedList = [];

async function checkHealth() {
  try { feedList = (await api("/api/status")).feeds; } catch (e) { console.error(e); return; }
  const bad = feedList.filter(feedProblem).length;
  const h = $("#health");
  h.hidden = false;
  h.classList.toggle("bad", bad > 0);
  const label = bad ? `${bad} source${bad > 1 ? "s" : ""} down` : `${feedList.length} sources OK`;
  h.replaceChildren("● ", el("span", "health-label", label));   // a phone shows the dot only
  h.setAttribute("aria-label", label);
  h.title = `${label}. ` + (bad ? "Some feeds failed on the last refresh. Click for details." : "Every feed worked on the last refresh");
}

// Close a pop-up when a click starts and ends outside its box (on the dimmed page). The dialog's own padding
// counts as inside, and a text selection dragged out of the box doesn't close it.
function closeOnBackdrop(dialog) {
  const outside = (e) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let downOutside = false;
  dialog.addEventListener("pointerdown", (e) => { downOutside = e.target === dialog && outside(e); });
  dialog.addEventListener("click", (e) => {
    if (downOutside && e.target === dialog && outside(e)) dialog.close();
    downOutside = false;
  });
}

// Source status: one summary line, the failing sources with their reasons, then each section's sources as
// small labels (dot, name, stories) instead of a 25-row table; a label's tooltip has its last fetch.
async function showStatus() {
  await checkHealth();
  const rows = feedList.map((f) => ({ f, problem: feedProblem(f) }));
  const bad = rows.filter((r) => r.problem), newest = rows.map((r) => r.f.last_fetch).filter(Boolean).sort().pop();
  $("#status-summary").textContent = (bad.length ? `${bad.length} of ${rows.length} sources down` : `All ${rows.length} sources OK`)
    + (newest ? ` · fetched ${timeAgo(newest)}` : " · not fetched yet");
  $("#status-problems").hidden = !bad.length;
  $("#status-problems").replaceChildren(...bad.map(({ f, problem }) => {
    const li = el("li", "bad", `● ${f.name}`);
    li.append(el("span", "muted", ` · ${CATEGORY_LABEL[f.category]}: `), el("span", null, problem));
    return li;
  }));
  $("#status-groups").replaceChildren(...Object.keys(CATEGORY_LABEL).map((cat) => {
    const feeds = rows.filter((r) => r.f.category === cat);
    if (!feeds.length) return "";
    const sec = el("section", "status-group");
    const h = el("h3", null, CATEGORY_LABEL[cat]);
    h.append(el("span", "muted", ` ${feeds.length - feeds.filter((r) => r.problem).length}/${feeds.length} OK`));
    const list = el("div", "src-list");
    for (const { f, problem } of feeds) {
      const chip = el("span", `src ${problem ? "bad" : f.last_fetch ? "ok" : "muted"}`, "● ");
      chip.append(el("span", "src-name", f.name), el("span", "src-n", String(f.last_count ?? 0)));
      chip.title = `${f.name} · ${problem || (f.last_fetch ? "OK" : "not fetched yet")}`
        + (f.last_fetch ? ` · last fetch ${timeAgo(f.last_fetch)} · ${f.last_count ?? 0} stories` : "");
      list.append(chip);
    }
    sec.append(h, list);
    return sec;
  }));
  if (!$("#status-dialog").open) $("#status-dialog").showModal();
}
