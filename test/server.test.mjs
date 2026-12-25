import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server.mjs";
import { SarvamError } from "../lib/sarvam.mjs";

const TEXT = "The lighthouse had been empty for eleven years when Maren rowed out to it with a borrowed key. She had expected dust, and there was dust, thick as flour on the stairs. What she had not expected was the row of fresh footprints climbing through it.";
const results = (text) => ({ documents: [{ pages: [{ image_width: 100, image_height: 150, blocks: [{ layout_tag: "page-number", text: "12", reading_order: 0, coordinates: { x1: 80, x2: 90 } }, { layout_tag: "paragraph", text, reading_order: 1, coordinates: { x1: 10, x2: 90 } }] }] }] });
async function start(t, fakes = {}) {
  const said = [], data = mkdtempSync(path.join(os.tmpdir(), "lh-"));
  const app = createApp({ readPhoto: async () => results(TEXT), findPayoffs: async () => [{ sentence: "What she had not expected", payoff: "fresh footprints climbing through it" }], speak: async (x) => { said.push(x); return Buffer.from("mp3"); }, data, ...fakes });
  await new Promise((ok) => app.listen(0, "127.0.0.1", ok)); t.after(() => app.close());
  const base = `http://127.0.0.1:${app.address().port}`;
  return { base, said, data, send: (title = "", type = "image/jpeg") => fetch(`${base}/api/page?title=${encodeURIComponent(title)}`, { method: "POST", headers: { "content-type": type }, body: "photo" }) };
}

test("a photo becomes a call, and the browser is never told the ending", async (t) => {
  const s = await start(t), r = await s.send("The Lamp"), body = await r.text(), call = JSON.parse(body);
  assert.equal(r.status, 200); assert.equal(call.page, 12); assert.match(call.clips[0].text, /It's The Lamp\. You left me on page 12\./); assert.match(call.clips[1].text, /was the row of$/); assert.ok(!body.includes("footprints"));
  assert.equal(await (await fetch(s.base + call.clips[1].src)).text(), "mp3");
  assert.match(readFileSync(path.join(s.data, "calls", readdirSync(path.join(s.data, "calls"))[0]), "utf8"), /footprints/);
});
test("the same line is recorded once", async (t) => { const s = await start(t); await s.send(); await s.send(); assert.equal(s.said.length, 2); });
test("if the model fails, the rule still finds a place", async (t) => { const s = await start(t, { findPayoffs: async () => { throw new SarvamError("x", 500); } }); assert.equal((await s.send()).status, 200); });
test("no credit is said plainly", async (t) => { const s = await start(t, { findPayoffs: async () => { throw new SarvamError("x", 402); } }), r = await s.send(); assert.equal(r.status, 502); assert.match((await r.json()).error, /credit is used up/); });
test("a page with hardly any words is refused before any voice is paid for", async (t) => { const s = await start(t, { readPhoto: async () => results("Blurred.") }); assert.equal((await s.send()).status, 422); assert.equal(s.said.length, 0); });
test("only photos in, and only listed files out", async (t) => { const s = await start(t); assert.equal((await s.send("", "text/plain")).status, 415); for (const p of ["/.env", "/server.mjs", "/voice/..%2f..%2f.env", "/data/calls"]) assert.equal((await fetch(s.base + p)).status, 404); assert.equal((await fetch(s.base + "/")).status, 200); });
