// Turns what Document AI saw in a photo into the text of one page, or of two facing pages.

const NOT_READ_ALOUD = /header|footer|page-number|title|table|image|figure|caption|footnote/i;
const MARGIN = /header|footer|page-number/i;

const middle = (b) => (b.coordinates.x1 + b.coordinates.x2) / 2;
/** Lines into one paragraph. A Hindi word keeps its hyphen, since most are printed with one. Old print puts a space or a bar where the danda goes, and numbers its verses. */
const tidy = (t) => t.replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1").replace(/([\u0900-\u097f]-)\n(?=[\u0900-\u097f])/g, "$1").replace(/\s+/g, " ")
  .replace(/(?<=[\u0900-\u097f]["”’')]?) ?(\|\|?)/g, (_, bar) => (bar === "|" ? "।" : "॥")).replace(/ +(?=[।॥])/g, "").replace(/॥ ?[\d०-९]+ ?॥/g, "॥").trim();
/** What a text is written in: "hi" for Devanagari, "hin" for Hindi in English letters, or "en" for the rest. */
export function tongueOf(text) {
  if (/[\u0904-\u0939]/.test(text)) return "hi";
  const hindi = text.match(/\b(hai|hain|tha|thi|hoon|ka|ki|ke|ko|ne|se|mein|aur|nahin|nahi|kya|woh|yeh|gaya|gayi|gaye|raha|rahi|rahe|kar|kiya|kiye|diya|di|liya|liye)\b/gi) ?? [];
  return hindi.length >= text.split(/\s+/).length / 10 ? "hin" : "en";
}
const endsSentence = (t) => /[.!?…।॥]["”’')\]]*$/.test(t);

function printedNumber(block) {
  const text = block.text.trim().replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966);
  const alone = /^[^\p{L}\p{N}]*(\d{1,4})[^\p{L}\p{N}]*$/u.exec(text);
  if (alone) return Number(alone[1]);
  // "4 PLUTARCH'S CAESAR" has its number at the edge. "Chapter 4" and "अध्याय 4" do not count.
  if (/chapter|part|book|volume|section|अध्याय|भाग|खंड|खण्ड|पुस्तक|प्रकरण|परिच्छेद|सर्ग|adhyay|bhaag/i.test(text)) return null;
  const edge = /^(\d{1,4})\s|\s(\d{1,4})$/.exec(text);
  return edge ? Number(edge[1] ?? edge[2]) : null;
}

/** The x position of the fold, or null for a single page. */
function findFold(body, numbers, page) {
  const wide = page.image_width > page.image_height * 1.1;
  if (numbers.length < 2 && !wide) return null; // two columns on one page look the same otherwise
  const byLeft = [...body].sort((a, b) => a.coordinates.x1 - b.coordinates.x1);
  let reach = -Infinity;
  for (const b of byLeft) {
    const { x1, x2 } = b.coordinates;
    if (reach > 0 && x1 >= reach - page.image_width * 0.02 && x1 > page.image_width * 0.3 && x1 < page.image_width * 0.7) return (reach + x1) / 2;
    reach = Math.max(reach, x2);
  }
  return null;
}

/** Joins paragraphs, letting a sentence run on across a break. Hindi has no small letters to show it, only the missing danda. */
const join = (paragraphs) => paragraphs.reduce((all, p) => (!all ? p : all + (endsSentence(all) || !/^[\p{Ll}\p{Lo}]/u.test(p) ? "\n\n" : " ") + p), "");

export function readResults(results) {
  const page = results.documents?.[0]?.pages?.[0];
  const blocks = [...(page?.blocks ?? [])].sort((a, b) => a.reading_order - b.reading_order).filter((b) => b.text?.trim());
  const all = blocks.filter((b) => !NOT_READ_ALOUD.test(b.layout_tag)), edge = (page?.image_width ?? 0) * 0.01, size = (list) => list.reduce((n, b) => n + b.text.length, 0);
  // Print that runs into the side of the photo is a strip of the facing page, or a page that was cut off. Words there are guesses.
  const left = (b) => b.coordinates.x1 <= edge, right = (b) => b.coordinates.x2 >= page.image_width - edge, body = all.filter((b) => !left(b) && !right(b));
  const cutOff = size(body) < size(all) * 0.65 ? (size(all.filter(left)) > size(all.filter(right)) ? "left" : "right") : null;
  if (cutOff) return { text: "", pages: [{ number: null, from: 0 }], cutOff };
  const numbers = blocks.filter((b) => MARGIN.test(b.layout_tag)).map((b) => ({ x: middle(b), n: printedNumber(b) })).filter((x) => x.n != null);
  const text = (list) => join(list.map((b) => tidy(b.text)));

  const fold = page && findFold(body, numbers, page);
  if (fold == null) return { text: text(body), pages: [{ number: numbers[0]?.n ?? null, from: 0 }] };

  const one = text(body.filter((b) => middle(b) < fold)), two = text(body.filter((b) => middle(b) >= fold));
  let l = numbers.find((x) => x.x < fold)?.n ?? null, r = numbers.find((x) => x.x >= fold)?.n ?? null;
  if (l == null && r != null) l = r - 1;
  if (r == null && l != null) r = l + 1;
  const both = join([one, two]);
  return { text: both, pages: [{ number: l, from: 0 }, { number: r, from: both.length - two.length }] };
}

/** The printed number of the page that holds this character. */
export const pageAt = (pages, at) => pages.findLast((p) => p.from <= at)?.number ?? null;
