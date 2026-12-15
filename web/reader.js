// Reader pop-up: a story's full text with its key sentences highlighted. Loaded before app.js, whose
// helpers ($, el, api, store, safeUrl, timeAgo, setFlag, CATEGORY_LABEL) it uses only when called.
// keys.js reads readerArticle and calls openReader() for j/k/s/o inside the pop-up.
let readerToken = 0;
let readerArticle = null;

function fullDate(iso) {
  return new Date(iso).toLocaleString(undefined,
    { weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function setReaderSave() {
  const b = $("#reader-save");
  const on = readerArticle && readerArticle.saved;
  b.textContent = on ? "★ Saved" : "☆ Save";
  b.classList.toggle("on", !!on);
}

// ---- key-sentence highlighting (built from DOM nodes, never innerHTML) ----
let readerParas = [];
let readerMarks = [];   // the story's key sentences, in reading order, exactly as written

function highlightsOn() { return store("highlights") !== "0"; }

function fillParagraphs(paragraphs, marks = readerMarks) {
  readerParas = paragraphs;
  readerMarks = marks;
  const on = highlightsOn();
  $("#reader-text").replaceChildren(...paragraphs.map((text) => {
    const p = el("p");
    let last = 0;
    if (on) for (const sentence of marks) {
      const i = text.indexOf(sentence, last);
      if (i < 0) continue;
      if (i > last) p.append(text.slice(last, i));
      p.append(el("mark", "key", sentence));
      last = i + sentence.length;
    }
    p.append(text.slice(last));
    return p;
  }));
}

function showImage(url) {
  const img = $("#reader-image");
  const safe = safeUrl(url);
  img.hidden = !safe;
  if (safe && img.src !== safe) img.src = safe;
  if (!safe) img.removeAttribute("src");
}

async function openReader(a, retry = false) {
  const token = ++readerToken;
  readerArticle = a;
  const dlg = $("#reader");

  // Header straight from the list data, so the pop-up opens instantly.
  $("#reader-meta").replaceChildren(
    el("span", `tag ${a.category}`, CATEGORY_LABEL[a.category]), el("span", null, "·"),
    el("span", "src", a.source), el("span", null, "·"), el("span", null, timeAgo(a.published)));
  $("#reader-title").textContent = a.title;
  $("#reader-byline").textContent = fullDate(a.published);
  $("#reader-tags").replaceChildren();
  showImage(a.image);
  const notice = $("#reader-notice");
  notice.hidden = false;
  notice.className = "reader-notice loading";
  notice.textContent = `Loading the full story from ${a.source}…`;
  fillParagraphs(a.summary ? [a.summary] : [], []);
  const open = $("#reader-open");
  const href = safeUrl(a.link);
  if (href) open.href = href; else open.removeAttribute("href");
  open.textContent = `Read on ${a.source} ↗`;
  setReaderSave();
  if (typeof syncListen === "function") syncListen();   // listen.js: this story's Listen state
  if (!dlg.open) dlg.showModal();
  dlg.querySelector(".reader-body").scrollTop = 0;
  if (!a.is_read) setFlag(a, "read", true);

  let data;
  try {
    data = await api(`/api/articles/${a.id}/detail${retry ? "?retry=true" : ""}`);
  } catch (e) {
    if (token !== readerToken) return;
    notice.className = "reader-notice";
    notice.textContent = "Couldn't load the details: " + e.message;
    return;
  }
  if (token !== readerToken) return; // the user opened another story meanwhile

  const art = data.article, rd = data.reader;
  const author = (rd.ok && rd.author) || art.author;
  $("#reader-byline").textContent = [author ? `By ${author}` : null, fullDate(art.published)].filter(Boolean).join(" · ");
  $("#reader-tags").replaceChildren(...(art.tags || []).map((t) => el("span", "chip", t)));
  showImage((rd.ok && rd.image) || art.image);

  const marks = data.highlights || [];
  if (rd.ok) {
    notice.hidden = true;
    fillParagraphs(rd.paragraphs, marks);
    return;
  }
  const fallback = data.feed_text.length ? data.feed_text : (art.summary ? [art.summary] : []);
  fillParagraphs(fallback, marks);
  notice.className = "reader-notice";
  notice.replaceChildren(
    el("strong", null, "Full story not available here. "),
    el("span", null, `${rd.error}. Showing what ${art.source}'s feed provides — use the button below for the whole article. `));
  const again = el("button", "linkish", "Try again");
  again.type = "button";
  again.addEventListener("click", () => openReader(a, true));
  notice.append(again);
}

function closeReader() {
  readerToken++;
  $("#reader").close();
}

// Called from init() in app.js.
function initReader() {
  $("#reader-close").addEventListener("click", closeReader);
  $("#reader").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeReader(); }); // backdrop
  $("#reader").addEventListener("cancel", () => { readerToken++; }); // Esc
  $("#reader-hl").checked = highlightsOn();
  $("#reader-hl").addEventListener("change", (e) => {
    store("highlights", e.target.checked ? "1" : "0");
    fillParagraphs(readerParas, readerMarks);
  });
  $("#reader-save").addEventListener("click", async () => {
    if (!readerArticle) return;
    await setFlag(readerArticle, "saved", !readerArticle.saved);
    setReaderSave();
  });
}
