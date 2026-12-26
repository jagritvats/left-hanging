// A real phone call through Twilio, to the owner's own number and no other. The number comes from a secret: never from a request, a log or the page.
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { answer } from "./answer.mjs";
import { LANGUAGES, languageOf } from "./lines.mjs";
import { prepareSample } from "./prepare.mjs";

const A_DAY = 10, RINGS = 25, LONGEST = 120; // calls, and seconds
const LIFE = 4 * 60_000; // how long a call's links work, from the moment it is placed: ringing, talking, and some room
const JUDGE = 3000; // Twilio's trial hangs up on a reply that takes five seconds, so a slow judge counts as unsure
const XML = "text/xml; charset=utf-8", TEXT = "text/plain", NUMBER = /^\+[1-9]\d{7,14}$/, SID = /^CA[0-9a-f]{32}$/;
const OVER = ["completed", "busy", "failed", "no-answer", "canceled"];
const WHY = { 20003: "Twilio refused the account SID or token.", 21210: "Twilio says TWILIO_FROM isn't a number of this account.", 21212: "Twilio says TWILIO_FROM isn't a number of this account.", 21215: "Twilio isn't allowed to call your country yet. Turn it on under Geo permissions.", 21219: "Verify your own number in Twilio first." };
const today = (at) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(at);
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** The four secrets, or null if any is missing or can't be right. Says which one, never what is in it. */
export function twilioFrom(env) {
  const [sid, token, from, to] = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM", "OWNER_PHONE"].map((n) => (env[n] ?? "").trim());
  if (!sid || !token || !from || !to) return null;
  const wrong = [!/^AC[0-9a-f]{32}$/.test(sid) && "TWILIO_ACCOUNT_SID", !NUMBER.test(from) && "TWILIO_FROM", !NUMBER.test(to) && "OWNER_PHONE"].filter(Boolean);
  if (wrong.length) { console.error(`No phone calls: ${wrong.join(" and ")} doesn't look right. Numbers start with + and the country code, with no spaces.`); return null; }
  return { sid, token, from, to };
}

/** What Twilio puts in X-Twilio-Signature for a form it posts: the address, then every name and value, sorted by name. */
export function signatureOf(token, url, form) {
  const p = new URLSearchParams(form), all = [...new Set(p.keys())].sort().flatMap((k) => [...new Set(p.getAll(k))].sort().map((v) => k + v));
  return createHmac("sha1", token).update(url + all.join("")).digest("base64");
}

/** Where Twilio can reach this app: the configured address, or the https one the signed-in reader is using. */
export function originFor(configured, req) {
  if (configured) return configured.replace(/\/+$/, "");
  const host = req.headers.host ?? "", https = (req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
  return https && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host) ? `https://${host}` : null;
}

