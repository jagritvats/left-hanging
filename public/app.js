import { isBlurry } from "/blur.js";

const $ = (id) => document.getElementById(id);
const show = (id) => { for (const s of document.querySelectorAll("section")) s.hidden = s.id !== id; };
const audio = new Audio();
let after = null, clock, lock, playing = false, blurred, sound, ringing, frame, call, mic, over, look;

/** Phones only allow sound that starts from a tap, and take it away again when the camera opens. So every tap wakes it. */
function wake() {
  sound ??= new AudioContext();
  if (sound.state !== "running") sound.resume().catch(() => {});
}
document.addEventListener("click", wake, true);
/** On an iPhone this decides whether the ring ignores the silent switch, and whether the microphone and the voice can take turns. */
const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* older phones */ } };
const stayAwake = async () => { try { lock = await navigator.wakeLock?.request("screen"); } catch { /* not allowed, or low battery */ } };
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !$("home").hidden) return;
  stayAwake(); sound?.resume().catch(() => {});
  if (playing && audio.paused) audio.play().catch(() => {}); // the phone stopped it when the screen went dark
});

const pixels = (c) => c.getContext("2d").getImageData(0, 0, c.width, c.height);
/** Any photo the browser can open, as a JPEG that isn't too big to send. Turned the right way up. */
async function asJpeg(file) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const draw = (side) => { const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); const x = c.getContext("2d", { willReadFrequently: side < 2000 }); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height); return c; };
    const blurry = isBlurry(pixels(draw(1600))), jpeg = await new Promise((ok, bad) => draw(2400).toBlob((b) => (b ? ok(b) : bad()), "image/jpeg", 0.9));
    return { jpeg, blurry };
  } catch { throw new Error("This browser can't open that photo. Try a JPEG."); } finally { URL.revokeObjectURL(img.src); }
}

function tone(pitches, at, length, volume) {
  for (const hz of pitches) {
    const o = sound.createOscillator(), g = sound.createGain();
    o.frequency.value = hz; g.gain.value = volume;
    o.connect(g).connect(sound.destination); o.start(at); o.stop(at + length);
  }
}
function ring() {
  wake();
  const once = () => { if (sound.state !== "running") return; const t = sound.currentTime; for (const d of [0, 0.6]) tone([400, 450], t + d, 0.4, 0.12); navigator.vibrate?.([400, 200, 400]); };
  once(); ringing = setInterval(once, 3000);
}
const stopRing = () => { clearInterval(ringing); navigator.vibrate?.(0); };

async function home(message = "") {
  show("home"); $("error").textContent = message; $("anyway").hidden = true; $("photo").value = "";
  lock?.release().catch(() => {}); lock = null;
  const me = await fetch("/api/me").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!me) return;
  const { last } = me;
  $("form").hidden = me.guest; $("signin").hidden = !me.guest; for (const x of document.querySelectorAll("[data-own]")) x.hidden = me.guest; $("myphone").hidden = !me.phone; $("rang").textContent = ""; $("last").hidden = !last;
  if (last) { $("last").textContent = `… ${last.tail} …`; if (!$("title").value) $("title").value = last.title; }
  $("score").hidden = !me.asked; $("score").textContent = `You have finished ${me.right} of ${me.asked} sentence${me.asked === 1 ? "" : "s"}.`;
}
/** A call the reader asked for earlier. The notification opens the page, and so may the reader. */
async function answerRinging() {
  if ($("home").hidden && $("dead").hidden) return;
  const waiting = await fetch("/api/ringing").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!waiting || ($("home").hidden && $("dead").hidden)) return;
  try { await incoming(waiting); } catch (e) { home(e.message); }
}
if (location.hash.length > 1) location.replace(`/login${location.hash}`); // a link that carries the password
else home().then(answerRinging);
navigator.serviceWorker?.register("/sw.js").catch(() => {});
navigator.serviceWorker?.addEventListener("message", answerRinging);
document.addEventListener("visibilitychange", () => { if (!document.hidden) answerRinging(); });
export const lang = () => document.querySelector("[name=lang]:checked").value;
$("form").addEventListener("submit", (e) => e.preventDefault());

