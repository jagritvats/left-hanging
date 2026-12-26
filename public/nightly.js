// "Shall it ring you?": every night, once later, or a reminder in the reader's own calendar. It is on the first page and after a call.
import { nightlyFile } from "/ics.js";

const $ = (id) => document.getElementById(id), zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const canRing = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const WHY = apple && !installed
  ? "An iPhone only lets a page ring from the Home Screen. Tap Share, then Add to Home Screen, and open the book from there. It starts empty: take a call in it first. Or use your calendar, which works from here."
  : "This browser can’t be rung, but your calendar can remind you.";
const clock = (time) => new Date(`2000-01-01T${time}`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const which = (at) => { const midnight = new Date().setHours(0, 0, 0, 0), days = Math.floor((at - midnight) / 86_400_000); return days < 1 ? "tonight" : days < 2 ? "tomorrow" : new Date(at).toLocaleDateString([], { weekday: "long" }); };

const post = async (path, x) => { const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }), a = await r.json(); if (!r.ok) throw new Error(a.error); return a; };
/** Where this browser can be rung. Asks the reader the first time. */
async function endpoint() {
  if (await Notification.requestPermission() !== "granted") throw new Error("Your phone is blocking notifications from this page, so it can’t ring. Your calendar still can.");
  const sw = await navigator.serviceWorker.ready, { key } = await (await fetch("/api/ring")).json();
  return ((await sw.pushManager.getSubscription()) ?? await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).endpoint;
}

function panel(root, atHome) {
  root.append($("nights").content.cloneNode(true));
  const part = (name) => root.querySelector(`.${name}`), say = (t) => { part("said").textContent = t; }, time = root.querySelector("input");
  let set = null, changing = false; part("why").textContent = WHY;
  const draw = () => {
    const on = set?.at;
    part("state").textContent = on ? `It rings every night at ${clock(set.time)}. Next: ${which(set.at)}.` : set?.stopped === "quiet" ? "It rang five nights and nobody picked up, so it stopped. Set it again when you like." : set?.stopped ? "Your phone stopped taking its calls. Set it again." : atHome ? "Shall it ring every night?" : "Shall it ring you?";
    part("every").hidden = !!on && !changing; part("ringme").hidden = !canRing; part("ringme").textContent = on ? "Save" : "Ring me";
    part("manage").hidden = !on || changing; part("once").hidden = atHome || !canRing || !!on; part("why").hidden = canRing;
    if (set?.time && !changing) time.value = set.time;
    root.querySelector("[data-in=evening]").hidden = at9(21, 0) <= Date.now();
  };
  const attempt = async (what) => { say("…"); try { say(await what() ?? ""); } catch (e) { say(e instanceof TypeError || e.name === "AbortError" ? "It couldn’t be set. Try again." : e.message); } draw(); };
  part("every").onsubmit = (e) => { e.preventDefault(); if (canRing) attempt(async () => { set = await post("/api/nightly", { time: time.value, zone: zone(), endpoint: await endpoint() }); changing = false; }); };
  part("change").onclick = () => { changing = true; say(""); draw(); time.focus(); };
  part("off").onclick = () => attempt(async () => { await post("/api/nightly", { off: true }); set = null; return "It won’t ring."; });
  part("calendar").onclick = () => {
    if (!time.value) return time.focus();
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([nightlyFile({ time: time.value, url: `${location.origin}/?call` })], { type: "text/calendar" })), download: "left-hanging.ics" });
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    say("Open the file to add it. The link in it makes your book ring.");
  };
  part("once").onclick = (e) => {
    const pick = e.target.closest("button")?.dataset.in; if (!pick) return;
    attempt(async () => { const at = TIMES[pick](); await post("/api/ring", { at, endpoint: await endpoint() }); return pick === "minute" ? "It will ring in a minute. Lock your phone and wait." : `It will ring ${which(at)} at ${new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`; });
  };
  return (me) => { set = me.nightly; changing = false; say(""); draw(); };
}
const at9 = (hour, days) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.getTime(); };
const TIMES = { minute: () => Date.now() + 60_000, evening: () => at9(21, 0), morning: () => at9(9, 1) };

const home = panel($("nightly"), true), later = panel($("later"), false);
document.addEventListener("home", async ({ detail: me }) => {
  $("nightly").hidden = !me.calls; home(me);
  // The reader may have travelled, or the browser may have a new address for its calls.
  if (!me.nightly?.at || !canRing || Notification.permission !== "granted") return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  const now = await post("/api/nightly", { zone: zone(), endpoint: sub?.endpoint }).catch(() => null); if (now?.at !== me.nightly.at && now) home({ nightly: now });
});
document.addEventListener("dead", async () => { const me = await fetch("/api/me").then((r) => r.json()).catch(() => null); if (me) later(me); });
