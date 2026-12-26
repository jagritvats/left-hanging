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
    code: "hi-IN", voice: "roopa_hi_narration", book: "आपकी किताब",
    first: (title, page) => `हैलो। मैं ${title} बोल रही हूँ। ${page ? `आपने मुझे पेज ${page} पर छोड़ दिया था।` : "आपने मुझे बीच में ही छोड़ दिया था।"} ज़रा सुनिए।`,
    again: (title, tail) => `हैलो। मैं ${title} बोल रही हूँ। पिछली बार मैंने बात अधूरी छोड़कर फ़ोन काट दिया था। अब मेरा वाक्य आप पूरा कीजिए। ${tail}`,
    yes: (end) => `बिल्कुल सही। ${end}`, no: (all) => `मुझमें तो ऐसा नहीं लिखा। ${all}`, unsure: (all) => `मुझमें ऐसे लिखा है। ${all}`,
    unread: (page) => `तो फिर मैं भी नहीं बताऊँगी। ${page ? `जवाब पेज ${page} पर है।` : "जवाब मेरे अंदर ही है।"}`,
    reading: "अब सुनिए।", bye: (page) => `फ़ोन पर बस इतना ही। ${page ? `मैं पेज ${page} पर खुली हूँ।` : "बाकी मेरे पन्नों में है।"} आकर ख़ुद पढ़ लीजिए।`,
    page: "उस पेज पर और क्या-क्या था?", all: "वाह, आपको तो सब याद है।", some: "अच्छा। पर एक बात रह गई।", little: "एक बात तो रह ही गई।", thanks: "शुक्रिया।",
    missed: "अरे, आपने फ़ोन उठा लिया। पिछली बार तो मैंने ख़ुद को ही पढ़कर सुना दिया। क्या ख़ूब पढ़ा।",
  },
  hin: {
    code: "hi-IN", voice: "simran_enhi_companion", book: "aapki kitaab",
    first: (title, page) => `Hello. Main ${title} bol rahi hoon. ${page ? `Aapne mujhe page ${page} par chhod diya tha.` : "Aapne mujhe beech mein hi chhod diya tha."} Zara suniye.`,
    again: (title, tail) => `Hello. Main ${title} bol rahi hoon. Last time maine baat adhoori chhodkar phone kaat diya tha. Ab mera sentence aap complete kijiye. ${tail}`,
    yes: (end) => `Bilkul sahi. ${end}`, no: (all) => `Mujhmein toh aisa nahin likha. ${all}`, unsure: (all) => `Mujhmein aise likha hai. ${all}`,
    unread: (page) => `Toh phir main bhi nahin bataungi. ${page ? `Answer page ${page} par hai.` : "Answer mere andar hi hai."}`,
    reading: "Ab suniye.", bye: (page) => `Phone par bas itna hi. ${page ? `Main page ${page} par khuli hoon.` : "Baaki mere pages mein hai."} Aakar khud padh lijiye.`,
    page: "Us page par aur kya-kya tha?", all: "Wow, aapko toh sab yaad hai.", some: "Good. Par ek baat reh gayi.", little: "Ek baat miss ho gayi.", thanks: "Thank you.",
    missed: "Arre, aapne phone utha liya. Last time toh maine khud ko hi padhkar suna diya. Kya khoob padha.",
    // People read Hinglish in English letters, but the voice then says "use" for उसे. So it is given the Hindi words in their own.
    aloud: {
      book: "आपकी किताब",
      first: (title, page) => `Hello. मैं ${title} बोल रही हूँ। ${page ? `आपने मुझे page ${page} पर छोड़ दिया था।` : "आपने मुझे बीच में ही छोड़ दिया था।"} ज़रा सुनिए।`,
      again: (title, tail) => `Hello. मैं ${title} बोल रही हूँ। Last time मैंने बात अधूरी छोड़कर phone काट दिया था। अब मेरा sentence आप complete कीजिए। ${tail}`,
      yes: (end) => `बिल्कुल सही। ${end}`, no: (all) => `मुझमें तो ऐसा नहीं लिखा। ${all}`, unsure: (all) => `मुझमें ऐसे लिखा है। ${all}`,
      unread: (page) => `तो फिर मैं भी नहीं बताऊँगी। ${page ? `Answer page ${page} पर है।` : "Answer मेरे अंदर ही है।"}`,
      reading: "अब सुनिए।", bye: (page) => `Phone पर बस इतना ही। ${page ? `मैं page ${page} पर खुली हूँ।` : "बाकी मेरे pages में है।"} आकर ख़ुद पढ़ लीजिए।`,
      page: "उस page पर और क्या-क्या था?", all: "Wow, आपको तो सब याद है।", some: "Good. पर एक बात रह गई।", little: "एक बात miss हो गई।", thanks: "Thank you.",
      missed: "अरे, आपने phone उठा लिया। Last time तो मैंने ख़ुद को ही पढ़कर सुना दिया। क्या ख़ूब पढ़ा।",
    },
  },
};
export const languageOf = (lang) => LANGUAGES[lang] ?? LANGUAGES.en;
const wording = (lang, aloud) => (aloud && languageOf(lang).aloud) || languageOf(lang);

export const opening = (lang, title, page, aloud) => wording(lang, aloud).first(title || wording(lang, aloud).book, page);

/** Everything the book may say about last time, by what it hears. */
export function questions(last, title, lang, aloud) {
  const say = wording(lang, aloud), tail = `… ${tailOf(last.stem)}`, all = `${tail} ${last.ending}`;
  const lines = { opening: say.again(title || say.book, tail), yes: say.yes(`… ${last.stem.split(" ").slice(-5).join(" ")} ${last.ending}`), no: say.no(all), unsure: say.unsure(all), unread: say.unread(last.page), reading: say.reading };
  if (last.ideas?.length) Object.assign(lines, { page: say.page, all: say.all, some: say.some, little: say.little, thanks: say.thanks, ...Object.fromEntries(last.ideas.map((i) => [i.id, i.idea])) });
  return lines;
}
