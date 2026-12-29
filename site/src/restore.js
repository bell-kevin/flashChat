// Checks a saved table before using it, so a damaged save can't break the game.
import { BOT, MAX_NAME, MAX_PLAYERS, MAX_QUESTION, ROUND_CHOICES, newTable } from './game.js';
import { PACKS, QUESTIONS } from './questions.js';
import { MAX_ANSWER } from './tidy.js';

const PHASES = ['question', 'pass', 'write', 'wait', 'answers', 'votes', 'reveal', 'final'];
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v) => Number.isInteger(v) && v >= 0;
const count = (v) => (isCount(v) ? v : 0);
const isText = (v, most) => typeof v === 'string' && v.trim() !== '' && v.length <= most;
const list = (v) => (Array.isArray(v) ? v : []);

function restorePlayers(value) {
  const players = [];
  for (const p of list(value)) {
    if (!isObject(p) || !isCount(p.id) || !isText(p.name, MAX_NAME) || players.length >= MAX_PLAYERS) continue;
    if (!players.some((q) => q.id === p.id)) players.push({ id: p.id, name: p.name, score: count(p.score) });
  }
  return players;
}

function restoreQuestion(value) {
  if (!isObject(value)) return null;
  if (value.own === true) return isText(value.text, MAX_QUESTION + 1) ? { id: 'own', own: true, text: value.text } : null;
  return QUESTIONS.find((q) => q.id === value.id) ?? null;
}

function restoreRound(value, players) {
  if (!isObject(value) || !PHASES.includes(value.phase) || players.length < 2) return null;
  const question = restoreQuestion(value.question);
  if (!question) return null;
  // Whoever opens the page again might not be the player who had the phone.
  const phase = value.phase === 'write' ? 'pass' : value.phase;
  const known = (id) => players.some((p) => p.id === id);
  const answers = list(value.answers).filter((a) => isObject(a) && (a.by === BOT || known(a.by)) && isText(a.text, MAX_ANSWER));
  const authors = new Set(answers.map((a) => a.by));
  if (answers.length !== list(value.answers).length || authors.size !== answers.length) return null;
  const turn = count(value.turn);
  const expected = { question: 0, pass: turn, wait: players.length }[phase] ?? players.length + 1;
  if (answers.length !== expected || authors.has(BOT) !== expected > players.length) return null;
  if (phase === 'pass' && turn >= players.length) return null;
  const votes = {};
  const gained = {};
  for (const p of players) {
    const v = isObject(value.votes) ? value.votes[p.id] : undefined;
    if (v === null || (isCount(v) && v < answers.length)) votes[p.id] = v;
    if (isObject(value.gained) && p.id in value.gained) gained[p.id] = count(value.gained[p.id]);
  }
  if (['reveal', 'final'].includes(phase) && players.some((p) => !(p.id in votes))) return null;
  return {
    phase, question, turn, answers, votes, gained,
    botGained: count(value.botGained),
    from: ['live', 'ready'].includes(value.from) ? value.from : null,
  };
}

export function restoreTable(value) {
  const table = newTable();
  if (!isObject(value)) return table;
  table.players = restorePlayers(value.players);
  table.nextId = Math.max(count(value.nextId), 1, ...table.players.map((p) => p.id + 1));
  table.botScore = count(value.botScore);
  table.played = count(value.played);
  if (isObject(value.options)) {
    const { rounds, packs, live } = value.options;
    if (ROUND_CHOICES.includes(rounds)) table.options.rounds = rounds;
    const chosen = PACKS.map((p) => p.id).filter((id) => list(packs).includes(id));
    if (chosen.length) table.options.packs = chosen;
    table.options.live = live === true;
  }
  table.used = list(value.used).filter((id) => QUESTIONS.some((q) => q.id === id));
  table.history = list(value.history)
    .filter((h) => isObject(h) && isText(h.question, MAX_QUESTION + 1) && list(h.answers).every((a) => isText(a, MAX_ANSWER)))
    .map((h) => ({ question: h.question, answers: [...list(h.answers)] }))
    .slice(-8);
  table.botPast = list(value.botPast).filter((t) => isText(t, MAX_ANSWER)).slice(-30);
  table.round = restoreRound(value.round, table.players);
  return table;
}
