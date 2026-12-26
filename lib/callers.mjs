// The other ways a book can find you, each with its own first words. The book's lines about last time are in lines.mjs.
import { chooseCut, Unreadable } from "./prepare.mjs";
import { namesOn } from "../core/mark.mjs";
import { languageOf, questions } from "./lines.mjs";
import { strayNight } from "./strays.mjs";
import { tailOf } from "./tail.mjs";
import { readShelf, SAMPLE_SHELF } from "../public/found.js";

const LINES = {
  en: {
    unknown: "Unknown number",
    stray: (title) => `Hello? Oh. Sorry, wrong number. But since you picked up, I'm ${title}. And this is Holmes, showing off to Watson.`,
    strayAgain: (title, tail) => `Hello. It's ${title}. This time I did mean to call you. I hung up in the middle of a sentence. So, finish it. ${tail}`,
    quote: (title) => `Hello. It's ${title}. You underlined me once. Now finish me.`,
    shelf: (title, date) => `Hello. It's ${title}. You added me on ${date}. I've been very patient.`,
    grievance: "I have watched other books come, get read, and go. I'm not angry. I only ask for page one. Open me there, and read to the bottom of it.", threat: "And if you still don't want me after that, I promise I will",
    strayReading: "Now listen. A letter has come for the colonel.",
  },
  hi: {
    unknown: "अनजान नंबर",
    stray: (title) => `हैलो? ओह, माफ़ कीजिए, रॉन्ग नंबर। पर अब आपने फ़ोन उठा ही लिया है, तो सुनिए। यह है ${title}। एक पिता अपने बेटे को नौकरी के बारे में समझा रहे हैं।`,
    strayAgain: (title, tail) => `हैलो। मैं हूँ, ${title}। इस बार नंबर सही लगा है। पिछली बार मेरा वाक्य अधूरा रह गया था। तो उसे पूरा कीजिए। ${tail}`,
    quote: (title) => `हैलो। मैं हूँ, ${title}। आपने कभी मेरी इस पंक्ति के नीचे लकीर खींची थी। अब इसे पूरा कीजिए।`,
    shelf: (title, date) => `हैलो। मैं हूँ, ${title}। आपने मुझे ${date} को अपनी लिस्ट में जोड़ा था। मैंने बहुत सब्र किया है।`,
    grievance: "मैंने कितनी ही किताबों को आते देखा, पढ़े जाते देखा, और जाते भी देखा। मैं नाराज़ नहीं हूँ। बस इतनी सी गुज़ारिश है, मेरा पहला पेज खोलिए और आख़िरी लाइन तक पढ़िए।", threat: "और उसके बाद भी अगर मन न लगे, तो मेरा वादा है कि मैं",
    strayReading: "अब सुनिए। पंडित अलोपीदीन की गाड़ियों में चोरी का नमक पकड़ा गया है, और सामने दारोगा वंशीधर खड़े हैं।",
  },
};
/** Hinglish readers get the Hindi lines: the words are the same when they are spoken. */
const tongue = (lang) => (lang === "hi" || lang === "hin" ? "hi" : "en");
const record = async (lines, lang, voice) => Object.fromEntries(await Promise.all(Object.entries(lines).map(async ([name, text]) => [name, { text, audio: await voice(text, lang) }])));

/** A stranger's book, for people with none. `show` is what the screen needs to know, and never holds an ending. */
export async function prepareStray({ lang: asked, night }, { voice }) {
  const lang = tongue(asked), again = night === 2, say = LINES[lang], { spoken, from, ...tonight } = strayNight(lang, again ? 2 : 1), last = again ? strayNight(lang, 1) : null;
  const lines = last ? { ...questions(last, last.title, lang), opening: say.strayAgain(last.title, `… ${tailOf(last.stem)}`), reading: say.strayReading } : { opening: say.stray(tonight.title) };
  return {
    sample: "stray", lang, page: null, ideas: [], ...tonight, about: last && { stem: last.stem, ending: last.ending, page: null, ideas: [], names: last.names },
    show: { from, ...(!again && { caller: say.unknown, next: { path: "/api/stray", ask: { lang, night: 2 } } }) }, clips: await record({ ...lines, read: spoken }, lang, voice),
  };
}

const QUOTE = { min: 4, max: 140 }; // a highlight may be a single sentence, so much less is read before the line goes dead
/** A highlight the reader sent. It is spoken by its own letters, whatever language was chosen. */
export async function prepareQuote({ quote, title }, { findPayoffs, voice }) {
  const flat = (x) => (typeof x === "string" ? x.normalize("NFC").replace(/\s+/g, " ").trim() : ""), given = flat(quote).replace(/[\s,;:–—-]+$/, ""), name = flat(title).slice(0, 80), count = given.split(" ").length;
  if (given.length > 1500) throw new Unreadable("That highlight is too long. Keep the best part of it.");
  if (count < 7) throw new Unreadable("That highlight is too short to stop in the middle of. Choose a longer one.");
  const lang = /[\u0900-\u097f]/.test(given) ? "hi" : "en", text = /[.!?…।॥]["”’')\]]*$/.test(given) ? given : given + (lang === "hi" ? "।" : ".");
  // The model is asked only when there is a choice to make.
  const cut = await chooseCut(text, count < 40 ? async () => [] : findPayoffs, { limits: QUOTE });
  if (!cut) throw new Unreadable("There's no good place to hang up in that highlight. Try another.");
  return {
    title: name, lang, page: null, stem: cut.stem, ending: cut.ending, by: cut.by, ideas: [], names: namesOn(text, [cut.ending]), text, about: null,
    show: { where: "You underlined the rest." }, clips: await record({ opening: LINES[lang].quote(name || languageOf(lang).book), read: cut.spoken }, lang, voice),
  };
}

/** A book somebody meant to read. It has no page to read from, so it only complains, and there is no ending to ask about. */
export async function prepareShelf({ title, added, lang: asked }, { voice }, sample) {
  const lang = tongue(asked), say = LINES[lang], name = typeof title === "string" ? title.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 80) : "", day = /^\d{4}-\d\d-\d\d$/.test(added) ? new Date(added) : NaN;
  if (!name || Number.isNaN(+day)) throw new Unreadable("That shelf didn't say which book, or since when.");
  const date = new Intl.DateTimeFormat(languageOf(lang).code, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(day);
  return { sample, title: name, lang, page: null, stem: say.threat, ending: "", ideas: [], names: [], about: null, show: { where: "Page one is waiting." }, clips: await record({ opening: say.shelf(name, date), read: `${say.grievance} ${say.threat}` }, lang, voice) };
}
const prepareSampleShelf = ({ lang }, ai) => prepareShelf({ ...readShelf(SAMPLE_SHELF[tongue(lang)])[0], lang }, ai, "shelf");

/** What can be asked for, and whether a guest may. `rupees` must be left today for one that isn't always the same words. */
export const CALLERS = {
  "POST /api/stray": { open: true, prepare: prepareStray },
  "POST /api/quote": { rupees: 3, prepare: prepareQuote },
  "POST /api/shelf": { rupees: 2, prepare: (ask, ai) => prepareShelf(ask, ai) },
  "POST /api/shelf/sample": { open: true, prepare: prepareSampleShelf },
};
