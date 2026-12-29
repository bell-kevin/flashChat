// One function per screen. Each gets the game (see main.js) and returns an element.
import * as G from './game.js';
import { botFace, h, icon, joinNames, plural } from './dom.js';
import { PACKS } from './questions.js';
import { MAX_ANSWER } from './tidy.js';

const title = (props, ...text) => h('h1', { tabindex: '-1', ...props }, ...text);
const main = (label, onclick, props) => h('button', { type: 'button', class: 'btn btn-main', onclick, ...props }, label);
const quiet = (label, onclick, props) => h('button', { type: 'button', class: 'btn btn-quiet', onclick, ...props }, label);
const megabytes = (n) => Math.round(n / 1048576).toLocaleString('en-US');

// ---------- Setup ----------

export function setup(game) {
  const { table } = game;
  const problem = h('p', { class: 'problem', id: 'name-problem', role: 'alert', hidden: true });
  const field = h('input', {
    class: 'field', id: 'name', type: 'text', maxlength: String(G.MAX_NAME), placeholder: 'Name', 'aria-label': "Player's name",
    'aria-describedby': 'name-problem', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done',
    value: game.typedName ?? '',
    oninput: () => {
      game.typedName = field.value;
      problem.hidden = true;
    },
  });
  const add = (event) => {
    event.preventDefault();
    const why = G.nameProblem(game.table, field.value);
    if (why) {
      problem.textContent = why;
      problem.hidden = false;
      field.focus();
      return;
    }
    const name = field.value;
    game.typedName = '';
    game.go(G.addPlayer(game.table, name), { focus: '#name' });
  };
  const start = () => {
    // A name typed but not added yet still counts.
    let ready = game.table;
    if (field.value.trim()) {
      const why = G.nameProblem(ready, field.value);
      if (why) return add(new Event('submit'));
      ready = G.addPlayer(ready, field.value);
    }
    if (!G.canStart(ready)) {
      problem.textContent = `Add ${plural(G.MIN_PLAYERS - ready.players.length, 'more player')} to start.`;
      problem.hidden = false;
      field.focus();
      return;
    }
    game.typedName = '';
    game.nextQuestion(G.newGame(ready));
  };

  const packs = table.options.packs ?? PACKS.map((p) => p.id);
  const togglePack = (id) => {
    const next = packs.includes(id) ? packs.filter((p) => p !== id) : [...packs, id];
    // The last one stays on, because a game needs questions.
    if (next.length) game.go(G.setOptions(table, { packs: next }), { focus: `#pack-${id}` });
  };

  return h('main', { class: 'screen' },
    h('header', { class: 'hero' },
      botFace('sly'),
      title({}, 'Spot the Bot'),
      h('p', { class: 'page-muted' }, 'Everybody answers a silly question. So does an AI. Can you tell which answer is the bot’s?'),
      quiet([icon('help'), 'How to play'], game.showRules)),
    h('section', { class: 'panel', 'aria-labelledby': 'who' },
      h('h2', { id: 'who' }, 'Who’s playing?'),
      table.players.length > 0 && h('ul', { class: 'players' }, table.players.map((p) =>
        h('li', {}, p.name,
          h('button', {
            type: 'button', class: 'icon-btn', 'aria-label': `Remove ${p.name}`,
            onclick: () => game.go(G.removePlayer(game.table, p.id), { focus: '#name' }),
          }, icon('close'))))),
      table.players.length < G.MAX_PLAYERS
        ? h('form', { class: 'add', onsubmit: add }, field, h('button', { type: 'submit', class: 'btn' }, 'Add'))
        : h('p', { class: 'muted' }, `That’s a full table of ${G.MAX_PLAYERS}.`),
      problem,
      table.players.length < 3 && h('p', { class: 'muted small' }, `${G.MIN_PLAYERS} to ${G.MAX_PLAYERS} people and one phone. Best with 3 or more.`)),
    botPanel(game),
    h('section', { class: 'panel', 'aria-labelledby': 'packs' },
      h('h2', { id: 'packs' }, 'Questions about'),
      h('div', { class: 'choices' }, PACKS.map((p) =>
        h('button', { type: 'button', class: 'chip', id: `pack-${p.id}`, 'aria-pressed': String(packs.includes(p.id)), onclick: () => togglePack(p.id) }, p.name)))),
    h('section', { class: 'panel', 'aria-labelledby': 'rounds' },
      h('h2', { id: 'rounds' }, 'How many questions?'),
      h('div', { class: 'choices' }, G.ROUND_CHOICES.map((n) =>
        h('button', {
          type: 'button', class: 'chip', id: `rounds-${n}`, 'aria-pressed': String(table.options.rounds === n),
          onclick: () => game.go(G.setOptions(game.table, { rounds: n }), { focus: `#rounds-${n}` }),
        }, String(n))))),
    h('div', { class: 'start' }, main('Start', start)),
    h('footer', { class: 'foot' },
      'Free and open source, under the AGPL. ',
      h('a', { href: 'https://github.com/bell-kevin/spot-the-bot' }, 'Get the source code'), '. ',
      h('a', { href: 'notices.txt' }, 'Licenses'), '.'));
}

