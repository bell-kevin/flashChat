import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanTry } from '../site/src/bot.js';

// Just enough of a browser for the module to load. It has no graphics chip and
// no model runners, so every start fails, which is what these tests look at.
globalThis.location = { search: '' };
globalThis.document = { addEventListener() {} };
globalThis.window = { addEventListener() {} };
const { Brain, forWebLLM } = await import('../site/src/brain.js');
console.warn = () => {};

test('a browser without a graphics chip gets the processor model, and nothing is downloaded unasked', async () => {
  const brain = new Brain();
  await brain.wake();
  assert.equal(brain.state, 'missing');
  assert.equal(brain.slow, true);
  assert.equal(brain.strong, false);
});

test('a listener that asks for a start on every change does not set off another', async () => {
  const brain = new Brain();
  await brain.look();
  brain.state = 'saved';
  const seen = [];
  brain.onChange(() => {
    seen.push(brain.state);
    if (brain.state === 'saved' || brain.state === 'loading') brain.wake();
  });
  await brain.start();
  assert.deepEqual(seen, ['loading', 'failed']);
  assert.ok(brain.problem);
});

test('a reply from WebLLM is not cut off by the empty thought in front of it', () => {
  const request = forWebLLM({ messages: [], max_tokens: 32, stop: ['\n'] });
  assert.ok(!('stop' in request));
  assert.equal(request.max_tokens, 32);
  assert.equal(request.extra_body.enable_thinking, false);
  assert.equal(cleanTry('<think>\n\n</think>\n\nThe leaky lady\nIt leaks.'), 'The leaky lady');
});
