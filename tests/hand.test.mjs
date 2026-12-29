import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as G from '../site/src/game.js';
import { BotHand } from '../site/src/hand.js';
import { QUESTIONS } from '../site/src/questions.js';
import { READY } from '../site/src/ready.js';
import { tidy } from '../site/src/tidy.js';

const waiting = (question, live) => {
  let t = G.setOptions(['Ann', 'Ben'].reduce(G.addPlayer, G.newTable()), { live });
  t = G.startAnswers(G.startRound(t, question));
  for (const said of ['a wet leaf', 'my lost keys']) t = G.giveAnswer(G.openTurn(t), said);
  return t;
};
/** An AI that says these things in turn. */
const fakeBrain = (...says) => {
  let i = 0;
  return { state: 'ready', strong: true, slow: false, asked: 0, async ask() { this.asked++; return says[i++ % says.length]; }, async check() { return [{ token: 'yes', logprob: -0.1 }]; } };
};
const own = G.ownQuestion('What is in the box');

test('a live answer is used when the AI is awake', async () => {
  const brain = fakeBrain('"A tiny red spoon."', 'a singing hat', 'my box');
  const answer = await new BotHand(brain).answer(waiting(own, true));
  assert.equal(answer.from, 'live');
  assert.ok(['A tiny red spoon', 'A singing hat'].includes(answer.text));
  assert.ok(brain.asked <= 14, 'gives up looking for more after a while');
});

test('without the AI, or with it asleep, a ready-made answer is used', async () => {
  const q = QUESTIONS[0];
  const pool = READY[q.id].map(tidy);
  for (const [brain, live] of [[fakeBrain('x'), false], [{ state: 'downloading' }, true], [{ state: 'failed' }, true]]) {
    const answer = await new BotHand(brain).answer(waiting(q, live));
    assert.equal(answer.from, 'ready');
    assert.ok(pool.includes(answer.text));
  }
});

test('an AI that breaks or talks nonsense falls back to a ready-made answer', async () => {
  const broken = { state: 'ready', strong: true, async ask() { throw new Error('out of memory'); }, async check() { return []; } };
  for (const brain of [broken, fakeBrain('', 'As an AI, no')]) {
    assert.equal((await new BotHand(brain).answer(waiting(QUESTIONS[0], true))).from, 'ready');
    assert.equal(await new BotHand(brain).answer(waiting(own, true)), null);
  }
});

test('thinking starts early and only once for a question', async () => {
  const brain = fakeBrain('a spoon', 'a hat', 'a bell', 'a frog', 'a stamp', 'a pie');
  const hand = new BotHand(brain);
  const table = waiting(own, true);
  hand.prepare(table);
  hand.prepare(table);
  await hand.answer(table);
  assert.equal(brain.asked, 6);
});

test('an own question waits for an AI that is still waking up', async () => {
  const brain = fakeBrain('a spoon', 'a hat', 'a bell', 'a frog', 'a stamp', 'a pie');
  brain.state = 'saved';
  brain.wake = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    brain.state = 'ready';
  };
  assert.equal((await new BotHand(brain).answer(waiting(own, true))).from, 'live');
});

test('the bot holds off while it is told to', async () => {
  const brain = fakeBrain('a spoon', 'a hat', 'a bell', 'a frog', 'a stamp', 'a pie');
  const hand = new BotHand(brain);
  const table = waiting(own, true);
  hand.hold = true;
  hand.prepare(table);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(brain.asked, 0);
  hand.hold = false;
  assert.equal((await hand.answer(table)).from, 'live');
});

test('the small model only answers questions without a ready-made answer', async () => {
  const brain = { ...fakeBrain('a spoon', 'a hat', 'a bell', 'a frog', 'a stamp', 'a pie'), strong: false };
  assert.equal((await new BotHand(brain).answer(waiting(QUESTIONS[0], true))).from, 'ready');
  assert.equal(brain.asked, 0);
  assert.equal((await new BotHand(brain).answer(waiting(own, true))).from, 'live');
});

test('an AI that stops halfway is woken up and finishes the question', async () => {
  const brain = fakeBrain('a spoon', 'a hat', 'a bell', 'a frog', 'a stamp', 'a pie');
  const { ask } = brain;
  let stops = 1;
  brain.ask = async function (...args) {
    if (this.asked === 2 && stops--) {
      this.state = 'saved';
      throw new Error('The graphics chip is gone');
    }
    return ask.apply(this, args);
  };
  brain.wake = async () => {
    brain.state = 'ready';
  };
  assert.equal((await new BotHand(brain).answer(waiting(own, true))).from, 'live');
  assert.equal(brain.asked, 6, 'the tries from before it stopped still count');
});