/** Ready-made answers or the AI, and how its download is going. */
function botPanel(game) {
  const { table, brain } = game;
  const { live } = table.options;
  const choose = (value) => game.go(G.setOptions(game.table, { live: value }), { focus: value ? '#live' : '#ready' });
  const status = h('div', { class: 'stack', role: 'status' });
  const panel = h('section', { class: 'panel', 'aria-labelledby': 'bot' },
    h('h2', { id: 'bot' }, 'The bot'),
    h('button', { type: 'button', class: 'pick', id: 'ready', 'aria-pressed': String(!live), onclick: () => choose(false) },
      h('b', {}, 'Ready-made answers'),
      h('span', { class: 'muted small' }, 'An AI wrote them ahead of time. Nothing to download.')),
    h('button', { type: 'button', class: 'pick', id: 'live', 'aria-pressed': String(live), onclick: () => choose(true) },
      h('b', {}, 'Live AI'),
      h('span', { class: 'muted small' }, 'Makes up new answers on this phone, copies how your group writes, and answers your own questions too.')),
    live && status);

  const fill = () => {
    const { state, done, total, model, problem } = brain;
    const small = !brain.strong && 'This browser gets the smaller AI. It answers questions you make up yourselves. The built-in ones keep their ready-made answers, which are harder to spot.';
    const note = (...text) => h('p', { class: 'muted small' }, ...text);
    const bar = (part) => h('div', { class: 'bar', style: { '--done': String(part) } }, h('i'));
    const play = 'You can start playing now. The bot uses ready-made answers until the AI is awake.';
    // A tap on Remove or Download shouldn't lose its place when the text changes.
    status.replaceChildren(...{
      checking: () => [note('Looking for the AI on this phone...')],
      missing: () => [
        problem && h('p', { class: 'problem small' }, problem),
        small && note(small),
        note(`It downloads once, ${model.size}, so use Wi-Fi. After that it works offline, and nothing you type leaves this phone.`),
        h('button', { type: 'button', class: 'btn', onclick: () => brain.start() }, `Download the AI (${model.size})`),
      ],
      saved: () => [note('The AI is on this phone. It wakes up when you start.'), small && note(small)],
      downloading: () => [
        bar(total ? done / total : 0),
        h('p', { class: 'small' }, total ? `${megabytes(done)} of ${megabytes(total)} MB. ` : 'Starting the download. ', play),
      ],
      loading: () => [h('p', { class: 'small' }, 'The AI is waking up. ', play)],
      ready: () => [
        h('p', { class: 'small' }, `The AI is awake (${model.name}).`),
        small && note(small),
        quiet('Remove it from this phone', () => game.confirm({
          title: 'Remove the AI?', text: `It frees ${model.size}. You can download it again later.`, yes: 'Remove it',
          onYes: () => brain.remove(),
        })),
      ],
      failed: () => [
        h('p', { class: 'problem small' }, problem),
        h('p', { class: 'small' }, 'You can still play. The bot uses ready-made answers.'),
        h('button', { type: 'button', class: 'btn', onclick: () => brain.start() }, 'Try again'),
      ],
    }[state]().filter(Boolean));
  };
  fill();
  game.watchBrain(fill);
  return panel;
}

// ---------- A round ----------

export function question(game) {
  const { table } = game;
  const { round } = table;
  // The AI may wake up while this screen is showing.
  const askOwn = quiet('Ask our own', game.askOwn);
  const offer = () => {
    askOwn.hidden = !(table.options.live && game.hand.live);
  };
  offer();
  game.watchBrain(offer);
  const first = G.writer(table).name;
  return h('main', { class: 'screen' },
    h('div', { class: 'middle' },
      h('p', { class: 'page-muted' }, 'Read it out loud'),
      title({ class: 'question' }, blanks(round.question.text)),
      h('p', { class: 'page-muted' }, 'Everybody types a short answer in secret. The bot is writing one too.'),
      h('p', { class: 'page-muted' }, h('b', {}, `${first} goes first.`))),
    h('div', { class: 'stack' },
      main(`I’m ${first}`, () => game.go(G.openTurn(G.startAnswers(game.table)), { focus: '#answer' })),
      h('div', { class: 'row' },
        quiet('Different question', () => game.nextQuestion(game.table)),
        askOwn)));
}

