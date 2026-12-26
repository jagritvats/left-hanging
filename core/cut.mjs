// Where the book hangs up. A model names the payoff of a sentence; the rules here decide whether the line may go dead just before it.

export const LENGTH = { min: 25, max: 140 }; // words read aloud on a first call, about a minute at most

const key = (w) => w.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{M}\p{N}]|\u093c/gu, "").replace(/\u0901/g, "\u0902"); // a dot under a Hindi letter, or a moon over it, is printed or not as the book likes
const keys = (list) => new Set(list.split(" ").map(key));
// English, Hindi, and Hindi in English letters
const SMALL = keys("a an the of to in on at by for from with into upon as and or but nor so if that which who whom whose than then when while is are was were be been being am had has have do did does not no it its he him his she her they them their we us our you your i me my this these those there here all any some very would could should will shall may might must can का की के को से में पर ने कि और या तो भी ही है हैं था थी थे हो हुआ हुई हुए एक यह वह ये वे इस उस इन उन जो न नहीं कर गया गई गए मैं हम आप तुम अपने अपनी अपना ka ki ke ko se mein par ne aur ya toh bhi hai hain tha thi thay ho hua hui hue ek yeh ye woh wo us un jo na nahin nahi kar gaya gayi gaye main hum aap tum apne apni apna");
const LEANS = keys("a an the of to by with but was were had that because found only and into his her their for का की के को से में ने कि और पर सिर्फ़ किसी उसके उसकी उसका अपने अपनी ka ki ke ko se mein ne aur sirf kisi uske uski uska apne apni");
const ABBREVIATED = /(?:\b(?:Mr|Mrs|Ms|Dr|St|Rev|Hon|Prof|Capt|Col|Gen|Lt|Sr|Jr|vs|etc|No|Vol|Ch|Smt|Shri|Pt)|\b[A-Z]|(?<![\p{L}\p{M}])(?:डॉ|डा|पं|प्रो|श्री|सुश्री|स्व|कु|मो|रु|सं|ई|पू|बी|सी|डी|एफ|एच|जे|के|एल|एम|एन|ओ|पी|आर|एस|टी|वी))\.$/u; // not जी or आई, which also end sentences

const pauses = (w) => /[,;:.!?…।॥—–-]["”’')\]]*$/.test(w);
const finished = (t) => /[.!?…।॥]["”’')\]]*$/.test(t);

export const wordsOf = (text) => [...text.matchAll(/[^\s—–]+[—–]*|[—–]+/g)].map((m) => ({ raw: m[0], key: key(m[0]), start: m.index, end: m.index + m[0].length }));

/** Every sentence as a range of characters, with whether it opens a paragraph. */
export function sentencesOf(text) {
  const out = [];
  for (const para of text.matchAll(/(?:(?!\n\n)[\s\S])+/g)) {
    let start = null;
    const parts = [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(para[0])];
    parts.forEach((p, i) => {
      start ??= p.index;
      const soFar = para[0].slice(start, p.index + p.segment.length).trimEnd();
      if (i < parts.length - 1 && (ABBREVIATED.test(soFar) || !finished(soFar))) return;
      if (soFar.trim()) out.push({ start: para.index + start, end: para.index + start + soFar.length, opens: start === 0 });
      start = null;
    });
  }
  return out;
}

const near = (a, b) => {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, slips = 0; // one misread letter in a longer word
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++slips > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return slips + (a.length - i) + (b.length - j) <= 1;
};

/** Where a phrase starts, as an index into words. Punctuation and case don't matter. */
export function locate(words, phrase) {
  const want = wordsOf(phrase).map((w) => w.key).filter(Boolean);
  if (!want.length) return [];
  const real = words.map((w, i) => ({ k: w.key, i })).filter((w) => w.k), hits = [];
  for (let i = 0; i + want.length <= real.length; i++) if (want.every((k, n) => near(k, real[i + n].k))) hits.push(real[i].i);
  return hits;
}

const no = (why) => ({ ok: false, why });

/** The call that goes dead just before word w, or why it can't. */
export function cutBefore(text, w, { min = LENGTH.min, max = LENGTH.max } = {}, words = wordsOf(text), sentences = sentencesOf(text)) {
  if (!words[w]) return no("not on the page");
  const n = sentences.findIndex((s) => s.start <= words[w].start && words[w].start < s.end), s = sentences[n];
  if (!s || !finished(text.slice(s.start, s.end))) return no("the sentence runs on to another page");
  if (words.findIndex((x) => x.start >= s.start) > w - 4) return no("the sentence has hardly begun");
  if (pauses(words[w - 1].raw)) return no("it would stop at a pause");

  const wordAt = (at) => words.findIndex((x) => x.start >= at);
  const fits = sentences.slice(0, n + 1).filter((x) => { const c = w - wordAt(x.start); return c >= min && c <= max; });
  if (!fits.length) return no("the reading would be too short or too long");
  const start = (fits.find((x) => x.opens) ?? fits[0]).start;

  const heard = new Set(words.slice(wordAt(start), w).map((x) => x.key));
  const held = words.filter((x) => x.start >= words[w].start && x.end <= s.end);
  if (!held.some((x) => x.key && !SMALL.has(x.key) && !heard.has(x.key))) return no("nothing new is held back");

  const flat = (a, b) => text.slice(a, b).replace(/\s+/g, " ").trim();
  return { ok: true, at: words[w].start, spoken: flat(start, words[w - 1].end), stem: flat(s.start, words[w - 1].end), ending: flat(words[w].start, s.end) };
}

/** A model's payoff, found on the page. If it follows a comma, one small word more is read so the line dies in mid-flow. */
export function cutAtPayoff(text, { sentence = "", payoff = "" } = {}, limits) {
  const words = wordsOf(text), all = sentencesOf(text);
  const home = locate(words, sentence)[0], hits = locate(words, payoff);
  const w = home == null ? (hits.length === 1 ? hits[0] : undefined) : hits.find((h) => h >= home);
  if (w == null) return no("not on the page");
  const cut = cutBefore(text, w, limits, words, all);
  return cut.why === "it would stop at a pause" && SMALL.has(words[w].key) ? cutBefore(text, w + 1, limits, words, all) : cut;
}

/** For when the model fails: a word that leans forward, with a few words still to come. */
export function cutByRule(text, limits) {
  const words = wordsOf(text), all = sentencesOf(text);
  let best = null;
  for (let w = 4; w < words.length; w++) {
    const cut = cutBefore(text, w, limits, words, all);
    if (!cut.ok) continue;
    const left = wordsOf(cut.ending), fresh = left.filter((x) => !SMALL.has(x.key)).length;
    const score = (LEANS.has(words[w - 1].key) ? 3 : 0) + (left.length >= 2 && left.length <= 8 ? 3 : left.length <= 14 ? 1 : -2) + Math.min(fresh, 3) + (SMALL.has(words[w].key) ? -1 : 0);
    if (!best || score > best.score) best = { ...cut, score };
  }
  return best;
}
