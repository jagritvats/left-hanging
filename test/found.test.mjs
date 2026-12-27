import test from "node:test";
import assert from "node:assert/strict";
import { MOST, readClippings, readCsv, readHighlight, readShelf, SAMPLE_SHELF, trimTo } from "../public/found.js";

const kindle = (title, by, quote) => `I thought of you when I read this quote from "${title}" by ${by} -\n\n"${quote}"\n\nStart reading this book for free: https://a.co/d/abc123`;
test("a highlight shared from Kindle", () => {
  assert.deepEqual(readHighlight(kindle("Middlemarch", "George Eliot", "If we had a keen vision, it would be like hearing the grass grow.")), { quote: "If we had a keen vision, it would be like hearing the grass grow.", title: "Middlemarch" });
  assert.deepEqual(readHighlight(kindle("गोदान (Hindi Edition)", "Premchand", "पहली पंक्ति।\nदूसरी पंक्ति।").replaceAll("\n", "\r\n")), { quote: "पहली पंक्ति। दूसरी पंक्ति।", title: "गोदान (Hindi Edition)" });
  assert.equal(readHighlight(kindle('The "Good" Book', "A. B-C", 'She said "no" and left.')).quote, 'She said "no" and left.'); assert.equal(readHighlight(kindle('The "Good" Book', "A. B-C", "x")).title, 'The "Good" Book');
  assert.equal(readHighlight(kindle("One", "Two", "Words.").replace('"Words."', "*“Words.”*")).quote, "Words.");
});
test("an excerpt from Apple Books", () => {
  assert.deepEqual(readHighlight("“It was the best of times,\nit was the worst of times.”\n\nExcerpt From\nA Tale of Two Cities\nCharles Dickens\nhttps://books.apple.com/x\nThis material may be protected by copyright."), { quote: "It was the best of times, it was the worst of times.", title: "A Tale of Two Cities" });
});
test("anything else is the quote", () => {
  assert.deepEqual(readHighlight("Just a line.", "A Book"), { quote: "Just a line.", title: "A Book" }); assert.equal(readHighlight("“Just a line.” https://example.com/x").quote, "Just a line.");
  assert.equal(readHighlight("“One,” he said. “Two.”").quote, "“One,” he said. “Two.”"); assert.deepEqual(readHighlight("https://example.com/only"), { quote: "", title: "" }); assert.deepEqual(readHighlight(undefined), { quote: "", title: "" });
  assert.equal(readHighlight("\uFEFFक\u093C\u200bलम").quote, "क\u093Cलम"); // combining marks survive, stray invisible ones don't
});
test("a long one stops at a sentence, or at least at a word", () => { const long = "One two three. ".repeat(200); assert.ok(trimTo(long).length <= MOST); assert.match(trimTo(long), /three\.$/); assert.match(trimTo("word ".repeat(500)), /word$/); assert.ok(readHighlight("a".repeat(9000)).quote.length <= MOST); });
test("a hostile share doesn't hang", () => { const t = performance.now(); readHighlight(`quote from "${'a" by '.repeat(3000)}`); readHighlight('“' + '” '.repeat(5000)); readHighlight(`quote from "a" by ${" - ".repeat(3000)}`); assert.ok(performance.now() - t < 1500, `${performance.now() - t} ms`); });