export function createPhone({ twilio, origin, store, voice, judgeEnding, now = Date.now }) {
  const file = (id) => `phones/${id}.json`, read = (name) => { const kept = store.get(name); return kept && JSON.parse(kept.toString("utf8")); };
  const load = (id) => read(file(id)), save = (c) => store.put(file(c.id), JSON.stringify(c)), change = (id, x) => { const c = load(id); if (c) save(Object.assign(c, x)); return c; };
  const kept = () => store.list("phones").filter((f) => f.endsWith(".json")).map((f) => load(f.slice(0, -5))).filter(Boolean), live = (c) => !c.over && c.until > now();
  const count = () => { const c = read("phone-day.json"); return c?.day === today(now()) ? c.calls : 0; }, setCount = (calls) => store.put("phone-day.json", JSON.stringify({ day: today(now()), calls }));

  const mark = (c, clip) => createHmac("sha256", twilio.token).update(`sound ${c.id} ${clip} ${c.until}`).digest("base64url");
  const play = (c, clip) => `<Play>${c.origin}/phone/${c.id}/${clip}/${c.until}.${mark(c, clip)}.mp3</Play>`; // nothing in it needs escaping
  const say = (inside) => ({ status: 200, type: XML, content: `<?xml version="1.0" encoding="UTF-8"?><Response>${inside}</Response>` }), no = (status) => ({ status, type: TEXT, content: "No." });
  // Straight from the last word to a dead line.
  const last = (c, names) => say(!c ? "<Hangup/>" : `${names.map((n) => play(c, n)).join("")}<Hangup/>`);
  const first = (c) => (c.night === 1 ? last(c, c.open) : say(`<Gather input="speech" language="${languageOf(c.lang).code}" speechModel="experimental_conversations" speechTimeout="2" timeout="6" actionOnEmptyResult="true" method="POST" action="${c.origin}/phone/${c.id}/answer">${play(c, "opening")}</Gather><Hangup/>`));

  const answering = new Map(); // Twilio may send the same answer twice
  async function settle(c, said) {
    let timer; const slow = new Promise((_, bad) => { timer = setTimeout(() => bad(new Error("The judge took too long for a phone call.")), JUDGE); });
    const judge = (x) => Promise.race([judgeEnding(x), slow]);
    try { const r = await answer({ about: c.about }, "ending", said, { judgeEnding: judge }); return change(c.id, { open: ["opening", ...r.say], say: r.say }); } finally { clearTimeout(timer); slow.catch(() => {}); }
  }

  return {
    on: !!twilio,
    /** Rings the owner. Never tries twice: a request that got no answer may still have rung. */
    async ring(lang, night, req) {
      const refuse = (status, error) => ({ status, error });
      if (!twilio) return refuse(404, "Nothing here.");
      if (!Object.hasOwn(LANGUAGES, lang) || ![1, 2].includes(night)) return refuse(400, "There's no such call.");
      const at = originFor(origin, req); if (!at) return refuse(409, "Open the app by its https link first, so that Twilio can reach it.");
      if (kept().some(live)) return refuse(409, "It's already ringing you. Try again in a few minutes.");
      if (count() >= A_DAY) return refuse(429, `That's ${A_DAY} calls today. It can ring again tomorrow.`);
      for (const c of kept()) store.remove(file(c.id));
      // Taken before anything slow, so two taps can't ring twice.
      const id = randomUUID(); setCount(count() + 1); save({ id, until: now() + LIFE });
      const never = () => { store.remove(file(id)); setCount(Math.max(0, count() - 1)); };
      let r;
      try {
        const { clips, about } = await prepareSample(lang, night, { voice });
        const sounds = Object.fromEntries(Object.entries(clips).map(([name, c]) => [name, c.audio]));
        // `open` is what may be fetched so far. The replies, which give the ending away, join it once the answer is in.
        save({ id, lang, night, origin: at, until: now() + LIFE, sounds, open: night === 1 ? ["opening", "read"] : ["opening"], about: about && { ...about, ideas: [] } }); // one question is enough by phone
      } catch (e) { never(); throw e; }
      try {
        r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilio.sid}/Calls.json`, {
          method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { authorization: `Basic ${Buffer.from(`${twilio.sid}:${twilio.token}`).toString("base64")}` },
          body: new URLSearchParams({ To: twilio.to, From: twilio.from, Url: `${at}/phone/${id}/start`, Method: "POST", StatusCallback: `${at}/phone/${id}/ended`, StatusCallbackMethod: "POST", Timeout: RINGS, TimeLimit: LONGEST }),
        });
      } catch { r = null; }
      const told = (await r?.json().catch(() => null)) ?? {};
      if (r?.ok && SID.test(told.sid)) { const c = load(id); if (c && !c.sid) change(id, { sid: told.sid }); return { status: 200 }; }
      if (r?.status >= 400 && r.status < 500) {
        never(); const code = Number(told.code) || r.status; console.error(`Twilio refused the call (${code}).`); // its own message can have the number in it
        return refuse(502, WHY[code] ?? `Twilio refused the call (${code}).`);
      }
      return refuse(502, "Twilio didn't answer. Your phone may still ring.");
    },

    /** Everything under /phone/, which only Twilio uses. `body` reads the request. */
    async hook(method, path, body, signature) {
      // Either a step, or one recording: its name, when its link stops working, and the mark that makes it ours.
      const [, id, step, until, sent] = /^\/phone\/([0-9a-f-]{36})\/([a-z]+)(?:\/(\d{13})\.([\w-]{43})\.mp3)?$/.exec(path) ?? [], clip = step;
      const c = twilio && id && load(id); if (!c?.origin) return no(404);
      if (sent) return ["GET", "HEAD"].includes(method) && same(sent, mark(c, clip)) && Number(until) === c.until && live(c) && c.open.includes(clip) ? { status: 200, type: "audio/mpeg", content: store.get(`voice/${c.sounds[clip]}.mp3`) } : no(404);
      if (method !== "POST" || !["start", "answer", "ended"].includes(step)) return no(404);
      const form = (await body()).toString("utf8"), p = new URLSearchParams(form), sid = p.get("CallSid") ?? "";
      if (!same(signature ?? "", signatureOf(twilio.token, c.origin + path, form))) { console.error("A phone request had the wrong signature."); return no(403); }
      // Twilio can be quicker than its own reply to `ring`. The first signed request for this call then says which one it is.
      const known = load(id); if (!known || p.get("AccountSid") !== twilio.sid || !SID.test(sid) || (known.sid && known.sid !== sid)) return no(403);
      if (!known.sid) change(id, { sid });
      if (step === "ended") { if (OVER.includes(p.get("CallStatus"))) change(id, { over: true }); return { status: 204, type: TEXT, content: "" }; }
      if (!live(known)) return say("<Hangup/>");
      if (step === "start") return first(known);
      if (known.night !== 2) return no(404);
      if (known.say) return last(known, known.say);
      if (!answering.has(id)) answering.set(id, settle(known, (p.get("SpeechResult") ?? "").trim().slice(0, 1500)).finally(() => answering.delete(id)));
      const done = await answering.get(id); return last(done, done?.say);
    },
  };
}
