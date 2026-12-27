// The app itself, wherever it runs. `store` keeps its files and `page` gives it the ones in public/.
import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import * as sarvam from "./sarvam.mjs";
import { prepare, prepareRecall, prepareSample, Unreadable } from "./prepare.mjs";
import { tailOf } from "./tail.mjs";
import { answer } from "./answer.mjs";
import { OverBudget } from "./budget.mjs";
import { addressOf, createDoor, createLimit, isGuest } from "./door.mjs";
import { LANGUAGES, languageOf } from "./lines.mjs";
import { createPush, pushable } from "./push.mjs";
import { createPhone } from "./phone.mjs";
import { CALLERS } from "./callers.mjs";
import { createNights, inARow, isTime, isZone } from "./nightly.mjs";
import { askedOf, keptOf, toAsk } from "./kept.mjs";

const HTML = "text/html; charset=utf-8", JS = "text/javascript";
const FILES = { "/": ["index.html", HTML], "/login": ["login.html", HTML], "/app.js": ["app.js", JS], "/blur.js": ["blur.js", JS], "/login.js": ["login.js", JS], "/nightly.js": ["nightly.js", JS], "/kept.js": ["kept.js", JS], "/ics.js": ["ics.js", JS], "/ways.js": ["ways.js", JS], "/found.js": ["found.js", JS], "/ways.css": ["ways.css", "text/css"], "/sw.js": ["sw.js", JS], "/style.css": ["style.css", "text/css"], "/app.webmanifest": ["app.webmanifest", "application/manifest+json"], "/icon.svg": ["icon.svg", "image/svg+xml"], "/favicon.ico": ["icon.svg", "image/svg+xml"], "/icon-192.png": ["icon-192.png", "image/png"], "/icon-512.png": ["icon-512.png", "image/png"] };
const WHOLE_CALL = 7; // rupees left before a new call starts, so that one that starts can finish
const SAFE = { "x-content-type-options": "nosniff", "cache-control": "no-store", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; connect-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
const MAX_PHOTO = 10 * 1024 * 1024, MAX_SOUND = 3 * 1024 * 1024;
const SOUNDS = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav"];
const WEEK = 7 * 86_400_000, HOUR = 3_600_000;

class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }

async function body(req, max) {
  const parts = []; let size = 0;
  for await (const p of req) { if ((size += p.length) > max) throw new Unreadable("That is too large to send."); parts.push(p); }
  return Buffer.concat(parts);
}