const clip = (head, meta, quote) => [head, meta, "", quote, "==========", ""].join("\r\n");
test("My Clippings.txt is read by position, whatever language the Kindle is in", () => {
  const all = readClippings("\uFEFF" + clip("Middlemarch (Eliot, George)", "- Your Highlight on page 3 | Added on Sunday, 1 March 2020", "Hearing the grass grow.") + "\uFEFF" + clip("Dune (Dune Chronicles, Book 1) (Herbert, Frank (Jr.))", "- Ihre Markierung bei Position 12", "Fear is the\r\nmind-killer.")
    + clip("Dune (Dune Chronicles, Book 1) (Herbert, Frank (Jr.))", "- Your Bookmark on page 9", "") + clip("No Author Here", "- आपका हाइलाइट", "शब्द।") + clip("Middlemarch (Eliot, George)", "- Your Highlight on page 3 | Added later", "Hearing the grass grow."));
  assert.deepEqual(all, [{ title: "No Author Here", author: "", quote: "शब्द।" }, { title: "Dune (Dune Chronicles, Book 1)", author: "Herbert, Frank (Jr.)", quote: "Fear is the mind-killer." }, { title: "Middlemarch", author: "Eliot, George", quote: "Hearing the grass grow." }]);
});
test("equals signs inside a highlight don't end it, and a cut-off or wrong file is survived", () => {
  assert.equal(readClippings(clip("A (B)", "-", "x ========== y"))[0].quote, "x ========== y"); assert.equal(readClippings("A (B)\n- meta\n\nNo last line of equals signs")[0].quote, "No last line of equals signs"); assert.equal(readClippings(clip("(Only Brackets)", "-", "x"))[0].title, "(Only Brackets)");
  for (const x of ["", "==========", "\n\n", "hello", undefined]) assert.deepEqual(readClippings(x), []); assert.equal(readClippings(clip("Cafe\u0301 (Z)", "-", "e\u0301"))[0].title, "Caf\u00e9");
});

test("a CSV with commas, quotes and line breaks inside its fields", () => {
  assert.deepEqual(readCsv('\uFEFFa,"b ""c"", d","e\r\nf"\r\n,,\r\n\r\n"",x"y,"z"'), [["a", 'b "c", d', "e\r\nf"], ["", "", ""], ["", 'x"y', "z"]]);
  assert.deepEqual(readCsv("a,b"), [["a", "b"]]); assert.deepEqual(readCsv("a,\n"), [["a", ""]]); assert.deepEqual(readCsv('"never closed, \n x'), [["never closed, \n x"]]); assert.deepEqual(readCsv(""), []); assert.deepEqual(readCsv("a\rb"), [["a"], ["b"]]);
});
const HEAD = 'Book Id,Title,Author,ISBN,My Rating,Date Read,Date Added,Bookshelves,Exclusive Shelf,My Review';
test("the oldest book still to be read, from a Goodreads export", () => {
  const shelf = readShelf([HEAD, '1,"Emma","Jane Austen","=""0141439580""",5,2018/02/01,2017/01/01,,read,"Loved it,\nto-read,2001/01/01"', '2,"The Fellowship of the Ring (The Lord of the Rings, #1)",J.R.R. Tolkien,"=""""",0,,2019/03/14,to-read,to-read,', '3,No Date,X,,0,,,to-read,to-read,', '4,Bad Date,X,,0,,2019/02/31,to-read,to-read,', "5,Short", '6,"Later (Penguin)",X,,0,,2020/3/4,"to-read, gifts",to-read,'].join("\r\n"));
  assert.deepEqual(shelf, [{ title: "The Fellowship of the Ring", author: "J.R.R. Tolkien", added: "2019-03-14" }, { title: "Later (Penguin)", author: "X", added: "2020-03-04" }]);
});
test("columns are found by name, and another file is not a shelf", () => {
  assert.equal(readShelf("Exclusive Shelf,Date Added,Title\nto-read,2020/01/02,Emma")[0].title, "Emma"); assert.deepEqual(readShelf(HEAD), []);
  for (const x of ["", "Title,Author\nEmma,Austen", "<html>", undefined]) assert.equal(readShelf(x), null);
});
test("the sample shelf is read like any other", () => { assert.deepEqual([readShelf(SAMPLE_SHELF.en)[0].title, readShelf(SAMPLE_SHELF.hi)[0].title], ["Moby Dick", "चंद्रकांता"]); for (const l of ["en", "hi"]) assert.equal(readShelf(SAMPLE_SHELF[l])[0].added, "2019-03-14"); });
