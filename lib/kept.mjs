// What a reader has built up: the sentences they finished. An ending is only here once a call has asked for it and they have answered.
import { tailOf } from "./tail.mjs";

const key = (x) => `${x.stem}\n${x.ending}`, when = (c) => c.heard ?? c.made;

/** Newest first, each sentence once. */
export function keptOf(calls) {
  const kept = new Map();
  for (const c of calls.filter((x) => x.about && x.answers?.ending?.verdict === "yes").sort((a, b) => (when(a) < when(b) ? 1 : -1)))
    if (!kept.has(key(c.about))) kept.set(key(c.about), { stem: tailOf(c.about.stem), cut: tailOf(c.about.stem) !== c.about.stem, ending: c.about.ending, title: c.title, page: c.about.page, lang: c.lang ?? "en" });
  return [...kept.values()];
}

/** How many different sentences it has asked about. The same one may come round again. */
export const askedOf = (calls) => new Set(calls.filter((c) => c.about && c.answers?.ending).map((c) => key(c.about))).size;

/** The call whose sentence to ask about tonight: the newest one never asked, or else the one asked longest ago. Those lines are already recorded. */
export function toAsk(calls) {
  const heard = calls.filter((c) => c.heard && !c.recall), own = heard.filter((c) => !c.sample), asked = new Map();
  for (const c of calls) if (c.about && c.answers?.ending && !(asked.get(key(c.about)) > when(c))) asked.set(key(c.about), when(c));
  const left = (own.length ? own : heard).sort((a, b) => (a.heard < b.heard ? 1 : -1));
  return left.find((c) => !asked.has(key(c))) ?? left.sort((a, b) => (asked.get(key(a)) < asked.get(key(b)) ? -1 : 1))[0] ?? null;
}
