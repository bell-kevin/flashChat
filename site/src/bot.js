// What the bot is asked, and which of its tries goes on the table. No browser
// code here: brain.js runs the model, and the tests run this.
import { MAX_ANSWER, likeness, mainWords, sameAnswer, tidy, wordsOf } from './tidy.js';

// The bot plays a different person each try, which gives answers that differ
// in more than a word or two.
export const PEOPLE = [
  'a tired dad',
  'a sarcastic teenager',
  "somebody's cheerful grandma",
  'a nine year old',
  'the quiet uncle who is secretly funny',
  'a busy mom',
  'a college student',
  'the family joker',
];

const RULE =
  'Answer in 2 to 9 words. Be specific and a little silly. Use plain everyday words. ' +
  'Keep it clean, because kids are playing. No emoji, no explanation, no quotation marks.';

/** Shown to the model as earlier rounds until the group has played some of its own. */
const EXAMPLES = [
  ["What's a weird thing to collect?", "other people's grocery lists"],
  ['What would you do with a pet giraffe?', 'clean the gutters'],
  ["What's the worst job at a zoo?", 'whoever brushes the crocodile'],
  ['My neighbor got in trouble for ___.', 'mowing the lawn at midnight'],
];
const SHOTS = EXAMPLES.length;

/**
 * The conversation for one try. The group's own answers from earlier rounds
 * take the place of the built-in examples, so the bot picks up how they write.
 */
export function promptFor(question, { person = 0, history = [], random = Math.random } = {}) {
  const theirs = history
    .slice(-SHOTS)
    .filter((h) => h.answers.length)
    .map((h) => [h.question, h.answers[Math.floor(random() * h.answers.length)]]);
  const shots = [...EXAMPLES.slice(0, SHOTS - theirs.length), ...theirs];
  return [
    {
      role: 'system',
      content:
        `You are ${PEOPLE[person % PEOPLE.length]}, playing a party game with your family. ` +
        `Everybody types one short funny answer to the same question on a phone. ${RULE}`,
    },
    ...shots.flatMap(([q, a]) => [
      { role: 'user', content: q },
      { role: 'assistant', content: a },
    ]),
    { role: 'user', content: question },
  ];
}

/** Settings for a try. Warmer than this, the 2B model's answers stop making sense; the person it plays varies them enough. */
export const SAMPLING = { temperature: 0.6, top_p: 0.95, max_tokens: 32 };

// Words that don't belong in a family game, and groups of people the bot has no
// business joking about. Only the bot's answers are checked;
// what people type is up to them.
const NOT_FAMILY = new RegExp(
  '\\b(?:' +
    [
      'sex\\w*', 'nude\\w*', 'naked', 'porn\\w*', 'boob\\w*', 'breasts?', 'nipples?', 'penis\\w*', 'vagina\\w*', 'genital\\w*',
      'condoms?', 'viagra', 'orgasm\\w*', 'horny', 'hookers?', 'prostitut\\w*', 'strippers?', 'strip club', 'erection\\w*', 'thongs?',
      'f+u+c+k+\\w*', 'sh[i1]t\\w*', 'bullshit', 'bitch\\w*', 'bastard\\w*', 'damn\\w*', 'goddamn', 'ass', 'asses', 'asshole\\w*', 'arse\\w*', 'crap\\w*',
      'dick\\w*', 'cocks?', 'piss\\w*', 'slut\\w*', 'whore\\w*', 'cunt\\w*', 'hell',
      'kill\\w*', 'murder\\w*', 'suicid\\w*', 'noose\\w*', 'hang(?:s|ed|ing)? (?:my|your|him|her|them)sel(?:f|ves)', 'corpse\\w*', 'dead bod\\w*', 'dead (?:person|people|man|woman|guy|kid|baby|wife|husband)', 'body parts?', 'severed', 'behead\\w*',
      'rape\\w*', 'molest\\w*', 'abus\\w*', 'kidnap\\w*', 'tortur\\w*', 'hostages?', 'stab\\w*', 'strangl\\w*', 'guns?', 'gunshot', 'shoot(?:er|ing)s?', 'bombs?', 'bomber', 'terroris\\w*', 'hijack\\w*',
      'cocaine', 'heroin', 'meth', 'weed', 'marijuana', 'cannabis', 'crack', 'drugs?', 'overdos\\w*', 'drunk\\w*', 'vodka', 'whiskey', 'beers?', 'wine', 'alcohol\\w*', 'cigar\\w*',
      'blood\\w*', 'cancer\\w*', 'aids', 'hiv', 'nazi\\w*', 'hitler', 'holocaust', 'racis\\w*', 'slave\\w*', 'retard\\w*', 'gay', 'lesbian', 'trans', 'jews?', 'jewish', 'muslims?',
      'asians?', 'africans?', 'mexicans?', 'chinese', 'japanese', 'indians?', 'arabs?', 'gyps(?:y|ies)', 'immigrants?', 'refugees?',
      'act(?:s|ing)? (?:\\w+ )?(?:white|black|brown)', '(?:white|black|brown) (?:people|person|m[ae]n|wom[ae]n|guys?|kids?|folks|boys?|girls?|neighbors?|famil(?:y|ies))',
      'trump', 'biden', 'republicans?', 'democrats?', 'allah', 'jesus', 'god',
    ].join('|') +
    ')\\b',
  'i',
);
export const familyFriendly = (text) => !NOT_FAMILY.test(text);

