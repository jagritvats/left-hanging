import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server.mjs";
import { diskStore } from "../lib/disk.mjs";
import { createBudget, OverBudget } from "../lib/budget.mjs";
import { createDoor } from "../lib/door.mjs";
import * as sarvam from "../lib/sarvam.mjs";

const dir = () => mkdtempSync(path.join(os.tmpdir(), "lh-"));
const TEXT = "The lighthouse had been empty for eleven years when Maren rowed out to it with a borrowed key. She had expected dust, and there was dust, thick as flour on the stairs. What she had not expected was the row of fresh footprints climbing through it.";
const results = { documents: [{ pages: [{ image_width: 100, image_height: 150, blocks: [{ layout_tag: "paragraph", text: TEXT, reading_order: 1, coordinates: { x1: 10, x2: 90 } }] }] }] };
async function start(t, options = {}) {
  let photos = 0;
  const app = createApp({ readPhoto: async () => { photos++; return results; }, findPayoffs: async () => [], findIdeas: async () => [], checkTrue: async () => [], speak: async () => Buffer.from("mp3"), data: dir(), ...options });
  await new Promise((ok) => app.listen(0, "127.0.0.1", ok)); t.after(() => app.close());
  const base = `http://127.0.0.1:${app.address().port}`;
  const go = (p, { cookie, ...o } = {}) => fetch(base + p, { ...o, headers: { ...o.headers, ...(cookie && { cookie }) } });
  return { base, go, photos: () => photos, login: (password, headers = {}) => go("/api/login", { method: "POST", body: JSON.stringify({ password }), headers }), page: (cookie) => go("/api/page?title=x", { method: "POST", cookie, headers: { "content-type": "image/jpeg" }, body: "photo" }) };
}
const cookieOf = (r) => r.headers.get("set-cookie").split(";")[0];

test("without the password there is only the sample, and no photo is read", async (t) => {
  const s = await start(t, { password: "correct horse" });
  const first = await s.go("/"), guest = cookieOf(first); assert.match(await (await s.go("/login")).text(), /Password/);
  assert.equal(cookieOf(await s.go("/", { cookie: guest })).split(".")[0], guest.split(".")[0], "a guest stays the same guest, for another thirty days"); assert.equal((await s.page(guest)).status, 403);
  for (const p of ["/api/me", "/voice/00000000000000000000000000000000.mp3"]) assert.equal((await s.go(p)).status, 401, p);
  for (const p of ["/icon.svg", "/favicon.ico"]) assert.equal((await s.go(p)).headers.get("content-type"), "image/svg+xml", p);
  assert.equal((await s.page()).status, 401); assert.equal((await s.login("wrong")).status, 401); assert.equal((await s.go("/api/login", { method: "POST", body: "{" })).status, 401); assert.equal(s.photos(), 0);
  const ok = await s.login("correct horse"); assert.equal(ok.status, 200); assert.match(ok.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/); assert.ok(!ok.headers.get("set-cookie").includes("Secure"));
  assert.match((await s.login("correct horse", { "x-forwarded-proto": "https" })).headers.get("set-cookie"), /Secure/);
  assert.equal((await s.page(cookieOf(ok))).status, 200);
});
test("a forged, altered or old cookie is refused", () => {
  let now = 1e12; const door = createDoor({ password: "correct horse", store: diskStore(dir()), now: () => now }), req = (cookie) => ({ headers: { cookie } });
  const c = door.enter("correct horse", req()).cookie.split(";")[0]; assert.ok(door.reader(req(c)));
  assert.equal(door.reader(req(c.replace(/reader=./, "reader=z"))), null); assert.equal(door.reader(req("reader=me.9999999999999.x")), null); assert.equal(door.reader(req("reader=..")), null);
  now += 31 * 86_400_000; assert.equal(door.reader(req(c)), null);
});
test("guessing is stopped, even the right guess, until the wait is over", () => {
  let now = 1e12; const door = createDoor({ password: "correct horse", store: diskStore(dir()), now: () => now }), req = { headers: {} };
  for (let i = 0; i < 10; i++) assert.equal(door.enter("no", req).refused, "wrong"); assert.equal(door.enter("correct horse", req).refused, "wait");
  const from = (ip, remoteAddress = "127.0.0.1") => ({ headers: { "cf-connecting-ip": ip }, socket: { remoteAddress } });
  assert.ok(door.enter("correct horse", from("203.0.113.9")).cookie, "someone else is not kept out");
  for (let i = 0; i < 10; i++) door.enter("no", from(`203.0.113.${i}`, "198.51.100.7")); assert.equal(door.enter("correct horse", from("203.0.113.99", "198.51.100.7")).refused, "wait", "a header from outside is not believed");
  now += 16 * 60_000; assert.ok(door.enter("correct horse", req).cookie);
});
test("each reader has their own calls", async (t) => {
  const s = await start(t, { password: "correct horse" }), a = cookieOf(await s.login("correct horse")), b = cookieOf(await s.login("correct horse"));
  const { id } = await (await s.page(a)).json(), heard = (cookie) => s.go(`/api/calls/${id}/heard`, { method: "POST", cookie });
  assert.equal((await heard(b)).status, 404); assert.equal((await heard(a)).status, 200);
  const last = async (cookie) => (await (await s.go("/api/me", { cookie })).json()).last; assert.ok(await last(a)); assert.equal(await last(b), null);
});
test("without a password, only this computer is answered", async (t) => {
  const s = await start(t), status = await new Promise((ok) => http.get(s.base, { headers: { host: "somewhere.trycloudflare.com" } }, (r) => { r.resume(); ok(r.statusCode); }));
  assert.equal(status, 403); assert.equal((await s.go("/")).status, 200);
});

