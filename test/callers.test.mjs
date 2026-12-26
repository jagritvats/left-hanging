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

const QUOTE = "If we had a keen vision of all ordinary human life, it would be like hearing the grass grow";
test("a highlight rings with its own first words, stops partway, and is asked about later", async (t) => {
  const s = await start(t), go = await s.reader(), r = await go("/api/quote", { quote: `  ${QUOTE},\n`, title: "Middlemarch" }); assert.equal(r.status, 200);
  assert.match(r.json.clips[0].text, /Middlemarch\. You underlined me/); assert.doesNotMatch(r.json.clips[0].text, /last time/); assert.ok(QUOTE.startsWith(r.json.clips[1].text) && r.json.clips[1].text.length < QUOTE.length);
  const rest = QUOTE.slice(r.json.stem.length).trim(); assert.ok(rest && !r.text.includes(rest), "the ending was sent back"); assert.match(r.json.where, /underlined/);
  assert.equal((await go(`/api/calls/${r.json.id}/heard`, "")).json.text, null); const me = (await go("/api/me")).json; assert.equal(me.last.title, "Middlemarch"); assert.equal(me.calls, 1);
});
test("a Hindi highlight is spoken in Hindi, and the model is asked only about a long one", async (t) => {
  let asked = 0; const s = await start(t, { findPayoffs: async () => { asked++; return []; } }), go = await s.reader();
  assert.equal((await go("/api/quote", { quote: "मासिक वेतन तो पूर्णमासी का चाँद है, जो एक दिन दिखाई देता है और फिर घटते-घटते लुप्त हो जाता है" })).json.lang, "hi"); assert.equal(asked, 0); assert.match(s.said[0][1], /आपकी किताब/);
  assert.equal((await go("/api/quote", { quote: `${QUOTE}. `.repeat(3) })).status, 200); assert.ok(asked > 0);
});
test("what can't be used is refused before any voice is paid for, and guests may not send their own", async (t) => {
  const s = await start(t), go = await s.reader(); for (const quote of ["Too short.", "", null, 7, { a: 1 }, "word ".repeat(400), "a ".repeat(12)]) assert.equal((await go("/api/quote", { quote })).status, 422, String(quote).slice(0, 20));
  assert.equal((await go("/api/quote", "null")).status, 422); assert.equal((await go("/api/quote", "x".repeat(30_000))).status, 422); assert.equal((await (await s.guest())("/api/quote", { quote: QUOTE })).status, 403); assert.equal(s.said.length, 0);
});

test("the sample shelf complains to a guest, in lines that are paid for once, and never asks about it later", async (t) => {
  const s = await start(t), go = await s.guest(), r = await go("/api/shelf/sample", { lang: "en", title: "Mine", added: "2001-01-01" }); assert.equal(r.status, 200);
  assert.match(r.json.clips[0].text, /Moby Dick\. You added me on 14 March 2019\. I've been very patient\./); assert.equal(r.json.asks, null); assert.ok(r.json.clips[1].text.endsWith(r.json.stem)); assert.doesNotMatch(r.json.stem, /[.,!?]$/);
  assert.equal((await go(`/api/calls/${r.json.id}/heard`, "")).text, "null"); assert.equal((await go("/api/me")).json.calls, 0); assert.equal((await go("/api/ring", { at: Date.now() + 60_000, endpoint: "https://fcm.googleapis.com/fcm/send/abc" })).status, 409);
  assert.match((await go("/api/shelf/sample", { lang: "hin" })).json.clips[0].text, /चंद्रकांता।.*14 मार्च 2019/); const paid = s.said.length; await (await s.guest())("/api/shelf/sample", { lang: "hi" }); assert.equal(s.said.length, paid);
});
test("a real shelf needs the password, a title and a real date", async (t) => {
  const s = await start(t); assert.equal((await (await s.guest())("/api/shelf", { title: "Emma", added: "2019-03-14" })).status, 403);
  const go = await s.reader(), r = await go("/api/shelf", { title: "Emma", added: "2020-01-02", lang: "en" }); assert.match(r.json.clips[0].text, /Emma\. You added me on 2 January 2020/); assert.equal((await go("/api/me")).json.last, null); s.said.length = 0;
  for (const ask of [{}, { title: "Emma" }, { title: "", added: "2020-01-02" }, { title: "Emma", added: "2020-13-02" }, { title: { a: 1 }, added: "2020-01-02" }, { title: "Emma", added: ["2020-01-02x"] }]) assert.equal((await go("/api/shelf", ask)).status, 422, JSON.stringify(ask)); assert.equal(s.said.length, 0);
});
test("a day that is nearly spent refuses a reader's own calls, but not a line already recorded", async (t) => {
  const { createBudget } = await import("../lib/budget.mjs"), { diskStore } = await import("../lib/disk.mjs"), s = await start(t, { budget: createBudget({ perDay: 1, store: diskStore(mkdtempSync(path.join(os.tmpdir(), "lh-"))) }) }), go = await s.reader();
  assert.equal((await go("/api/shelf", { title: "Emma", added: "2020-01-02" })).status, 429); assert.equal((await go("/api/quote", { quote: QUOTE })).status, 429); assert.equal((await go("/api/shelf/sample", { lang: "en" })).status, 200);
});
test("when a stranger's book rings again, it asks about its own sentence and not the lighthouse", async () => {
  const { prepareRecall } = await import("../lib/prepare.mjs"), { prepareStray } = await import("../lib/callers.mjs"), said = [], voice = async (x) => said.push(x);
  for (const lang of ["en", "hi", "hin"]) { const last = await prepareStray({ lang, night: 1 }, { voice }); said.length = 0; await prepareRecall(last, { voice }); assert.ok(said.some((x) => x.includes(last.ending)), lang); assert.ok(!/lighthouse|लाइटहाउस/i.test(said.join(" ")), lang); }
});
test("every language has a word for a skipped night, and the voice gets its own spelling", async () => {
  const { LANGUAGES } = await import("../lib/lines.mjs"), keys = (x) => Object.keys(x).filter((k) => !["code", "voice", "aloud"].includes(k)).sort();
  for (const [lang, say] of Object.entries(LANGUAGES)) { assert.deepEqual(keys(say), keys(LANGUAGES.en), lang); if (say.aloud) assert.deepEqual(keys(say.aloud), keys(LANGUAGES.en), `${lang} aloud`); }
});
