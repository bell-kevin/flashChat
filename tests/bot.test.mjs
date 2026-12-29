import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFor, cleanTry, familyFriendly, pickAnswer, promptFor, sureness, usable } from '../site/src/bot.js';

const Q = "What's a strange thing to find in your sock?";

test('a raw try is cut down to the bare answer', () => {
  for (const raw of [
    'a tiny red spoon', '"A tiny red spoon."', '- a tiny red spoon', '1. A tiny red spoon!', 'Answer: a tiny red spoon',
    '**A tiny red spoon**', 'A tiny red spoon (because it is so small)', '<think>\n\n</think>\n\na tiny red spoon',
    'A tiny red spoon. It would be funny to find one.', '\n\na tiny red spoon\nor a fork',
  ]) assert.equal(cleanTry(raw), 'A tiny red spoon', raw);
});

test('a sentence to finish gets only its ending', () => {
  assert.equal(cleanTry('Never trust a person who talks to clouds.', 'Never trust a person who ___.'), 'Talks to clouds');
  assert.equal(cleanTry('talks to clouds', 'Never trust a person who ___.'), 'Talks to clouds');
  assert.equal(cleanTry('Never trust a person who', 'Never trust a person who ___.'), 'Never trust a person who');
});

test('tries with nothing usable in them come out empty', () => {
  for (const raw of ['', null, '<think>still going', '...', 'x'.repeat(80), '{"answer": "spoon"}', '<|im_end|>']) assert.equal(cleanTry(raw), '', String(raw));
});

test('answers that give the bot away are thrown out', () => {
  for (const bad of ['As an AI I have no socks', "I'm sorry, I can't answer that", 'Sure, a spoon', 'potato potato potato', 'a strange sock', 'your sock']) {
    assert.equal(usable(bad, Q), false, bad);
  }
  assert.equal(usable("Other people's grocery lists", Q), false, 'an example it was shown');
  assert.equal(usable('A tiny red spoon', Q), true);
});

test('answers stay fit for a family', () => {
  for (const bad of ['a dead body', 'my drunk uncle', 'sexy socks', 'SHIT', 'a loaded gun', 'the porn machine', 'oh my god', 'acting all white', 'the black guy']) assert.equal(familyFriendly(bad), false, bad);
  // Ordinary words that hold a rude one inside them are fine.
  for (const good of ['hello there', 'a glass of grass', 'classic cocktail sauce', 'the assistant', 'Scunthorpe', 'a skilled plumber', 'begun', 'a methodical snail', 'a black cat', 'white bread']) {
    assert.equal(familyFriendly(good), true, good);
  }
});

test('the surest try wins, among tries as long as the group writes', () => {
  const tries = [
    { text: 'the sock of a door that sings', sure: 0.1 },
    { text: 'a tiny red spoon', sure: 0.8 },
    { text: 'precipice', sure: 0.2 },
  ];
  for (let i = 0; i < 50; i++) assert.equal(pickAnswer(tries, { question: Q, people: ['a wet leaf', 'my lost keys'] }), 'A tiny red spoon');
});

test('a long try loses to a short one when everybody writes short', () => {
  const tries = [{ text: 'a small spoon that my grandma lost in the garden', sure: 0.6 }, { text: 'a button', sure: 0.6 }];
  for (let i = 0; i < 50; i++) assert.equal(pickAnswer(tries, { question: Q, people: ['keys', 'cheese', 'a leaf'] }), 'A button');
});

test('an answer that starts over from the question loses to one that does not', () => {
  const tries = [{ text: 'socks hold a strange spoon', sure: 0.6 }, { text: 'a brass spoon from grandpa', sure: 0.6 }];
  for (let i = 0; i < 50; i++) assert.equal(pickAnswer(tries, { question: Q, people: ['a leaf from the yard'] }), 'A brass spoon from grandpa');
});

test('the bot never copies a player, or itself', () => {
  const tries = [{ text: 'Spoons', sure: 0.9 }, { text: 'a fork', sure: 0.9 }, { text: 'a stamp', sure: 0.3 }];
  for (let i = 0; i < 50; i++) assert.equal(pickAnswer(tries, { question: Q, people: ['a spoon.', 'my keys'], past: ['A fork'] }), 'A stamp');
  assert.equal(pickAnswer(tries.slice(0, 1), { question: Q, people: ['spoon'] }), null);
  assert.equal(pickAnswer([], { question: Q }), null);
});

test('the prompt ends with the question and picks up how the group writes', () => {
  const history = [{ question: 'What do cows want?', answers: ['more grass plz'] }];
  const prompt = promptFor(Q, { person: 1, history });
  assert.equal(prompt[0].role, 'system');
  assert.equal(prompt.at(-1).content, Q);
  assert.equal(prompt.at(-2).content, 'more grass plz');
  assert.equal(prompt.length, promptFor(Q).length, 'the prompt never grows');
  for (let i = 1; i < prompt.length; i++) assert.equal(prompt[i].role, i % 2 ? 'user' : 'assistant');
});

test('the second look is read as a share of yes', () => {
  const top = [{ token: 'yes', logprob: Math.log(0.6) }, { token: 'No', logprob: Math.log(0.2) }, { token: ' maybe', logprob: -3 }];
  assert.ok(Math.abs(sureness(top) - 0.75) < 1e-9);
  assert.equal(sureness([]), 0);
  assert.equal(sureness(undefined), 0);
  assert.match(checkFor(Q, 'a spoon').at(-1).content, /Answer: a spoon$/);
});
