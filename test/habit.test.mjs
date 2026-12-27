import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server.mjs";
import { inARow, isZone, nextAt } from "../lib/nightly.mjs";
import { keptOf, toAsk } from "../lib/kept.mjs";
import { LANGUAGES } from "../lib/lines.mjs";
import { sampleNight } from "../lib/samples.mjs";
import { nightlyFile } from "../public/ics.js";

const at = (iso) => Date.parse(iso), iso = (t) => new Date(t).toISOString(), DAY = 86_400_000, PUSH = "https://fcm.googleapis.com/fcm/send/abc";

test("nine at night is nine at night, wherever the reader is", () => {
  const after = at("2026-12-27T12:00:00Z");
  for (const [zone, want] of [["Asia/Kolkata", "2026-12-27T15:30:00Z"], ["America/New_York", "2026-12-28T02:00:00Z"], ["Pacific/Auckland", "2026-12-28T08:00:00Z"], ["Pacific/Honolulu", "2026-12-28T07:00:00Z"], ["UTC", "2026-12-27T21:00:00Z"]]) assert.equal(iso(nextAt("21:00", zone, after)), iso(at(want)), zone);
  assert.equal(iso(nextAt("21:00", "Asia/Kolkata", at("2026-12-27T15:30:00Z"))), "2026-12-28T15:30:00.000Z", "at nine exactly, the next one is tomorrow");
  assert.ok(isZone("Asia/Calcutta")); for (const x of ["", undefined, "Mars/Olympus"]) assert.ok(!isZone(x));
});
test("it stays at the same time when the clocks change", () => {
  let t = at("2026-03-07T00:00:00Z"); const hours = []; for (let i = 0; i < 3; i++) hours.push(iso(t = nextAt("21:00", "America/New_York", t)).slice(5, 16));
  assert.deepEqual(hours, ["03-07T02:00", "03-08T02:00", "03-09T01:00"]); // from 21:00 EST to 21:00 EDT
  assert.equal(iso(nextAt("02:30", "America/New_York", at("2026-03-08T06:00:00Z"))), "2026-03-08T07:30:00.000Z", "a time that is skipped rings an hour late");
  const twice = nextAt("01:30", "America/New_York", at("2026-11-01T04:00:00Z")); assert.equal(iso(twice), "2026-11-01T05:30:00.000Z"); assert.equal(iso(nextAt("01:30", "America/New_York", twice)), "2026-11-02T06:30:00.000Z", "a time that comes twice rings once");
});
test("nights in a row are the reader's own nights", () => {
  const z = "Asia/Kolkata", now = at("2026-12-27T16:00:00Z"), nine = at("2026-12-27T15:30:00Z");
  assert.equal(inARow([nine, nine - DAY, nine - 2 * DAY], z, now), 3); assert.equal(inARow([nine - DAY, nine - 2 * DAY], z, now), 2, "tonight is still to come"); assert.equal(inARow([nine - 2 * DAY], z, now), 0); assert.equal(inARow([], z, now), 0);
  assert.equal(inARow([at("2026-12-26T19:30:00Z"), nine], z, now), 2, "one in the morning is still last night");
});
test("the calendar file repeats every night, at a time without a zone", () => {
  const f = nightlyFile({ time: "21:00", url: "https://book.test/?call", now: new Date(2026, 11, 27, 22, 0), id: "x" });
  for (const x of ["DTSTART:20261228T210000", "RRULE:FREQ=DAILY", "URL:https://book.test/?call", "UID:x@left-hanging"]) assert.ok(f.includes(`\r\n${x}\r\n`), x);
  assert.ok(!/TZID|DTSTART.*Z/.test(f)); assert.ok(f.endsWith("END:VCALENDAR\r\n")); assert.ok(f.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)); assert.match(nightlyFile({ time: "21:00", url: "u", now: new Date(2026, 11, 27, 20, 0) }), /DTSTART:20261227T210000/);
});

test("an ending is kept only once it was asked for and answered rightly", () => {
  const one = { stem: "a b c", ending: "SECRET.", title: "T", page: 3, heard: "2026-01-01", made: "2026-01-01" }, about = { stem: one.stem, ending: one.ending, page: 3 };
  assert.deepEqual(keptOf([one, { ...one, recall: true, about }]), []); assert.deepEqual(keptOf([{ ...one, about, answers: { ending: { verdict: "no" } } }]), []);
  const kept = keptOf([one, { ...one, about, answers: { ending: { verdict: "yes" } } }, { ...one, about, answers: { ending: { verdict: "yes" } } }]); assert.equal(kept.length, 1); assert.equal(kept[0].ending, "SECRET."); assert.equal(kept[0].page, 3);
});
test("tonight it asks what it hasn't asked, and then what it asked longest ago", () => {
  const c = (stem, heard, more) => ({ stem, ending: "x", heard, made: heard, ...more }), asks = (stem, heard) => c(stem, heard, { recall: true, about: { stem, ending: "x" }, answers: { ending: {} } });
  const calls = [c("a", "1"), c("b", "2"), c("s", "9", { sample: 1 })]; assert.equal(toAsk(calls).stem, "b"); calls.push(asks("b", "3")); assert.equal(toAsk(calls).stem, "a"); calls.push(asks("a", "4")); assert.equal(toAsk(calls).stem, "b"); calls.push(asks("b", "5")); assert.equal(toAsk(calls).stem, "a"); assert.equal(toAsk([]), null);
});

