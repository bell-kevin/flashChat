import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as G from '../site/src/game.js';
import { QUESTIONS } from '../site/src/questions.js';

/** A random source that gives these numbers in turn, over and over. */
const dice = (...numbers) => {
  let i = 0;
  return () => numbers[i++ % numbers.length];
};
const tableOf = (...names) => names.reduce(G.addPlayer, G.newTable());

/** Plays a round up to the votes, with everybody's answer being "<name> says". */
function toVotes(table, bot = 'a left shoe') {
  let t = G.startAnswers(G.startRound(table, QUESTIONS[0]));
  for (let i = 0; i < table.players.length; i++) {
    t = G.openTurn(t);
    t = G.giveAnswer(t, `${G.writer(t).name} says hello`);
  }
  return G.startVotes(G.addBotAnswer(t, bot, 'ready'));
}
const indexOf = (table, by) => table.round.answers.findIndex((a) => a.by === by);
const idOf = (table, name) => table.players.find((p) => p.name === name).id;
const scoreOf = (table, name) => table.players.find((p) => p.name === name).score;

test('players need different names, and the bot keeps its own', () => {
  const t = tableOf('Ann', 'Ben');
  assert.match(G.nameProblem(t, ' ann '), /already/);
  assert.match(G.nameProblem(t, 'The Bot'), /bot/);
  assert.match(G.nameProblem(t, '  '), /Type a name/);
  assert.equal(G.nameProblem(t, 'Cy'), null);
  assert.equal(G.addPlayer(t, 'Ann'), t);
});

test('two to eight people can play', () => {
  assert.equal(G.canStart(tableOf('Ann')), false);
  assert.equal(G.canStart(tableOf('Ann', 'Ben')), true);
  const full = tableOf(...'ABCDEFGH');
  assert.match(G.nameProblem(full, 'I'), /the most/);
  assert.equal(G.addPlayer(full, 'I').players.length, 8);
});

test('a removed player never shares a number with a new one', () => {
  let t = tableOf('Ann', 'Ben');
  t = G.addPlayer(G.removePlayer(t, idOf(t, 'Ben')), 'Cy');
  assert.equal(new Set(t.players.map((p) => p.id)).size, 2);
  assert.equal(idOf(t, 'Cy'), 3);
});

test('everybody writes once, then the bot, and the answers come out mixed', () => {
  const t = toVotes(tableOf('Ann', 'Ben', 'Cy'));
  assert.equal(t.round.answers.length, 4);
  assert.deepEqual(t.round.answers.map((a) => a.by).sort(), [1, 2, 3, 'bot']);
});

test('the shuffle can put the bot anywhere, evenly', () => {
  const places = [0, 0, 0, 0];
  for (let i = 0; i < 4000; i++) places[indexOf(toVotes(tableOf('Ann', 'Ben', 'Cy')), G.BOT)]++;
  for (const n of places) assert.ok(n > 850 && n < 1150, `uneven: ${places}`);
});

test('a different player writes first each round', () => {
  const t = { ...tableOf('Ann', 'Ben', 'Cy'), played: 1 };
  assert.equal(G.writer(G.startAnswers(G.startRound(t, QUESTIONS[0]))).name, 'Ben');
});

test('an answer already given is turned away, however it was typed', () => {
  let t = G.openTurn(G.startAnswers(G.startRound(tableOf('Ann', 'Ben'), QUESTIONS[0])));
  t = G.openTurn(G.giveAnswer(t, 'A wet sock.'));
  assert.match(G.answerProblem(t, 'wet SOCKS!!'), /already/);
  assert.match(G.answerProblem(t, '  ...  '), /Write something/);
  assert.match(G.answerProblem(t, 'x'.repeat(61)), /under 60/);
  assert.equal(G.answerProblem(t, 'a dry sock'), null);
  assert.equal(G.giveAnswer(t, 'wet sock'), t);
});