export function createApp({ speak, listen, store, page, budget, guests, twilio, origin, password = "", contact = "https://github.com/jagritvats/left-hanging", onRing = () => {}, now = Date.now, ...ai }) {
  const door = createDoor({ password, store }), push = createPush({ store, contact }), calls = createLimit({ most: 40, window: HOUR, now });
  // A line already recorded is never paid for twice, even when two people ask for it at once.
  const making = new Map();
  const voice = async (text, lang) => {
    const name = createHash("sha256").update(`${languageOf(lang).voice}\n${text}`).digest("hex").slice(0, 32), file = `voice/${name}.mp3`;
    if (store.has(file)) return name;
    if (!making.has(file)) making.set(file, speak(text, lang).then((sound) => store.put(file, sound)).finally(() => making.delete(file)));
    await making.get(file); return name;
  };
  const phone = createPhone({ twilio: door.open ? null : twilio, origin, store, voice, judgeEnding: ai.judgeEnding, now });
  const file = (id) => `calls/${id}.json`, json = (x) => JSON.stringify(x, null, 1);
  const read = (name) => { const kept = store.get(name); return kept && JSON.parse(kept.toString("utf8")); };
  const save = (call) => store.put(file(call.id), json(call)), load = (id) => read(file(id));
  const all = () => store.list("calls").filter((f) => f.endsWith(".json")).map((f) => load(f.slice(0, -5))), owner = (c) => c.reader ?? "me";
  // Each reader has a list of their own calls, so nobody else's are opened to find them.
  const listFile = (reader) => `readers/${reader}.json`, mineOf = (reader) => (read(listFile(reader)) ?? (isGuest(reader) ? [] : all().filter((c) => owner(c) === reader).map((c) => c.id))).map(load).filter(Boolean);
  const heardBy = (reader) => mineOf(reader).filter((c) => c.heard).sort((a, b) => (a.heard < b.heard ? 1 : -1));
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const clips = (call, names) => names.map((n) => ({ name: n, text: call.clips[n].text, src: `/voice/${call.clips[n].audio}.mp3` }));
  // The endings stay here. The page only learns where to look for them.
  const forPage = (c) => ({ id: c.id, title: c.title, page: c.page, stem: c.stem, lang: c.lang ?? "en", sample: c.sample ?? null, recall: !!c.recall, asks: c.about ? "ending" : null, clips: clips(c, [...(c.clips.missed ? ["missed"] : []), "opening", ...(c.about ? [] : ["read"])]), ...c.show });
  const start = (reader, made) => { const call = { id: randomUUID(), reader, made: new Date(now()).toISOString(), ...made }, ids = mineOf(reader).map((c) => c.id); save(call); store.put(listFile(reader), json([...ids, call.id])); return call; };
  /** What a guest's answer may cost at most. Once guests have used their share the book still replies, but it no longer judges. */
  const afford = (bytes) => { const cost = 0.07 + Math.min(30, bytes / 3000) * 0.0097; try { guests?.hold(cost)(cost); return true; } catch (e) { if (e instanceof OverBudget) return false; throw e; } };
  const mute = { judgeEnding: async () => null, markIdeas: async () => ({}), checkIdeas: async () => ({}) };
  // A reader may have one call set for later and one every night, so there are two files.
  const ringFile = (reader, night) => `rings/${reader}${night ? ".night" : ""}.json`, ringsOf = (reader) => [false, true].map((night) => read(ringFile(reader, night))).filter(Boolean), rings = () => store.list("rings").map((f) => read(`rings/${f}`)).filter(Boolean);
  /** Tonight's call, about whatever was left hanging. After the sample's first night comes its second. */
  const tonight = async (reader, missed) => {
    const calls = mineOf(reader), last = toAsk(calls); if (!last) return null;
    const lang = last.lang ?? "en", onward = last.sample === 1 && !calls.some((c) => c.heard && c.sample === 2 && c.lang === lang);
    const made = onward ? await prepareSample(lang, 2, { voice }) : { ...await prepareRecall(last, { ...ai, voice }), sample: last.sample ?? undefined }, say = languageOf(lang), line = missed && say.missed;
    if (line) made.clips.missed = { text: line, audio: await voice(say.aloud?.missed ?? line, lang) };
    return made;
  };
  const nights = createNights({ store, now, prepare: tonight,
    lastRing(reader, since) { const r = read(ringFile(reader, true)); return !r?.rung || !since ? "none" : r.answered || heardBy(reader)[0]?.heard >= new Date(since).toISOString() ? "taken" : "missed"; },
    ring(reader, made, endpoint) {
      const old = read(ringFile(reader, true)), stale = old && load(old.call);
      if (stale && !stale.heard && !stale.answers) { store.remove(file(stale.id)); store.put(listFile(reader), json(mineOf(reader).map((c) => c.id))); } // nobody will ever pick that one up
      store.put(ringFile(reader, true), json({ reader, night: true, call: start(reader, made).id, endpoint, at: now() }));
    } });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost"), at = `${req.method} ${url.pathname}`;
    const send = (status, type, content) => res.writeHead(status, { ...SAFE, "content-type": type }).end(content);
    const reply = (status, x) => send(status, "application/json", JSON.stringify(x));
    try {
      if (url.pathname === "/health") return reply(200, { ok: true });
      // Without a password it only answers this computer, even if a tunnel points at it.
      if (door.open && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? "")) return reply(403, { error: "Set APP_PASSWORD in .env before sharing this." });
      if (!door.open && at === "POST /api/login") {
        let guess; try { guess = JSON.parse(await body(req, 2000)).password; } catch { guess = ""; }
        const r = door.enter(guess, req);
        if (r.cookie) { res.setHeader("set-cookie", r.cookie); return reply(200, {}); }
        throw r.refused === "wait" ? new Refused(429, "Too many wrong tries. Wait 15 minutes.") : new Refused(401, "That's not the password.");
      }
      if (url.pathname.startsWith("/phone/")) { const r = await phone.hook(req.method, url.pathname, () => body(req, 20_000), req.headers["x-twilio-signature"]); return send(r.status, r.type, r.content); }
      const reader = door.open ? "me" : door.reader(req), listed = FILES[url.pathname];
      if (req.method === "GET" && listed) {
        if (!door.open && url.pathname === "/") res.setHeader("set-cookie", reader ? door.renew(reader, req) : door.guest(req));
        return send(200, listed[1], await page(listed[0]));
      }
      if (!reader) throw new Refused(401, "Open the first page again.");
      const guest = isGuest(reader), clip = /^\/voice\/([0-9a-f]{32})\.mp3$/.exec(url.pathname);
      if (req.method === "GET" && clip) { const sound = store.get(`voice/${clip[1]}.mp3`); if (!sound) throw new Refused(404, "No such recording."); return send(200, "audio/mpeg", sound); }

      if (at === "GET /api/me") {
        const heard = heardBy(reader), last = heard.find((c) => !c.sample && !c.recall), ring = read(ringFile(reader));
        return reply(200, { guest, phone: phone.on && !guest, last: last ? { title: last.title, page: last.page, tail: tailOf(last.stem), lang: last.lang ?? "en" } : null, calls: heard.length, asked: askedOf(heard), right: keptOf(heard).length, ringsAt: ring && !ring.rung ? ring.at : null, nightly: nights.shown(reader) });
      }
      if (at === "GET /api/kept") { const zone = url.searchParams.get("zone"), heard = heardBy(reader); return reply(200, { kept: keptOf(heard), nights: inARow(heard.map((c) => Date.parse(c.heard)), isZone(zone) ? zone : "UTC", now()) }); }
      if (at === "POST /api/sample") {
        const who = addressOf(req); if (calls.full(who)) throw new Refused(429, "That's a lot of calls. Try again in an hour."); calls.count(who);
        const lang = url.searchParams.get("lang") ?? "en", night = Number(url.searchParams.get("night"));
        if (!Object.hasOwn(LANGUAGES, lang) || ![1, 2].includes(night)) throw new Refused(400, "There's no such sample.");
        return reply(200, forPage(start(reader, await prepareSample(lang, night, { voice }))));
      }
      if (at === "POST /api/phone") {
        if (guest) throw new Refused(403, "That needs the password.");
        const r = await phone.ring(url.searchParams.get("lang") ?? "en", Number(url.searchParams.get("night")), req); return reply(r.status, r.error ? { error: r.error } : {});
      }
      const caller = CALLERS[at];
      if (caller) {
        if (caller.open) { const who = addressOf(req); if (calls.full(who)) throw new Refused(429, "That's a lot of calls. Try again in an hour."); calls.count(who); }
        else if (guest) throw new Refused(403, "That needs the password."); else budget?.need(caller.rupees);
        const sent = await body(req, 20_000); let ask; try { ask = JSON.parse(sent) ?? {}; } catch { throw new Refused(400, "That didn't arrive in one piece. Try again."); }
        return reply(200, forPage(start(reader, await caller.prepare(ask, { ...ai, voice }))));
      }
      if (at === "POST /api/page") {
        if (guest) throw new Refused(403, "Your own pages need the password.");
        const type = req.headers["content-type"], lang = url.searchParams.get("lang") ?? "en";
        if (type !== "image/jpeg" && type !== "image/png") throw new Refused(415, "Send a JPEG or PNG photo.");
        if (!Object.hasOwn(LANGUAGES, lang)) throw new Refused(400, "The book doesn't speak that language yet.");
        const title = (url.searchParams.get("title") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
        budget?.need(WHOLE_CALL);
        const before = heardBy(reader).find((c) => !c.sample), last = before && !before.recall && same(before.title, title) && (before.lang ?? "en") === lang ? before : null;
        return reply(200, forPage(start(reader, await prepare({ photo: await body(req, MAX_PHOTO), type, title, last, lang }, { ...ai, voice }))));
      }

      if (at === "GET /api/ring") return reply(200, { key: await push.key() });
      if (at === "POST /api/ring") {
        let ask; try { ask = JSON.parse(await body(req, 4000)); } catch { ask = {}; }
        const when = Number(ask.at), last = heardBy(reader)[0];
        if (!pushable(String(ask.endpoint ?? ""))) throw new Refused(400, "This browser can't be rung.");
        if (!(when > now() && when < now() + WEEK)) throw new Refused(400, "Pick a time in the next seven days.");
        if (!last) throw new Refused(409, "Answer a call first, so there is something to ask about.");
        if (guest && !last.sample) throw new Refused(403, "Your own pages need the password.");
        // Recorded now, so that it can ring on time. The sample's lines are already recorded.
        if (!last.sample) budget?.need(WHOLE_CALL);
        const call = start(reader, { ...await prepareRecall(last, { ...ai, voice }), sample: last.sample ?? undefined });
        store.put(ringFile(reader), json({ reader, call: call.id, endpoint: ask.endpoint, at: when }));
        await onRing(when); return reply(200, { at: when });
      }
      if (at === "POST /api/nightly") {
        let ask; try { ask = JSON.parse(await body(req, 4000)) ?? {}; } catch { ask = {}; }
        const { time, zone, endpoint } = ask;
        if (ask.off) { nights.remove(reader); return reply(200, null); }
        if ((zone !== undefined || time !== undefined) && !isZone(zone)) throw new Refused(400, "I can't tell what time it is where you are.");
        if ((endpoint !== undefined || time !== undefined) && !pushable(String(endpoint ?? ""))) throw new Refused(400, "This browser can't be rung.");
        if (time !== undefined) {
          if (!isTime(time)) throw new Refused(400, "Pick a time, such as 21:00.");
          if (!heardBy(reader).length) throw new Refused(409, "Answer a call first, so there is something to ask about.");
          await onRing(nights.set(reader, { time, zone, endpoint }).at);
        } else { const moved = nights.move(reader, { zone, endpoint }); if (moved) await onRing(moved.at); }
        return reply(200, nights.shown(reader));
      }
      if (at === "POST /api/tonight") { // the reader came by the link in their calendar
        const who = addressOf(req); if (calls.full(who)) throw new Refused(429, "That's a lot of calls. Try again in an hour."); calls.count(who);
        const made = await tonight(reader, false); return reply(200, made && forPage(start(reader, made)));
      }
      if (at === "GET /api/ringing") { const call = ringsOf(reader).filter((r) => !r.closed && (r.rung || r.tries || r.at <= now())).map((r) => load(r.call)).find((c) => c && !c.heard); return reply(200, call ? forPage(call) : null); }
      if (at === "POST /api/forget") {
        const who = addressOf(req); if (calls.full(who)) throw new Refused(429, "Try again in an hour."); calls.count(who);
        const kept = all(), mine = kept.filter((c) => owner(c) === reader), voices = (list) => list.flatMap((c) => Object.values(c.clips).map((x) => x.audio));
        const others = new Set(voices(kept.filter((c) => owner(c) !== reader || c.sample))); // the sample's voices are everybody's
        for (const name of new Set(voices(mine))) if (!others.has(name)) store.remove(`voice/${name}.mp3`);
        for (const c of mine) store.remove(file(c.id)); store.remove(ringFile(reader)); store.remove(ringFile(reader, true)); nights.remove(reader); store.remove(listFile(reader));
        return reply(200, { deleted: mine.length });
      }

      const act = /^\/api\/calls\/([0-9a-f-]{36})\/(ending|page|heard|answered|closed)$/.exec(url.pathname);
      if (req.method === "POST" && act) {
        const call = load(act[1]), step = act[2];
        if (!call || owner(call) !== reader) throw new Refused(404, "No such call.");
        // Picked up, or done with: declined, or hung up on. Either way it doesn't ring again by itself.
        if (step === "answered" || step === "closed") { for (const r of ringsOf(reader).filter((x) => x.call === call.id)) store.put(ringFile(reader, r.night), json({ ...r, [step]: true })); return reply(200, {}); }
        // The sample's page may be read once the call is over. Nobody has the book it came from.
        if (step === "heard" && !call.ending) return reply(200, null); // a complaint, with nothing to ask about later
        if (step === "heard") { save({ ...call, heard: call.heard ?? new Date(now()).toISOString() }); return reply(200, { text: call.sample && !call.recall ? call.text : null }); }
        if (!call.about || (step === "page" && !call.about.ideas.length)) throw new Refused(409, "That wasn't asked.");
        const type = (req.headers["content-type"] ?? "").split(";")[0], sent = await body(req, MAX_SOUND), judge = !guest || !sent.length || afford(type === "text/plain" ? 0 : sent.length);
        let said = "";
        if (type === "text/plain") said = sent.toString("utf8").trim();
        else if (!SOUNDS.includes(type)) throw new Refused(415, "Send a recording or plain text.");
        else if (sent.length && judge) said = await listen(sent, type, call.about.names, call.lang).catch((e) => { console.error(e.message); return ""; });
        said = said.slice(0, 1500);
        const r = await answer(call, step, said, judge ? ai : mute), latest = load(call.id);
        if (latest) save({ ...latest, answers: { ...latest.answers, [step]: { said, verdict: r.verdict } } });
        return reply(200, { said, verdict: r.verdict, next: r.next, look: r.look ?? [], clips: clips(call, r.say) });
      }
      throw new Refused(404, "Nothing here.");
    } catch (e) {
      const known = [Refused, Unreadable, OverBudget, sarvam.SarvamError].some((k) => e instanceof k);
      if (!known) console.error(e);
      if (!res.headersSent) reply(e instanceof Refused ? e.status : e instanceof Unreadable ? 422 : e instanceof OverBudget ? 429 : 502, { error: known ? e.message : "Something went wrong." });
    }
  });

  /** Rings everyone whose time has come. Returns when it is next needed, or null. */
  const ringAll = async () => {
    await nights.due();
    for (const r of rings().filter((x) => !x.rung && x.at <= now())) {
      const got = await push.ring(r.endpoint), tries = (r.tries ?? 0) + 1;
      const name = ringFile(r.reader, r.night), still = read(name);
      if (still?.call !== r.call) continue; // changed or deleted while it rang
      if (got === "gone" && r.night) nights.gone(r.reader);
      if (got === "gone" || (!got && tries >= 5)) store.remove(name);
      else store.put(name, json(got ? { ...still, rung: true } : { ...still, tries, at: now() + tries * 30_000 }));
    }
    const next = [...nights.next(), ...rings().filter((x) => !x.rung).map((x) => x.at)]; return next.length ? Math.min(...next) : null;
  };
  let going; server.ringDue = () => (going ??= ringAll().finally(() => { going = null; })); // one at a time, or a slow one would ring twice
  return server;
}
