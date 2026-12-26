import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server.mjs";
import { originFor, signatureOf, twilioFrom } from "../lib/phone.mjs";
import { LANGUAGES } from "../lib/lines.mjs";
import { sampleNight } from "../lib/samples.mjs";

const TWILIO = { sid: `AC${"a".repeat(32)}`, token: "a token", from: "+15005550006", to: "+919800000001" }, SITE = "https://books.example", OWNER = "9800000001";
const sidOf = (n) => `CA${String(n).padStart(32, "0")}`;

/** The app, a signed-in reader, and a Twilio that only notes what it was asked. */
async function start(t, options = {}) {
  const real = globalThis.fetch, placed = [], logged = [], seen = [], judged = [], clock = { now: 1.8e12 }, box = { reply: () => Response.json({ sid: sidOf(placed.length) }, { status: 201 }) };
  const err = console.error; console.error = (...x) => logged.push(x.join(" ")); t.after(() => { globalThis.fetch = real; console.error = err; });
  globalThis.fetch = async (u, o) => { if (String(u).startsWith("http://127.0.0.1:")) return real(u, o); assert.equal(String(u), `https://api.twilio.com/2010-04-01/Accounts/${TWILIO.sid}/Calls.json`); placed.push({ form: Object.fromEntries(o.body), headers: o.headers }); return box.reply(); };
  const app = createApp({ password: "correct horse", twilio: TWILIO, origin: SITE, data: mkdtempSync(path.join(os.tmpdir(), "lh-")), now: () => clock.now, speak: async (x) => Buffer.from(`sound of ${x}`), judgeEnding: async (x) => { judged.push(x); return { choice: "yes", probabilities: { yes: 0.9 } }; }, ...options });
  await new Promise((ok) => app.listen(0, "127.0.0.1", ok)); t.after(() => app.close());
  const base = `http://127.0.0.1:${app.address().port}`, cookieOf = (r) => r.headers.get("set-cookie").split(";")[0];
  const signedIn = cookieOf(await real(`${base}/api/login`, { method: "POST", body: JSON.stringify({ password: "correct horse" }) })), guest = cookieOf(await real(base));
  const as = (cookie) => async (p, method = "POST") => { const r = await real(base + p, { method, headers: { cookie } }), text = await r.text(); seen.push(text); return { status: r.status, ...JSON.parse(text) }; };
  /** Twilio asking for something at an address this app gave it. */
  const twilio = async (url, x = {}, { token = TWILIO.token, sid = placed.at(-1) && sidOf(placed.length), account = TWILIO.sid } = {}) => { const form = new URLSearchParams({ CallSid: sid, AccountSid: account, From: TWILIO.from, To: TWILIO.to, ...x }).toString(); const r = await real(url.replace(SITE, base), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": signatureOf(token, url, form) }, body: form }); return { status: r.status, type: r.headers.get("content-type"), text: await r.text() }; };
  const hear = async (url) => { const r = await real(url.replace(SITE, base)); return { status: r.status, type: r.headers.get("content-type"), text: await r.text() }; };
  return { base, placed, logged, seen, judged, clock, box, reader: as(signedIn), guest: as(guest), twilio, hear, call: () => placed.at(-1).form };
}
const plays = (xml) => [...xml.matchAll(/<Play>([^<]+)<\/Play>/g)].map((m) => m[1]);

test("the signature is Twilio's own", () => assert.equal(signatureOf("12345", "https://mycompany.com/myapp.php?foo=1&bar=2", new URLSearchParams({ CallSid: "CA1234567890ABCDE", Caller: "+14158675309", Digits: "1234", From: "+14158675309", To: "+18005551212" }).toString()), "RSOYDt4T1cUTdK1PDd93/VVr8B8=")); // the example in Twilio's own library

for (const lang of Object.keys(LANGUAGES)) test(`night one reads and hangs up mid-sentence in ${lang}`, async (t) => {
  const s = await start(t); assert.equal((await s.reader("/api/me", "GET")).phone, true); assert.equal((await s.reader(`/api/phone?lang=${lang}&night=1`)).status, 200);
  const c = s.call(); assert.equal(c.To, TWILIO.to); assert.equal(c.From, TWILIO.from); assert.equal(c.TimeLimit, "120"); assert.equal(c.Record, undefined);
  const r = await s.twilio(c.Url); assert.equal(r.status, 200); assert.match(r.type, /^text\/xml/); assert.match(r.text, /^<\?xml version="1\.0" encoding="UTF-8"\?><Response><Play>[^<]+<\/Play><Play>[^<]+<\/Play><Hangup\/><\/Response>$/);
  const [hello, read] = await Promise.all(plays(r.text).map(s.hear)), { spoken, ending, title } = sampleNight(lang, 1, true); // as the voice is given it
  assert.equal(hello.type, "audio/mpeg"); assert.ok(hello.text.includes(title)); assert.equal(read.text, `sound of ${spoken}`); assert.ok(!read.text.includes(ending));
  assert.equal((await s.twilio(c.Url)).text, r.text, "asking twice changes nothing");
});
for (const lang of Object.keys(LANGUAGES)) test(`night two asks, listens, answers and reads on in ${lang}`, async (t) => {
  const s = await start(t); await s.reader(`/api/phone?lang=${lang}&night=2`); const { ending } = sampleNight(lang, 1, true), c = s.call(), ask = await s.twilio(c.Url);
  assert.match(ask.text, new RegExp(`<Response><Gather input="speech" language="${LANGUAGES[lang].code}" speechModel="experimental_conversations" speechTimeout="2" [^>]*actionOnEmptyResult="true"[^>]*><Play>[^<]+</Play></Gather><Hangup/></Response>`));
  const [opening] = plays(ask.text); assert.ok(!(await s.hear(opening)).text.includes(ending)); assert.equal((await s.hear(opening.replace("/opening/", "/yes/"))).status, 404);
  const action = /action="([^"]+)"/.exec(ask.text)[1], said = lang === "hi" ? "ताज़े पैरों के निशान" : "fresh footprints & more", [a, b] = await Promise.all([s.twilio(action, { SpeechResult: said }), s.twilio(action, { SpeechResult: said })]);
  assert.match(a.text, /<Response>(<Play>[^<]+<\/Play>){3}<Hangup\/><\/Response>$/); assert.equal(b.text, a.text); assert.equal((await s.twilio(action, { SpeechResult: "other" })).text, a.text); assert.equal(s.judged.length, 1, "judged once"); assert.equal(s.judged[0].said, said);
  const heard = await Promise.all(plays(a.text).map(s.hear)); assert.ok(heard[0].text.includes(ending)); assert.equal(heard[2].text, `sound of ${sampleNight(lang, 2, true).spoken}`);
});
test("the ending goes nowhere before the answer", async (t) => {
  const s = await start(t); await s.reader("/api/phone?lang=en&night=2"); const ask = await s.twilio(s.call().Url), { ending } = sampleNight("en", 1);
  assert.ok(!JSON.stringify([s.placed, s.seen, ask, s.logged]).includes(ending)); assert.ok(!/hints/.test(ask.text));
});
test("silence, a slow judge and a broken one all count as unsure", async (t) => {
  for (const [said, judgeEnding] of [["", async () => assert.fail("nothing to judge")], ["x", () => new Promise(() => {})], ["x", async () => { throw new Error("down"); }]]) await t.test(async (t2) => {
    const s = await start(t2, { judgeEnding }); await s.reader("/api/phone?lang=en&night=2"); const r = await s.twilio(s.call().Url.replace("/start", "/answer"), { SpeechResult: said });
    assert.match((await s.hear(plays(r.text)[0])).text, /I have it like this/);
  });
});
test("a forged request gets nothing", async (t) => {
  const s = await start(t); await s.reader("/api/phone?lang=en&night=2"); const { Url } = s.call(), answer = Url.replace("/start", "/answer");
  for (const url of [Url, answer, Url.replace("/start", "/ended")]) assert.equal((await s.twilio(url, { CallStatus: "completed" }, { token: "guess" })).status, 403);
  assert.equal((await fetch(Url.replace(SITE, s.base), { method: "POST" })).status, 403); assert.equal(s.judged.length, 0); assert.match((await s.twilio(Url)).text, /Gather/, "the call still works");
});
test("only the call that this app started is answered", async (t) => {
  const s = await start(t); await s.reader("/api/phone?lang=en&night=1"); const { Url } = s.call();
  assert.equal((await s.twilio(Url.replace(/[0-9a-f-]{36}/, crypto.randomUUID()))).status, 404); assert.equal((await s.twilio(Url, {}, { sid: sidOf(99) })).status, 403); assert.equal((await s.twilio(Url, {}, { account: `AC${"b".repeat(32)}` })).status, 403);
  assert.equal((await s.twilio(Url.replace("/start", "/answer"))).status, 404, "night one asks nothing"); assert.equal((await s.hear(Url)).status, 404);
});
test("the sound links stop when the call ends or gets old, and can't be changed", async (t) => {
  const s = await start(t); await s.reader("/api/phone?lang=en&night=1"); const { Url, StatusCallback } = s.call(), [link, other] = plays((await s.twilio(Url)).text), status = async (u) => (await s.hear(u)).status;
  assert.equal(await status(link), 200); assert.equal(await status(link.replace("/opening/", "/read/")), 404); assert.equal(await status(link.replace(/\/(\d{13})\./, (_, n) => `/${Number(n) + 60_000}.`)), 404); assert.equal(await status(`${SITE}${link.slice(link.indexOf("/phone"), -5)}x.mp3`), 404);
  s.clock.now += 4 * 60_000; assert.equal(await status(link), 404); assert.match((await s.twilio(Url)).text, /<Response><Hangup\/><\/Response>/);
  s.clock.now -= 60_000; assert.equal(await status(other), 200); assert.equal((await s.twilio(StatusCallback, { CallStatus: "completed" })).status, 204); assert.equal(await status(other), 404); assert.equal((await s.twilio(StatusCallback, { CallStatus: "completed" })).status, 204);
});
test("a guest can't start a call or see that there is one", async (t) => {
  const s = await start(t); assert.equal((await s.guest("/api/me", "GET")).phone, false); assert.equal((await s.guest("/api/phone?lang=en&night=1")).status, 403);
  assert.equal((await fetch(`${s.base}/api/phone?lang=en&night=1`, { method: "POST" })).status, 401); assert.equal(s.placed.length, 0);
});
test("one at a time, and ten a day", async (t) => {
  const s = await start(t), ring = async () => (await s.reader("/api/phone?lang=en&night=1")).status, end = () => s.twilio(s.call().StatusCallback, { CallStatus: "no-answer" });
  assert.deepEqual((await Promise.all([ring(), ring()])).sort(), [200, 409]); assert.equal(s.placed.length, 1); await end();
  for (let n = 2; n <= 10; n++) { assert.equal(await ring(), 200); await end(); }
  assert.equal(await ring(), 429); assert.equal(s.placed.length, 10); s.clock.now += 86_400_000; assert.equal(await ring(), 200);
});
test("it never dials twice by itself, and a refusal says why without the number", async (t) => {
  const s = await start(t), ring = () => s.reader("/api/phone?lang=en&night=1"), no = (code, status = 400) => { s.box.reply = () => Response.json({ code, message: `The number ${TWILIO.to} is unverified.` }, { status }); };
  no(21219); let r = await ring(); assert.equal(r.status, 502); assert.match(r.error, /Verify your own number/); no(99999); assert.match((await ring()).error, /\(99999\)/); assert.equal(s.placed.length, 2);
  s.box.reply = () => { throw new TypeError("no network"); }; r = await ring(); assert.match(r.error, /may still ring/); assert.equal(s.placed.length, 3); assert.equal((await ring()).status, 409, "it may be ringing"); assert.equal(s.placed.length, 3);
});
test("nobody can choose the number, and nobody is shown it", async (t) => {
  const s = await start(t); await s.reader("/api/phone?lang=en&night=1&to=%2B15005550001&To=%2B15005550001&OWNER_PHONE=%2B15005550001"); assert.equal(s.call().To, TWILIO.to);
  await s.reader("/api/me", "GET"); const x = await s.twilio(s.call().Url); await s.twilio(s.call().Url, {}, { token: "guess" }); await s.reader("/api/phone?lang=en&night=1");
  assert.ok(!JSON.stringify([s.seen, s.logged, x]).includes(OWNER)); assert.ok(!JSON.stringify([s.seen, s.logged, x]).includes(TWILIO.token));
});
test("without every secret it is off", async (t) => {
  const env = { TWILIO_ACCOUNT_SID: TWILIO.sid, TWILIO_AUTH_TOKEN: "x", TWILIO_FROM: TWILIO.from, OWNER_PHONE: `${TWILIO.to}\n` }; assert.equal(twilioFrom(env).to, TWILIO.to);
  for (const name of Object.keys(env)) assert.equal(twilioFrom({ ...env, [name]: undefined }), null, name);
  const s = await start(t, { twilio: null }); assert.equal(twilioFrom({ ...env, OWNER_PHONE: OWNER }), null); assert.match(s.logged[0], /OWNER_PHONE/); assert.ok(!s.logged[0].includes(OWNER));
  assert.equal((await s.reader("/api/me", "GET")).phone, false); assert.equal((await s.reader("/api/phone?lang=en&night=1")).status, 404); assert.equal((await s.twilio(`${SITE}/phone/${crypto.randomUUID()}/start`, {}, { sid: sidOf(1) })).status, 404); assert.equal(s.placed.length, 0);
});
test("without a configured address it uses the https one the reader came by", () => {
  const at = (host, proto) => originFor("", { headers: { host, "x-forwarded-proto": proto } }); assert.equal(originFor("https://a.example/", {}), "https://a.example"); assert.equal(at("x.trycloudflare.com", "https"), "https://x.trycloudflare.com");
  for (const [h, p] of [["localhost:4310", "http"], ["x.example", "http"], ["localhost", "https"], ["a.example/x", "https"], [undefined, "https"]]) assert.equal(at(h, p), null);
});