export function pass(game) {
  const name = G.writer(game.table).name;
  const left = game.table.players.length - game.table.round.turn;
  return h('main', { class: 'screen' },
    h('div', { class: 'middle' },
      h('p', { class: 'page-muted' }, 'Pass the phone to'),
      title({ class: 'who' }, name),
      h('p', { class: 'page-muted' }, left === 1 ? 'Last one!' : 'No peeking, everybody else.')),
    main(`I’m ${name}`, () => game.go(G.openTurn(game.table), { focus: '#answer' })));
}

export function write(game) {
  const { table } = game;
  const problem = h('p', { class: 'problem', id: 'answer-problem', role: 'alert' });
  const left = h('span', { class: 'left', 'aria-hidden': 'true' }, String(MAX_ANSWER));
  const field = h('textarea', {
    class: 'field write', id: 'answer', rows: '2', maxlength: String(MAX_ANSWER), 'aria-label': 'Your answer', 'aria-describedby': 'answer-problem',
    autocomplete: 'off', enterkeyhint: 'done',
    oninput: () => {
      left.textContent = String(MAX_ANSWER - field.value.length);
      problem.textContent = '';
    },
    onkeydown: (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      done(event);
    },
  });
  const done = (event) => {
    event.preventDefault();
    const why = G.answerProblem(game.table, field.value);
    if (why) {
      problem.textContent = why;
      field.focus();
      return;
    }
    const text = field.value;
    field.value = '';
    game.go(G.giveAnswer(game.table, text));
  };
  return h('main', { class: 'screen' },
    h('form', { class: 'stack', onsubmit: done },
      title({ class: 'question-small' }, blanks(table.round.question.text)),
      field,
      h('div', { class: 'under' }, problem, left),
      main('Done', done, { type: 'submit' }),
      h('p', { class: 'page-muted small' }, `${G.writer(table).name}, a point if you spot the bot later, and one for everybody who thinks this answer is the bot’s.`)));
}

export function wait(game) {
  const { table } = game;
  const button = main('Show the answers', null, { disabled: true });
  const note = h('p', { class: 'page-muted', role: 'status' }, 'The bot is still choosing its words', h('span', { class: 'dots', 'aria-hidden': 'true' }));
  const face = botFace('calm');
  face.classList.add('bob');
  game.hand.answer(table).then((answer) => {
    // The group may have left the round while the bot was thinking.
    if (game.table.round !== table.round) return;
    face.classList.remove('bob');
    if (!answer) {
      note.replaceChildren('The bot has no idea. Let’s try another question.');
      button.textContent = 'Another question';
      button.addEventListener('click', () => game.nextQuestion(game.table));
    } else {
      note.replaceChildren('The bot has answered too.');
      button.addEventListener('click', () => game.go(G.addBotAnswer(game.table, answer.text, answer.from)));
    }
    button.disabled = false;
  });
  return h('main', { class: 'screen' },
    h('div', { class: 'middle' },
      face,
      title({}, 'All the answers are in'),
      h('p', {}, 'Put the phone where everybody can see it.'),
      note),
    button);
}

export function answers(game) {
  const { round } = game.table;
  return h('main', { class: 'screen' },
    title({ class: 'question-small' }, blanks(round.question.text)),
    h('ol', { class: 'cards' }, round.answers.map((a, i) => card(a.text, i))),
    h('p', {}, h('b', {}, 'Which one is the bot’s? '), 'Read them out loud and talk it over. Then on the count of three, everybody holds up fingers for a number.'),
    main('We all picked', () => game.go(G.startVotes(game.table))));
}

export function votes(game) {
  const { table } = game;
  const { round } = table;
  const show = main('Show the bot', () => game.go(G.reveal(game.table)), { disabled: !G.allVoted(table) });
  const ballot = (p) => {
    const buttons = [];
    const option = (label, value, name) => {
      const button = h('button', {
        type: 'button', 'aria-label': name, 'aria-pressed': String(p.id in round.votes && round.votes[p.id] === value),
        onclick: () => {
          // The screen stays put while votes go in, so nobody loses their place.
          game.keep(G.vote(game.table, p.id, value));
          for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
          show.disabled = !G.allVoted(game.table);
        },
      }, label);
      buttons.push(button);
      return button;
    };
    return h('li', {}, h('div', { class: 'ballot', role: 'group', 'aria-label': `${p.name}’s pick` },
      h('b', {}, p.name),
      h('div', { class: 'numbers' }, round.answers.map((a, i) => option(String(i + 1), i, `${i + 1}, ${a.text}`))),
      option('Pass', null)));
  };
  return h('main', { class: 'screen' },
    title({ class: 'question-small' }, 'Who picked which number?'),
    h('ul', { class: 'cards' }, table.players.map(ballot)),
    h('p', { class: 'page-muted small' }, 'A vote for your own answer counts for nothing.'),
    h('div', { class: 'stack' }, show, quiet('See the answers again', () => game.go(G.backToAnswers(game.table)))));
}

