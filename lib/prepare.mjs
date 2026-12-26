// From a photo to a call that is ready to ring. Every line it might say is recorded first.
import { readResults, pageAt } from "../core/page.mjs";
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

const names = (t) => [...t.matchAll(/(?<=\s)\p{Lu}[\p{L}]+/gu)].map((m) => m[0].toLowerCase());

/** What else to ask about next time: only if the words are there, outside the unfinished sentence, and only if the page bears it out. */
export async function chooseIdeas(text, cut, title, { findIdeas, checkTrue, lang }) {
  const words = wordsOf(text), known = `${title} ${text}`.toLowerCase(), from = cut.at - cut.stem.length - 5, to = cut.at + cut.ending.length;
  const elsewhere = (quote) => locate(words, quote).some((w) => words[w].start < from || words[w].start >= to);
  for (let n = 0; n < 2; n++) {
    try {
      const found = await findIdeas(text);
      const ideas = (Array.isArray(found) ? found : [])
        .filter((x) => typeof x?.idea === "string" && typeof x.quote === "string" && count(x.quote) >= 3 && count(x.idea) <= 24 && elsewhere(x.quote) && names(x.idea).every((w) => known.includes(w)))
        .slice(0, 3).map((x, i) => ({ id: `i${i + 1}`, idea: x.idea.trim().replace(/[.!?।]*$/, lang === "hi" ? "।" : ".") }));
      const kept = ideas.length ? await checkTrue(text, title, ideas) : [];
      if (kept.length) return kept;
    } catch (e) { if (fatal(e)) throw e; }
  }
  return []; // nothing to ask is better than something false
}

const aboutLast = (last) => ({ stem: last.stem, ending: last.ending, page: last.page, ideas: last.ideas ?? [], names: last.names ?? [] });
const record = async (lines, lang, voice) => Object.fromEntries(await Promise.all(Object.entries(lines).map(async ([name, text]) => [name, { text, audio: await voice(text, lang) }])));

/** A call with no new page: it asks about the last one and sends the reader back to the book. */
export async function prepareRecall(last, { voice }) {
  const { title, page, stem, ending } = last, lang = last.lang ?? "en", { reading, ...lines } = questions(last, title, lang);
  return { recall: true, title, lang, page, stem, ending, ideas: last.ideas ?? [], names: last.names ?? [], about: aboutLast(last), show: last.show?.from && { from: last.show.from }, clips: await record({ ...lines, bye: languageOf(lang).bye(page) }, lang, voice) };
}

/** One night of the sample. The words are always the same, so the voice is only ever paid for once. */
export async function prepareSample(lang, night, { voice }) {
  const { spoken, ...tonight } = sampleNight(lang, night), last = night === 2 ? sampleNight(lang, 1) : null;
  const lines = last ? questions(last, last.title, lang) : { opening: opening(lang, tonight.title, tonight.page) };
  return { sample: night, lang, ...tonight, about: last && aboutLast(last), clips: await record({ ...lines, read: spoken }, lang, voice) };
}

export async function prepare({ photo, type, title, last, lang = "en" }, { readPhoto, findPayoffs, voice, ...ai }) {
  const { text, pages, cutOff } = readResults(await readPhoto(photo, type, lang));
  if (cutOff) throw new Unreadable(`The ${cutOff} side of the page is cut off. Step back until you can see the table around it.`);
  if (count(text) < 40) throw new Unreadable("I couldn't read enough of that page. Try again with more light, straight above the page.");
  const cut = await chooseCut(text, findPayoffs, last ? { limits: LATER, not: last.ending } : {});
  if (!cut) throw new Unreadable("There's no good place to hang up on that page. Try the next one.");
  const stopped = pages.at(-1).number;
  const lines = last ? questions(last, title, lang) : { opening: opening(lang, title, stopped) };
  lines.read = cut.spoken;
  const [ideas, recorded] = await Promise.all([
    chooseIdeas(text, cut, title, { ...ai, lang }),
    record(lines, lang, voice),
  ]);
  return {
    title, lang, page: pageAt(pages, cut.at), stem: cut.stem, ending: cut.ending, by: cut.by, ideas, names: namesOn(text, [cut.ending, ...ideas.map((i) => i.idea)]),
    text, pages, clips: recorded,
    about: last && aboutLast(last),
  };
}
