// npm run pretend   The whole app without Sarvam: free, and no key. The voice is a hum, and every photo is the same page.
// For checking a phone's sound, microphone and screen. It prints what the phone sent.
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server.mjs";

const TEXT = "The lighthouse had been empty for eleven years when Maren rowed out to it with a borrowed key. She had expected dust, and there was dust, thick as flour on the stairs. What she had not expected was the row of fresh footprints climbing through it. She followed them slowly to the top, one hand on the wall, and counted every step aloud.";
const say = (...x) => console.log(new Date().toISOString().slice(11, 23), ...x), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** A hum as long as the words would take to say. */
function hum(text) {
  const rate = 16_000, n = Math.round(rate * Math.max(1, text.length / 15)), b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * 220 * i) / rate) * (0.6 + 0.4 * Math.sin((2 * Math.PI * 3 * i) / rate))), 44 + i * 2);
  return b;
}

const data = mkdtempSync(path.join(os.tmpdir(), "left-hanging-")), port = Number(process.env.PORT) || 4310;
let heard = 0;
const app = createApp({
  data, speak: async (text) => hum(text), findPayoffs: async () => [], findIdeas: async () => [], checkTrue: async () => [],
  readPhoto: async (photo, type) => { say("photo", type, photo.length, "bytes"); await wait(1500); return { documents: [{ pages: [{ image_width: 100, image_height: 150, blocks: [{ layout_tag: "paragraph", text: TEXT, reading_order: 1, coordinates: { x1: 10, x2: 90 } }] }] }] }; },
  listen: async (sound, type) => { const file = path.join(data, `heard-${++heard}.${type.split("/")[1]}`); writeFileSync(file, sound); say("heard", type, sound.length, "bytes, kept in", file); await wait(1000); return `a recording of ${sound.length} bytes`; },
  markIdeas: async (ideas) => Object.fromEntries(ideas.map((i) => [i.id, "got"])), checkIdeas: async (ideas) => Object.fromEntries(ideas.map((i) => [i.id, "got"])),
  judgeEnding: async ({ said }) => { say("answer:", said); return { choice: "yes", probabilities: { yes: 0.9 } }; },
});
app.on("request", (req, res) => res.on("finish", () => { if (req.url.startsWith("/api/")) say(req.method, req.url, res.statusCode); }));
setInterval(() => app.ringDue().catch((e) => console.error(e.message)), 5000);
app.listen(port, "127.0.0.1", () => console.log(`Pretend Left Hanging is on http://localhost:${port}. Nothing is sent to Sarvam.`));
