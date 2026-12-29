import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as G from '../site/src/game.js';
import { QUESTIONS } from '../site/src/questions.js';
import { restoreTable } from '../site/src/restore.js';

const again = (t) => restoreTable(JSON.parse(JSON.stringify(t)));
const start = () => G.startRound(['Ann', 'Ben'].reduce(G.addPlayer, G.newTable()), QUESTIONS[3]);

test('every step of a round survives closing the page', () => {
  let t = start();
  const steps = [t, (t = G.startAnswers(t))];
  t = G.giveAnswer(G.openTurn(t), 'a hat');
  steps.push(t);
  t = G.giveAnswer(G.openTurn(t), 'a shoe');
  steps.push(t, (t = G.addBotAnswer(t, 'a glove', 'live')), (t = G.startVotes(t)));
  t = G.vote(t, 1, 0);
  steps.push(t);
  t = G.vote(t, 2, null);
  steps.push(t, (t = G.reveal(t)), G.showFinal(t));
  for (const step of steps) assert.deepEqual(again(step), step, step.round.phase);
});

test('an open answer box comes back at the pass screen', () => {
  const t = G.openTurn(G.startAnswers(start()));
  assert.equal(again(t).round.phase, 'pass');
});

test('an own question survives', () => {
  const t = G.startRound(start(), G.ownQuestion('who ate the pie'));
  assert.deepEqual(again(t), t);
});

test('a damaged save gives a fresh table or a table without the round', () => {
  for (const bad of [null, 7, 'x', [], { players: 'no' }, { players: [{ id: -1, name: 'A' }, { id: 1 }] }]) {
    assert.deepEqual(restoreTable(bad).players, []);
    assert.equal(restoreTable(bad).round, null);
  }
  const voted = G.startVotes(G.addBotAnswer(G.giveAnswer(G.openTurn(G.giveAnswer(G.openTurn(G.startAnswers(start())), 'a hat')), 'a shoe'), 'a glove', 'live'));
  for (const change of [
    { phase: 'nope' }, { question: { id: 'gone' } }, { answers: [] }, { answers: voted.round.answers.slice(1) },
    { answers: voted.round.answers.map((a) => ({ ...a, by: 1 })) }, { answers: [...voted.round.answers.slice(0, 2), { by: 99, text: 'x' }] },
    { phase: 'reveal' }, { phase: 'wait' }, { phase: 'pass', turn: 9 },
  ]) {
    const t = again({ ...voted, round: { ...voted.round, ...change } });
    assert.equal(t.round, null, JSON.stringify(change).slice(0, 80));
    assert.equal(t.players.length, 2);
  }
});

test('odd options fall back to the usual ones', () => {
  const t = restoreTable({ options: { rounds: 99, packs: ['gone'], live: 'yes' } });
  assert.deepEqual(t.options, G.newTable().options);
});
