import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server.mjs";
import { diskStore } from "../lib/disk.mjs";
import { createBudget } from "../lib/budget.mjs";
import { LANGUAGES } from "../lib/lines.mjs";
import { sampleNight } from "../lib/samples.mjs";
import { pushable } from "../lib/push.mjs";

const PUSH = "https://fcm.googleapis.com/fcm/send/abc";
async function start(t, options = {}) {
  const said = [], judged = [], data = mkdtempSync(path.join(os.tmpdir(), "lh-"));
  const app = createApp({ password: "correct horse", data, speak: async (x, lang) => { said.push([lang, x]); return Buffer.from("mp3"); }, listen: async () => "footprints", judgeEnding: async (x) => { judged.push(x); return { choice: "yes", probabilities: { yes: 0.9 } }; }, markIdeas: async () => ({ i1: "got", i2: "got" }), checkIdeas: async () => ({ i1: "got", i2: "got" }), ...options });
  await new Promise((ok) => app.listen(0, "127.0.0.1", ok)); t.after(() => app.close());
  const base = `http://127.0.0.1:${app.address().port}`, guest = async () => {
    const cookie = (await fetch(base)).headers.get("set-cookie").split(";")[0], go = (p, body, type = "application/json") => fetch(base + p, { method: body === undefined ? "GET" : "POST", headers: { cookie, "content-type": type }, body });
    return { go, night: async (n, lang = "en") => (await go(`/api/sample?lang=${lang}&night=${n}`, "")).json(), hear: async (id) => (await go(`/api/calls/${id}/heard`, "")).json() };
  };
  return { app, said, judged, data, guest };
}

for (const lang of Object.keys(LANGUAGES)) test(`the sample works from start to finish in ${lang}`, async (t) => {
  const s = await start(t), g = await s.guest(), one = await g.night(1, lang), ending = sampleNight(lang, 1).ending;
  assert.equal(one.asks, null); assert.ok(!JSON.stringify(one).includes(ending)); assert.ok((await g.hear(one.id)).text.includes(ending), "the page can be read afterwards");
  const two = await g.night(2, lang); assert.equal(two.asks, "ending");
  const a = await (await g.go(`/api/calls/${two.id}/ending`, "fresh footprints", "text/plain")).json(); assert.equal(a.verdict, "yes"); assert.equal(a.next, "page");
  const b = await (await g.go(`/api/calls/${two.id}/page`, "all of it", "text/plain")).json(); assert.equal(b.clips.at(-1).name, "read");
  assert.ok(s.said.every(([l]) => l === lang)); const paid = s.said.length; await (await s.guest()).night(2, lang); assert.equal(s.said.length, paid, "the voice is paid for once");
});
test("when guests have used their share, the book still answers but no longer judges", async (t) => {
  const s = await start(t, { guests: createBudget({ perDay: 0.1, store: diskStore(mkdtempSync(path.join(os.tmpdir(), "lh-"))) }) }), g = await s.guest(), { id } = await g.night(2);
  const ask = async () => (await (await g.go(`/api/calls/${id}/ending`, "x", "text/plain")).json()).verdict; assert.equal(await ask(), "yes"); assert.equal(await ask(), "unsure"); assert.equal(s.judged.length, 1);
});
test("deleting removes a reader's calls and nobody else's", async (t) => {
  const s = await start(t), a = await s.guest(), b = await s.guest(), x = await a.night(1), y = await b.night(1); await a.hear(x.id); await b.hear(y.id);
  assert.equal((await (await a.go("/api/forget", "")).json()).deleted, 1); assert.equal(readdirSync(path.join(s.data, "calls")).length, 1);
  assert.equal((await (await a.go("/api/me")).json()).calls, 0); assert.equal((await (await b.go("/api/me")).json()).calls, 1); assert.equal((await b.go(y.clips[0].src)).status, 200);
});
test("it rings at the time that was asked for, once, and the call is waiting", async (t) => {
  let now = 1.8e12, status = 500; const real = globalThis.fetch, rung = [], s = await start(t, { now: () => now }), g = await s.guest(), set = (x) => g.go("/api/ring", JSON.stringify(x));
  t.after(() => { globalThis.fetch = real; }); globalThis.fetch = (u, o) => (String(u) === PUSH ? (rung.push(o), Promise.resolve(new Response(null, { status }))) : real(u, o));
  assert.equal((await set({ at: now + 60_000, endpoint: PUSH })).status, 409); await g.hear((await g.night(1)).id);
  assert.equal((await set({ at: now + 60_000, endpoint: "https://example.com/x" })).status, 400); assert.equal((await set({ at: now - 1, endpoint: PUSH })).status, 400);
  assert.equal((await set({ at: now + 60_000, endpoint: PUSH })).status, 200); assert.equal(await s.app.ringDue(), now + 60_000); assert.equal(rung.length, 0); assert.equal(await (await g.go("/api/ringing")).json(), null);
  now += 60_000; assert.equal(await s.app.ringDue(), now + 30_000, "tries again when the push service is down"); now += 30_000; status = 201; assert.equal(await s.app.ringDue(), null);
  assert.equal(rung.length, 2); assert.match(rung[1].headers.authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]{86}, k=[\w-]{87}$/); assert.equal(rung[1].body, undefined);
  const call = await (await g.go("/api/ringing")).json(); assert.equal(call.recall, true);
  const a = await (await g.go(`/api/calls/${call.id}/page`, "all", "text/plain")).json(); assert.equal(a.clips.at(-1).name, "bye"); await g.hear(call.id); assert.equal(await (await g.go("/api/ringing")).json(), null);
});
test("only browsers' own push services are rung", () => { assert.ok(pushable(PUSH)); assert.ok(pushable("https://web.push.apple.com/x")); for (const x of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.test/x", "https://127.0.0.1/x", "https://fcm.googleapis.com:8443/x", "nonsense"]) assert.ok(!pushable(x), x); });
test("a Hindi page is cut inside a sentence, before the danda", async () => { const { cutByRule } = await import("../core/cut.mjs"), c = cutByRule(sampleNight("hi", 1).text); assert.ok(c, "no place found"); assert.ok(!/[।,]$/.test(c.spoken)); });
