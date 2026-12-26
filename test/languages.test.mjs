import test from "node:test";
import assert from "node:assert/strict";
import { readResults, tongueOf } from "../core/page.mjs";
import { cutAtPayoff, cutByRule, sentencesOf } from "../core/cut.mjs";
import { settlePage } from "../core/mark.mjs";
import { LANGUAGES, opening, questions } from "../lib/lines.mjs";
import { sampleNight } from "../lib/samples.mjs";
import { chooseIdeas, prepare, prepareRecall, prepareSample } from "../lib/prepare.mjs";
import { listen, respell } from "../lib/sarvam.mjs";

const block = (layout_tag, text, x1 = 100, x2 = 900) => ({ layout_tag, text, coordinates: { x1, x2 } });
const photo = (...blocks) => ({ documents: [{ pages: [{ image_width: 1000, image_height: 1500, blocks: blocks.map((b, i) => ({ ...b, reading_order: i })) }] }] });
const numberIn = (text) => readResults(photo(block("header", text), block("paragraph", "कुछ।"))).pages[0].number, textOf = (...t) => readResults(photo(...t.map((x) => block("paragraph", x)))).text;
const words = (t) => t.split(/\s+/).length, HINDI = /[\u0900-\u097f]/;

test("page numbers in Hindi digits are found, chapter numbers are not", () => {
  assert.equal(numberIn("४७"), 47); assert.equal(numberIn("आख़िरी चिट्ठी ४७"), 47); assert.equal(numberIn("१२ गोदान"), 12); assert.equal(numberIn("— ९० —"), 90); assert.equal(numberIn("गोदान 45"), 45);
  for (const t of ["अध्याय 4", "अध्याय ४", "भाग २", "गोदान"]) assert.equal(numberIn(t), null, t);
});
test("old Hindi print is tidied: spaces and bars for dandas, verse numbers, hyphens at the end of a line", () => {
  assert.equal(textOf("वह आया ।\nफिर गया |"), "वह आया। फिर गया।"); assert.equal(textOf("राम कथा || १२ ||"), "राम कथा॥"); assert.equal(textOf("उसके माता-\nपिता आए।"), "उसके माता-पिता आए।"); assert.equal(textOf("a | b"), "a | b");
});
test("a Hindi sentence runs on across a break, and a finished one doesn't", () => { assert.equal(textOf("वह धीरे से", "बाहर निकला।", "फिर रात हुई।"), "वह धीरे से बाहर निकला।\n\nफिर रात हुई।"); });
test("Hindi abbreviations and initials don't end a sentence, and a danda does", () => {
  assert.equal(sentencesOf("डॉ. शर्मा और पं. नेहरू आए। रु. 500 मिले। वे बैठ गए।").length, 3); assert.equal(sentencesOf("एस. के. वर्मा आए। वह गई॥ फिर?").length, 3); assert.equal(sentencesOf("वह घर आई. फिर सो गई.").length, 2);
});
const DOCTOR = "डॉ. शर्मा रोज़ सुबह नौ बजे अपना ताला खोलते और पहले मरीज़ का इंतज़ार करते। उस दिन पहला मरीज़ नहीं, एक डाकिया आया। रात को जब उन्होंने काँपते हाथों से लिफ़ाफ़ा खोला, तो उसमें उनकी माँ की खोई हुई अँगूठी निकली।";
test("a payoff copied without its dots still finds its place", () => { const c = cutAtPayoff(DOCTOR, { sentence: "रात को जब उन्होंने कांपते हाथों से लिफाफा खोला", payoff: "खोई हुई अंगूठी निकली" }); assert.ok(c.ok, c.why); assert.match(c.spoken, /माँ की$/); assert.equal(c.ending, "खोई हुई अँगूठी निकली।"); });
test("a dash printed as a hyphen is a pause", () => assert.match(cutAtPayoff(`${DOCTOR} उसने धीरे से मुड़कर कहा- "अँगूठी मेरी नहीं है।"`, { payoff: "अँगूठी मेरी नहीं है" }).why, /pause/));
test("it knows Hindi, Hindi in English letters, and English", () => { for (const [lang, want] of [["en", "en"], ["hi", "hi"], ["hin", "hin"]]) for (const n of [1, 2]) assert.equal(tongueOf(sampleNight(lang, n).text), want); assert.equal(tongueOf("Kabir ki train miss ho gayi."), "hin"); assert.equal(tongueOf("Kabir missed the last train."), "en"); });

