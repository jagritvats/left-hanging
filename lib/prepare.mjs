// From a photo to a call that is ready to ring. Every line it might say is recorded first.
import { readResults, pageAt } from "../core/page.mjs";
import { cutAtPayoff, cutByRule, locate, wordsOf } from "../core/cut.mjs";
import { namesOn } from "../core/mark.mjs";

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
export async function chooseIdeas(text, cut, title, { findIdeas, checkTrue }) {
  const words = wordsOf(text), known = `${title} ${text}`.toLowerCase(), from = cut.at - cut.stem.length - 5, to = cut.at + cut.ending.length;
  const elsewhere = (quote) => locate(words, quote).some((w) => words[w].start < from || words[w].start >= to);
  for (let n = 0; n < 2; n++) {
    try {
      const found = await findIdeas(text);
      const ideas = (Array.isArray(found) ? found : [])
        .filter((x) => typeof x?.idea === "string" && typeof x.quote === "string" && count(x.quote) >= 3 && count(x.idea) <= 24 && elsewhere(x.quote) && names(x.idea).every((w) => known.includes(w)))
        .slice(0, 3).map((x, i) => ({ id: `i${i + 1}`, idea: x.idea.trim().replace(/[.!?]*$/, ".") }));
      const kept = ideas.length ? await checkTrue(text, title, ideas) : [];
      if (kept.length) return kept;
    } catch (e) { if (fatal(e)) throw e; }
  }
  return []; // nothing to ask is better than something false
}

/** The end of a long sentence, from the start of a clause where there is one. */
export function tailOf(stem, most = 20) {
  const words = stem.split(" ");
  if (words.length <= most) return stem;
  const start = words.findIndex((_, i) => i >= words.length - most && i <= words.length - 6 && /[,;:]$/.test(words[i - 1]));
  return words.slice(start < 0 ? -12 : start).join(" ");
}

/** Everything the book may say about last time, by what it hears. */
function questions(last, title) {
  const tail = `… ${tailOf(last.stem)}`, where = last.page ? `It's on page ${last.page}.` : "It's in the book.";
  const lines = {
    opening: `Hello. It's ${title || "your book"}. I hung up on you last time. So, finish my sentence. ${tail}`,
    yes: `Yes. … ${last.stem.split(" ").slice(-5).join(" ")} ${last.ending}`,
    no: `That's not how I have it. ${tail} ${last.ending}`,
    unsure: `I have it like this. ${tail} ${last.ending}`,
    unread: `Then I won't spoil it. ${where}`,
    reading: "Now listen.",
  };
  if (last.ideas?.length) Object.assign(lines, {
    page: "What else was on that page?", all: "You had all of it.", some: "Good. But you left something out.", little: "Here's something you left out.", thanks: "Thank you.",
    ...Object.fromEntries(last.ideas.map((i) => [i.id, i.idea])),
  });
  return lines;
}

export async function prepare({ photo, type, title, last }, { readPhoto, findPayoffs, voice, ...ai }) {
  const { text, pages, cutOff } = readResults(await readPhoto(photo, type));
  if (cutOff) throw new Unreadable(`The ${cutOff} side of the page is cut off. Step back until you can see the table around it.`);
  if (count(text) < 40) throw new Unreadable("I couldn't read enough of that page. Try again with more light, straight above the page.");
  const cut = await chooseCut(text, findPayoffs, last ? { limits: LATER, not: last.ending } : {});
  if (!cut) throw new Unreadable("There's no good place to hang up on that page. Try the next one.");
  const stopped = pages.at(-1).number;
  const lines = last ? questions(last, title) : { opening: `Hello. It's ${title || "your book"}. ${stopped ? `You left me on page ${stopped}.` : "You left me open."} Listen.` };
  lines.read = cut.spoken;
  const [ideas, recorded] = await Promise.all([
    chooseIdeas(text, cut, title, ai),
    Promise.all(Object.entries(lines).map(async ([name, line]) => [name, { text: line, audio: await voice(line) }])),
  ]);
  return {
    title, page: pageAt(pages, cut.at), stem: cut.stem, ending: cut.ending, by: cut.by, ideas, names: namesOn(text, [cut.ending, ...ideas.map((i) => i.idea)]),
    text, pages, clips: Object.fromEntries(recorded),
    about: last && { stem: last.stem, ending: last.ending, page: last.page, ideas: last.ideas ?? [], names: last.names ?? [] },
  };
}