test('points: one for spotting the bot, one for each person fooled', () => {
  let t = toVotes(tableOf('Ann', 'Ben', 'Cy'));
  t = G.vote(t, idOf(t, 'Ann'), indexOf(t, G.BOT));
  t = G.vote(t, idOf(t, 'Ben'), indexOf(t, idOf(t, 'Cy')));
  assert.equal(G.reveal(t), t, 'waits for every vote');
  t = G.vote(t, idOf(t, 'Cy'), indexOf(t, idOf(t, 'Ann')));
  t = G.reveal(t);
  assert.equal(scoreOf(t, 'Ann'), 2);
  assert.equal(scoreOf(t, 'Ben'), 0);
  assert.equal(scoreOf(t, 'Cy'), 1);
  assert.equal(t.botScore, 0);
  assert.equal(t.played, 1);
});

test('the bot scores when nobody spots it, and a vote for yourself is worth nothing', () => {
  let t = toVotes(tableOf('Ann', 'Ben'));
  t = G.vote(t, idOf(t, 'Ann'), indexOf(t, idOf(t, 'Ann')));
  t = G.vote(t, idOf(t, 'Ben'), null);
  t = G.reveal(t);
  assert.deepEqual([scoreOf(t, 'Ann'), scoreOf(t, 'Ben'), t.botScore], [0, 0, G.BOT_POINTS]);
  assert.deepEqual(G.votersFor(t, indexOf(t, idOf(t, 'Ann'))), []);
});

test('if everybody passes, nobody scores, the bot included', () => {
  let t = toVotes(tableOf('Ann', 'Ben'));
  for (const p of t.players) t = G.vote(t, p.id, null);
  assert.equal(G.reveal(t).botScore, 0);
});

test('a reveal counts once', () => {
  let t = toVotes(tableOf('Ann', 'Ben'));
  for (const p of t.players) t = G.vote(t, p.id, indexOf(t, G.BOT));
  t = G.reveal(t);
  assert.equal(G.reveal(t), t);
});

test('people who only guess and the bot come out about even', () => {
  let bot = 0;
  let people = 0;
  const rounds = 6000;
  for (let i = 0; i < rounds; i++) {
    let t = toVotes(tableOf('Ann', 'Ben', 'Cy', 'Di'));
    for (const p of t.players) {
      const others = t.round.answers.map((_, n) => n).filter((n) => t.round.answers[n].by !== p.id);
      t = G.vote(t, p.id, others[Math.floor(Math.random() * others.length)]);
    }
    t = G.reveal(t);
    bot += t.botScore;
    people += t.players.reduce((sum, p) => sum + p.score, 0) / 4;
  }
  assert.ok(Math.abs(people / rounds - 1) < 0.02, `people ${people / rounds}`);
  assert.ok(Math.abs(bot / rounds - 1) < 0.12, `bot ${bot / rounds}`);
});

test('standings put ties in the same place', () => {
  const t = { ...tableOf('Ann', 'Ben', 'Cy'), botScore: 2 };
  t.players = t.players.map((p, i) => ({ ...p, score: [2, 5, 0][i] }));
  assert.deepEqual(G.standings(t).map((s) => [s.name, s.place]), [['Ben', 1], ['Ann', 2], ['The bot', 2], ['Cy', 4]]);
});

test('no question comes back until all of them have been played', () => {
  const some = QUESTIONS.slice(0, 5);
  let t = tableOf('Ann', 'Ben');
  const seen = [];
  for (let i = 0; i < 5; i++) {
    t = G.freshenUsed(t, some);
    const q = G.pickQuestion(t, some, dice(0.99, 0.1, 0.5));
    seen.push(q.id);
    t = G.startRound(t, q);
  }
  assert.equal(new Set(seen).size, 5);
  const next = G.pickQuestion(G.freshenUsed(t, some), some, dice(0));
  assert.ok(some.includes(next));
});

test('an own question gets a question mark unless it has its own ending', () => {
  assert.equal(G.ownQuestion('  who  ate the pie ').text, 'who ate the pie?');
  assert.equal(G.ownQuestion('The dog ate ___').text, 'The dog ate ___');
  assert.equal(G.ownQuestion(' ?! '), null);
  const t = G.startRound(tableOf('Ann', 'Ben'), G.ownQuestion('Why'));
  assert.deepEqual(t.used, []);
});
