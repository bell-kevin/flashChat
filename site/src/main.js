// Puts the pieces together: draws the screen for where the game is, saves
// after every step, and handles the dialogs.
import { Brain } from './brain.js';
import { h, icon } from './dom.js';
import * as G from './game.js';
import { BotHand } from './hand.js';
import { guardBack, keepScreenOn, load, save } from './phone.js';
import { questionsFrom } from './questions.js';
import { restoreTable } from './restore.js';
import * as screens from './screens.js';

const KEY = 'spot-the-bot';
const root = document.getElementById('app');

const brain = new Brain();
const game = {
  table: restoreTable(load(KEY)),
  brain,
  hand: new BotHand(brain),

  /** Moves to a new table and draws it. */
  go(table, { focus } = {}) {
    const moved = table.round?.phase !== game.table.round?.phase || table.round?.turn !== game.table.round?.turn;
    game.keep(table);
    draw({ focus: focus ?? (moved ? 'h1' : null), top: moved });
  },
  /** Saves a new table without drawing. */
  keep(table) {
    game.table = table;
    save(KEY, table);
  },
  nextQuestion(table) {
    const questions = questionsFrom(table.options.packs);
    const ready = G.freshenUsed(table, questions);
    game.hand.drop();
    game.go(G.startRound(ready, G.pickQuestion(ready, questions)), { focus: 'h1' });
  },
  watchBrain(listener) {
    watcher = listener;
  },
  showRules,
  askOwn,
  confirm,
};

let watcher = null;
brain.onChange(() => {
  watcher?.();
  keepScreenOn(Boolean(game.table.round) || brain.state === 'downloading');
  wake();
});

/** Gets a saved AI running once a game needs it, and has it think ahead. */
function wake() {
  const { round, options } = game.table;
  game.hand.hold = brain.inApp && round?.phase === 'write';
  if (!round || !options.live) return;
  if (brain.state === 'saved') brain.wake();
  if (['question', 'pass', 'write'].includes(round.phase)) game.hand.prepare(game.table);
}

function draw({ focus, top } = {}) {
  const { round } = game.table;
  const phase = round?.phase ?? 'setup';
  watcher = null;
  root.replaceChildren(...(round ? [topbar(phase)] : []), screens[phase](game));
  root.dataset.phase = phase;
  if (top) scrollTo(0, 0);
  if (focus) root.querySelector(focus)?.focus({ preventScroll: top });
  keepScreenOn(Boolean(round) || brain.state === 'downloading');
  guardBack(round ? leave : null);
  wake();
}

function topbar(phase) {
  const { played, options } = game.table;
  const number = Math.min(options.rounds, phase === 'reveal' || phase === 'final' ? played : played + 1);
  return h('header', { class: 'topbar' },
    h('span', {}, phase === 'final' ? 'Spot the Bot' : `Question ${number} of ${options.rounds}`),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Leave the game', onclick: leave }, icon('close')));
}

// ---------- Dialogs ----------

function openDialog(label, ...content) {
  document.querySelector('dialog')?.close();
  const dialog = h('dialog', { 'aria-label': label }, h('div', { class: 'stack' }, content));
  // A tap outside the box closes it.
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/** `stay` puts the weight on the button that changes nothing. */
function confirm({ title, text, yes, no = 'Cancel', stay = false, onYes }) {
  const dialog = openDialog(title,
    h('h2', {}, title),
    h('p', {}, text),
    [
      h('button', { type: 'button', class: stay ? 'btn' : 'btn btn-main', onclick: () => { dialog.close(); onYes(); } }, yes),
      h('button', { type: 'button', class: stay ? 'btn btn-main' : 'btn', onclick: () => dialog.close() }, no),
    ].sort((a, b) => b.classList.contains('btn-main') - a.classList.contains('btn-main')));
}

function leave() {
  if (game.table.round?.phase === 'final') return game.go(G.leaveRound(G.newGame(game.table)));
  confirm({
    title: 'Leave this game?',
    text: 'The scores start over. The players and questions stay as you set them.',
    yes: 'Leave the game',
    no: 'Keep playing',
    stay: true,
    onYes: () => {
      game.hand.drop();
      game.go(G.leaveRound(G.newGame(game.table)));
    },
  });
}

function showRules() {
  const dialog = openDialog('How to play',
    h('h2', {}, 'How to play'),
    h('ol', { class: 'steps' }, [
      'Read the silly question out loud.',
      'Pass the phone around. Everybody types a short answer in secret. The bot writes one too.',
      'All the answers show together, mixed up, with no names.',
      'On the count of three, everybody holds up fingers for the number they think is the bot’s.',
      'Tap in the votes and see who wrote what.',
    ].map((step) => h('li', {}, h('span', {}, step)))),
    h('h2', {}, 'Points'),
    h('dl', { class: 'points' },
      h('dt', {}, 'You spotted the bot'), h('dd', {}, '1'),
      h('dt', {}, 'Somebody took your answer for the bot’s'), h('dd', {}, '1 each'),
      h('dt', {}, 'Nobody spotted the bot'), h('dd', {}, `Bot ${G.BOT_POINTS}`)),
    h('p', {}, 'So you can play it straight, or write like a robot and fool your friends.'),
    h('p', { class: 'muted small' }, 'The game tidies everybody’s capitals, periods and emoji, so typing style gives nothing away.'),
    h('button', { type: 'button', class: 'btn btn-main', onclick: () => dialog.close() }, 'Got it'));
}

function askOwn() {
  const problem = h('p', { class: 'problem', role: 'alert' });
  const field = h('textarea', {
    class: 'field', rows: '3', maxlength: String(G.MAX_QUESTION), 'aria-labelledby': 'own-title', placeholder: 'What would Grandpa do on the moon?', enterkeyhint: 'done',
  });
  const use = (event) => {
    event.preventDefault();
    const question = G.ownQuestion(field.value);
    if (!question) {
      problem.textContent = 'Type a question first.';
      return field.focus();
    }
    dialog.close();
    game.hand.drop();
    game.go(G.swapQuestion(game.table, question), { focus: 'h1' });
  };
  const dialog = openDialog('Ask your own question',
    h('h2', { id: 'own-title' }, 'Ask your own question'),
    h('p', { class: 'muted small' }, 'Pick one that anybody could answer in a few words. The bot doesn’t know your family.'),
    h('form', { class: 'stack', onsubmit: use }, field, problem,
      h('button', { type: 'submit', class: 'btn btn-main' }, 'Use this question')),
    h('button', { type: 'button', class: 'btn', onclick: () => dialog.close() }, 'Cancel'));
  field.focus();
}

// ---------- Start ----------

draw();
const looked = brain.look();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('sw.js')
    .then(() => Promise.all([navigator.serviceWorker.ready, looked]))
    .then(useEveryCore)
    .catch((e) => console.warn('No offline copy', e));
}

/**
 * Where the AI has to run on the processor, it's several times faster with
 * all its cores. The browser allows that once sw.js serves the page, so on a
 * first visit the page opens itself a second time, before anybody has typed.
 */
function useEveryCore() {
  if (!brain.slow || window.crossOriginIsolated || !isSecureContext) return;
  const busy = game.table.round || game.table.players.length || game.typedName || document.activeElement?.id === 'name' || document.querySelector('dialog');
  if (busy || sessionStorage.getItem(KEY)) return;
  sessionStorage.setItem(KEY, 'opened twice');
  location.reload();
}
