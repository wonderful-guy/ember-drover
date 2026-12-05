# Ember Drover

[![CI](https://github.com/wonderful-guy/ember-drover/actions/workflows/ci.yml/badge.svg)](https://github.com/wonderful-guy/ember-drover/actions/workflows/ci.yml)

A small browser game about herding drifting embers home to the hearth before the night runs out.

**Play it: https://wonderful-guy.github.io/ember-drover/**

![Screenshot](docs/screenshot.png)

You are the drover, a small lantern that embers shy away from. They drift, flock and scatter like sheep. You never touch them: you move so that they move where you want, around frost that puts them out, against the wind, and away from wisps that hunt them.

![Level 1: the drover (blue lantern) behind a flock of embers, the hearth below](docs/playing.png)

## What it does

- 12 handcrafted levels, then an endless mode that keeps adding pressure. Layouts come from a seeded PRNG, so every player gets the same level 7.
- New ideas arrive one at a time: walls, split flocks, frost, wind, wisps, and a hearth that moves.
- Keyboard, mouse and touch controls, pause, and a short how-to-play screen.
- A light page around the game: the play field sits in a framed card, menus and results open as cards over it with short transitions, and below it are a card for each of the 12 levels (the one you are on is marked) and a controls card whose keycaps light up as you press the keys.
- Scoring with combos, a time bonus and a bonus for losing nothing. The top 5 runs are kept in localStorage.
- Sound effects synthesized with the Web Audio API (no audio files), with a mute toggle.
- Particles, a fixed 60 Hz simulation with interpolated rendering, and a canvas that stays sharp on any screen and pixel ratio.
- Reduced motion option (defaults to your OS setting), a colorblind-safe palette, a high contrast mode, real buttons for every menu, and screen reader announcements.
- No server, no database, no assets. It works offline once loaded.

## Quick start

```
git clone https://github.com/wonderful-guy/ember-drover.git
cd ember-drover
npm install
npm run dev
```

Then open the URL Vite prints (http://localhost:5173/).

## Controls

| Action | Keyboard | Mouse | Touch |
| --- | --- | --- | --- |
| Move the drover | WASD or arrow keys | Hold the left button where the drover should go | Hold a finger where the drover should go |
| Flare (strong push, 3.5 s recharge) | Space or Shift | Right click | Tap with a second finger, or the Flare button |
| Pause | P or Esc | Pause button | Pause button |
| Mute | M | Sound button | Sound button |
| Confirm in menus | Enter | Click | Tap |

The game also pauses on its own when the tab loses focus.

## How to play

- Each level asks for a number of embers at home (shown at the top as `Home 3 / 7`).
- Embers inside your light (the blue circle) move away from you. Get behind them, on the side away from the hearth.
- Frost pools (spiky) put embers out and slow you down. Wisps (ghosts with eyes) wake up after a few seconds and hunt embers, but they are scared of your light, and more of a flare.
- Pale moving streaks are wind.
- Deliveries less than 1.6 s apart build a combo up to x5. Time left gives 10 points a second, and losing nothing gives 500.
- Failing a level costs one of three lanterns. Lose all three and the run ends.

## Run it on macOS

Prerequisites: Node 22.13 or newer.

```
brew install nvm      # or see https://github.com/nvm-sh/nvm
nvm install 22
cd ember-drover
npm install
npm run dev
```

Open http://localhost:5173/. You should see the title screen with a short herding demo playing behind it.

## Run it on Windows

Prerequisites: Node 22.13 or newer, from `winget install OpenJS.NodeJS.LTS` or [nvm-windows](https://github.com/coreybutler/nvm-windows).

```powershell
cd ember-drover
npm install
npm run dev
```

Open http://localhost:5173/ in Edge, Chrome or Firefox.

## Run it on Linux

Prerequisites: Node 22.13 or newer, from nvm or NodeSource:

```
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
cd ember-drover
npm install
npm run dev
```

Open http://localhost:5173/.

To play a production build locally on any OS: `npm run build` then `npm run preview`.

## Configuration

There are no environment variables. Settings live in the game (Sound, Reduced motion, High contrast) and are saved in localStorage under `ember-drover:settings:v1`. Scores are under `ember-drover:records:v1`. If storage is blocked (some private modes), the game still runs and simply forgets.

## How it is built

TypeScript, Canvas 2D and Vite. No game engine and no runtime dependencies.

```
src/game/        pure logic, no DOM, all unit tested
  rng.ts         seeded PRNG (mulberry32) and helpers
  levels.ts      12 recipes + seeded layout generation + path check (grid BFS)
  world.ts       the simulation: step(world, input, dt) -> events
  physics.ts     circle/rect collision and response
  scoring.ts     combos and bonuses
  state.ts       screen state machine (title, playing, paused, ...)
  input.ts       key bindings, pointer to world mapping, InputState
  loop.ts        fixed timestep accumulator
  particles.ts   particle system
  storage.ts     scores and settings, tolerant of bad data
  autopilot.ts   the herding demo on the title screen
src/render/      canvas renderer and the two palettes
src/audio.ts     Web Audio sound effects
src/ui.ts        DOM menus
src/page.ts      level cards and live keycaps on the page
src/style.css    light theme for the page, menus and HUD buttons
src/main.ts      wiring: loop, events, resize, input listeners
```

- **Fixed timestep.** The simulation always steps by exactly 1/60 s. Each animation frame adds the elapsed time to an accumulator, runs as many steps as fit (at most 5, so a background tab does not try to catch up for seconds), and the renderer draws positions blended between the last two steps. The game plays the same at 60 Hz and 144 Hz.
- **Pure simulation.** `step()` takes the world, one input sample and `dt`, and returns events (`delivered`, `lost`, `flare`, `won`, `failed`). The DOM layer turns events into sound and particles. This is what makes the physics, scoring and level rules testable without a browser.
- **Herding.** Embers follow simple flocking rules (wander, separation, cohesion, alignment) plus a flee force from the drover that grows as you get closer. That is enough to make them act like a flock that you steer, not objects you push.
- **Seeded levels.** Each level hashes `seed:index` into a PRNG. Placement retries until a grid search confirms every ember group can reach every position of the hearth around walls and frost.
- **Responsive canvas.** The world is 960 by 600 units, drawn in a framed card that keeps that shape and sizes itself to the window. On narrow screens the menus move under the play field. The backing store is sized by `devicePixelRatio` (watched for changes, such as moving the window to another monitor), so lines stay sharp.
- **Accessibility.** Menus are real HTML buttons and checkboxes over the canvas. Hazards differ by shape, not only by color, and the default palette uses the Okabe-Ito colorblind-safe colors. Reduced motion cuts particles, screen shake and ambient animation.

## Tests

```
npm test
```

63 Vitest tests: collision math, level determinism per seed and solvability of every level from 1 to 24, simulation rules (fleeing, delivery, frost, wisps, walls, time out, flare cooldown), a check that the herding autopilot clears the opening levels, scoring, the screen state machine, input mapping, the fixed timestep and storage.

## Deploying

The repo includes `.github/workflows/pages.yml`. On every push to `main` it runs the tests, builds with Vite (base path `/ember-drover/`) and publishes `dist/` to GitHub Pages. To turn it on, set Settings > Pages > Source to "GitHub Actions". Any static host works too: upload the contents of `dist/` after `npm run build`, and change `base` in `vite.config.ts` if the game is not served from `/ember-drover/`.

## Design notes

- The player never touches an ember. All control is indirect, which is what makes herding feel different from pushing boxes.
- One input sample per fixed step, and flares are queued per key press, so a quick tap is never lost between frames and holding Space does not fire repeatedly.
- Layouts come from the PRNG, but recipes are handwritten. The PRNG gives variety, recipes give a learning curve.
- Failing a level early when the quota can no longer be reached saves the player from watching a lost level run out.
- The title screen demo is the same autopilot the tests use, so a regression that makes herding impossible shows up in CI.

## Limitations

- Balance was tuned with a scripted herding bot and short manual sessions. The bot reliably clears the early levels but not the late ones, which need a person to route around frost and guard against wisps. The late levels may be harder or easier than intended.
- No gamepad support yet.
- Sound needs one click or key press first, because browsers block audio until the user interacts.
- Scores are per browser. There is no online leaderboard (there is no server).

## Author

Built by Roman Baranov. [LinkedIn](https://www.linkedin.com/in/deserwantus) · [Portfolio](https://wonderful-guy.github.io) · [GitHub](https://github.com/wonderful-guy)

## License

MIT © Roman Baranov
