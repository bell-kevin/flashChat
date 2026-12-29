import assert from 'node:assert/strict';
import { test } from 'node:test';
import { likeness, sameAnswer, tidy } from '../site/src/tidy.js';

test('typing style is evened out', () => {
  for (const typed of ['a wet sock', 'A wet sock.', ' "a wet  sock" ', 'a wet sock 🧦', 'A wet sock!!', 'a wet sock...', 'a wet sock…']) {
    assert.equal(tidy(typed), 'A wet sock', typed);
  }
});

test('missing apostrophes are put back, and other words are left alone', () => {
  assert.equal(tidy('i dont know, thats bobs'), "I don't know, that's bobs");
  assert.equal(tidy('Cant stop'), "Can't stop");
  assert.equal(tidy('the well is ill'), 'The well is ill');
  assert.equal(tidy('it’s mine'), "It's mine");
});

test('dashes, which give a bot away, become commas', () => {
  assert.equal(tidy('my hat — again'), 'My hat, again');
  assert.equal(tidy('a half-eaten pie'), 'A half-eaten pie');
});

test('a question stays a question, and quotes inside stay', () => {
  assert.equal(tidy('did I leave the oven on?'), 'Did I leave the oven on?');
  assert.equal(tidy('he said "oops"'), 'He said "oops"');
});

test('other alphabets survive', () => {
  assert.equal(tidy('ñandú enojado'), 'Ñandú enojado');
  assert.equal(tidy('猫の靴下'), '猫の靴下');
});

test('nothing in, nothing out', () => {
  for (const nothing of ['', '  ', '🧦', '...', null, undefined]) assert.equal(tidy(nothing), '');
});

test('tidying twice changes nothing more', () => {
  for (const t of ["i'm - you know - late!", '"hey" he said', "dont. can't. wont", '. a . b .']) assert.equal(tidy(tidy(t)), tidy(t));
});

test('the same answer is recognised through small differences', () => {
  assert.ok(sameAnswer('A wet sock', 'the wet socks'));
  assert.ok(!sameAnswer('A wet sock', 'A dry sock'));
  assert.equal(likeness('pancakes', 'a pancake'), 1);
  assert.equal(likeness('a pancake hat', 'my left shoe'), 0);
});
