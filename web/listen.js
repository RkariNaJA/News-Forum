// News Forum Listen: speaks a story's outlet, headline and key sentences (the reader's highlights). The natural
// voice made on this PC by the server (news/voice.py: /api/articles/{id}/listen, a WAV) when /api/voice says it is
// ready, else the browser's own voice (speechSynthesis). Nothing leaves this PC either way. One story at a time;
// finishing marks it read. Loaded after story-data.js, reader.js and news.js (whose card() adds listenButton) and
// before app.js; uses app.js's $, el, api and setFlag, feargreed.js's svg, reader.js's readerArticle and
// story-data.js's listenParts.
const hasSpeech = typeof speechSynthesis === "object" && typeof SpeechSynthesisUtterance === "function";
const player = typeof Audio === "function" ? new Audio() : null;   // one for the page: one story at a time
let naturalVoice = false;                                           // /api/voice said ready
const canListen = () => (naturalVoice && Boolean(player)) || hasSpeech;
const LISTEN_ICONS = { play: "M7 5v14l11-7z", stop: "M7 7h10v10H7z" };
let listening = null;   // {id, phase: "loading" | "speaking"} of the story being read out, or null
let listenToken = 0;    // bumped on every start and stop: a late answer or a cancelled sentence then does nothing

function listenButton(a) {
  const b = el("button", "icon-act listen");
  b.type = "button";
  b.dataset.listenId = a.id;
  b.hidden = !canListen();
  const icon = svg("svg", { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" });
  icon.append(svg("path", { d: LISTEN_ICONS.play }));
  b.append(icon, el("span"));
  fillListen(b);
  b.addEventListener("click", (e) => { e.stopPropagation(); toggleListen(a); });   // not the card's reader click
  return b;
}

const listenPhase = (id) => (listening && id != null && String(listening.id) === String(id) ? listening.phase : "");

function fillListen(b) {
  const phase = listenPhase(b.dataset.listenId);
  const title = phase ? "Stop listening (l)" : "Listen to the headline and key sentences (l)";
  // changed in place, not rebuilt: a click's target must stay inside the button while the event bubbles
  b.querySelector("path").setAttribute("d", phase ? LISTEN_ICONS.stop : LISTEN_ICONS.play);
  b.querySelector("span").textContent = phase === "loading" ? "Loading" : phase ? "Stop" : "Listen";
  b.classList.toggle("on", Boolean(phase));
  b.hidden = !canListen();
  b.title = title;
  b.setAttribute("aria-label", title.replace(/ \(\w\)$/, ""));
}

// Every Listen button on the page, and the reader's, show the current state
function syncListen() {
  document.querySelectorAll(".listen[data-listen-id]").forEach(fillListen);
  const rb = $("#reader-listen");
  if (!rb) return;
  const phase = listenPhase(typeof readerArticle === "object" && readerArticle ? readerArticle.id : null);
  rb.textContent = phase === "loading" ? "Loading…" : phase ? "■ Stop" : "▶ Listen";
  rb.hidden = !canListen();
  rb.classList.toggle("on", Boolean(phase));
}

function stopListening() {
  listenToken++;
  listening = null;
  if (hasSpeech) speechSynthesis.cancel();
  if (player && player.getAttribute("src")) { player.pause(); player.removeAttribute("src"); player.load(); }
  syncListen();
}

function finishListening(a) {
  listening = null;
  syncListen();
  if (!a.is_read) setFlag(a, "read", true);
}

// The browser's default voice if it speaks English, else its first English one (undefined: the browser picks)
function englishVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => /^en\b/i.test(v.lang));
  return voices.find((v) => v.default) || voices.find((v) => /^en-US/i.test(v.lang)) || voices[0];
}

// Start reading a story out, or stop it if it is the one playing. Not async: on the iPhone, Safari plays audio
// only when play() starts inside the tap itself.
function toggleListen(a) {
  if (!a || !canListen()) return;
  const same = listening && listening.id === a.id;
  stopListening();
  if (same) return;
  const token = listenToken;
  listening = { id: a.id, phase: "loading" };
  syncListen();
  if (naturalVoice && player) playNatural(a, token); else speakInBrowser(a, token);
}

// The server makes the audio (a second or two for a story it hasn't made yet); a 503 (no voice) falls back
function playNatural(a, token) {
  const fallBack = () => { if (token === listenToken) speakInBrowser(a, token); };
  player.onplaying = () => { if (token === listenToken && listening) { listening.phase = "speaking"; syncListen(); } };
  player.onended = () => { if (token === listenToken) finishListening(a); };
  player.onerror = fallBack;
  player.src = `/api/articles/${a.id}/listen`;
  player.play().catch((e) => { if (e.name !== "AbortError") fallBack(); });
}

async function speakInBrowser(a, token) {
  if (!hasSpeech) { listening = null; syncListen(); return; }
  let highlights = [];
  try {
    highlights = (await api(`/api/articles/${a.id}/detail`)).highlights || [];
  } catch (e) { console.error(e); }   // the feed's blurb will do
  if (token !== listenToken) return;  // stopped, or another story started, while this one loaded
  listening.phase = "speaking";
  syncListen();
  const voice = englishVoice(), parts = listenParts(a, highlights);
  parts.forEach((text, i) => {   // one sentence each: a natural pause between them, and no long-utterance cut-off
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice ? voice.lang : "en-US";
    if (voice) u.voice = voice;
    u.onerror = (e) => {
      if (token === listenToken && e.error !== "interrupted" && e.error !== "canceled") { listening = null; syncListen(); }
    };
    if (i === parts.length - 1) u.onend = () => { if (token === listenToken) finishListening(a); };
    speechSynthesis.speak(u);
  });
}

addEventListener("DOMContentLoaded", () => {   // after app.js, whose $ this uses
  const rb = $("#reader-listen");
  rb.hidden = !canListen();
  rb.addEventListener("click", () => toggleListen(readerArticle));
  api("/api/voice").then((v) => { naturalVoice = Boolean(v.ready); syncListen(); }, (e) => console.error(e));
  addEventListener("pagehide", stopListening);   // some browsers keep talking after the page has gone
});
