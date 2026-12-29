// Gets the bot's answer for a round: written now by the AI in this browser
// when it can, or taken from the ready-made ones.
import { SAMPLING, checkFor, cleanTry, pickAnswer, promptFor, sureness, usable } from './bot.js';
import { READY } from './ready.js';

/** How many usable tries are enough to choose from. */
const ENOUGH = 6;
const ENOUGH_SLOW = 3;
/** The most tries for one question, usable or not. */
const MOST = 14;
/** How long the group waits once everybody's answer is in. */
const PATIENCE_MS = 12000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class BotHand {
  /** While true, the bot waits before it starts another try. */
  hold = false;
  #brain;
  #thinking = null;

  constructor(brain) {
    this.#brain = brain;
  }

  /** Whether the AI is awake. */
  get live() {
    return this.#brain.state === 'ready';
  }

  /** Whether the AI answers this question. The small model is only asked when there's no ready-made answer. */
  #answers(table) {
    return table.options.live && (this.#brain.strong || !READY[table.round.question.id]);
  }

  /** Starts thinking while the players are still typing, so nobody has to wait. */
  prepare(table) {
    if (!this.live || !this.#answers(table)) return;
    const question = table.round.question.text;
    if (this.#thinking?.question === question) return;
    const mine = { question, tries: [] };
    this.#thinking = mine;
    mine.finished = this.#think(mine, table).catch(async () => {
      // It stopped. Wake it up again and give this question one more go.
      await this.#brain.wake?.();
      if (this.live && this.#thinking === mine) await this.#think(mine, table);
    }).catch((e) => console.warn('No live answer', e));
  }

  async #think(mine, table) {
    const enough = this.#brain.slow ? ENOUGH_SLOW : ENOUGH;
    const first = Math.floor(Math.random() * 8);
    for (let i = 0; i < MOST && mine.tries.length < enough && this.#thinking === mine; i++) {
      while (this.hold) await sleep(200);
      const raw = await this.#brain.ask(promptFor(mine.question, { person: first + i, history: table.history }), SAMPLING);
      const text = cleanTry(raw, mine.question);
      if (!usable(text, mine.question) || mine.tries.some((t) => t.text === text)) continue;
      mine.tries.push({ text, sure: sureness(await this.#brain.check(checkFor(mine.question, text))) });
    }
  }

  /** The answer that goes on the table: { text, from }, or null when the bot has nothing. */
  async answer(table) {
    const { question, answers } = table.round;
    const people = answers.map((a) => a.text);
    const readyMade = READY[question.id];
    const choose = (tries) => pickAnswer(tries, { question: question.text, people, past: table.botPast });
    // An own question has no ready-made answer to fall back on, so it gets
    // longer, and an AI that's still waking up gets waited for.
    if (!readyMade && !this.live && this.#answers(table)) await atMost(PATIENCE_MS * 8, this.#brain.wake());
    this.prepare(table);
    const mine = this.#thinking?.question === question.text ? this.#thinking : null;
    if (mine) {
      await atMost(readyMade ? PATIENCE_MS : PATIENCE_MS * 8, mine.finished);
      const text = choose(mine.tries);
      if (text) return { text, from: 'live' };
    }
    const text = choose((readyMade ?? []).map((t) => ({ text: t })));
    return text ? { text, from: 'ready' } : null;
  }

  /** Forget the question, for example when the group swaps it. */
  drop() {
    this.#thinking = null;
  }
}

/** Waits for a promise, but not longer than this. */
async function atMost(ms, promise) {
  let timer;
  await Promise.race([promise, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
  clearTimeout(timer);
}
