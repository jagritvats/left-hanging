import test from "node:test";
import assert from "node:assert/strict";
import { readResults, pageAt } from "../core/page.mjs";
import { cutAtPayoff, cutByRule, sentencesOf } from "../core/cut.mjs";

const block = (layout_tag, text, x1, x2, reading_order) => ({ layout_tag, text, reading_order, coordinates: { x1, x2, y1: 0, y2: 0 } });
const photo = (image_width, image_height, ...blocks) => ({ documents: [{ pages: [{ image_width, image_height, blocks: blocks.map((b, i) => block(...b, i)) }] }] });

test("one page: the number is found and the running head is dropped", () => {
  const r = readResults(photo(1200, 1600, ["header", "THE MILL", 400, 700], ["page-number", "3", 950, 970], ["paragraph", "It was a long win-\nter. The mill\nstood still.", 200, 980]));
  assert.equal(r.text, "It was a long winter. The mill stood still."); assert.deepEqual(r.pages, [{ number: 3, from: 0 }]);
});
test("an open book is split by position, even when both numbers are read first", () => {
  const r = readResults(photo(2200, 1600, ["page-number", "4", 220, 240], ["page-number", "5", 1950, 1970], ["paragraph", "The left page ends in the", 200, 980], ["paragraph", "middle of a sentence.", 1200, 1970], ["paragraph", "Then a new one.", 1200, 1970]));
  assert.equal(r.text, "The left page ends in the middle of a sentence.\n\nThen a new one.");
  assert.equal(pageAt(r.pages, 3), 4); assert.equal(pageAt(r.pages, r.text.indexOf("middle")), 5);
});
test("a missing number is worked out from the facing page", () => {
  const r = readResults(photo(2200, 1600, ["paragraph", "Left.", 200, 980], ["paragraph", "Right.", 1200, 1970], ["header", "THE MILL 5", 1500, 1970]));
  assert.deepEqual(r.pages.map((p) => p.number), [4, 5]);
});
test("two columns on one upright page stay one page", () => assert.equal(readResults(photo(1200, 1600, ["page-number", "9", 590, 610], ["paragraph", "One.", 100, 550], ["paragraph", "Two.", 650, 1100])).pages.length, 1));
test("a page cut off at the side is refused, a strip of the facing page is ignored", () => {
  assert.equal(readResults(photo(620, 1600, ["paragraph", "After a short stay there with", 205, 620])).cutOff, "right");
  const r = readResults(photo(1400, 1600, ["paragraph", "ds of li", 0, 130], ["paragraph", "The whole of this page can be seen, from one side to the other.", 260, 1290]));
  assert.equal(r.text, "The whole of this page can be seen, from one side to the other."); assert.equal(r.cutOff, undefined);
});
test("chapter numbers are not page numbers, and an empty photo is survived", () => {
  assert.equal(readResults(photo(1200, 1600, ["header", "Chapter 4", 100, 300], ["paragraph", "Hm.", 100, 900])).pages[0].number, null);
  assert.equal(readResults({}).text, "");
});

// Plutarch, Life of Caesar, Dryden's translation
const PAGE = "After a short stay there with Nicomedes, the king, in his passage back he was taken near the island of Pharmacusa by some of the pirates, who, at that time, with large fleets of ships and innumerable smaller vessels, infested the seas everywhere.\n\nWhen these men at first demanded of him twenty talents for his ransom, he laughed at them for not understanding the value of their prisoner, and voluntarily engaged to give them fifty. Yet he made so little of them, that when he had a mind to sleep, he would send to them, and order them to make no noise. He had with him one friend and two";
const SECOND = "When these men at first demanded of him twenty talents for his ransom, he laughed at them for not understanding the value of their prisoner, and voluntarily engaged to give them fifty.";

test("it stops just before the payoff, and never says it", () => {
  const c = cutAtPayoff(PAGE, { sentence: SECOND, payoff: "fifty" });
  assert.ok(c.ok, c.why); assert.match(c.spoken, /^After a short.*engaged to give them$/); assert.equal(c.ending, "fifty."); assert.ok(!c.spoken.includes("fifty"));
});
test("a payoff after a comma gives up one small word, so it dies in mid-flow", () => { const c = cutAtPayoff(PAGE, { sentence: "Yet he made so little of them", payoff: "and order them to make no noise." }); assert.ok(c.ok, c.why); assert.match(c.spoken, /send to them, and$/); assert.match(c.ending, /^order them/); });
test("one misread letter is forgiven, a different word is not", () => { assert.ok(cutAtPayoff(PAGE, { sentence: SECOND.replace("ransom", "ransorn").replace("ransorn", "ranson"), payoff: "fifty" }).ok); assert.equal(cutAtPayoff(PAGE, { sentence: SECOND, payoff: "sixty" }).why, "not on the page"); });
test("bad places are refused with a reason", () => {
  assert.match(cutAtPayoff(PAGE, { sentence: "He had with him", payoff: "friend and two" }).why, /runs on/);
  assert.match(cutAtPayoff(PAGE, { sentence: "After a short stay", payoff: "Nicomedes, the king" }).why, /too short/);
  assert.match(cutAtPayoff("The bell rang twice in the night and nobody in the whole of the sleeping village went to the door to see who had come so late. In the morning everyone asked who had rung the bell.", { payoff: "the bell." }).why, /nothing new|on the page/);
  assert.equal(cutAtPayoff(PAGE, {}).ok, false);
});
test("the rule finds a place without a model", () => { const c = cutByRule(PAGE); assert.ok(c.ok); assert.ok(!/[,.;:]$/.test(c.spoken)); assert.equal(cutByRule("Too short."), null); });
test("abbreviations don't end a sentence", () => assert.equal(sentencesOf("Mr. Bennet and Dr. J. Smith came in. They sat.").length, 2));