async function start(t) {
  let now = at("2026-12-27T12:00:00Z"); const real = globalThis.fetch, s = { rung: 0, status: 201, said: [], judged: "yes" }, data = mkdtempSync(path.join(os.tmpdir(), "lh-"));
  globalThis.fetch = (u, o) => (String(u) === PUSH ? (s.rung++, Promise.resolve(new Response(null, { status: s.status }))) : real(u, o));
  const app = createApp({ password: "correct horse", data, now: () => now, speak: async (x) => { s.said.push(x); return Buffer.from("mp3"); }, listen: async () => "", judgeEnding: async () => ({ choice: s.judged, probabilities: { [s.judged]: 0.9 } }), markIdeas: async () => ({}), checkIdeas: async () => ({}) });
  await new Promise((ok) => app.listen(0, "127.0.0.1", ok)); t.after(() => { globalThis.fetch = real; app.close(); });
  const base = `http://127.0.0.1:${app.address().port}`, cookie = (await fetch(base)).headers.get("set-cookie").split(";")[0];
  const go = (p, x) => fetch(base + p, { method: x === undefined ? "GET" : "POST", headers: { cookie, "content-type": typeof x === "string" ? "text/plain" : "application/json" }, body: typeof x === "string" ? x : JSON.stringify(x) });
  Object.defineProperty(s, "now", { get: () => now, set: (x) => { now = x; } });
  return Object.assign(s, { app, go, data, json: async (p, x) => (await go(p, x)).json(),
    sample: async (n, lang = "en") => { const c = await s.json(`/api/sample?lang=${lang}&night=${n}`, ""); if (n === 2) await go(`/api/calls/${c.id}/ending`, "x"); await go(`/api/calls/${c.id}/heard`, ""); return c; },
    /** Moves to the next night and rings. Gives the call that is waiting. */
    night: async () => { now = (await s.json("/api/me")).nightly.at; await app.ringDue(); return s.json("/api/ringing"); } });
}
const NINE = { time: "21:00", zone: "Asia/Kolkata", endpoint: PUSH };

