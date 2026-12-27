// From a photo to a call that is ready to ring. Every line it might say is recorded first.
import { readResults, pageAt, tongueOf } from "../core/page.mjs";
import { cutAtPayoff, cutByRule, locate, wordsOf } from "../core/cut.mjs";
import { namesOn } from "../core/mark.mjs";
import { languageOf, opening, questions } from "./lines.mjs";
import { sampleNight } from "./samples.mjs";

export class Unreadable extends Error {}

const LATER = { min: 25, max: 80 }; // a second call has questions in it, so it reads less
const count = (t) => t.split(/\s+/).filter(Boolean).length;
const fatal = (e) => [401, 402, 403].includes(e.status);

export async function chooseCut(text, findPayoffs, { limits, not = "" } = {}) {
  for (let n = 0; n < 2; n++) {
    let places = [];
    try { places = await findPayoffs(text); } catch (e) { if (fatal(e)) throw e; }
    for (const p of Array.isArray(places) ? places : []) {
      const cut = cutAtPayoff(text, { sentence: String(p?.sentence ?? ""), payoff: String(p?.payoff ?? "") }, limits);
      if (cut.ok && cut.ending !== not) return { ...cut, by: "105b" };
    }
  }
  const cut = cutByRule(text, limits);
  return cut && { ...cut, by: "rule" };
}

const HINDI = /[\u0900-\u097f]/;
const names = (t) => [...t.matchAll(/(?<=\s)\p{Lu}[\p{L}]+/gu)].map((m) => m[0].toLowerCase());

/** What else to ask about next time: only if the words are there, outside the unfinished sentence, in the page's own language, and only if the page bears it out. */
export async function chooseIdeas(text, cut, title, { findIdeas, checkTrue }) {
  const words = wordsOf(text), known = `${title} ${text}`.toLowerCase(), from = cut.at - cut.stem.length - 5, to = cut.at + cut.ending.length;
  const elsewhere = (quote) => locate(words, quote).some((w) => words[w].start < from || words[w].start >= to);
  for (let n = 0; n < 2; n++) {
    try {
      const found = await findIdeas(text);
      const ideas = (Array.isArray(found) ? found : [])
        .filter((x) => typeof x?.idea === "string" && typeof x.quote === "string" && count(x.quote) >= 3 && count(x.idea) <= 24 && elsewhere(x.quote) && tongueOf(x.idea) === tongueOf(text) && !/[a-z][\u0900-\u097f]|[\u0900-\u097f][a-z]/i.test(x.idea) && names(x.idea).every((w) => known.includes(w)))
        .slice(0, 3).map((x, i) => ({ id: `i${i + 1}`, idea: x.idea.trim().replace(/[.!?।]*$/, HINDI.test(x.idea) ? "।" : ".") }));
      const kept = ideas.length ? await checkTrue(text, title, ideas) : [];
      if (kept.length) return kept;
    } catch (e) { if (fatal(e)) throw e; }
  }
  return []; // nothing to ask is better than something false
}

const aboutLast = (last) => ({ stem: last.stem, ending: last.ending, page: last.page, ideas: last.ideas ?? [], names: last.names ?? [] });
/** `aloud` is the same lines spelled for the voice, where that differs from what is shown. */
const record = async (lines, aloud, lang, voice) => Object.fromEntries(await Promise.all(Object.entries(lines).map(async ([name, text]) => [name, { text, audio: await voice(aloud[name], lang) }])));

