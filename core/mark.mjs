// What the book makes of an answer. It only says someone is wrong, or left something out, when it is sure.

export const SURE = 0.6;

/** One judge, four outcomes: yes, no, unread, or unsure. Unsure counts for nobody. */
export function settleEnding(answer) {
  const p = answer?.probabilities?.[answer.choice] ?? 0;
  return ["yes", "no", "unread"].includes(answer?.choice) && p >= SURE ? answer.choice : "unsure";
}

/** Two judges who don't see each other's marks. "You left that out" needs both. For praise, one has to be sure and the other can't disagree. */
export function settlePage(ideas, first = {}, second = {}) {
  const missed = [], got = [];
  for (const { id } of ideas) {
    if (first[id] === "missed" && second[id] === "missed") missed.push(id);
    else if ([first[id], second[id]].sort().join() === "got,partly" || (first[id] === "got" && second[id] === "got")) got.push(id);
  }
  return { missed, got, lead: missed.length ? (got.length ? "some" : "little") : got.length === ideas.length ? "all" : "thanks" };
}

/** Names on the page, to help the listening spell them. Never a word that is part of an answer, or it would hear what it hopes to hear. */
export function namesOn(text, answers) {
  const key = (w) => w.toLowerCase().replace(/['’]s$/, "").replace(/[^\p{L}\p{M}\p{N}]/gu, ""), secret = new Set(answers.join(" ").split(/\s+/).map(key)), names = new Set();
  for (const m of text.matchAll(/(?<=[\p{Ll},;] )\p{Lu}\p{Ll}{2,}/gu)) if (!secret.has(key(m[0]))) names.add(m[0]);
  return [...names].slice(0, 30);
}
