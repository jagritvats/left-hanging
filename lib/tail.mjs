/** The end of a long sentence, from the start of a clause where there is one. */
export function tailOf(stem, most = 20) {
  const words = stem.split(" ");
  if (words.length <= most) return stem;
  const start = words.findIndex((_, i) => i >= words.length - most && i <= words.length - 6 && /[,;:]$/.test(words[i - 1]));
  return words.slice(start < 0 ? -12 : start).join(" ");
}