/** Hinglish in English letters, with its Hindi words respelled for the voice. A line that comes back changed in any other way is left as it was. */
async function spellAloud(texts, lang, respell) {
  const from = texts.map((t) => String(t ?? "")), ask = languageOf(lang).aloud && respell ? [...new Set(from)].filter((t) => /[a-z]/i.test(t)) : [];
  const back = ask.length ? await respell(ask).catch((e) => { if (fatal(e)) throw e; console.error(e.message); return []; }) : [];
  const same = (a, b) => { const x = a.split(/\s+/), y = b.split(/\s+/); return x.length === y.length && x.every((w, i) => HINDI.test(y[i]) || w === y[i]); };
  const found = new Map(ask.map((t, i) => [t, back[i]]).filter(([t, b]) => typeof b === "string" && same(t, b)));
  return from.map((t) => found.get(t) ?? t);
}
/** What it may say about last time, shown and spelled for the voice, and any other words of the page spelled along with it. */
async function askAbout(last, title, lang, respell, more = []) {
  const ideas = last.ideas ?? [], [name, stem, ending, ...rest] = await spellAloud([title, last.stem, last.ending, ...ideas.map((i) => i.idea), ...more], lang, respell);
  return { lines: questions(last, title, lang), aloud: questions({ ...last, stem, ending, ideas: ideas.map((i, n) => ({ ...i, idea: rest[n] })) }, name, lang, true), more: rest.slice(ideas.length) };
}

/** A call with no new page: it asks about the last one and sends the reader back to the book. */
export async function prepareRecall(last, { voice, respell }) {
  const { title, page, stem, ending } = last, lang = last.lang ?? "en", kept = [1, 2].includes(last.sample) && sampleNight(lang, last.sample, true);
  const { lines: { reading, ...lines }, aloud } = kept ? { lines: questions(last, title, lang), aloud: questions(kept, kept.title, lang, true) } : await askAbout(last, title, lang, respell);
  return { recall: true, title, lang, page, stem, ending, ideas: last.ideas ?? [], names: last.names ?? [], about: aboutLast(last), show: last.show?.from && { from: last.show.from }, clips: await record({ ...lines, bye: languageOf(lang).bye(page) }, { ...aloud, bye: (languageOf(lang).aloud ?? languageOf(lang)).bye(page) }, lang, voice) };
}

/** One night of the sample. The words are always the same, so the voice is only ever paid for once. */
export async function prepareSample(lang, night, { voice }) {
  const { spoken, ...tonight } = sampleNight(lang, night), last = night === 2 ? sampleNight(lang, 1) : null;
  const say = (aloud) => { const now = sampleNight(lang, night, aloud), then = sampleNight(lang, 1, aloud); return { ...(last ? questions(then, then.title, lang, aloud) : { opening: opening(lang, now.title, now.page, aloud) }), read: now.spoken }; };
  return { sample: night, lang, ...tonight, about: last && aboutLast(last), clips: await record(say(false), say(true), lang, voice) };
}

export async function prepare({ photo, type, title, last, lang = "en" }, { readPhoto, findPayoffs, voice, respell, ...ai }) {
  const { text, pages, cutOff } = readResults(await readPhoto(photo, type, lang));
  if (cutOff) throw new Unreadable(`The ${cutOff} side of the page is cut off. Step back until you can see the table around it.`);
  if (count(text) < 40) throw new Unreadable("I couldn't read enough of that page. Try again with more light, straight above the page.");
  const cut = await chooseCut(text, findPayoffs, last ? { limits: LATER, not: last.ending } : {});
  if (!cut) throw new Unreadable("There's no good place to hang up on that page. Try the next one.");
  const stopped = pages.at(-1).number;
  const speech = async () => {
    if (last) { const { lines, aloud, more: [read] } = await askAbout(last, title, lang, respell, [cut.spoken]); return record({ ...lines, read: cut.spoken }, { ...aloud, read }, lang, voice); }
    const [name, read] = await spellAloud([title, cut.spoken], lang, respell);
    return record({ opening: opening(lang, title, stopped), read: cut.spoken }, { opening: opening(lang, name, stopped, true), read }, lang, voice);
  };
  const [ideas, recorded] = await Promise.all([chooseIdeas(text, cut, title, ai), speech()]);
  return {
    title, lang, page: pageAt(pages, cut.at), stem: cut.stem, ending: cut.ending, by: cut.by, ideas, names: namesOn(text, [cut.ending, ...ideas.map((i) => i.idea)]),
    text, pages, clips: recorded,
    about: last && aboutLast(last),
  };
}
