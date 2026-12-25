const $ = (id) => document.getElementById(id);
const show = (id) => { for (const s of document.querySelectorAll("section")) s.hidden = s.id !== id; };
const audio = new Audio();
let sound, ringing, frame, call;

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

function home(message = "") { show("home"); $("error").textContent = message; $("photo").value = ""; }

$("photo").addEventListener("change", async () => {
  const file = $("photo").files[0];
  if (!file) return;
  sound ??= new AudioContext(); sound.resume(); // allowed now, because of the tap
  $("error").textContent = "";
  try {
    const photo = await asJpeg(file);
    $("shot").src = URL.createObjectURL(photo); show("wait");
    const r = await fetch(`/api/page?title=${encodeURIComponent($("title").value)}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: photo });
    const answer = await r.json();
    if (!r.ok) throw new Error(answer.error);
    // Both recordings are here before it rings, so the call never stalls.
    for (const c of answer.clips) { const s = await fetch(c.src); if (!s.ok) throw new Error("The recording didn't arrive. Try again."); c.url = URL.createObjectURL(await s.blob()); }
    call = answer;
    for (const c of document.querySelectorAll(".caller")) c.textContent = call.title || "Your book";
    show("ring"); ring(); $("accept").focus();
  } catch (e) { home(e instanceof TypeError ? "Couldn't reach the app. Is it still running?" : e.message); }
});

$("accept").addEventListener("click", async () => {
  stopRing(); show("call");
  const began = Date.now();
  try {
    for (const clip of call.clips) await play(clip, began);
    hangUp();
  } catch { home("The sound couldn't play. Try again."); }
});

/** Plays one recording, with its words appearing about when they are said. */
function play(clip, began) {
  const p = document.createElement("span"), words = clip.text.split(" ");
  $("captions").replaceChildren(p);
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
function hangUp() {
  cancelAnimationFrame(frame); audio.onended = audio.onerror = null; audio.pause();
  const t = sound.currentTime + 0.25; for (const d of [0, 0.5, 1]) tone([425], t + d, 0.25, 0.08);
  $("stem").textContent = call.stem;
  $("where").textContent = call.page ? `The rest is on page ${call.page}.` : "The rest is in the book.";
  show("dead");
}
$("hangup").addEventListener("click", hangUp);
$("decline").addEventListener("click", () => { stopRing(); home(); });
$("again").addEventListener("click", () => home());
