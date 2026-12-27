// What happens when the reader has spoken. A judge that fails or is slow never costs the reader anything.
import { settleEnding, settlePage } from "../core/mark.mjs";

const quietly = (p) => p.catch((e) => { console.error(e.message); return undefined; });

/** Gives the lines to say, in order, and what comes next: another question, or the reading. */
export async function answer(call, step, said, { judgeEnding, markIdeas, checkIdeas }) {
  const { about } = call, rest = call.recall ? ["bye"] : ["reading", "read"]; // a call with no new page only says goodbye
  if (step === "ending") {
    const verdict = said ? settleEnding(await quietly(judgeEnding({ stem: about.stem, ending: about.ending, said }))) : "unsure";
    const more = verdict !== "unread" && about.ideas.length > 0;
    return { verdict, say: more ? [verdict, "page"] : [verdict, ...rest], next: more ? "page" : null };
  }
  if (!said) return { verdict: "thanks", say: rest, next: null, look: [] };
  const [first, second] = await Promise.all([quietly(markIdeas(about.ideas, said)), quietly(checkIdeas(about.ideas, said))]);
  const { lead, missed } = settlePage(about.ideas, first, second);
  // One reminder is said aloud. The rest wait on the screen.
  return { verdict: lead, say: [lead, ...missed.slice(0, 1), ...rest], next: null, look: about.ideas.filter((i) => missed.includes(i.id)).map((i) => i.idea) };
}
