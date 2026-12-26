// The other ways a book can find you, each with its own first words. The book's lines about last time are in lines.mjs.
import { questions } from "./lines.mjs";
import { strayNight } from "./strays.mjs";
import { tailOf } from "./tail.mjs";

const LINES = {
  en: {
    unknown: "Unknown number",
    stray: (title) => `Hello? Oh. Sorry, wrong number. But since you picked up, I'm ${title}. And this is Holmes, showing off to Watson.`,
    strayAgain: (title, tail) => `Hello. It's ${title}. This time I did mean to call you. I hung up in the middle of a sentence. So, finish it. ${tail}`,
    strayReading: "Now listen. A letter has come for the colonel.",
  },
  hi: {
    unknown: "अनजान नंबर",
    stray: (title) => `हैलो? ओह, माफ़ कीजिए, रॉन्ग नंबर। पर अब आपने फ़ोन उठा ही लिया है, तो सुनिए। यह है ${title}। एक पिता अपने बेटे को नौकरी के बारे में समझा रहे हैं।`,
    strayAgain: (title, tail) => `हैलो। मैं हूँ, ${title}। इस बार नंबर सही लगा है। पिछली बार मेरा वाक्य अधूरा रह गया था। तो उसे पूरा कीजिए। ${tail}`,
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

/** What can be asked for, and whether a guest may. `rupees` must be left today for one that isn't always the same words. */
export const CALLERS = {
  "POST /api/stray": { open: true, prepare: prepareStray },
};
