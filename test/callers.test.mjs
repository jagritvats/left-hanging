import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server.mjs";
import { strayNight } from "../lib/strays.mjs";

async function start(t, options = {}) {
  const said = [], data = mkdtempSync(path.join(os.tmpdir(), "lh-"));
  const app = createApp({ password: "correct horse", data, speak: async (x, lang) => { said.push([lang, x]); return Buffer.from("mp3"); }, findPayoffs: async () => [], judgeEnding: async () => ({ choice: "yes", probabilities: { yes: 0.9 } }), ...options });
  await new Promise((ok) => app.listen(0, "127.0.0.1", ok)); t.after(() => app.close());
  const base = `http://127.0.0.1:${app.address().port}`, as = (cookie) => async (p, body, type = "application/json") => { const r = await fetch(base + p, { method: body === undefined ? "GET" : "POST", headers: { cookie, "content-type": type }, body: typeof body === "object" ? JSON.stringify(body) : body }), text = await r.text(); return { status: r.status, text, json: text.startsWith("{") ? JSON.parse(text) : null }; };
  return {
    said, data, guest: async () => as((await fetch(base)).headers.get("set-cookie").split(";")[0]),
    reader: async () => as((await fetch(`${base}/api/login`, { method: "POST", body: JSON.stringify({ password: "correct horse" }) })).headers.get("set-cookie").split(";")[0]),
  };
}

for (const lang of ["en", "hi"]) test(`a guest gets a wrong number, and the next night's question, in ${lang}`, async (t) => {
  const s = await start(t), go = await s.guest(), { ending } = strayNight(lang, 1), one = await go("/api/stray", { lang, night: 1 });
  assert.equal(one.status, 200); assert.ok(!one.text.includes(ending)); assert.equal(one.json.asks, null); assert.match(one.json.from.url, /wikisource/); assert.ok(one.json.caller);
  assert.ok((await go(`/api/calls/${one.json.id}/heard`, "")).json.text.includes(ending), "the page can be read afterwards");
  const two = await go(one.json.next.path, one.json.next.ask); assert.equal(two.json.asks, "ending"); assert.ok(!two.text.includes(ending) && !two.text.includes(strayNight(lang, 2).ending)); assert.ok(!two.json.next);
  const a = await go(`/api/calls/${two.json.id}/ending`, "seventeen", "text/plain"); assert.equal(a.json.verdict, "yes"); assert.ok(a.json.clips[0].text.includes(ending)); assert.equal(a.json.clips.at(-1).name, "read");
  assert.ok(s.said.every(([l]) => l === lang)); const paid = s.said.length, other = await s.guest(); await other("/api/stray", { lang, night: 1 }); await other("/api/stray", { lang, night: 2 }); assert.equal(s.said.length, paid, "each line is paid for once");
});
test("Hinglish readers get the Hindi wrong number, and nonsense gets the first English one", async (t) => { const s = await start(t), go = await s.guest(); assert.equal((await go("/api/stray", { lang: "hin", night: 1 })).json.lang, "hi"); assert.equal((await go("/api/stray", { lang: "__proto__", night: 9 })).json.stem, strayNight("en", 1).stem); assert.equal((await go("/api/stray", "{")).status, 400); });
test("a wrong number can ring a guest again, and still says where to read on", async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); globalThis.fetch = (u, o) => (String(u).startsWith("https:") ? Promise.resolve(new Response(null, { status: 201 })) : real(u, o));
  let now = 1.8e12; const s = await start(t, { now: () => now }), go = await s.guest(), one = await go("/api/stray", { lang: "hi", night: 1 }); await go(`/api/calls/${one.json.id}/heard`, "");
  assert.equal((await go("/api/ring", { at: now + 60_000, endpoint: "https://fcm.googleapis.com/fcm/send/abc" })).status, 200); now += 60_000;
  const call = (await go("/api/ringing")).json; assert.equal(call.recall, true); assert.equal(call.from.url, one.json.from.url); assert.ok(!call.next && !call.caller);
});
test("no passage carries a library's name or licence, and every one is cut inside a sentence", () => { for (const lang of ["en", "hi"]) for (const n of [1, 2]) { const s = strayNight(lang, n); assert.ok(s.stem && s.ending); assert.doesNotMatch(s.text, /gutenberg|\u200b|[<>&]/i); assert.doesNotMatch(s.spoken, /[.,;:!?।]$/); } });
