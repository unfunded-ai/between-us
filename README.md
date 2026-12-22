<p align="center"><img src="docs/card.webp" alt="A question card, with the timer ready" width="260"></p>

<h1 align="center">Between Us</h1>

<p align="center"><b>Questions, mysteries and games. Across the table, across the world, or against the computer.</b></p>

<p align="center"><a href="https://unfunded.ai/between-us/"><b>unfunded.ai/between-us</b></a> · <a href="https://unfunded.ai/between-us/try/">Play it now</a> · iPhone and Android</p>

---

A good evening needs something to talk about, and that is the part that runs out first. Board games need a box and someone who read the rules. A phone usually makes it worse.

**Between Us turns the phone into the thing that gets you talking.** Pick the players and a kind of question. The phone shows a card. One of you reads it, the other answers out loud. Answers are spoken, never typed. Text a friend a code and play from anywhere.

Nothing to install. Play it right now at [unfunded.ai/between-us/try](https://unfunded.ai/between-us/try/), and add it to your Home Screen.

<table><tr><td align="center" width="25%"><img src="docs/games.webp" alt="Choose your game" width="200"><br><sub>Choose your game</sub></td><td align="center" width="25%"><img src="docs/cases.webp" alt="Mystery for two" width="200"><br><sub>Mystery for two</sub></td><td align="center" width="25%"><img src="docs/tennis.webp" alt="Tennis" width="200"><br><sub>Tennis against the computer</sub></td></tr></table>

## What it does

- **Two thousand cards.** Ten kinds, two hundred of each: memories, what if, life and beliefs, playful, us, someday, guess me, would you rather, riddles and challenges.
- **One phone or several.** Two to six players. Pass the phone, or share a code and the other phones show the same card.
- **A little deeper.** Every question has a follow-up, one tap away, for when the first answer was a short one.
- **A clock, if you want one.** Untimed, thirty seconds, one, two or three minutes.
- **Mystery for two.** Four cases, five chapters each. Each phone holds different clues, so you have to talk.
- **Games for two.** Tic tac toe, four in a row, dots and boxes, memory pairs, sticks and battleships. On one phone, on two, or against the computer on three levels. Tennis and air hockey too.
- **Arcade, for one.** Six games: four classic arcade games with four levels each, Labyrinth and Pinball. In Labyrinth, tilt your phone to roll the ball into the ring. Tap Cheat mode to see the route, or drag on the board or use arrow keys. Pinball has two tables, Rocket Club and Orbital, with a flipper under each thumb. Every game keeps your best.
- **Brain gym.** One hundred and fifty puzzles on three levels, each with two hints and then the answer.

No account, no ads, no subscription. When two phones share a game, only the card or the board and the players' names pass through the relay for that game, and they are deleted afterwards.

## What is here

- `app/` is the whole game: plain HTML, CSS and JavaScript, no build step. Serve the folder from any web host and open it on a phone.
- `relay/` is the small Cloudflare Worker that lets several phones share one game. It answers at `sync.php`, beside the app (see `relay/wrangler.toml`). It keeps no record of what passes through, and a room disappears when the game ends.
- On unfunded.ai itself, Cloudflare counts page views, without cookies, and opening the game asks for one empty address (`/opened/between-us`), so the openings can be counted. Nothing about you or your game is in it. A copy anywhere else does neither. How unfunded.ai counts: [Privacy](https://unfunded.ai/license/#privacy).

The cards, mysteries, puzzles, games and sounds were made for this app. Many of the riddles are old ones that belong to everybody.

---

<p align="center"><a href="https://unfunded.ai/between-us/"><b>unfunded.ai/between-us</b></a> · <a href="https://unfunded.ai/apps/">All the apps</a> · <a href="https://unfunded.ai/journal/">Journal</a> · <a href="LICENSE">License</a></p>

<p align="center">Free for personal use (PolyForm Noncommercial 1.0.0): read it, change it, share it, just don't sell it.<br>Made at <a href="https://unfunded.ai"><b>unfunded.ai</b></a>. Real software by one person. AI writes the code: <a href="https://unfunded.ai/about/">how it is made</a>.</p>
