// News Forum: the History chart on Summary's My holdings card. One point a day, saved by the server
// (news/history.py, GET /api/holdings/history): the total value, and the total paid when every holding has one, so a
// jump in both lines is buying more and a move in value alone is the market. Loaded after holdings.js and before
// summary.js; uses app.js's el, feargreed.js's svg, holdings.js's maskBaht, wholeBaht and signedPct, and summary.js's
// sumNote and signedBaht at run time. historyPaths() is also a Node module for tests/js/holdings-history.test.js.
const HIST_W = 600, HIST_H = 120;   // the chart's own units; it is stretched to the card's width
const HIST_PAD = 1 / 8;   // room left above and below the value line, as a share of its own range
const HIST_DOTS = 31;     // up to this many days, each one gets a dot on the value line

const histTime = (day) => Date.parse(`${day}T00:00:00Z`);

// days: [{day, value, paid}], oldest first. The two lines' SVG paths in a w × h box, x by date (a day the app was off
// is bridged). y fits the value line, with HIST_PAD spare above and below, so its moves fill the chart. The paid line
// widens that range when it is close, up to twice the value's own height; farther off it isn't drawn (paid null) and
// paidOff says "above" or "below", so a paid total far from today's value can't flatten the value line into an edge.
// paid is also null when no day has one, and a day without one breaks that line. dots: a dot per day (zero-length
// segments, drawn round by the stroke), or null past HIST_DOTS days. min / max: the value's lowest and highest.
function historyPaths(days, w = HIST_W, h = HIST_H) {
  const values = days.map((d) => d.value);
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || Math.max(1, Math.abs(max) * 0.01);   // a flat line sits in the middle
  const pad = span * HIST_PAD;
  let lo = (max === min ? min - span / 2 : min) - pad, hi = lo + span + 2 * pad;
  const paids = days.filter((d) => d.paid).map((d) => d.paid);
  let paidOff = null;
  if (paids.length) {
    const pLo = Math.min(lo, Math.min(...paids) - pad), pHi = Math.max(hi, Math.max(...paids) + pad);
    if (pHi - pLo <= 2 * (hi - lo)) [lo, hi] = [pLo, pHi];
    else paidOff = paids[paids.length - 1] > hi ? "above" : "below";
  }
  const t0 = histTime(days[0].day), t1 = histTime(days[days.length - 1].day);
  const x = (d) => (t1 > t0 ? (histTime(d.day) - t0) / (t1 - t0) * w : w / 2);
  const y = (v) => h - (v - lo) / (hi - lo) * h;
  const line = (key) => {
    let path = "", pen = false;
    for (const d of days) {
      if (!d[key]) { pen = false; continue; }
      path += `${pen ? "L" : "M"}${x(d).toFixed(1)},${y(d[key]).toFixed(1)}`;
      pen = true;
    }
    return path;
  };
  const dots = days.length <= HIST_DOTS
    ? days.map((d) => `M${x(d).toFixed(1)},${y(d.value).toFixed(1)}h0`).join("") : null;
  return { value: line("value"), paid: paids.length && !paidOff ? line("paid") : null, paidOff, dots, min, max, x };
}

if (typeof module === "object") module.exports = { historyPaths };

// ---- the chart (browser only) ----
const histDay = (day, opts = { day: "numeric", month: "short" }) =>
  new Date(histTime(day)).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });

function historyView(days) {
  if (!days || !days.length) return null;
  const box = el("div", "hold-history");
  const head = el("div", "hold-history-head");
  const readout = el("span", "hold-history-read");
  head.append(el("span", "fw-kicker", "History"), readout);
  box.append(head);
  const first = days[0], last = days[days.length - 1];
  if (days.length < 2) {
    readout.textContent = `${histDay(first.day)}: ${maskBaht(wholeBaht(first.value))}`;
    box.append(sumNote("The server saves your total once a day while the app runs; the chart starts with the second day."));
    return box;
  }
  const p = historyPaths(days);
  const change = last.value - first.value;
  const summary = `Since ${histDay(first.day)}: ${maskBaht(signedBaht(Math.round(change)))}`
    + ` (${signedPct(change / first.value * 100, 1)})`;
  readout.textContent = summary;
  const chart = svg("svg", { viewBox: `0 0 ${HIST_W} ${HIST_H}`, preserveAspectRatio: "none", class: "hold-chart",
    role: "img", "aria-label": `My holdings' value over ${days.length} days. ${summary}` });
  const stroke = { "vector-effect": "non-scaling-stroke", fill: "none" };
  if (p.paid) chart.append(svg("path", { d: p.paid, class: "hold-line-paid", ...stroke }));
  chart.append(svg("path", { d: p.value, class: "hold-line-value", ...stroke }));
  if (p.dots) chart.append(svg("path", { d: p.dots, class: "hold-dots", ...stroke }));
  const cross = svg("line", { y1: 0, y2: HIST_H, class: "hold-cross", "vector-effect": "non-scaling-stroke",
    visibility: "hidden" });
  chart.append(cross);
  chart.addEventListener("pointermove", (e) => {   // the day under the pointer, in the readout
    const r = chart.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width * HIST_W;
    const d = days.reduce((best, x) => (Math.abs(p.x(x) - px) < Math.abs(p.x(best) - px) ? x : best));
    cross.setAttribute("x1", p.x(d));
    cross.setAttribute("x2", p.x(d));
    cross.setAttribute("visibility", "visible");
    readout.textContent = `${histDay(d.day, { weekday: "short", day: "numeric", month: "short" })}: `
      + `${maskBaht(wholeBaht(d.value))}${d.paid ? ` · paid ${maskBaht(wholeBaht(d.paid))}` : ""}`;
  });
  chart.addEventListener("pointerleave", () => {
    cross.setAttribute("visibility", "hidden");
    readout.textContent = summary;
  });
  const foot = el("div", "hold-history-foot muted");
  const legend = el("span", "hold-legend");
  const key = (kind, label) => {   // a key and its label, kept on one line when the legend wraps on a phone
    const item = el("span", "hold-legend-item");
    item.append(el("i", `hold-key ${kind}`), label);
    return item;
  };
  legend.append(key("value", "Value"));
  if (p.paid) legend.append(key("paid", "Paid"));
  else if (p.paidOff) {   // too far from the value to draw: say what it is and where
    const paid = days.findLast((d) => d.paid).paid;
    legend.append(key("paid", `Paid ${maskBaht(wholeBaht(paid))} (${p.paidOff} the chart)`));
  }
  const middle = el("span", "hold-history-mid");
  middle.append(legend, el("span", null, `low ${maskBaht(wholeBaht(p.min))} · high ${maskBaht(wholeBaht(p.max))}`));
  foot.append(el("span", null, histDay(first.day)), middle, el("span", null, histDay(last.day)));
  box.append(chart, foot);
  return box;
}
