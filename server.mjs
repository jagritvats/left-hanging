import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as sarvam from "./lib/sarvam.mjs";
import { prepare, tailOf, Unreadable } from "./lib/prepare.mjs";
import { answer } from "./lib/answer.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const FILES = { "/": ["index.html", "text/html; charset=utf-8"], "/app.js": ["app.js", "text/javascript"], "/style.css": ["style.css", "text/css"] };
const MAX_PHOTO = 10 * 1024 * 1024, MAX_SOUND = 3 * 1024 * 1024;
const SOUNDS = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav"];

async function body(req, max) {
  const parts = []; let size = 0;
  for await (const p of req) { if ((size += p.length) > max) throw new Unreadable("That is too large to send."); parts.push(p); }
  return Buffer.concat(parts);
}

export function createApp({ speak, listen, voiceName = "", data = path.join(here, "data"), ...ai }) {
  // A line already recorded is never paid for twice.
  const voice = async (text) => {
    const name = createHash("sha256").update(`${voiceName}\n${text}`).digest("hex").slice(0, 32), file = path.join(data, "voice", `${name}.mp3`);
    if (!existsSync(file)) { const sound = await speak(text), part = `${file}.${randomUUID()}`; await mkdir(path.dirname(file), { recursive: true }); await writeFile(part, sound); await rename(part, file); }
    return name;
  };
  const file = (id) => path.join(data, "calls", `${id}.json`);
  const save = async (call) => { await mkdir(path.join(data, "calls"), { recursive: true }); const part = `${file(call.id)}.${randomUUID()}`; await writeFile(part, JSON.stringify(call, null, 1)); await rename(part, file(call.id)); };
  const load = async (id) => JSON.parse(await readFile(file(id), "utf8"));
  /** The last call that was heard to the end. */
  const lastHeard = async () => {
    const names = existsSync(path.join(data, "calls")) ? (await readdir(path.join(data, "calls"))).filter((f) => f.endsWith(".json")) : [];
    const heard = (await Promise.all(names.map((f) => load(f.slice(0, -5))))).filter((c) => c.heard);
    return heard.sort((a, b) => (a.heard < b.heard ? 1 : -1))[0] ?? null;
  };
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const clips = (call, names) => names.map((n) => ({ name: n, text: call.clips[n].text, src: `/voice/${call.clips[n].audio}.mp3` }));

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const send = (status, type, content) => res.writeHead(status, { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "no-store" }).end(content);
    const json = (status, x) => send(status, "application/json", JSON.stringify(x));
    try {
      const page = FILES[url.pathname], clip = /^\/voice\/([0-9a-f]{32})\.mp3$/.exec(url.pathname);
      if (req.method === "GET" && page) return send(200, page[1], await readFile(path.join(here, "public", page[0])));
      if (req.method === "GET" && clip) return existsSync(path.join(data, "voice", `${clip[1]}.mp3`)) ? send(200, "audio/mpeg", await readFile(path.join(data, "voice", `${clip[1]}.mp3`))) : json(404, { error: "No such recording." });
      if (req.method === "POST" && url.pathname === "/api/page") {
        const type = req.headers["content-type"];
        if (type !== "image/jpeg" && type !== "image/png") return json(415, { error: "Send a JPEG or PNG photo." });
        const title = (url.searchParams.get("title") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
        const before = await lastHeard(), last = before && same(before.title, title) ? before : null;
        const call = { id: randomUUID(), made: new Date().toISOString(), ...await prepare({ photo: await body(req, MAX_PHOTO), type, title, last }, { ...ai, voice }) };
        await save(call);
        // The endings stay here. The page only learns where to look for them.
        return json(200, { id: call.id, title: call.title, page: call.page, stem: call.stem, asks: last ? "ending" : null, clips: clips(call, last ? ["opening"] : ["opening", "read"]) });
      }
      if (req.method === "GET" && url.pathname === "/api/last") { const c = await lastHeard(); return json(200, c && { title: c.title, page: c.page, tail: tailOf(c.stem) }); }
      const act = /^\/api\/calls\/([0-9a-f-]{36})\/(ending|page|heard)$/.exec(url.pathname);
      if (req.method === "POST" && act) {
        if (!existsSync(file(act[1]))) return json(404, { error: "No such call." });
        const call = await load(act[1]), step = act[2];
        if (step === "heard") { await save({ ...call, heard: call.heard ?? new Date().toISOString() }); return json(200, {}); }
        if (!call.about || (step === "page" && !call.about.ideas.length)) return json(409, { error: "That wasn't asked." });
        const type = (req.headers["content-type"] ?? "").split(";")[0], sent = await body(req, MAX_SOUND);
        let said = "";
        if (type === "text/plain") said = sent.toString("utf8").trim();
        else if (!SOUNDS.includes(type)) return json(415, { error: "Send a recording or plain text." });
        else if (sent.length) said = await listen(sent, type, call.about.names).catch((e) => { console.error(e.message); return ""; });
        said = said.slice(0, 1500);
        const r = await answer(call, step, said, ai), now = await load(call.id);
        await save({ ...now, answers: { ...now.answers, [step]: { said, verdict: r.verdict } } });
        return json(200, { said, verdict: r.verdict, next: r.next, look: r.look ?? [], clips: clips(call, r.say) });
      }
      json(404, { error: "Nothing here." });
    } catch (e) {
      if (!(e instanceof Unreadable || e instanceof sarvam.SarvamError)) console.error(e);
      if (!res.headersSent) json(e instanceof Unreadable ? 422 : 502, { error: e instanceof Unreadable || e instanceof sarvam.SarvamError ? e.message : "Something went wrong." });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (existsSync(path.join(here, ".env"))) process.loadEnvFile(path.join(here, ".env"));
  if (!process.env.SARVAM_API_KEY) { console.error("No key yet. Copy .env.example to .env and put your Sarvam key in it."); process.exit(1); }
  const port = Number(process.env.PORT) || 4310;
  // This computer only, until there is a password and a daily budget.
  createApp({ ...sarvam, voiceName: sarvam.VOICE }).listen(port, "127.0.0.1", () => console.log(`Left Hanging is on http://localhost:${port}`));
}
