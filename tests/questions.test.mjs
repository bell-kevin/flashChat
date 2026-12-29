import assert from 'node:assert/strict';
import { test } from 'node:test';
import { usable } from '../site/src/bot.js';
import { MAX_QUESTION } from '../site/src/game.js';
import { PACKS, QUESTIONS, questionsFrom } from '../site/src/questions.js';
import { READY } from '../site/src/ready.js';
import { sameAnswer, tidy } from '../site/src/tidy.js';

test('every question has its own id and wording', () => {
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  assert.equal(new Set(QUESTIONS.map((q) => q.text.toLowerCase())).size, QUESTIONS.length);
  for (const q of QUESTIONS) {
    assert.ok(q.text.length <= MAX_QUESTION && /\?$|___/.test(q.text), q.id);
    assert.ok(!/[\u2013\u2014]/.test(q.text), q.id);
  }
});

test('every question has at least four ready-made answers, all fit for the table', () => {
  assert.deepEqual(Object.keys(READY).sort(), QUESTIONS.map((q) => q.id).sort());
  for (const q of QUESTIONS) {
    const answers = READY[q.id];
    assert.ok(answers.length >= 4, `${q.id} has ${answers.length}`);
    answers.forEach((a, i) => {
      assert.ok(usable(tidy(a), q.text), `${q.id}: ${a}`);
      assert.ok(!answers.slice(0, i).some((b) => sameAnswer(a, b)), `${q.id} twice: ${a}`);
    });
  }
});

test('chosen packs give their own questions, and nothing chosen means all', () => {
  assert.ok(questionsFrom(['food']).every((q) => q.pack === 'food'));
  assert.equal(questionsFrom(null).length, QUESTIONS.length);
  assert.equal(questionsFrom(['gone']).length, QUESTIONS.length);
  for (const p of PACKS) assert.ok(p.questions.length >= 20, p.id);
});
