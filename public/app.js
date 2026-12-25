const $ = (id) => document.getElementById(id);
const show = (id) => { for (const s of document.querySelectorAll("section")) s.hidden = s.id !== id; };
const audio = new Audio();
let sound, ringing, frame, call, mic, over, look;

/** Any photo the browser can open, as a JPEG that isn't too big to send. Turned the right way up. */
async function asJpeg(file) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad()), "image/jpeg", 0.9));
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
  const once = () => { const t = sound.currentTime; for (const d of [0, 0.6]) tone([400, 450], t + d, 0.4, 0.12); navigator.vibrate?.([400, 200, 400]); };
  once(); ringing = setInterval(once, 3000);
}
const stopRing = () => { clearInterval(ringing); navigator.vibrate?.(0); };

async function home(message = "") {
  show("home"); $("error").textContent = message; $("photo").value = "";
  const last = await fetch("/api/last").then((r) => (r.status === 401 ? location.reload() : r.json())).catch(() => null);
  $("last").hidden = !last;
  if (last) { $("last").textContent = `… ${last.tail} …`; if (!$("title").value) $("title").value = last.title; }
}
home();
$("form").addEventListener("submit", (e) => e.preventDefault());

$("photo").addEventListener("change", async () => {
  const file = $("photo").files[0];
  if (!file) return;
  sound ??= new AudioContext(); sound.resume(); // allowed now, because of the tap
  $("error").textContent = "";
  try {
    const photo = await asJpeg(file);
    $("shot").src = URL.createObjectURL(photo); show("wait");
    const r = await fetch(`/api/page?title=${encodeURIComponent($("title").value)}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: photo });
    if (r.status === 401) return location.reload();
    const answer = await r.json();
    if (!r.ok) throw new Error(answer.error);
    // The recordings are here before it rings, so the call never stalls.
    await fetchClips(answer.clips);
    call = answer; look = [];
    for (const c of document.querySelectorAll(".caller")) c.textContent = call.title || "Your book";
    show("ring"); ring(); $("accept").focus();
  } catch (e) { home(e instanceof TypeError ? "Couldn't reach the app. Is it still running?" : e.message); }
});

const fetchClips = (clips) => Promise.all(clips.map(async (c) => { const s = await fetch(c.src); if (!s.ok) throw new Error("The recording didn't arrive. Try again."); c.url = URL.createObjectURL(await s.blob()); }));

$("accept").addEventListener("click", async () => {
  stopRing(); show("call"); $("captions").replaceChildren();
  const began = Date.now(), mine = (over = { yes: false });
  try {
    // Asked for now, so the question isn't interrupted by a permission box.
    if (call.asks) mic = await navigator.mediaDevices?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => null);
    let clips = call.clips, step = call.asks, you = "";
    for (;;) {
      for (const clip of clips) { await play(clip, began, you); if (mine.yes) return; if (clip.name !== "reading") you = ""; }
      if (!step) break;
      const heard = await listen(); if (mine.yes) return;
      $("state").textContent = "…";
      const r = await fetch(`/api/calls/${call.id}/${step}`, { method: "POST", headers: { "content-type": heard.type }, body: heard.body });
      const a = await r.json(); if (!r.ok) throw new Error(a.error);
      await fetchClips(a.clips); if (mine.yes) return;
      $("turn").hidden = true;
      you = a.said; clips = a.clips; step = a.next; look = a.look;
    }
    fetch(`/api/calls/${call.id}/heard`, { method: "POST" }).catch(() => {});
    hangUp();
  } catch (e) { if (!mine.yes) { quiet(); home(e instanceof TypeError ? "The call was cut off. Try again." : e.message); } }
});

/** The reader's turn. Ends after a pause, on "Done talking", or when they type instead. */
function listen() {
  $("turn").hidden = false; $("typed").hidden = true; $("words").value = ""; $("done").hidden = $("type").hidden = $("listening").hidden = false; $("state").textContent = "Listening";
  return new Promise((ok) => {
    const type = globalThis.MediaRecorder && ["audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
    let recorder, timer, finished = false;
    const finish = (x) => { if (finished) return; finished = true; clearInterval(timer); $("level").style.transform = ""; ok(x); };
    const typing = () => { clearInterval(timer); if (recorder?.state === "recording") { recorder.onstop = null; recorder.stop(); } $("listening").hidden = $("done").hidden = $("type").hidden = true; $("typed").hidden = false; $("words").focus(); };
    $("typed").onsubmit = (e) => { e.preventDefault(); $("typed").hidden = true; $("listening").hidden = false; finish({ type: "text/plain", body: $("words").value }); };
    $("type").onclick = typing;
    if (!mic || !type) return typing();

    const parts = [], source = sound.createMediaStreamSource(mic), meter = sound.createAnalyser(), wave = new Float32Array(1024);
    meter.fftSize = 1024; source.connect(meter);
    recorder = new MediaRecorder(mic, { mimeType: type });
    let spoke = 0, loud = 0, floor = 0.01;
    recorder.ondataavailable = (e) => parts.push(e.data);
    // Silence is sent as nothing at all, so there's nothing to mishear.
    recorder.onstop = () => { source.disconnect(); finish({ type, body: spoke ? new Blob(parts, { type }) : new Blob([], { type }) }); };
    recorder.start();
    const began = Date.now(), stop = () => { $("state").textContent = "…"; if (recorder.state === "recording") recorder.stop(); };
    $("done").onclick = () => { spoke ||= 1; stop(); };
    timer = setInterval(() => {
      meter.getFloatTimeDomainData(wave);
      const level = Math.sqrt(wave.reduce((a, x) => a + x * x, 0) / wave.length), now = Date.now();
      $("level").style.transform = `scale(${1 + Math.min(1.5, level * 12)})`;
      if (now - began < 300) floor = Math.min(0.03, Math.max(floor, level * 1.5));
      else if (level > Math.max(0.015, floor)) { loud = now; spoke ||= now; }
      if (spoke ? now - loud > 1700 : now - began > 9000) stop();
      if (now - began > 28_000) stop();
    }, 80);
  });
}

/** Plays one recording, with its words appearing about when they are said. */
function play(clip, began, you) {
  const p = document.createElement("span"), said = document.createElement("span"), words = clip.text.split(" ");
  said.className = "you"; said.textContent = you ? `You: ${you}` : ""; $("captions").replaceChildren(said, p);
  return new Promise((done, fail) => {
    const tick = () => {
      const part = audio.duration ? audio.currentTime / audio.duration : 0, upto = part * clip.text.length;
      let n = 0, len = 0; while (n < words.length && len <= upto) len += words[n++].length + 1;
      p.textContent = part ? words.slice(0, n).join(" ") : "";
      const s = Math.floor((Date.now() - began) / 1000); $("clock").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      frame = requestAnimationFrame(tick);
    };
    audio.onended = () => { cancelAnimationFrame(frame); done(); };
    audio.onerror = fail; audio.src = clip.url;
    audio.play().then(tick, fail);
  });
}

/** The line goes dead: no goodbye, three flat beeps, and the unfinished sentence. */
function quiet() {
  if (over) over.yes = true;
  cancelAnimationFrame(frame); audio.onended = audio.onerror = null; audio.pause();
  mic?.getTracks().forEach((t) => t.stop()); mic = null; $("turn").hidden = true;
}
function hangUp() {
  quiet();
  const t = sound.currentTime + 0.25; for (const d of [0, 0.5, 1]) tone([425], t + d, 0.25, 0.08);
  $("stem").textContent = call.stem;
  $("where").textContent = call.page ? `The rest is on page ${call.page}.` : "The rest is in the book.";
  $("look").hidden = !look.length;
  $("look").querySelector("ul").replaceChildren(...look.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
  show("dead");
}
$("hangup").addEventListener("click", () => { look = []; hangUp(); });
$("decline").addEventListener("click", () => { stopRing(); home(); });
$("again").addEventListener("click", () => home());
