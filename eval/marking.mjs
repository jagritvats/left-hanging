// Is the book fair? Real answers people might give, marked by the real judges. Costs well under Rs 1.
//   node --env-file=.env eval/marking.mjs
import { judgeEnding, markIdeas, checkIdeas } from "../lib/sarvam.mjs";
import { settleEnding, settlePage } from "../core/mark.mjs";

const CAESAR = { stem: "When these men at first demanded of him twenty talents for his ransom, he laughed at them for not understanding the value of their prisoner, and voluntarily engaged to give them", ending: "fifty." };
const MILL = { stem: "A runner put her shoes beside the bed. The commonest answer was that they had made the first step almost", ending: "too small to refuse." };
const SHIP = { stem: "What she had not expected was the row of", ending: "fresh footprints climbing through the middle of it." };
const ENDINGS = [
  [CAESAR, "50 talents, I think.", "yes"], [CAESAR, "Fifty.", "yes"], [CAESAR, "he said he'd pay more, like fifty", "yes"], [CAESAR, "Ten.", "no"], [CAESAR, "his ship", "no"], [CAESAR, "I don't remember.", "unread"], [CAESAR, "I didn't get to it yet, sorry", "unread"],
  [MILL, "so small you couldn't say no to it", "yes"], [MILL, "um tiny, like too easy to refuse", "yes"], [MILL, "impossible to do", "no"], [MILL, "no idea", "unread"],
  [SHIP, "footprints, new ones, going up", "yes"], [SHIP, "somebody's footsteps in the dust", "yes"], [SHIP, "candles on the stairs", "no"], [SHIP, "What she had not expected was the row of", "no"], [SHIP, "I haven't read that page", "unread"],
];
const PIRATES = [{ id: "i1", idea: "Caesar sent his people to several places to raise the ransom." }, { id: "i2", idea: "He was left among the pirates with one friend and two attendants." }, { id: "i3", idea: "He ordered the pirates to be quiet when he wanted to sleep." }];
const HABITS = [{ id: "i1", idea: "Nobody who starts with one sentence stops at one." }, { id: "i2", idea: "Starting is the painful part of any work." }];
const y = true, n = false; // said it, or didn't
const PAGES = [
  [PIRATES, "He sent his people off to raise the money, and he was left with the pirates, with just one friend and two servants.", [y, y, n]],
  [PIRATES, "he told the pirates to shut up when he was sleeping", [n, n, y]],
  [PIRATES, "His men went to get the cash. He only had like three people with him. And he told them to keep it down at night.", [y, y, y]],
  [PIRATES, "Something about pirates.", [n, n, n]],
  [PIRATES, "he sent folks out for the ransom and bossed the pirates around so he could sleep", [y, n, y]],
  [HABITS, "that once you begin you keep going, and beginning is what hurts", [y, y]],
  [HABITS, "starting is the hard bit", [n, y]],
  [HABITS, "I liked it", [n, n]],
];
const each = (list, f) => Promise.all([0, 1, 2, 3].map(async (k) => { const out = []; for (let i = k; i < list.length; i += 4) out.push([i, await f(...list[i])]); return out; })).then((r) => r.flat().sort((a, b) => a[0] - b[0]).map((z) => z[1]));

const [a, b] = await Promise.all([
  each(ENDINGS, async (s, said, want) => { const r = await judgeEnding({ ...s, said }); return { said, want, got: settleEnding(r), raw: `${r?.choice} ${(r?.probabilities?.[r.choice] ?? 0).toFixed(2)}` }; }),
  each(PAGES, async (ideas, said, want) => { const [f, s] = await Promise.all([markIdeas(ideas, said), checkIdeas(ideas, said)]); return { said, want, ideas, f, s, r: settlePage(ideas, f, s) }; }),
]);
let unfair = 0, soft = 0, right = 0, doubt = 0;
for (const { said, want, got, raw } of a) { const bad = got !== want && got !== "unsure"; if (got === want) right++; if (got === "unsure") doubt++; if (bad) want === "yes" ? unfair++ : soft++; console.log(`${got === want ? "ok   " : got === "unsure" ? "doubt" : "WRONG"} "${said}" -> ${raw}, wanted ${want}`); }
console.log(`Sentence: ${right} of ${a.length} right, ${doubt} in doubt, ${unfair} right answers called wrong, ${soft} other mistakes.\n`);
let blamed = 0, praised = 0, marks = 0, silent = 0;
for (const { said, want, ideas, f, s, r } of b) { ideas.forEach(({ id }, i) => { marks++; if (want[i] && r.missed.includes(id)) blamed++; if (!want[i] && r.got.includes(id)) praised++; if (!r.got.includes(id) && !r.missed.includes(id)) silent++; }); console.log(`"${said}"\n   wanted ${want.map((z) => (z ? "got" : "missed"))} | 105B ${ideas.map((i) => f[i.id])} | Prism ${ideas.map((i) => s[i.id])} | says: ${r.lead}`); }
console.log(`Page: ${marks} marks, ${blamed} unfair (said it, told they left it out), ${praised} too kind, ${silent} left open.`);