test("money is set aside before it is spent, and a restart remembers", () => {
  const at = diskStore(dir()), day = () => "2026-12-25", b = createBudget({ perDay: 10, store: at, day }), settle = b.hold(6);
  assert.throws(() => b.hold(5), OverBudget); settle(2); settle(2); assert.equal(b.spent(), 2); b.hold(8)(8);
  assert.throws(() => createBudget({ perDay: 10, store: at, day }).need(0.01), OverBudget);
  assert.equal(createBudget({ perDay: 10, store: at, day: () => "2026-12-26" }).spent(), 0);
});
test("a call isn't started unless there's enough to finish it", async (t) => {
  const s = await start(t, { budget: createBudget({ perDay: 5, store: diskStore(dir()) }) }), r = await s.page();
  assert.equal(r.status, 429); assert.match((await r.json()).error, /tomorrow/); assert.equal(s.photos(), 0);
});
test("every kind of Sarvam call is counted, and refused calls are free", async (t) => {
  const real = globalThis.fetch, b = createBudget({ perDay: 100, store: diskStore(dir()) }); t.after(() => { globalThis.fetch = real; sarvam.countAgainst(null); }); sarvam.countAgainst(b);
  let reply = {}, status = 200; globalThis.fetch = async () => new Response(JSON.stringify(reply), { status });
  const cost = async (f) => { const before = b.spent(); await f().catch(() => {}); return Number((b.spent() - before).toFixed(4)); };
  reply = { audios: ["AA=="] }; assert.equal(await cost(() => sarvam.speak("x".repeat(1000))), 2.36);
  reply = { choices: [], usage: { prompt_tokens: 1000, completion_tokens: 1000 } }; assert.equal(await cost(() => sarvam.findPayoffs("x")), 0.0413);
  reply = { answers: {}, usage: { input_tokens: 1000 } }; assert.equal(await cost(() => sarvam.judgeEnding({})), 0.0047);
  reply = { transcript: "x" }; assert.equal(await cost(() => sarvam.listen(Buffer.alloc(30_000), "audio/webm")), 0.0964);
  reply = { job_id: "1", status: "completed" }; assert.equal(await cost(() => sarvam.readPhoto(Buffer.from("x"), "image/jpeg")), 0.59);
  status = 400; assert.equal(await cost(() => sarvam.speak("x".repeat(1000))), 0);
  status = 200; globalThis.fetch = async () => { throw new Error("cut off"); }; assert.equal(await cost(() => sarvam.speak("x".repeat(1000))), 2.36);
});