export function reveal(game) {
  const { table } = game;
  const { round } = table;
  const nameOf = (id) => G.playerOf(table, id)?.name ?? 'Somebody';
  const botAt = round.answers.findIndex((a) => a.by === G.BOT);
  const spotters = G.votersFor(table, botAt).map((p) => p.name);
  const fooled = round.botGained > 0;
  // The people turn over first and the bot last.
  const order = [...round.answers.keys()].filter((i) => i !== botAt).concat(botAt);
  const last = order.length;
  const cards = round.answers.map((a, i) => {
    const names = G.votersFor(table, i).map((p) => p.name);
    const isBot = i === botAt;
    const who = h('p', { class: 'author turn', style: { '--at': String(order.indexOf(i) + 1) } },
      h('b', {}, isBot ? 'The bot' : nameOf(a.by)),
      isBot ? (names.length ? `, spotted by ${joinNames(names)}` : ', and nobody noticed') : names.length ? `, and it fooled ${joinNames(names)}` : '');
    return card(a.text, i, who, isBot && 'card-bot');
  });
  const lastRound = G.isLastRound(table);
  return h('main', { class: 'screen' },
    h('div', { class: 'verdict turn', style: { '--at': String(last + 1) } },
      botFace(fooled ? 'sly' : 'caught'),
      title({}, fooled ? 'The bot fooled everybody!' : spotters.length === table.players.length ? 'Everybody spotted the bot!' : spotters.length ? `${joinNames(spotters)} spotted the bot!` : 'Nobody voted')),
    h('p', { class: 'page-muted' }, blanks(round.question.text)),
    h('ol', { class: 'cards' }, cards),
    h('section', { class: 'panel turn', style: { '--at': String(last + 1) }, 'aria-label': 'Scores' }, scores(table, round)),
    h('p', { class: 'page-muted small' }, round.from === 'live' ? 'The bot made its answer up just now, on this phone.' : 'The bot’s answer was written by an AI ahead of time.'),
    h('div', { class: 'stack' },
      lastRound ? main('Final scores', () => game.go(G.showFinal(game.table))) : main('Next question', () => game.nextQuestion(game.table))));
}

export function final(game) {
  const { table } = game;
  const all = G.standings(table);
  const winners = all.filter((s) => s.place === 1);
  const botWon = winners.some((w) => w.id === G.BOT);
  const names = winners.map((w) => w.name);
  const heading = !all[0].score ? 'Nobody scored!' : names.length === 1 ? `${names[0]} wins!` : `${joinNames(names)} tie!`;
  return h('main', { class: 'screen' },
    h('div', { class: 'middle' },
      botFace(botWon ? 'sly' : 'caught'),
      title({ class: 'who' }, heading),
      h('p', {}, botWon ? 'The machines are pleased with themselves.' : 'The bot will be practicing.')),
    h('section', { class: 'panel', 'aria-label': 'Final scores' }, scores(table)),
    h('div', { class: 'stack' },
      main('Play again', () => game.nextQuestion(G.newGame(game.table))),
      h('div', { class: 'row' }, quiet('Change players or questions', () => game.go(G.leaveRound(G.newGame(game.table)))))));
}

// ---------- Pieces ----------

function card(text, index, author, extra) {
  return h('li', { class: `card ${extra || ''}` },
    h('span', { class: 'number' }, String(index + 1)),
    h('span', { class: 'said' }, curly(text)),
    author);
}

function scores(table, round) {
  return h('ul', { class: 'scores' }, G.standings(table).map((s) => {
    const plus = round ? (s.id === G.BOT ? round.botGained : round.gained[s.id]) : 0;
    return h('li', {},
      h('span', {}, s.name),
      plus > 0 && h('span', { class: 'plus' }, `+${plus}`),
      h('span', { class: 'total' }, String(s.score), h('span', { class: 'sr-only' }, s.score === 1 ? ' point' : ' points')));
  }));
}

const curly = (text) => text.replace(/'/g, '’');

/** "___" as a line to fill in, read aloud as "blank". */
function blanks(text) {
  return curly(text).split(/_{2,}/).flatMap((part, i) => (i ? [h('span', { class: 'sr-only' }, 'blank'), h('span', { 'aria-hidden': 'true' }, '_____'), part] : [part]));
}
