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

/** A CSV as rows of fields. A quoted field may hold commas, line breaks and doubled quotes. */
export function readCsv(text) {
  const t = String(text ?? "").replace(/^\uFEFF/, ""), rows = []; let row = [], field = "", quoted = false, fresh = true;
  const next = () => { row.push(field); field = ""; fresh = true; }, end = () => { next(); if (row.length > 1 || row[0]) rows.push(row); row = []; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c !== '"') field += c; else if (t[i + 1] === '"') { field += c; i++; } else quoted = false; }
    else if (c === '"' && fresh) { quoted = true; fresh = false; }
    else if (c === ",") next();
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; end(); }
    else { field += c; fresh = false; }
  }
  if (field || row.length) end();
  return rows;
}

const dayOf = (t) => { const [, y, m, d] = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(line(t)) ?? [], at = new Date(Date.UTC(y, m - 1, d)); return y && at.getUTCMonth() === m - 1 && at.getUTCDate() === +d ? at.toISOString().slice(0, 10) : null; };

/** The books still to be read in a Goodreads library export, longest wait first. Null if the file is something else. */
export function readShelf(text) {
  const [head = [], ...rows] = readCsv(text), [title, author, added, shelf] = ["Title", "Author", "Date Added", "Exclusive Shelf"].map((name) => head.findIndex((h) => line(h).toLowerCase() === name.toLowerCase()));
  if ([title, added, shelf].includes(-1)) return null;
  return rows.filter((r) => line(r[shelf]).toLowerCase() === "to-read").map((r) => ({ title: line(r[title]).replace(/\s*\([^()]*#[^()]*\)$/, "").slice(0, 80), author: line(r[author]), added: dayOf(r[added]) }))
    .filter((b) => b.title && b.added).sort((a, b) => (a.added < b.added ? -1 : a.added > b.added ? 1 : 0));
}

/** A shelf nobody owns, for anyone who wants to be complained at. */
export const SAMPLE_SHELF = {
  en: 'Title,Author,Date Added,Exclusive Shelf\nEmma,Jane Austen,2018/01/02,read\nMiddlemarch,George Eliot,2021/08/30,to-read\n"Moby Dick",Herman Melville,2019/03/14,to-read\nDracula,Bram Stoker,2024/10/31,currently-reading\nWalden,Henry David Thoreau,2023/01/01,to-read\n',
  hi: "Title,Author,Date Added,Exclusive Shelf\nपरीक्षा गुरु,लाला श्रीनिवास दास,2018/01/02,read\nसप्तसरोज,प्रेमचंद,2021/08/30,to-read\nचंद्रकांता,देवकीनंदन खत्री,2019/03/14,to-read\nअंधेर नगरी,भारतेंदु हरिश्चंद्र,2023/01/01,to-read\n",
};
