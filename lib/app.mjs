// The app itself, wherever it runs. `store` keeps its files and `page` gives it the ones in public/.
import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import * as sarvam from "./sarvam.mjs";
import { prepare, tailOf, Unreadable } from "./prepare.mjs";
import { answer } from "./answer.mjs";
import { OverBudget } from "./budget.mjs";
import { createDoor } from "./door.mjs";

const FILES = { "/": ["index.html", "text/html; charset=utf-8"], "/app.js": ["app.js", "text/javascript"], "/blur.js": ["blur.js", "text/javascript"], "/icon.svg": ["icon.svg", "image/svg+xml"], "/favicon.ico": ["icon.svg", "image/svg+xml"], "/style.css": ["style.css", "text/css"], "/login.js": ["login.js", "text/javascript"] };
const ANYONE = ["/style.css", "/login.js", "/icon.svg", "/favicon.ico"];
const WHOLE_CALL = 7; // rupees left before a new call starts, so that one that starts can finish
const SAFE = { "x-content-type-options": "nosniff", "cache-control": "no-store", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; connect-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
const MAX_PHOTO = 10 * 1024 * 1024, MAX_SOUND = 3 * 1024 * 1024;
const SOUNDS = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav"];

async function body(req, max) {
  const parts = []; let size = 0;
  for await (const p of req) { if ((size += p.length) > max) throw new Unreadable("That is too large to send."); parts.push(p); }
  return Buffer.concat(parts);
}

export function createApp({ speak, listen, voiceName = "", store, page, budget, password = "", ...ai }) {
  const door = createDoor({ password, store });
  // A line already recorded is never paid for twice.
  const voice = async (text) => {
    const name = createHash("sha256").update(`${voiceName}\n${text}`).digest("hex").slice(0, 32), file = `voice/${name}.mp3`;
    if (!store.has(file)) store.put(file, await speak(text));
    return name;
  };
  const file = (id) => `calls/${id}.json`;
  const save = (call) => store.put(file(call.id), JSON.stringify(call, null, 1));
  const load = (id) => JSON.parse(store.get(file(id)).toString("utf8"));
  /** The last call that was heard to the end. */
  const lastHeard = (reader) => {
    const heard = store.list("calls").filter((f) => f.endsWith(".json")).map((f) => load(f.slice(0, -5))).filter((c) => c.heard && (c.reader ?? "me") === reader);
    return heard.sort((a, b) => (a.heard < b.heard ? 1 : -1))[0] ?? null;
  };
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const clips = (call, names) => names.map((n) => ({ name: n, text: call.clips[n].text, src: `/voice/${call.clips[n].audio}.mp3` }));

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const send = (status, type, content) => res.writeHead(status, { ...SAFE, "content-type": type }).end(content);
    const json = (status, x) => send(status, "application/json", JSON.stringify(x));
    try {
      if (url.pathname === "/health") return json(200, { ok: true });
      // Without a password it only answers this computer, even if a tunnel points at it.
      if (door.open && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? "")) return json(403, { error: "Set APP_PASSWORD in .env before sharing this." });
      if (!door.open && req.method === "POST" && url.pathname === "/api/login") {
        let guess; try { guess = JSON.parse(await body(req, 2000)).password; } catch { guess = ""; }
        const r = door.enter(guess, req);
        if (r.cookie) { res.setHeader("set-cookie", r.cookie); return json(200, {}); }
        return r.refused === "wait" ? json(429, { error: "Too many wrong tries. Wait 15 minutes." }) : json(401, { error: "That's not the password." });
      }
      const reader = door.open ? "me" : door.reader(req);
      if (!reader && !ANYONE.includes(url.pathname)) return req.method === "GET" && url.pathname === "/" ? send(200, "text/html; charset=utf-8", await page("login.html")) : json(401, { error: "Sign in first." });
      const listed = FILES[url.pathname], clip = /^\/voice\/([0-9a-f]{32})\.mp3$/.exec(url.pathname);
      if (req.method === "GET" && listed) return send(200, listed[1], await page(listed[0]));
      if (req.method === "GET" && clip) { const sound = store.get(`voice/${clip[1]}.mp3`); return sound ? send(200, "audio/mpeg", sound) : json(404, { error: "No such recording." }); }
      if (req.method === "POST" && url.pathname === "/api/page") {
        const type = req.headers["content-type"];
        if (type !== "image/jpeg" && type !== "image/png") return json(415, { error: "Send a JPEG or PNG photo." });
        const title = (url.searchParams.get("title") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
        budget?.need(WHOLE_CALL);
        const before = lastHeard(reader), last = before && same(before.title, title) ? before : null;
        const call = { id: randomUUID(), reader, made: new Date().toISOString(), ...await prepare({ photo: await body(req, MAX_PHOTO), type, title, last }, { ...ai, voice }) };
        save(call);
        // The endings stay here. The page only learns where to look for them.
        return json(200, { id: call.id, title: call.title, page: call.page, stem: call.stem, asks: last ? "ending" : null, clips: clips(call, last ? ["opening"] : ["opening", "read"]) });
      }
      if (req.method === "GET" && url.pathname === "/api/last") { const c = lastHeard(reader); return json(200, c && { title: c.title, page: c.page, tail: tailOf(c.stem) }); }
      const act = /^\/api\/calls\/([0-9a-f-]{36})\/(ending|page|heard)$/.exec(url.pathname);
      if (req.method === "POST" && act) {
        if (!store.has(file(act[1]))) return json(404, { error: "No such call." });
        const call = load(act[1]), step = act[2];
        if ((call.reader ?? "me") !== reader) return json(404, { error: "No such call." });
        if (step === "heard") { save({ ...call, heard: call.heard ?? new Date().toISOString() }); return json(200, {}); }
        if (!call.about || (step === "page" && !call.about.ideas.length)) return json(409, { error: "That wasn't asked." });
        const type = (req.headers["content-type"] ?? "").split(";")[0], sent = await body(req, MAX_SOUND);
        let said = "";
        if (type === "text/plain") said = sent.toString("utf8").trim();
        else if (!SOUNDS.includes(type)) return json(415, { error: "Send a recording or plain text." });
        else if (sent.length) said = await listen(sent, type, call.about.names).catch((e) => { console.error(e.message); return ""; });
        said = said.slice(0, 1500);
        const r = await answer(call, step, said, ai), now = load(call.id);
        save({ ...now, answers: { ...now.answers, [step]: { said, verdict: r.verdict } } });
        return json(200, { said, verdict: r.verdict, next: r.next, look: r.look ?? [], clips: clips(call, r.say) });
      }
      json(404, { error: "Nothing here." });
    } catch (e) {
      const known = [Unreadable, OverBudget, sarvam.SarvamError].some((k) => e instanceof k);
      if (!known) console.error(e);
      if (!res.headersSent) json(e instanceof Unreadable ? 422 : e instanceof OverBudget ? 429 : 502, { error: known ? e.message : "Something went wrong." });
    }
  });
}
