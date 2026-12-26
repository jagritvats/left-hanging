// The other ways a book can find you.
import { lang, summon } from "/app.js";
import { readHighlight } from "/found.js";

const $ = (id) => document.getElementById(id), SOON = "Leave the phone alone for a moment.";
$("stray").addEventListener("click", () => summon("/api/stray", { lang: lang(), night: 1 }, SOON));

/** Whatever was found is shown first, to be put right by the reader. */
function offer({ quote, title }) {
  $("quoted").open = true; $("quote").value = quote; $("quotetitle").value = title;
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
