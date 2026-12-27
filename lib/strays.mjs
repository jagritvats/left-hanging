// Two passages from each of two real books, for people with no book of their own. Both are out of copyright, and the words are always the same.
import { cutAtPayoff } from "../core/cut.mjs";
import { namesOn } from "../core/mark.mjs";

const STRAYS = {
  // As printed.
  en: { title: "The Adventures of Sherlock Holmes", credit: "Arthur Conan Doyle, The Adventures of Sherlock Holmes (1892). Out of copyright.", passages: [
    { url: "https://en.wikisource.org/wiki/The_Adventures_of_Sherlock_Holmes_(1892,_US)/A_Scandal_in_Bohemia", from: "A Scandal in Bohemia",
      text: "“Quite so,” he answered, lighting a cigarette, and throwing himself down into an armchair. “You see, but you do not observe. The distinction is clear. For example, you have frequently seen the steps which lead up from the hall to this room.”\n\n“Frequently.”\n\n“How often?”\n\n“Well, some hundreds of times.”\n\n“Then how many are there?”\n\n“How many? I don’t know.”\n\n“Quite so! You have not observed. And yet you have seen. That is just my point. Now, I know that there are seventeen steps, because I have both seen and observed.”",
      sentence: "Now, I know that there are seventeen steps, because I have both seen and observed.", payoff: "seventeen steps, because I have both seen and observed." },
    { url: "https://en.wikisource.org/wiki/The_Adventures_of_Sherlock_Holmes_(1892,_US)/The_Five_Orange_Pips", from: "The Five Orange Pips",
      text: "“One day—it was in March, 1883—a letter with a foreign stamp lay upon the table in front of the colonel’s plate. It was not a common thing for him to receive letters, for his bills were all paid in ready money, and he had no friends of any sort. ‘From India!’ said he as he took it up, ‘Pondicherry postmark! What can this be?’ Opening it hurriedly, out there jumped five little dried orange pips, which pattered down upon his plate. I began to laugh at this, but the laugh was struck from my lips at the sight of his face.",
      sentence: "Opening it hurriedly, out there jumped five little dried orange pips, which pattered down upon his plate.", payoff: "five little dried orange pips, which pattered down upon his plate." },
  ] },
  // Checked against the scan of the 1917 printing. Only the spelling is today's: "नौकरीमे" is "नौकरी में".
  hi: { title: "नमक का दारोगा", credit: "Premchand, सप्तसरोज (1917), via Hindi Wikisource, CC BY-SA 4.0. Spelling brought up to date.", licence: "https://creativecommons.org/licenses/by-sa/4.0/deed.hi", passages: [
    { url: "https://hi.wikisource.org/wiki/सप्तसरोज/नमक_का_दारोगा", from: "नमक का दारोगा",
      text: "अब तुम्हीं घर के मालिक-मुख़्तार हो। नौकरी में ओहदे की ओर ध्यान मत देना, यह तो पीर का मज़ार है। निगाह चढ़ावे और चादर पर रखनी चाहिए। ऐसा काम ढूँढ़ना जहाँ कुछ ऊपरी आय हो। मासिक वेतन तो पूर्णमासी का चाँद है, जो एक दिन दिखाई देता है और फिर घटते-घटते लुप्त हो जाता है। ऊपरी आय बहता हुआ स्रोत है जिससे सदैव प्यास बुझती है। वेतन मनुष्य देता है, इसी से उसमें वृद्धि नहीं होती।",
      sentence: "मासिक वेतन तो पूर्णमासी का चाँद है, जो एक दिन दिखाई देता है और फिर घटते-घटते लुप्त हो जाता है।", payoff: "घटते-घटते लुप्त हो जाता है।" },
    { url: "https://hi.wikisource.org/wiki/सप्तसरोज/नमक_का_दारोगा", from: "नमक का दारोगा",
      text: "अलोपीदीन ने जिस सहारे को चट्टान समझ रखा था, वह पैरों के नीचे से खिसका हुआ मालूम हुआ। स्वाभिमान और धन-ऐश्वर्य को कड़ी चोट लगी। किंतु अभी तक धन की सांख्यिक शक्ति का पूरा भरोसा था। अपने मुख़्तार से बोले, लालाजी, एक हज़ार का नोट बाबू साहब की भेंट करो, आप इस समय भूखे सिंह हो रहे हैं।\n\nवंशीधर ने गरम होकर कहा, एक हज़ार नहीं, एक लाख भी मुझे सच्चे मार्ग से नहीं हटा सकते।",
      sentence: "वंशीधर ने गरम होकर कहा, एक हज़ार नहीं, एक लाख भी मुझे सच्चे मार्ग से नहीं हटा सकते।", payoff: "एक लाख भी मुझे सच्चे मार्ग से नहीं हटा सकते।" },
  ] },
};

/** One night of a stranger's book, cut the same way as a real page. */
export function strayNight(lang, night) {
  const book = STRAYS[lang] ?? STRAYS.en, { text, url, from, ...where } = book.passages[night === 2 ? 1 : 0], cut = cutAtPayoff(text, where);
  return { title: book.title, text, stem: cut.stem, spoken: cut.spoken, ending: cut.ending, names: namesOn(text, [cut.ending]), from: { title: from, url, credit: book.credit, licence: book.licence } };
}
