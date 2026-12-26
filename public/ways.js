// The other ways a book can find you.
import { lang, summon } from "/app.js";
import { readClippings, readHighlight, readShelf, trimTo } from "/found.js";

const $ = (id) => document.getElementById(id), SOON = "Leave the phone alone for a moment.";
$("stray").addEventListener("click", () => summon("/api/stray", { lang: lang(), night: 1 }, SOON));

/** Whatever was found is shown first, to be put right by the reader. */
function offer({ quote, title }) {
  $("quoted").open = true; $("quote").value = trimTo(quote); $("quotetitle").value = title;
  $("quoted").scrollIntoView({ block: "start" });
}
$("quote").addEventListener("paste", (e) => {
  const f = readHighlight(e.clipboardData?.getData("text/plain"), $("quotetitle").value);
  if ($("quote").value.trim() || !f.quote) return; // pasted into something already there
  e.preventDefault(); $("quote").value = f.quote; $("quotetitle").value = f.title;
});
$("quoteform").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (await summon("/api/quote", { quote: $("quote").value, title: $("quotetitle").value }, SOON)) { $("quoteform").reset(); $("quoted").open = false; }
});

let clippings = [];
$("clipfile").addEventListener("change", async () => {
  const file = $("clipfile").files[0]; if (!file) return;
  clippings = readClippings(await file.text().catch(() => "")); $("clipfile").value = ""; $("clips").hidden = !clippings.length;
  $("clipnote").textContent = clippings.length ? "Choose one. Only that one is sent." : "There are no highlights in that file.";
  $("clipbook").replaceChildren(...[...new Set(clippings.map((c) => c.title))].map((t) => new Option(t))); listClips();
});
function listClips() {
  $("clips").querySelector("ul").replaceChildren(...clippings.filter((c) => c.title === $("clipbook").value).slice(0, 200).map((c) => {
    const li = document.createElement("li"), b = Object.assign(document.createElement("button"), { type: "button", textContent: c.quote }); b.onclick = () => offer(c); li.append(b); return li;
  }));
}
$("clipbook").addEventListener("change", listClips);

$("sampleshelf").addEventListener("click", () => summon("/api/shelf/sample", { lang: lang() }, "A made-up shelf. The book that has waited longest is looking for your number."));
$("shelffile").addEventListener("change", async () => {
  const file = $("shelffile").files[0]; if (!file) return;
  const shelf = readShelf(await file.text().catch(() => "")); $("shelffile").value = "";
  $("shelfnote").textContent = !shelf ? "That isn't a Goodreads library export." : shelf.length ? "" : "Nothing on it is waiting to be read. Well done.";
  if (shelf?.length) summon("/api/shelf", { title: shelf[0].title, added: shelf[0].added, lang: lang() }, `${shelf.length === 1 ? "One book is" : `${shelf.length} books are`} waiting. The one that has waited longest is looking for your number.`);
});

// Shared from another app. It is taken out of the address at once, and waits here if the reader has to sign in first.
const shared = new URLSearchParams(location.search);
if (["st", "sx", "su"].some((k) => shared.has(k))) {
  history.replaceState(null, "", "/");
  try { sessionStorage.shared = JSON.stringify(readHighlight(shared.get("sx") ?? "", shared.get("st") ?? "")); } catch { /* private window */ }
}
if (sessionStorage.shared) fetch("/api/me").then((r) => r.json()).then((me) => {
  if (me.guest) { $("error").textContent = "Your highlight is waiting. Sign in with the password, and it can ring."; return; }
  const kept = JSON.parse(sessionStorage.shared); delete sessionStorage.shared; offer(kept);
}).catch(() => {});
