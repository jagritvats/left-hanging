import test from "node:test";
import assert from "node:assert/strict";
import { settleEnding, settlePage, namesOn } from "../core/mark.mjs";
import { answer } from "../lib/answer.mjs";
import { chooseIdeas } from "../lib/prepare.mjs";
import { tailOf } from "../lib/tail.mjs";

const pick = (choice, p) => ({ choice, probabilities: { [choice]: p } });
const ideas = [{ id: "i1", idea: "One." }, { id: "i2", idea: "Two." }];
const call = (over = {}) => ({ about: { stem: "He gave them", ending: "fifty.", ideas, names: [], ...over } });

test("a doubtful judgement counts for nobody", () => { assert.equal(settleEnding(pick("no", 0.9)), "no"); assert.equal(settleEnding(pick("no", 0.5)), "unsure"); assert.equal(settleEnding(undefined), "unsure"); });
test("“you left something out” needs both judges", () => {
  assert.deepEqual(settlePage(ideas, { i1: "got", i2: "missed" }, { i1: "got", i2: "missed" }), { missed: ["i2"], got: ["i1"], lead: "some" });
  assert.deepEqual(settlePage(ideas, { i1: "got", i2: "missed" }, { i1: "partly", i2: "partly" }).missed, []);
  assert.equal(settlePage(ideas, { i1: "got", i2: "got" }, { i1: "got", i2: "partly" }).lead, "all");
  assert.equal(settlePage(ideas, undefined, { i1: "missed", i2: "missed" }).lead, "thanks");
});
test("the names it listens for never include an answer", () => assert.deepEqual(namesOn("He met Nicomedes there, and then Junius came with Caesar's men.", ["He told Junius."]), ["Nicomedes", "Caesar"]));

test("a right answer leads to the page, and someone who hasn't read it isn't tested on it", async () => {
  assert.deepEqual((await answer(call(), "ending", "50", { judgeEnding: async () => pick("yes", 0.9) })).say, ["yes", "page"]);
  assert.deepEqual((await answer(call(), "ending", "not yet", { judgeEnding: async () => pick("unread", 0.9) })).say, ["unread", "reading", "read"]);
  assert.deepEqual((await answer(call({ ideas: [] }), "ending", "50", { judgeEnding: async () => pick("yes", 0.9) })).next, null);
});
test("silence is not judged, and costs nothing", async () => { const never = () => assert.fail("asked a judge"); assert.equal((await answer(call(), "ending", "", { judgeEnding: never })).verdict, "unsure"); assert.deepEqual((await answer(call(), "page", "", { markIdeas: never, checkIdeas: never })).say, ["reading", "read"]); });
test("a judge that breaks never blames the reader", async (t) => {
  t.mock.method(console, "error", () => {}); const broken = async () => { throw new Error("down"); };
  assert.equal((await answer(call(), "ending", "50", { judgeEnding: broken })).verdict, "unsure");
  assert.deepEqual((await answer(call(), "page", "hm", { markIdeas: broken, checkIdeas: async () => ({ i1: "missed", i2: "missed" }) })).say, ["thanks", "reading", "read"]);
});
test("one reminder is spoken, the rest go on the screen", async () => { const all = async () => ({ i1: "missed", i2: "missed" }), r = await answer(call(), "page", "hm", { markIdeas: all, checkIdeas: all }); assert.deepEqual(r.say, ["little", "i1", "reading", "read"]); assert.deepEqual(r.look, ["One.", "Two."]); });
test("only true ideas, from outside the unfinished sentence, are asked about", async () => {
  const text = `He opened the box. ${"The rest of the story went on for a good while after that day. ".repeat(3)}Then Anna sold the farm to her brother.`, cut = { at: 10, stem: "He opened", ending: "the box." }, all = async (t, b, ideas) => ideas;
  const found = [{ idea: "Anna sold the farm", quote: "Anna sold the farm" }, { idea: "He opened it.", quote: "opened the box" }, { idea: "Bad." }, { idea: "The farm went to Alexander.", quote: "the farm to her brother" }];
  assert.deepEqual(await chooseIdeas(text, cut, "", { findIdeas: async () => found, checkTrue: all }), [{ id: "i1", idea: "Anna sold the farm." }]);
  assert.deepEqual(await chooseIdeas(text, cut, "", { findIdeas: async () => found, checkTrue: async () => [] }), []);
  assert.deepEqual(await chooseIdeas(text, cut, "", { findIdeas: async () => found, checkTrue: async () => { throw new Error("down"); } }), []);
});
test("a long sentence is picked up at a clause", () => {
  assert.equal(tailOf("He laughed and gave them"), "He laughed and gave them");
  assert.equal(tailOf("When these men at first demanded of him twenty talents for his ransom, he laughed at them for not understanding the value of their prisoner, and voluntarily engaged to give them"), "he laughed at them for not understanding the value of their prisoner, and voluntarily engaged to give them");
});
