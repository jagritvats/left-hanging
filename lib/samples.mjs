// Two pages of a story written for this app, so that anyone can try both calls without a book.
import { cutAtPayoff } from "../core/cut.mjs";
import { namesOn } from "../core/mark.mjs";

const STORIES = {
  en: { title: "The Lighthouse", pages: [
    { number: 12, text: "The lighthouse had been empty for eleven years when Maren rowed out to it with a borrowed key. She had expected dust, and there was dust, thick as flour on the stairs. What she had not expected was the row of fresh footprints climbing through it. She followed them slowly to the top, one hand on the wall, and counted every step aloud. The lamp had been polished that very week, and beside it stood a cup of tea, still warm.",
      sentence: "What she had not expected was the row of fresh footprints climbing through it.", payoff: "fresh footprints climbing through it.",
      ideas: ["Maren counted every step aloud.", "The cup of tea beside the lamp was still warm."] },
    { number: 13, text: "Nobody else in the village owned a boat, and hers had been tied to her own door all winter. She sat down beside the lamp and waited for whoever had made the tea. The light outside went from grey to blue. A little before dark the door at the bottom of the stairs opened, and the voice that called up to her belonged to her drowned brother.",
      sentence: "A little before dark the door at the bottom of the stairs opened, and the voice that called up to her belonged to her drowned brother.", payoff: "her drowned brother.", ideas: [] },
  ] },
  hi: { title: "लाइटहाउस", pages: [
    { number: 12, text: "लाइटहाउस ग्यारह साल से खाली पड़ा था, जब मीरा एक उधार की चाबी लेकर नाव से वहाँ पहुँची। उसे धूल की उम्मीद थी, और धूल थी भी, सीढ़ियों पर आटे जैसी मोटी। पर उसने यह नहीं सोचा था कि उस धूल में किसी के ताज़े पैरों के निशान होंगे। वह दीवार पर एक हाथ रखकर धीरे-धीरे ऊपर चढ़ी और हर सीढ़ी ज़ोर से गिनती गई। ऊपर की बत्ती उसी हफ़्ते चमकाई गई थी, और उसके पास चाय का एक प्याला रखा था, जो अब भी गरम था।",
      sentence: "पर उसने यह नहीं सोचा था कि उस धूल में किसी के ताज़े पैरों के निशान होंगे।", payoff: "ताज़े पैरों के निशान होंगे।",
      ideas: ["मीरा ने हर सीढ़ी ज़ोर से गिनी।", "बत्ती के पास रखी चाय अब भी गरम थी।"] },
    { number: 13, text: "गाँव में और किसी के पास नाव नहीं थी, और मीरा की नाव पूरी सर्दी उसके अपने दरवाज़े से बँधी रही थी। वह बत्ती के पास बैठ गई और चाय बनाने वाले का इंतज़ार करने लगी। बाहर की रोशनी धीरे-धीरे नीली पड़ गई। अँधेरा होने से ठीक पहले नीचे का दरवाज़ा खुला, और जिस आवाज़ ने उसे पुकारा वह उसके डूब चुके भाई की थी।",
      sentence: "अँधेरा होने से ठीक पहले नीचे का दरवाज़ा खुला, और जिस आवाज़ ने उसे पुकारा वह उसके डूब चुके भाई की थी।", payoff: "डूब चुके भाई की थी।", ideas: [] },
  ] },
};

/** One night of the sample, cut the same way as a real page. */
export function sampleNight(lang, night) {
  const story = STORIES[lang] ?? STORIES.en, page = story.pages[night === 2 ? 1 : 0], cut = cutAtPayoff(page.text, page);
  const ideas = page.ideas.map((idea, i) => ({ id: `i${i + 1}`, idea }));
  return { title: story.title, text: page.text, page: page.number, stem: cut.stem, spoken: cut.spoken, ending: cut.ending, ideas, names: namesOn(page.text, [cut.ending, ...page.ideas]) };
}
