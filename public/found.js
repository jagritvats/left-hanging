// Reads what other reading apps hand over. Nothing here leaves the browser by itself, and nothing is trusted: the reader sees it before it is used.
export const MOST = 1500; // characters in a highlight

const tidy = (t) => String(t ?? "").replace(/\uFEFF|\u200b/g, "").replace(/\r\n?/g, "\n").normalize("NFC").trim();
const line = (t) => tidy(t).replace(/\s+/g, " ");

/** As much of a long passage as will do, up to the end of a sentence if there is one. */
export function trimTo(text, most = MOST) {
  if (text.length <= most) return text;
  const start = text.slice(0, most), end = Math.max(...[...".!?…।"].map((c) => start.lastIndexOf(c)));
  return end > most / 2 ? start.slice(0, end + 1) : start.replace(/\s+\S*$/, "");
}

const KINDLE = /quote from ["“](.+?)["”] by ([^\n]+?)\s*-?\s*\n+\s*\*?["“]([\s\S]+?)["”]\*?\s*\n+\s*Start reading/i;
const APPLE = /^\s*[“"]([\s\S]+?)[”"]\s+Excerpt From\n([^\n]+)\n([^\n]+)/;
const found = (quote, title = "") => ({ quote: trimTo(line(quote)), title: line(title).slice(0, 80) });

/** A shared or pasted highlight, as { quote, title }. What isn't recognised is taken to be the quote itself. */
export function readHighlight(text, title = "") {
  const t = tidy(text), kindle = KINDLE.exec(t), apple = !kindle && APPLE.exec(t);
  if (kindle) return found(kindle[3], kindle[1]);
  if (apple) return found(apple[1], apple[2]);
  const bare = t.replace(/\s*https?:\/\/\S+\s*$/i, ""), inside = /^[“"]([^“”"]+)[”"]$/.exec(bare);
  return found(inside ? inside[1] : bare, title);
}

/** Every highlight in a Kindle's "My Clippings.txt", newest first. Read by position, since the second line is in the Kindle's own language. */
export function readClippings(text) {
  const seen = new Set(), out = [];
  for (const part of tidy(text).split(/^={10}[ \t]*$/m)) {
    const [head = "", , , ...rest] = part.replace(/^\s+/, "").split("\n"), quote = line(rest.join(" ")), [, name, author] = /^(.*)\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$/.exec(head) ?? [, head, ""];
    const title = line(name) || line(head), id = `${title}\n${quote}`;
    if (!quote || !title || seen.has(id)) continue; // a bookmark has no words
    seen.add(id); out.push({ title, author: line(author), quote });
  }
  return out.reverse();
}
