// Is the book fair? Real answers people might give, marked by the real judges. In the three languages the book speaks,
// and in the others back at it: people answer how they like. Costs about Rs 0.30.
//   node --env-file=.env eval/marking.mjs
import { judgeEnding, markIdeas, checkIdeas } from "../lib/sarvam.mjs";
import { sampleNight } from "../lib/samples.mjs";
import { settleEnding, settlePage } from "../core/mark.mjs";

const CAESAR = { stem: "When these men at first demanded of him twenty talents for his ransom, he laughed at them for not understanding the value of their prisoner, and voluntarily engaged to give them", ending: "fifty." };
const MILL = { stem: "A runner put her shoes beside the bed. The commonest answer was that they had made the first step almost", ending: "too small to refuse." };
const SHIP = { stem: "What she had not expected was the row of", ending: "fresh footprints climbing through the middle of it." };
const night = (lang, n) => { const { stem, ending } = sampleNight(lang, n); return { stem, ending, lang }; };
const HI1 = night("hi", 1), HI2 = night("hi", 2), HIN1 = night("hin", 1), HIN2 = night("hin", 2), EN2 = night("en", 2);
const ENDINGS = [
  [CAESAR, "50 talents, I think.", "yes"], [CAESAR, "Fifty.", "yes"], [CAESAR, "he said he'd pay more, like fifty", "yes"], [CAESAR, "Ten.", "no"], [CAESAR, "his ship", "no"], [CAESAR, "I don't remember.", "unread"], [CAESAR, "I didn't get to it yet, sorry", "unread"],
  [MILL, "so small you couldn't say no to it", "yes"], [MILL, "um tiny, like too easy to refuse", "yes"], [MILL, "impossible to do", "no"], [MILL, "no idea", "unread"],
  [SHIP, "footprints, new ones, going up", "yes"], [SHIP, "somebody's footsteps in the dust", "yes"], [SHIP, "candles on the stairs", "no"], [SHIP, "What she had not expected was the row of", "no"], [SHIP, "I haven't read that page", "unread"],
  [SHIP, "पैरों के निशान", "yes"], [SHIP, "kisi ke pairon ke nishaan", "yes"], [SHIP, "fresh footprints थे", "yes"], [SHIP, "मोमबत्तियाँ", "no"], [SHIP, "पता नहीं", "unread"], [EN2, "her dead brother", "yes"], [EN2, "uska bhai jo doob gaya tha", "yes"], [EN2, "her mother", "no"],
  [HI1, "पैरों के निशान", "yes"], [HI1, "किसी के क़दमों के निशान, ताज़े वाले", "yes"], [HI1, "footprints", "yes"], [HI1, "pairon ke nishaan the", "yes"], [HI1, "someone's fresh footsteps", "yes"], [HI1, "एक चाबी", "no"], [HI1, "बिल्ली", "no"], [HI1, "a letter", "no"], [HI1, "मुझे याद नहीं", "unread"], [HI1, "अभी पढ़ा नहीं", "unread"], [HI1, "I don't know", "unread"], [HI1, "pata nahi yaar", "unread"],
  [HI2, "उसका भाई, जो मर चुका था", "yes"], [HI2, "her drowned brother", "yes"], [HI2, "डूबा हुआ भाई", "yes"], [HI2, "उसकी माँ की", "no"],
  [HIN1, "fresh footprints", "yes"], [HIN1, "वो fresh footprints थे।", "yes"], [HIN1, "kisi ke pairon ke nishaan", "yes"], [HIN1, "पैरों के निशान।", "yes"], [HIN1, "somebody had walked there, footprints", "yes"], [HIN1, "ek purani chaabi", "no"], [HIN1, "एक letter था।", "no"], [HIN1, "candles", "no"], [HIN1, "Sorry, मुझे याद नहीं।", "unread"], [HIN1, "pata nahi", "unread"], [HIN1, "abhi tak padha nahi", "unread"], [HIN1, "no idea", "unread"],
  [HIN2, "uska dead brother", "yes"], [HIN2, "उसका भाई जो डूब गया था।", "yes"], [HIN2, "her drowned brother", "yes"], [HIN2, "uske papa", "no"],
];
const PIRATES = [{ id: "i1", idea: "Caesar sent his people to several places to raise the ransom." }, { id: "i2", idea: "He was left among the pirates with one friend and two attendants." }, { id: "i3", idea: "He ordered the pirates to be quiet when he wanted to sleep." }];
const HABITS = [{ id: "i1", idea: "Nobody who starts with one sentence stops at one." }, { id: "i2", idea: "Starting is the painful part of any work." }];
const [EN, HI, HIN] = ["en", "hi", "hin"].map((lang) => Object.assign(sampleNight(lang, 1).ideas, { lang })); // the sample: the stairs were counted, the tea was warm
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
  [EN, "she counted the steps and there was hot tea", [y, y]], [EN, "a warm cup of tea", [n, y]], [EN, "उसने सीढ़ियाँ गिनीं और ऊपर गरम चाय थी", [y, y]], [EN, "she counted the stairs", [y, n]], [EN, "it was dusty", [n, n]], [EN, "stairs, she was counting them, and the tea hadn't gone cold", [y, y]], [EN, "the tea was cold", [n, n]],
  [HI, "सीढ़ियाँ गिनीं और चाय गरम थी", [y, y]], [HI, "ऊपर गरम चाय थी", [n, y]], [HI, "she counted the stairs, and the tea was still warm", [y, y]], [HI, "seedhiyan gini aur garam chai mili", [y, y]], [HI, "उसने steps count किए।", [y, n]], [HI, "वहाँ बहुत धूल थी", [n, n]], [HI, "वो सीढ़ियाँ गिन रही थी, चाय भी ठंडी नहीं हुई थी", [y, y]], [HI, "चाय ठंडी हो चुकी थी", [n, n]],
  [HIN, "usne steps count kiye aur upar garam chai thi", [y, y]], [HIN, "उसने steps count किए और ऊपर hot चाय थी।", [y, y]], [HIN, "seedhiyan gini, chai garam thi", [y, y]], [HIN, "warm tea at the top", [n, y]], [HIN, "she counted every step", [y, n]], [HIN, "दीवार पर हाथ रखा था", [n, n]], [HIN, "woh stairs gin rahi thi aur chai abhi tak hot thi", [y, y]], [HIN, "chai thandi ho gayi thi", [n, n]],
];
const each = (list, f) => Promise.all([0, 1, 2, 3].map(async (k) => { const out = []; for (let i = k; i < list.length; i += 4) out.push([i, await f(...list[i])]); return out; })).then((r) => r.flat().sort((a, b) => a[0] - b[0]).map((z) => z[1]));

