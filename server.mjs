import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as sarvam from "./lib/sarvam.mjs";
import { prepare, Unreadable } from "./lib/prepare.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const FILES = { "/": ["index.html", "text/html; charset=utf-8"], "/app.js": ["app.js", "text/javascript"], "/style.css": ["style.css", "text/css"] };
const MAX_PHOTO = 10 * 1024 * 1024;

async function body(req) {
  const parts = []; let size = 0;
  for await (const p of req) { if ((size += p.length) > MAX_PHOTO) throw new Unreadable("That photo is too large."); parts.push(p); }
  return Buffer.concat(parts);
}

export function createApp({ readPhoto, findPayoffs, speak, voiceName = "", data = path.join(here, "data") }) {
  // A line already recorded is never paid for twice.
  const voice = async (text) => {
    const name = createHash("sha256").update(`${voiceName}\n${text}`).digest("hex").slice(0, 32), file = path.join(data, "voice", `${name}.mp3`);
    if (!existsSync(file)) { const sound = await speak(text), part = `${file}.${randomUUID()}`; await mkdir(path.dirname(file), { recursive: true }); await writeFile(part, sound); await rename(part, file); }
    return name;
  };
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const send = (status, type, content) => res.writeHead(status, { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "no-store" }).end(content);
    const json = (status, x) => send(status, "application/json", JSON.stringify(x));
    try {
      const file = FILES[url.pathname], clip = /^\/voice\/([0-9a-f]{32})\.mp3$/.exec(url.pathname);
      if (req.method === "GET" && file) return send(200, file[1], await readFile(path.join(here, "public", file[0])));
      if (req.method === "GET" && clip) return existsSync(path.join(data, "voice", `${clip[1]}.mp3`)) ? send(200, "audio/mpeg", await readFile(path.join(data, "voice", `${clip[1]}.mp3`))) : json(404, { error: "No such recording." });
      if (req.method === "POST" && url.pathname === "/api/page") {
        const type = req.headers["content-type"];
        if (type !== "image/jpeg" && type !== "image/png") return json(415, { error: "Send a JPEG or PNG photo." });
        const title = (url.searchParams.get("title") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
        const call = await prepare({ photo: await body(req), type, title }, { readPhoto, findPayoffs, voice }), id = randomUUID();
        await mkdir(path.join(data, "calls"), { recursive: true });
        await writeFile(path.join(data, "calls", `${id}.json`), JSON.stringify({ id, made: new Date().toISOString(), ...call }, null, 1));
        // The ending stays here. The page only learns where to look for it.
        return json(200, { id, title: call.title, page: call.page, stem: call.stem, clips: call.clips.map((c) => ({ text: c.text, src: `/voice/${c.audio}.mp3` })) });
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
