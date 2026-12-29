// Evens out everybody's answers, the bot's included, so that capitals,
// periods, emoji and missing apostrophes don't give anyone away. The words
// themselves are never changed.

export const MAX_ANSWER = 60;

// Phones drop these apostrophes when somebody types fast. Only spellings that
// can't be another word are here, so "well", "were", "ill" and "wont" stay.
const APOSTROPHES = {
  dont: "don't", cant: "can't", didnt: "didn't", doesnt: "doesn't", isnt: "isn't", arent: "aren't",
  wasnt: "wasn't", werent: "weren't", wouldnt: "wouldn't", couldnt: "couldn't", shouldnt: "shouldn't",
  havent: "haven't", hasnt: "hasn't", hadnt: "hadn't", im: "I'm", ive: "I've", youre: "you're",
  youve: "you've", theyre: "they're", theyve: "they've", thats: "that's", whats: "what's", theres: "there's",
};

const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F\u20E3]/gu;

/** The answer as the cards show it: same words, same style for everyone. */
export function tidy(text) {
  let t = String(text ?? '')
    .normalize('NFC')
    .replace(EMOJI, ' ')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/[‘’‛`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/\s+-\s+/g, ', ')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
  // Quotation marks around the whole answer, and periods or an exclamation
  // mark at its end, are style. A question mark is part of what was said.
  t = t.replace(/^"([^"]*)"[.!]*$/, '$1').replace(/^'([^']*)'[.!]*$/, '$1');
  t = t.replace(/[\s.,;:!-]+$/u, '').replace(/^[\s.,;:!-]+/u, '');
  t = t.replace(/\s+([,.;:!?])/g, '$1');
  t = t.replace(/[\p{L}]+/gu, (word) => {
    const fixed = Object.hasOwn(APOSTROPHES, word.toLowerCase()) ? APOSTROPHES[word.toLowerCase()] : null;
    if (!fixed) return word === 'i' ? 'I' : word;
    return /^\p{Lu}/u.test(word) ? fixed[0].toUpperCase() + fixed.slice(1) : fixed;
  });
  return t ? t[0].toLocaleUpperCase() + t.slice(1) : '';
}

/** Lower-case words without punctuation. */
export function wordsOf(text) {
  return (String(text).toLowerCase().replace(/'/g, '').match(/[\p{L}\p{N}]+/gu) ?? []);
}

const SMALL_WORDS = new Set(
  ('a an and are as at be been but by can did do does for from get go got had has have he her him his i if in into is it its ' +
    'just like me my no not of off on one or our out over she so some than that the their them then there they this to too up ' +
    'us very was we were what when where who why will with would you your always never every all about because after before').split(' '),
);

// "pancakes" and "pancake", "singing" and "sing" count as the same word.
const stem = (w) => (w.length > 4 ? w.replace(/(?:ings?|ed|es|s)$/, '').replace(/e$/, '') : w);

/** The words that carry an answer's meaning, as stems. */
export function mainWords(text) {
  return new Set(wordsOf(text).filter((w) => !SMALL_WORDS.has(w)).map(stem));
}

/** 0 when two answers have nothing in common, 1 when they say the same. */
export function likeness(a, b) {
  const plain = (t) => wordsOf(t).join(' ');
  if (plain(a) === plain(b)) return 1;
  const x = mainWords(a);
  const y = mainWords(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.min(x.size, y.size);
}

/** True when two answers would read as the same one on the cards. */
export function sameAnswer(a, b) {
  const plain = (t) => wordsOf(t).filter((w) => !['a', 'an', 'the', 'my', 'your'].includes(w)).map(stem).join(' ');
  return plain(a) === plain(b);
}
