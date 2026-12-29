// The rules of Spot the Bot, with no browser code. Every function takes the
// table and returns a new one, so a round is easy to save, bring back and test.
import { MAX_ANSWER, sameAnswer, tidy } from './tidy.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const MAX_NAME = 14;
export const MAX_QUESTION = 110;
export const ROUND_CHOICES = [3, 5, 8];
export const BOT = 'bot';
/** What the bot gets when nobody spots it. A group that only guesses lets it through about one round in three. */
export const BOT_POINTS = 3;
const KEEP_HISTORY = 8;
const KEEP_BOT_PAST = 30;

export function newTable() {
  return {
    players: [],
    nextId: 1,
    botScore: 0,
    options: { rounds: 5, packs: null, live: false },
    used: [],
    history: [],
    botPast: [],
    played: 0,
    round: null,
  };
}

// ---------- Players ----------

export function nameProblem(table, name) {
  const n = name.trim();
  if (!n) return 'Type a name first.';
  if (table.players.length >= MAX_PLAYERS) return `${MAX_PLAYERS} players is the most.`;
  if (table.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) return `There's already a ${n}. Add an initial?`;
  if (/^(the )?bot$/i.test(n)) return 'That name is taken by the bot.';
  return null;
}

export function addPlayer(table, name) {
  if (nameProblem(table, name)) return table;
  const player = { id: table.nextId, name: name.trim().slice(0, MAX_NAME), score: 0 };
  return { ...table, players: [...table.players, player], nextId: table.nextId + 1 };
}

export const removePlayer = (table, id) => ({ ...table, players: table.players.filter((p) => p.id !== id) });
export const setOptions = (table, options) => ({ ...table, options: { ...table.options, ...options } });
export const canStart = (table) => table.players.length >= MIN_PLAYERS;
export const playerOf = (table, id) => table.players.find((p) => p.id === id);

// ---------- Rounds ----------

/** A new game: scores at zero, questions already played stay out of the way. */
export const newGame = (table) => ({
  ...table,
  players: table.players.map((p) => ({ ...p, score: 0 })),
  botScore: 0,
  played: 0,
  round: null,
});

export function startRound(table, question) {
  return {
    ...table,
    used: question.own ? table.used : [...table.used.filter((id) => id !== question.id), question.id],
    round: { phase: 'question', question, turn: 0, answers: [], votes: {}, gained: {}, botGained: 0, from: null },
  };
}

/** Another question before anybody has answered. */
export const swapQuestion = (table, question) => startRound(table, question);

export const startAnswers = (table) => withRound(table, { phase: 'pass', turn: 0 });

/** Who has the phone. A different player goes first each round, so nobody always waits the longest. */
export function writer(table) {
  const { players, round, played } = table;
  return players[(round.turn + played) % players.length];
}

export const openTurn = (table) => withRound(table, { phase: 'write' });

/** Why this answer can't go in, or null. */
export function answerProblem(table, text) {
  const t = tidy(text);
  if (!t) return 'Write something first.';
  if (t.length > MAX_ANSWER) return `Keep it under ${MAX_ANSWER} letters.`;
  if (table.round.answers.some((a) => sameAnswer(a.text, t))) return 'Somebody already said that. Try something else.';
  return null;
}

export function giveAnswer(table, text) {
  if (table.round.phase !== 'write' || answerProblem(table, text)) return table;
  const answers = [...table.round.answers, { by: writer(table).id, text: tidy(text) }];
  const turn = table.round.turn + 1;
  return withRound(table, { answers, turn, phase: turn < table.players.length ? 'pass' : 'wait' });
}

/** Puts the bot's answer in and shuffles. `from` says whether it was written now ('live') or ahead of time ('ready'). */
export function addBotAnswer(table, text, from, random = Math.random) {
  if (table.round.phase !== 'wait') return table;
  const answers = shuffle([...table.round.answers, { by: BOT, text: tidy(text) }], random);
  return withRound({ ...table, botPast: [...table.botPast, tidy(text)].slice(-KEEP_BOT_PAST) }, { answers, from, phase: 'answers' });
}

export const startVotes = (table) => withRound(table, { phase: 'votes' });
export const backToAnswers = (table) => withRound(table, { phase: 'answers' });

/** `number` counts from 0, or is null for somebody who isn't voting. */
export const vote = (table, playerId, number) => withRound(table, { votes: { ...table.round.votes, [playerId]: number } });
export const allVoted = (table) => table.players.every((p) => p.id in table.round.votes);

/**
 * Turns the cards over. Spotting the bot is a point, and so is every person who
 * took your answer for the bot's. If nobody spots it, the bot gets its points.
 */
export function reveal(table) {
  const { round, players } = table;
  if (round.phase !== 'votes' || !allVoted(table)) return table;
  const gained = Object.fromEntries(players.map((p) => [p.id, 0]));
  let spotted = 0;
  let cast = 0;
  for (const p of players) {
    const answer = round.answers[round.votes[p.id]];
    if (!answer) continue;
    cast++;
    if (answer.by === BOT) {
      spotted++;
      gained[p.id]++;
    } else if (answer.by !== p.id && answer.by in gained) gained[answer.by]++;
  }
  const botGained = cast && !spotted ? BOT_POINTS : 0;
  const people = round.answers.filter((a) => a.by !== BOT).map((a) => a.text);
  return {
    ...table,
    players: players.map((p) => ({ ...p, score: p.score + gained[p.id] })),
    botScore: table.botScore + botGained,
    played: table.played + 1,
    history: [...table.history, { question: round.question.text, answers: people }].slice(-KEEP_HISTORY),
    round: { ...round, phase: 'reveal', gained, botGained },
  };
}

/** The players who picked the answer at `index`, leaving out a vote for their own. */
export const votersFor = (table, index) =>
  table.players.filter((p) => table.round.votes[p.id] === index && table.round.answers[index].by !== p.id);

export const isLastRound = (table) => table.played >= table.options.rounds;
export const showFinal = (table) => withRound(table, { phase: 'final' });
export const leaveRound = (table) => ({ ...table, round: null });

/** Everyone, the bot included, best first. Ties share a place. */
export function standings(table) {
  const all = [...table.players.map((p) => ({ id: p.id, name: p.name, score: p.score })), { id: BOT, name: 'The bot', score: table.botScore }];
  all.sort((a, b) => b.score - a.score);
  return all.map((row) => ({ ...row, place: 1 + all.filter((other) => other.score > row.score).length }));
}

// ---------- Questions ----------

/** The next question from the chosen packs. Once all have been played, they start over. */
export function pickQuestion(table, questions, random = Math.random) {
  const current = table.round?.question.id;
  const fresh = questions.filter((q) => !table.used.includes(q.id));
  const pool = fresh.length ? fresh : questions.filter((q) => q.id !== current);
  const from = pool.length ? pool : questions;
  return from[Math.floor(random() * from.length)];
}

/** Forgets the played questions once every one in the chosen packs has had its turn. */
export function freshenUsed(table, questions) {
  if (questions.some((q) => !table.used.includes(q.id))) return table;
  const ids = new Set(questions.map((q) => q.id));
  return { ...table, used: table.used.filter((id) => !ids.has(id)) };
}

/** Somebody's own question, or null when there's nothing to ask. */
export function ownQuestion(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUESTION);
  if (!/[\p{L}\p{N}]/u.test(t)) return null;
  return { id: 'own', own: true, text: /[?.!_]$/.test(t) ? t : `${t}?` };
}

// ---------- Small helpers ----------

const withRound = (table, changes) => ({ ...table, round: { ...table.round, ...changes } });

export function shuffle(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