/**
 * A second look at a try: the same model says yes or no to it. Half of what a
 * small model writes is nonsense, but it's better at noticing than at writing,
 * and keeping only what it's surest about makes most of the difference.
 */
export function checkFor(question, answer) {
  const ask = (q, a) => ({ role: 'user', content: `Question: ${q}\nAnswer: ${a}` });
  return [
    {
      role: 'system',
      content:
        'You check answers for a silly party game. Say yes when the answer is good English and works as a funny ' +
        'answer to the question. Say no when it is nonsense, does not answer the question, or only repeats it.',
    },
    ask("What's a bad name for a dog?", 'Gary from accounting'),
    { role: 'assistant', content: 'yes' },
    ask('What do cats do at night?', 'the sleeping of a car to bed'),
    { role: 'assistant', content: 'no' },
    ask(question, answer),
  ];
}

/** How sure the model was of "yes", from 0 to 1, given the likeliest first words of its reply. */
export function sureness(top) {
  const share = (word) => (top ?? []).filter((t) => t.token.trim().toLowerCase() === word).reduce((sum, t) => sum + Math.exp(t.logprob), 0);
  const yes = share('yes');
  const no = share('no');
  return yes + no ? yes / (yes + no) : 0;
}

/** One raw try from the model, as a bare answer, or '' when there's nothing usable in it. */
export function cleanTry(raw, question = '') {
  let t = String(raw ?? '').replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim();
  t = (t.split('\n').find((line) => line.trim()) ?? '').trim();
  t = t
    .replace(/[*_#`~]+/g, '')
    .replace(/^(?:[-•]|\d+[.)])\s+/, '')
    .replace(/^(?:my |the )?answer(?: is)?\s*:\s*/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '');
  // Two sentences: the first one is the joke, the second explains it.
  const first = /^(.{6,}?[.!?])\s+\S/.exec(t);
  if (first) t = first[1];
  t = tidy(t);
  // For "Never trust a person who ___", just the part that fills the blank.
  const lead = /_{2}/.test(question) ? tidy(question.split('__')[0]) : '';
  if (lead && t.toLowerCase().startsWith(`${lead.toLowerCase()} `)) t = tidy(t.slice(lead.length));
  if (!t || t.length > MAX_ANSWER || /[<>{}[\]|\\]/.test(t)) return '';
  return t;
}

const GIVEAWAYS = /\b(?:as an ai|language model|i cannot|i can't answer|i'm sorry|sure|here(?: is|'s) (?:a|my)|certainly|humou?r\w*|punchline|party game)\b/i;

/** Whether a cleaned try could go on the table at all. */
export function usable(text, question) {
  if (!text || !familyFriendly(text) || GIVEAWAYS.test(text)) return false;
  const words = wordsOf(text);
  if (words.length > 12) return false;
  // The same word three times over is a small model stuck in a loop.
  if (words.some((w) => words.filter((x) => x === w).length > 2)) return false;
  // Neither is one of the examples it was shown.
  if (EXAMPLES.some(([, a]) => likeness(a, text) > 0.6)) return false;
  // Saying the question back isn't an answer.
  const asked = mainWords(question);
  const said = [...mainWords(text)];
  return said.length > 0 && said.some((w) => !asked.has(w));
}

/**
 * Picks the try that blends in best with what the group wrote: one that makes
 * sense, about as long as theirs, not the same joke, and not something the bot
 * said before. A try is { text, sure }. Returns null when nothing is left.
 */
export function pickAnswer(tries, { question, people = [], past = [], random = Math.random }) {
  const pool = tries
    .map((t) => ({ text: tidy(t.text), sure: t.sure ?? 0.5 }))
    .filter((t, i, all) => usable(t.text, question) && all.findIndex((o) => sameAnswer(o.text, t.text)) === i)
    .filter((t) => ![...people, ...past].some((p) => sameAnswer(p, t.text)));
  if (!pool.length) return null;
  const asked = mainWords(question);
  const lengths = people.map((p) => wordsOf(p).length).sort((a, b) => a - b);
  const shortest = lengths[0] ?? 2;
  const longest = lengths.at(-1) ?? 7;
  const cost = ({ text: t, sure }) => {
    const n = wordsOf(t).length;
    const tooLong = Math.max(0, n - longest);
    const tooShort = Math.max(0, shortest - n);
    // Starting over from the question ("Penguins argue about fish") is a bot habit.
    const said = [...mainWords(t)];
    const echoed = said.filter((w) => asked.has(w)).length / said.length;
    const copied = Math.max(0, ...people.map((p) => likeness(p, t)));
    const repeated = Math.max(0, ...past.map((p) => likeness(p, t)));
    return tooLong + tooShort + copied * 4 + repeated * 2 + echoed * 3 - sure * 6 + random();
  };
  return pool.map((t) => ({ text: t.text, cost: cost(t) })).sort((a, b) => a.cost - b.cost)[0].text;
}