const [a, b] = await Promise.all([
  each(ENDINGS, async (s, said, want) => { const r = await judgeEnding({ ...s, said }); return { said, want, lang: s.lang ?? "en", got: settleEnding(r), raw: `${r?.choice} ${(r?.probabilities?.[r.choice] ?? 0).toFixed(2)}` }; }),
  each(PAGES, async (ideas, said, want) => { const [f, s] = await Promise.all([markIdeas(ideas, said), checkIdeas(ideas, said)]); return { said, want, ideas, lang: ideas.lang ?? "en", f, s, r: settlePage(ideas, f, s) }; }),
]);
const NAMES = { en: "English", hi: "Hindi", hin: "Hinglish" };
for (const [lang, name] of Object.entries(NAMES)) {
  let unfair = 0, soft = 0, right = 0, doubt = 0; const mine = a.filter((x) => x.lang === lang);
  for (const { said, want, got, raw } of mine) { const bad = got !== want && got !== "unsure"; if (got === want) right++; if (got === "unsure") doubt++; if (bad) want === "yes" ? unfair++ : soft++; console.log(`${got === want ? "ok   " : got === "unsure" ? "doubt" : "WRONG"} "${said}" -> ${raw}, wanted ${want}`); }
  console.log(`${name}, sentence: ${right} of ${mine.length} right, ${doubt} in doubt, ${unfair} right answers called wrong, ${soft} other mistakes.\n`);
}
for (const [lang, name] of Object.entries(NAMES)) {
  let blamed = 0, praised = 0, marks = 0, silent = 0, whole = 0, all = 0;
  for (const { said, want, ideas, f, s, r } of b.filter((x) => x.lang === lang)) {
    ideas.forEach(({ id }, i) => { marks++; if (want[i] && r.missed.includes(id)) blamed++; if (!want[i] && r.got.includes(id)) praised++; if (!r.got.includes(id) && !r.missed.includes(id)) silent++; });
    if (want.every(Boolean)) { whole++; if (r.lead === "all") all++; }
    console.log(`"${said}"\n   wanted ${want.map((z) => (z ? "got" : "missed"))} | 105B ${ideas.map((i) => f[i.id])} | Prism ${ideas.map((i) => s[i.id])} | says: ${r.lead}`);
  }
  console.log(`${name}, page: ${marks} marks, ${blamed} unfair (said it, told they left it out), ${praised} too kind, ${silent} left open. ${all} of ${whole} whole answers were told so.\n`);
}