$("photo").addEventListener("change", async () => {
  const file = $("photo").files[0];
  if (!file) return;
  wake(); $("error").textContent = ""; $("anyway").hidden = true;
  try {
    const { jpeg, blurry } = await asJpeg(file);
    if (!blurry) return await send(jpeg);
    await home("That photo looks blurred. Hold still, tap the page to focus, and try again."); blurred = jpeg; $("anyway").hidden = false;
  } catch (e) { home(e.message); }
});
$("anyway").addEventListener("click", () => send(blurred));

async function send(photo) {
  try {
    $("shot").src = URL.createObjectURL(photo); $("shot").hidden = false; $("soon").textContent = "Put the book down. It will ring in a moment."; show("wait"); stayAwake();
    const r = await fetch(`/api/page?lang=${lang()}&title=${encodeURIComponent($("title").value)}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: photo });
    if (r.status === 401) return location.reload();
    const answer = await r.json();
    if (!r.ok) throw new Error(answer.error);
    await incoming(answer);
  } catch (e) { home(e instanceof TypeError ? "Lost the connection. Keep this page open until it rings, and try again." : e.message); }
}

async function incoming(next) {
  // The recordings are here before it rings, so the call never stalls.
  await fetchClips(next.clips);
  call = next; look = []; after = null;
  for (const c of document.querySelectorAll(".caller")) c.textContent = call.caller || call.title || "Your book";
  session("playback"); stopRing(); show("ring"); ring(); $("accept").focus();
}

/** A call that needs no photo. */
export async function summon(path, ask, soon) {
  try {
    $("shot").hidden = true; $("soon").textContent = soon; show("wait"); stayAwake();
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ask) }), answer = await r.json();
    if (!r.ok) throw new Error(answer.error);
    await incoming(answer); return true;
  } catch (e) { home(e instanceof TypeError ? "Lost the connection. Try again." : e.message); }
}
const NEXT = "It is the next night. It will ring in a moment.";
const sample = (night, speaks) => summon(`/api/sample?lang=${speaks}&night=${night}`, null, night === 1 ? "You left this book open last night. It will ring in a moment." : NEXT);
$("sample").addEventListener("click", () => sample(1, lang()));
/** A real call, to the owner's own number. The page never learns the number. */
$("myphone").addEventListener("click", async (e) => {
  const night = e.target.dataset?.night, all = $("myphone").querySelectorAll("button"); if (!night) return;
  const say = (t) => { $("rang").textContent = t; }; for (const b of all) b.disabled = true; say("…");
  try { const r = await fetch(`/api/phone?lang=${lang()}&night=${night}`, { method: "POST" }); say(r.ok ? "Your phone will ring in a moment." : (await r.json()).error); }
  catch { say("Lost the connection. Your phone may still ring."); } finally { for (const b of all) b.disabled = false; }
});
$("tomorrow").addEventListener("click", () => (call.next ? summon(call.next.path, call.next.ask, NEXT) : sample(2, call.lang)));

const fetchClips = (clips) => Promise.all(clips.map(async (c) => { const s = await fetch(c.src); if (!s.ok) throw new Error("The recording didn't arrive. Try again."); c.url = URL.createObjectURL(await s.blob()); }));

/** Runs from the first word until the line goes dead, whoever is talking. */
function startClock() {
  const began = Date.now(), tell = () => { const s = Math.floor((Date.now() - began) / 1000); $("clock").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  tell(); clock = setInterval(tell, 250);
}

/** A twentieth of a second of nothing. Playing it during the tap lets the real recordings play later. */
const hush = URL.createObjectURL(new Blob([Uint8Array.from(atob("UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA="), (c) => c.charCodeAt(0)), new Uint8Array(400).fill(128)], { type: "audio/wav" }));

/** What the book makes of an answer, with its reply ready to play. A dropped connection gets one more try. */
async function reply(step, { type, body }) {
  const post = () => fetch(`/api/calls/${call.id}/${step}`, { method: "POST", headers: { "content-type": type }, body });
  const r = await post().catch(() => new Promise((ok) => setTimeout(ok, 800)).then(post)), a = await r.json();
  if (!r.ok) throw new Error(a.error);
  await fetchClips(a.clips); return a;
}

$("accept").addEventListener("click", async () => {
  audio.src = hush; audio.play().catch(() => {});
  stopRing(); show("call"); $("captions").replaceChildren(); $("clock").textContent = "0:00"; stayAwake();
  const mine = (over = { yes: false });
  try {
    // Asked for now, so the question isn't interrupted by a permission box.
    if (call.asks) { session("play-and-record"); mic = await navigator.mediaDevices?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => null); }
    if (mine.yes) { mic?.getTracks().forEach((t) => t.stop()); mic = null; return; } // hung up at the permission box
    startClock();
    let clips = call.clips, step = call.asks, you = "";
    for (;;) {
      for (const clip of clips) { await play(clip, you); if (mine.yes) return; if (clip.name !== "reading") you = ""; }
      if (!step) break;
      const a = await listen(step); if (mine.yes) return;
      $("turn").hidden = true;
      you = a.said; clips = a.clips; step = a.next; look = a.look;
    }
    after = fetch(`/api/calls/${call.id}/heard`, { method: "POST" }).then((r) => r.json()).catch(() => null);
    hangUp();
  } catch (e) { if (!mine.yes) { quiet(); home(e instanceof TypeError ? "The call was cut off. Try again." : e.message); } }
});

const PAUSE = { ask: 700, end: 1700 }; // after this much quiet, start judging; after this much, the turn is over

/**
 * The reader's turn. Ends after a pause, on "Done talking", or when they type instead.
 * What was said so far is judged at the first short pause. If they go on, that is thrown away; if not, the reply is ready sooner.
 */
function listen(step) {
  $("turn").hidden = false; $("typed").hidden = true; $("words").value = ""; $("done").hidden = $("type").hidden = $("listening").hidden = false; $("state").textContent = "Listening";
  return new Promise((ok, bad) => {
    const type = globalThis.MediaRecorder && ["audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
    let recorder, spare, timer, source, closed = false;
    const close = () => { closed = true; clearInterval(timer); source?.disconnect(); if (spare?.state === "recording") { spare.ondataavailable = null; spare.stop(); } $("level").style.transform = ""; };
    const answer = (x) => { $("state").textContent = "…"; reply(step, x).then(ok, bad); };
    const typing = () => { if (closed) return; close(); if (recorder?.state === "recording") { recorder.onstop = null; recorder.stop(); } $("listening").hidden = $("done").hidden = $("type").hidden = true; $("typed").hidden = false; $("words").focus(); }; // Android may keep the keyboard shut just after the microphone is refused, so the box also says to tap it
    $("typed").onsubmit = (e) => { e.preventDefault(); $("typed").hidden = true; $("listening").hidden = false; answer({ type: "text/plain", body: $("words").value }); };
    $("type").onclick = typing;
    if (!type || mic?.getAudioTracks()[0]?.readyState !== "live") return typing();
    mic.getAudioTracks()[0].onended = typing; // another call, or the phone took the microphone back

    const parts = [], meter = sound.createAnalyser(), wave = new Float32Array(1024), soFar = () => new Blob(parts, { type });
    source = sound.createMediaStreamSource(mic); meter.fftSize = 1024; source.connect(meter);
    recorder = new MediaRecorder(mic, { mimeType: type, audioBitsPerSecond: 48_000 });
    let spoke = 0, loud = 0, floor = 0.01, alive = false, early = null, tries = 0;
    // An iPhone can't hand over half a recording. There, a second recorder is finished off at the first pause instead.
    const whole = type === "audio/mp4"; spare = whole ? new MediaRecorder(mic, { mimeType: type, audioBitsPerSecond: 48_000 }) : null;
    const judge = () => {
      early = { heardAt: loud };
      if (!whole) return recorder.requestData();
      const mine = early; mine.result = new Promise((done) => { spare.ondataavailable = (e) => done(reply(step, { type, body: e.data }).catch(() => null)); }); spare.stop();
    };
    recorder.ondataavailable = (e) => { parts.push(e.data); if (!whole && early && !early.result) early.result = reply(step, { type, body: soFar() }).catch(() => null); };
    recorder.onstop = async () => {
      if (closed) return; close();
      // Silence is sent as nothing at all, so there's nothing to mishear.
      if (!spoke) return answer({ type, body: new Blob([], { type }) });
      const ready = early?.heardAt === loud ? await early.result : null;
      ready?.said ? ok(ready) : answer({ type, body: soFar() });
    };
    recorder.start(); spare?.start();
    const began = Date.now(), stop = () => { $("state").textContent = "…"; if (recorder.state === "recording") recorder.stop(); };
    $("done").onclick = () => { spoke ||= 1; stop(); };
    timer = setInterval(() => {
      meter.getFloatTimeDomainData(wave);
      const level = Math.sqrt(wave.reduce((a, x) => a + x * x, 0) / wave.length), now = Date.now();
      $("level").style.transform = `scale(${1 + Math.min(1.5, level * 12)})`;
      alive ||= level > 0;
      if (now - began > 28_000) return stop();
      // A meter that shows nothing at all is broken, not quiet. The recording may be fine, so the reader says when they're done.
      if (!alive) { if (now - began > 1500 && !spoke) { spoke = 1; $("state").textContent = "Listening. Tap “Done talking” when you finish."; } return; }
      if (now - began < 300) floor = Math.min(0.03, Math.max(floor, level * 1.5));
      else if (level > Math.max(0.015, floor)) { loud = now; if (spoke <= 1) spoke = now; }
      if (spoke > 1 && loud && now - loud > PAUSE.ask && early?.heardAt !== loud && tries < (whole ? 1 : 4) && recorder.state === "recording") { tries++; judge(); }
      if (loud ? now - loud > PAUSE.end : now - began > 9000) stop();
    }, 80);
  });
}

/** Plays one recording, with its words appearing about when they are said. */
function play(clip, you) {
  const p = document.createElement("span"), said = document.createElement("span"), words = clip.text.split(" ");
  said.className = "you"; said.textContent = you ? `You: ${you}` : ""; $("captions").replaceChildren(said, p);
  return new Promise((done, fail) => {
    const tick = () => {
      const part = audio.duration ? audio.currentTime / audio.duration : 0, upto = part * clip.text.length;
      let n = 0, len = 0; while (n < words.length && len <= upto) len += words[n++].length + 1;
      p.textContent = part ? words.slice(0, n).join(" ") : "";
      frame = requestAnimationFrame(tick);
    };
    const begin = () => audio.play().then(() => { $("resume").hidden = true; tick(); }, (e) => {
      if (e.name !== "NotAllowedError") return e.name === "AbortError" ? undefined : fail(e);
      $("resume").hidden = false; $("resume").onclick = begin; // the phone wants another tap
    });
    audio.onended = () => { playing = false; cancelAnimationFrame(frame); done(); };
    audio.onerror = () => fail(new Error("The sound couldn't play. Try again.")); audio.src = clip.url; playing = true;
    begin();
  });
}

/** The line goes dead: no goodbye, three flat beeps, and the unfinished sentence. */
function quiet() {
  if (over) over.yes = true;
  clearInterval(clock);
  playing = false; $("resume").hidden = true; cancelAnimationFrame(frame); audio.onended = audio.onerror = null; audio.pause(); session("playback");
  mic?.getTracks().forEach((t) => t.stop()); mic = null; $("turn").hidden = true;
}
function hangUp() {
  quiet();
  const t = sound.currentTime + 0.25; for (const d of [0, 0.5, 1]) tone([425], t + d, 0.25, 0.08);
  $("stem").textContent = call.stem;
  $("where").textContent = call.where ?? (call.page ? `The rest is on page ${call.page}.` : "The rest is in the book.");
  $("from").hidden = !call.from; if (call.from) { $("readon").textContent = `Read on: ${call.from.title}`; $("readon").href = call.from.url; $("credit").textContent = call.from.credit; $("licence").hidden = !call.from.licence; $("licence").href = call.from.licence ?? "#"; }
  $("look").hidden = !look.length;
  $("look").querySelector("ul").replaceChildren(...look.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
  $("book").hidden = $("tomorrow").hidden = $("later").hidden = true; $("pagetext").hidden = true; $("turnpage").hidden = false; $("set").textContent = "";
  show("dead");
  const ended = call;
  after?.then((r) => {
    if (!r || call !== ended) return;
    if (r.text) { $("turnpage").textContent = call.page ? `Turn to page ${call.page}` : "Turn the page"; $("book").hidden = false; pageText = r.text; }
    $("tomorrow").hidden = call.sample !== 1 && !call.next; $("later").hidden = false;
  });
}
let pageText = "";
$("turnpage").addEventListener("click", () => {
  const at = pageText.indexOf(call.stem) + call.stem.length, stop = /[.!?।]/.exec(pageText.slice(at)), end = at + (stop ? stop.index + 1 : 0);
  $("pagetext").replaceChildren(pageText.slice(0, at), Object.assign(document.createElement("mark"), { textContent: pageText.slice(at, end).trim() }), pageText.slice(end));
  $("pagetext").insertBefore(document.createTextNode(" "), $("pagetext").querySelector("mark"));
  $("turnpage").hidden = true; $("pagetext").hidden = false;
});

const at9 = (hour, day) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, 0, 0, 0); return d.getTime(); };
const TIMES = { minute: () => Date.now() + 60_000, evening: () => (at9(21, 0) > Date.now() ? at9(21, 0) : at9(21, 1)), morning: () => at9(9, 1) };
$("later").addEventListener("click", async (e) => {
  const pick = e.target.dataset?.in; if (!pick) return;
  const say = (t) => { $("set").textContent = t; };
  if (!("PushManager" in window) || !("Notification" in window)) return say(/iPhone|iPad/.test(navigator.userAgent) ? "On an iPhone, add this page to your Home Screen first and open it from there." : "This browser can't be rung.");
  try {
    if (await Notification.requestPermission() !== "granted") return say("Your phone is blocking notifications from this page, so it can't ring.");
    say("…");
    const sw = await navigator.serviceWorker.ready, { key } = await (await fetch("/api/ring")).json();
    const sub = (await sw.pushManager.getSubscription()) ?? await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const when = TIMES[pick](), r = await fetch("/api/ring", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ at: when, endpoint: sub.endpoint }) }), a = await r.json();
    say(r.ok ? `It will ring ${pick === "minute" ? "in a minute. Lock your phone and wait." : `${new Date(when).toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" })}.`}` : a.error);
  } catch { say("It couldn't be set. Try again."); }
});
$("forget").addEventListener("click", async () => {
  const r = await fetch("/api/forget", { method: "POST" }).then((x) => x.json().then((j) => (x.ok ? j : null))).catch(() => null);
  if (r) { $("title").value = ""; await home(); } $("forgot").textContent = r ? "Deleted." : "That didn't work. Try again.";
});
$("hangup").addEventListener("click", () => { look = []; after = null; hangUp(); });
$("decline").addEventListener("click", () => { stopRing(); home(); });
$("again").addEventListener("click", () => home());
