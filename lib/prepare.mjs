// From a photo to a call that is ready to ring.
import { readResults, pageAt } from "../core/page.mjs";
import { cutAtPayoff, cutByRule } from "../core/cut.mjs";

export class Unreadable extends Error {}

export async function chooseCut(text, findPayoffs) {
  for (let n = 0; n < 2; n++) {
    let places = [];
    try { places = await findPayoffs(text); } catch (e) { if ([401, 402, 403].includes(e.status)) throw e; }
    for (const p of Array.isArray(places) ? places : []) {
      const cut = cutAtPayoff(text, { sentence: String(p?.sentence ?? ""), payoff: String(p?.payoff ?? "") });
      if (cut.ok) return { ...cut, by: "105b" };
    }
  }
  const cut = cutByRule(text);
  return cut && { ...cut, by: "rule" };
}

export async function prepare({ photo, type, title }, { readPhoto, findPayoffs, voice }) {
  const { text, pages } = readResults(await readPhoto(photo, type));
  if (text.split(/\s+/).length < 40) throw new Unreadable("I couldn't read enough of that page. Try again with more light, straight above the page.");
  const cut = await chooseCut(text, findPayoffs);
  if (!cut) throw new Unreadable("There's no good place to hang up on that page. Try the next one.");
  const stopped = pages.at(-1).number, page = pageAt(pages, cut.at);
  const opening = `Hello. It's ${title || "your book"}. ${stopped ? `You left me on page ${stopped}.` : "You left me open."} Listen.`;
  const clips = await Promise.all([opening, cut.spoken].map(async (line) => ({ text: line, audio: await voice(line) })));
  return { title, page, clips, stem: cut.stem, ending: cut.ending, by: cut.by, text, pages };
}
