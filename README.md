# Spot the Bot

A party game for 2 to 8 people and one phone. Everybody types an answer to the same silly question. So does an AI. All the answers show together with no names on them, and you guess which one the bot wrote.

**[Play it](https://bell-kevin.github.io/spot-the-bot/)**

It runs in the browser on a phone, tablet or computer. There's no account, no ads, no tracking, no server and nothing to pay for.

![Three phone screens. First a question, What's a terrible name for a boat? Then the four answers, numbered, with no names on them. Then who wrote each one.](docs/round.png)

## How to play

1. **Read the question out loud.** "What's a terrible name for a boat?"
2. **Pass the phone around.** Everybody types a short answer in secret. The bot writes one too.
3. **Look at the answers.** They come up mixed together. Read them out and argue about them.
4. **Vote.** On the count of three, everybody holds up fingers for the number they think is the bot's. Type the votes in.
5. **See who wrote what.**

### Points

| What happened | Who scores | Points |
| --- | --- | --- |
| You spotted the bot | You | 1 |
| Somebody took your answer for the bot's | You | 1 for each person |
| Nobody spotted the bot | The bot | 3 |

So you can play it straight, or write like a robot and fool your friends. If everybody only guessed, the players and the bot would come out about even, however many are playing.

There are 120 family-friendly questions in five packs. One doesn't come back until the packs you picked run out.

## Two kinds of bot

- **Ready-made answers** need no download, so you can start right away. An AI ([Qwen3.5 4B](https://huggingface.co/Qwen/Qwen3.5-4B)) wrote them ahead of time, and the best of them were picked out. They're in [`site/src/ready.js`](site/src/ready.js).
- **Live AI** makes up a new answer every round, right on your device. It picks up how your group writes as you play, and it answers questions you make up yourselves. It downloads once and then works offline.

| Your browser | Model | Download |
| --- | --- | --- |
| Recent Chrome, Edge or Safari | Qwen3.5 2B on the graphics chip | about 1 GB |
| DuckDuckGo and other in-app browsers on Android | Qwen3.5 0.8B on the graphics chip | about 450 MB |
| Browsers that can't use the graphics chip | Qwen3.5 0.8B on the processor | about 530 MB |

The 0.8B model is too easy to spot, so it only answers questions you make up yourselves, and the built-in ones keep their ready-made answers. It does better, but some of its answers still give it away. If it isn't ready in time, the bot uses a ready-made answer for that round too. A phone that takes the graphics chip away in the middle of a game gets the AI woken up again. The reveal always says which kind it was.

The models come from [Hugging Face](https://huggingface.co/). They're the same files that [AI Assistant](https://bell-kevin.github.io/ai/) uses, and pages on the same site share their storage, so a browser that has a model for one already has it for the other. Removing it in one removes it from both.

## How the bot hides

- **It thinks while you type**, so nobody can tell it from the clock.
- **It checks itself.** A small model writes some nonsense, but it's better at noticing nonsense than at avoiding it. So it writes several answers, asks itself whether each one makes sense, and keeps the ones it's surest about.
- **It blends in.** Among those, it picks one about as long as yours that isn't the same joke as anybody else's.
- **Everybody's typing looks alike.** Capitals, periods, emoji and missing apostrophes are evened out on every answer.
- **It keeps it clean.** Answers with words that don't suit a family game are thrown away. What the players type is up to them.

## Keeping secrets

- Your answer leaves the screen as soon as you tap Done, and the phone's Back button asks before leaving a game.
- If the page closes in the middle of a round, it comes back at the pass screen, with the box empty.
- Players, scores and answers are saved in that browser only. Nothing you type is sent anywhere, the live AI included.

## Running it yourself

You need Node.js 22 or newer.

```bash
npm ci          # install exactly what package-lock.json lists
npm test        # run the tests
npm run build   # put the site together in dist/
npm run dev     # build, then serve it at http://localhost:5173
```

Every push to `main` runs the tests and publishes `dist/` to GitHub Pages. To publish your own copy, open **Settings > Pages** and set **Source** to **GitHub Actions**.

### How the code is laid out

The game is plain JavaScript with no framework. The two packages it uses run the AI.

- `site/src/game.js`: the rules, with no browser code
- `site/src/questions.js` and `site/src/ready.js`: the questions and the ready-made answers
- `site/src/tidy.js`: evens out how answers look, and tells when two are the same
- `site/src/bot.js`: what the AI is asked, and which of its tries is used
- `site/src/brain.js`: finds, downloads and runs the AI
- `site/src/hand.js`: gets the bot's answer for a round, live or ready-made
- `site/src/screens.js` and `site/src/main.js`: the screens and what joins them up
- `site/sw.js`: the offline copy
- `tests/`: tests for the rules, the bot, the questions and saved games

## Contributing

Bug reports, questions and pull requests are welcome. A good question can be answered in a few words by anybody, and suits a family. Add at least four ready-made answers with it, and run `npm test`.

## License

Spot the Bot is free software under the [GNU Affero General Public License](LICENSE), version 3 or, if you prefer, any later version. It comes with no warranty. If you run a changed version as a website, the license asks you to offer its source code to the people who use it. The parts by others are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
