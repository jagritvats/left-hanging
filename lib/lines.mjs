// Everything the book says for itself, in each language it speaks. The codes and voices are Sarvam's.
// `missed` comes before the greeting when the reader skipped the last nightly call. A language without it says nothing about that.
import { tailOf } from "./tail.mjs";

export const LANGUAGES = {
  en: {
    code: "en-IN", voice: "varun_en_suspense", book: "your book",
    first: (title, page) => `Hello. It's ${title}. ${page ? `You left me on page ${page}.` : "You left me open."} Listen.`,
    again: (title, tail) => `Hello. It's ${title}. I hung up on you last time. So, finish my sentence. ${tail}`,
    yes: (end) => `Yes. ${end}`, no: (all) => `That's not how I have it. ${all}`, unsure: (all) => `I have it like this. ${all}`,
    unread: (page) => `Then I won't spoil it. ${page ? `It's on page ${page}.` : "It's in the book."}`,
    reading: "Now listen.", bye: (page) => `That's all you get by phone. ${page ? `I'm open at page ${page}.` : "You know where I am."} Come and find out.`,
    page: "What else was on that page?", all: "You had all of it.", some: "Good. But you left something out.", little: "Here's something you left out.", thanks: "Thank you.",
    missed: "Oh. You picked up. Last time I rang, I ended up reading to myself. I was excellent.",
  },
  hi: {
    code: "hi-IN", voice: "mukul_hi_suspense", book: "आपकी किताब",
    first: (title, page) => `हैलो। मैं हूँ, ${title}। ${page ? `आपने मुझे पेज ${page} पर छोड़ दिया था।` : "आपने मुझे खुला छोड़ दिया था।"} सुनिए।`,
    again: (title, tail) => `हैलो। मैं हूँ, ${title}। पिछली बार मैंने फ़ोन बीच में काट दिया था। तो मेरा वाक्य पूरा कीजिए। ${tail}`,
    yes: (end) => `हाँ। ${end}`, no: (all) => `मेरे यहाँ ऐसा नहीं लिखा। ${all}`, unsure: (all) => `मेरे यहाँ ऐसे लिखा है। ${all}`,
    unread: (page) => `तो इसे राज़ ही रहने देते हैं। ${page ? `वह पेज ${page} पर है।` : "वह किताब में है।"}`,
    reading: "अब सुनिए।", bye: (page) => `फ़ोन पर बस इतना ही। ${page ? `बाकी पेज ${page} पर है।` : "बाकी किताब में है।"} आकर पढ़ लीजिए।`,
    page: "उस पेज पर और क्या था?", all: "आपको सब याद है।", some: "अच्छा। पर एक बात रह गई।", little: "एक बात रह गई।", thanks: "शुक्रिया।",
    missed: "अरे, आपने फ़ोन उठा लिया। पिछली बार तो मैंने ख़ुद को ही पढ़कर सुना दिया। क्या ख़ूब पढ़ा।",
  },
};
export const languageOf = (lang) => LANGUAGES[lang] ?? LANGUAGES.en;

export const opening = (lang, title, page) => languageOf(lang).first(title || languageOf(lang).book, page);

/** Everything the book may say about last time, by what it hears. */
export function questions(last, title, lang) {
  const say = languageOf(lang), tail = `… ${tailOf(last.stem)}`, all = `${tail} ${last.ending}`;
  const lines = { opening: say.again(title || say.book, tail), yes: say.yes(`… ${last.stem.split(" ").slice(-5).join(" ")} ${last.ending}`), no: say.no(all), unsure: say.unsure(all), unread: say.unread(last.page), reading: say.reading };
  if (last.ideas?.length) Object.assign(lines, { page: say.page, all: say.all, some: say.some, little: say.little, thanks: say.thanks, ...Object.fromEntries(last.ideas.map((i) => [i.id, i.idea])) });
  return lines;
}