test("it rings every night until it is turned off, and goes on from where the sample stopped", async (t) => {
  const s = await start(t); assert.equal((await s.go("/api/nightly", NINE)).status, 409); await s.sample(1);
  for (const bad of [{ time: "9pm" }, { zone: "Mars/Olympus" }, { endpoint: "https://example.com/" }]) assert.equal((await s.go("/api/nightly", { ...NINE, ...bad })).status, 400);
  assert.equal(iso((await s.json("/api/nightly", NINE)).at), "2026-12-27T15:30:00.000Z"); assert.equal(await s.app.ringDue(), s.now + 3.5 * 3_600_000); assert.equal(s.rung, 0);
  const one = await s.night(); assert.equal(s.rung, 1); assert.equal(one.sample, 2); assert.equal(one.recall, false); assert.ok(!JSON.stringify(one).includes("climbing"));
  await s.app.ringDue(); assert.equal(s.rung, 1, "once a night"); await s.go(`/api/calls/${one.id}/ending`, "x"); await s.go(`/api/calls/${one.id}/heard`, "");
  const two = await s.night(); assert.equal(iso(s.now), "2026-12-28T15:30:00.000Z"); assert.equal(s.rung, 2); assert.equal(two.recall, true); assert.equal(two.page, 13); assert.equal(two.clips[0].name, "opening", "nobody skipped a call");
  await s.go("/api/nightly", { off: true }); assert.equal((await s.json("/api/me")).nightly, null); s.now += 3 * DAY; assert.equal(await s.app.ringDue(), null); assert.equal(s.rung, 2);
});
for (const lang of Object.keys(LANGUAGES)) test(`after a skipped night it says so once, in ${lang}`, async (t) => {
  const s = await start(t), line = LANGUAGES[lang].missed; await s.sample(1, lang); await s.json("/api/nightly", NINE); await s.night();
  const next = await s.night(); assert.equal(next.clips[0].text, line ?? next.clips.find((c) => c.name === "opening").text); assert.equal(next.clips[line ? 1 : 0].name, "opening");
  await s.go(`/api/calls/${next.id}/answered`, ""); await s.go(`/api/calls/${next.id}/closed`, ""); assert.equal(await s.json("/api/ringing"), null, "hung up on, so it doesn't ring again");
  assert.equal((await s.night()).clips[0].name, "opening", "picking up is enough"); assert.ok(s.said.filter((x) => x === line).length <= 1);
});
test("a language without the line just says hello", async (t) => {
  const { missed } = LANGUAGES.en; delete LANGUAGES.en.missed; t.after(() => { LANGUAGES.en.missed = missed; });
  const s = await start(t); await s.sample(1); await s.json("/api/nightly", NINE); await s.night(); assert.equal((await s.night()).clips[0].name, "opening");
});
test("after five unanswered nights it stops by itself", async (t) => {
  const s = await start(t); await s.sample(1); await s.json("/api/nightly", NINE);
  for (let i = 0; i < 5; i++) { const c = await s.night(); await s.go(`/api/calls/${c.id}/closed`, ""); }
  assert.equal(s.rung, 5); assert.equal(readdirSync(path.join(s.data, "calls")).length, 2, "calls nobody took are not piled up");
  s.now += DAY; assert.equal(await s.app.ringDue(), null); assert.equal(s.rung, 5); assert.equal((await s.json("/api/me")).nightly.stopped, "quiet");
  assert.equal((await s.json("/api/nightly", NINE)).stopped, null); await s.night(); assert.equal(s.rung, 6);
});
test("any call taken in between counts as picking up", async (t) => {
  const s = await start(t); await s.sample(1); await s.json("/api/nightly", NINE); await s.night(); s.now += 3_600_000; await s.sample(1); assert.equal((await s.night()).clips[0].name, "opening");
});
test("a night when the phone couldn't be reached isn't the reader's fault, and a browser that is gone isn't rung", async (t) => {
  const s = await start(t); await s.sample(1); await s.json("/api/nightly", NINE); s.status = 500; await s.night(); for (let i = 0; i < 6; i++) { s.now += 200_000; await s.app.ringDue(); }
  s.status = 201; assert.equal((await s.night()).clips[0].name, "opening"); s.status = 410; await s.night(); assert.equal((await s.json("/api/me")).nightly.stopped, "gone");
});
test("a computer that was asleep at nine doesn't ring at breakfast", async (t) => {
  const s = await start(t); await s.sample(1); s.now = (await s.json("/api/nightly", NINE)).at + 10 * 3_600_000; assert.equal(iso(await s.app.ringDue()), "2026-12-28T15:30:00.000Z"); assert.equal(s.rung, 0);
});
test("a reader who travels is rung at nine there, and not twice in one night", async (t) => {
  const s = await start(t); await s.sample(1); await s.json("/api/nightly", NINE);
  assert.equal(iso((await s.json("/api/nightly", { zone: "Europe/London" })).at), "2026-12-27T21:00:00.000Z"); await s.json("/api/nightly", { zone: "Asia/Kolkata" }); await s.night();
  assert.equal(iso((await s.json("/api/nightly", { zone: "Europe/London" })).at), "2026-12-28T21:00:00.000Z");
});
test("a call set for later and the nightly one don't replace each other", async (t) => {
  const s = await start(t); await s.sample(1); const { at: nine } = await s.json("/api/nightly", NINE); await s.json("/api/ring", { at: nine + 3_600_000, endpoint: PUSH });
  const c = await s.night(); await s.go(`/api/calls/${c.id}/closed`, ""); assert.equal(await s.json("/api/ringing"), null); s.now = nine + 3_600_000; await s.app.ringDue(); assert.equal(s.rung, 2); assert.equal((await s.json("/api/ringing")).recall, true);
});
test("nothing the page is sent gives an ending away before it is answered", async (t) => {
  const s = await start(t), end = sampleNight("en", 1).ending, look = async () => (await Promise.all(["/api/me", "/api/kept?zone=Asia/Kolkata", "/api/ringing", "/api/ring"].map(async (p) => (await s.go(p)).text()))).join();
  await s.sample(1); const set = await (await s.go("/api/nightly", NINE)).text(); assert.ok(!(set + await look()).includes(end)); const c = await s.night(); assert.ok(!(await look()).includes(end)); assert.ok(!(await (await s.go("/api/tonight", "")).text()).includes(end));
  s.judged = "no"; await s.go(`/api/calls/${c.id}/ending`, "x"); await s.go(`/api/calls/${c.id}/heard`, ""); assert.deepEqual((await s.json("/api/kept")).kept, []);
  s.judged = "yes"; await s.go(`/api/calls/${c.id}/ending`, "x"); await s.sample(2); const r = await s.json("/api/kept?zone=Asia/Kolkata");
  assert.equal(r.kept.length, 1); assert.equal(r.kept[0].ending, end); assert.equal(r.kept[0].page, 12); assert.ok(!JSON.stringify(r).includes(sampleNight("en", 2).ending), "the next one is still a secret"); assert.equal(r.nights, 1); const me = await s.json("/api/me"); assert.equal(me.asked, 1, "one sentence, however often it is asked"); assert.equal(me.right, 1);
});
test("deleting also ends the nightly call", async (t) => {
  const s = await start(t); await s.sample(1); await s.json("/api/nightly", NINE); await s.night(); await s.go("/api/forget", ""); for (const d of ["nights", "rings", "calls"]) assert.equal(readdirSync(path.join(s.data, d)).length, 0, d); assert.equal(await s.app.ringDue(), null);
});
test("the calendar's link starts tonight's call", async (t) => { const s = await start(t); assert.equal(await s.json("/api/tonight", ""), null); await s.sample(1); const c = await s.json("/api/tonight", ""); assert.equal(c.sample, 2); assert.equal(c.asks, "ending"); });