for (const lang of Object.keys(LANGUAGES)) test(`the sample in ${lang} is cut where it should be, and its ideas are true words of the page`, () => {
  for (const night of [1, 2]) { const s = sampleNight(lang, night); assert.ok(s.ending && s.text.includes(s.ending) && s.spoken.endsWith(s.stem)); assert.ok(!s.spoken.includes(s.ending)); assert.ok(cutByRule(s.text)); assert.ok(s.ideas.every((i) => words(i.idea) <= 6)); }
});
test("what the voice is given matches what is shown, word for word, with no Hindi in English letters", () => {
  for (const n of [1, 2]) { const a = sampleNight("hin", n), b = sampleNight("hin", n, true); for (const k of ["text", "stem", "spoken", "ending"]) assert.equal(words(a[k]), words(b[k]), k); assert.ok(!HINDI.test(a.text)); assert.equal(tongueOf(b.text.match(/[a-z]+/gi).join(" ")), "en"); }
  const [a, b] = [false, true].map((aloud) => ({ ...questions(sampleNight("hin", 1, aloud), "X", "hin", aloud), opening1: opening("hin", "", 12, aloud), opening2: opening("hin", "", null, aloud) }));
  for (const k in a) { assert.equal(words(a[k]), words(b[k]), k); assert.ok(!HINDI.test(a[k])); if (HINDI.test(b[k])) assert.equal(tongueOf(b[k].replace(/[\u0900-\u097f]+/g, "").trim()), "en"); }
});
test("the sample in Hinglish shows English letters and speaks Hindi ones", async () => {
  const said = [], r = await prepareSample("hin", 2, { voice: async (t) => { said.push(t); return t; } });
  assert.match(r.clips.opening.text, /^Hello\. Main Lighthouse bol rahi hoon/); assert.match(r.clips.opening.audio, /मैं Lighthouse बोल रही हूँ/); assert.ok(said.every((t) => tongueOf(t) !== "hin"));
  const again = await prepareRecall({ ...sampleNight("hin", 1), sample: 1, lang: "hin" }, { voice: async (t) => t, respell: () => assert.fail("the sample is spelled already") }); assert.equal(again.clips.i1.audio, r.clips.i1.audio); assert.match(again.clips.bye.audio, /पर खुली हूँ/);
});

const PAGE = "Raat ke do baje station bilkul khaali tha. Kabir ne apna bag bench par rakha aur phone check kiya, lekin network gayab tha. Last train nikal chuki thi, aur agli train subah paanch baje thi. Kabir ne mudkar dekha ki uske peeche ek buzurg aadmi khada tha.";
const photographed = (respell, last) => prepare({ title: "Station", lang: "hin", last }, { readPhoto: async () => photo(block("page-number", "31"), block("paragraph", PAGE)), findPayoffs: async () => [{ payoff: "buzurg aadmi khada tha" }], findIdeas: async () => [], checkTrue: async () => [], voice: async (t) => t, respell });
test("a Hinglish page is respelled for the voice only, and only if every word is still there", async (t) => {
  t.mock.method(console, "error", () => {}); const hindi = async (list) => list.map((x) => x.replace(/\btha\b/g, "था"));
  const r = await photographed(hindi); assert.ok(!HINDI.test(r.clips.read.text)); assert.match(r.clips.read.audio, /khaali था/);
  for (const broken of [undefined, async () => [], async (l) => l.map((x) => `${x} था`), async (l) => l.map(() => "Something else"), async () => { throw new Error("down"); }]) assert.equal((await photographed(broken)).clips.read.audio, r.clips.read.text);
  const last = { ...sampleNight("hin", 1), lang: "hin" }, two = await photographed(hindi, last); assert.match(two.clips.opening.audio, /socha था/); assert.equal(two.clips.opening.text.includes("था"), false); assert.match(two.clips.read.audio, /khaali था|nikal/);
});
test("a page already in Hindi letters isn't respelled", async () => { const asked = []; await prepare({ title: "", lang: "hin" }, { readPhoto: async () => photo(block("paragraph", `${DOCTOR} ${DOCTOR.replace("डॉ. शर्मा", "वे")}`)), findPayoffs: async () => [], findIdeas: async () => [], checkTrue: async () => [], voice: async (t) => t, respell: async (l) => { asked.push(...l); return l; } }); assert.deepEqual(asked, []); });
test("ideas must be in the language of the page, and end the way it does", async () => {
  const cut = cutAtPayoff(DOCTOR, { payoff: "खोई हुई अँगूठी निकली" }), quote = "पहला मरीज़ नहीं, एक डाकिया आया", got = await chooseIdeas(DOCTOR, cut, "", { findIdeas: async () => [{ idea: "A postman came.", quote }, { idea: "एक डाkiya आया", quote }, { idea: "एक डाकिया आया", quote }], checkTrue: async (a, b, x) => x });
  assert.deepEqual(got.map((x) => x.idea), ["एक डाकिया आया।"]);
});
test("one judge sure and the other half sure is praise, both half sure is not", () => { const one = [{ id: "i1" }]; assert.equal(settlePage(one, { i1: "partly" }, { i1: "got" }).lead, "all"); assert.equal(settlePage(one, { i1: "got" }, { i1: "partly" }).lead, "all"); assert.equal(settlePage(one, { i1: "partly" }, { i1: "partly" }).lead, "thanks"); assert.equal(settlePage(one, { i1: "got" }, { i1: "wrong" }).lead, "thanks"); });
test("answers are heard as Hindi and English mixed, whatever the book speaks, and lines come back in order", async (t) => {
  const sent = [], real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url, o) => { sent.push(o.body); return Response.json(String(url).endsWith("speech-to-text") ? { transcript: " fresh footprints थे। " } : { choices: [{ message: { content: "2: दो\n1: एक" } }] }); };
  assert.equal(await listen(Buffer.from("x"), "audio/webm", ["Meera"]), "fresh footprints थे।"); assert.equal(sent[0].get("language_code"), "hi-IN"); assert.equal(sent[0].get("mode"), "codemix");
  assert.deepEqual(await respell(["ek", "do", "teen"]), ["एक", "दो", undefined]);
});
