# Nebula Smash

A neon space brick-breaker for kids (and grown-ups), built with plain JavaScript and HTML5 Canvas.
No framework, no build step, no dependency: the folder you see is the game.

**▶ Play: https://tetienne.github.io/nebula-smash/**

![Nebula Smash icon](icons/icon-192.png)

## Features

- Bricks with 1 to 4 hit points, steel, explosive (chain reactions) and gold bricks
- A boss every 5 levels: 4 different ships with health bars and telegraphed shots
- Power-ups: multi-ball, wide paddle, laser, fireball, shield, magnet, slow motion, extra life, treasure
- Random events: meteor shower, black hole, star rain, golden comet, overcharge
- Adaptive difficulty: easier after a lost life, harder after clean levels; losing a bonus ball costs nothing
- A helper capsule drops after 6 s without hitting anything, so the last bricks never drag on
- The last 1 to 3 bricks drift toward an easy spot, with a soft halo
- Anti ping-pong: after two empty paddle bounces, the rebound bends toward the remaining bricks
- Bosses show a glowing weak spot on their lower edge: hit it for double damage
- Game feel: micro-freeze on big impacts, victory slow-motion, squashing paddle with an edge-pitched bounce sound
- Big combo counter, expanding rings at x10 and x20, a trail that gets longer and hotter with the combo
- Music that adds hi-hats and a bright arpeggio as the combo builds
- Hangar with 16 paddle and ball skins bought with crystals
- Synthesized music and sound effects (Web Audio, no audio files), animated nebula background, no strobe flashes
- Installable web app: fullscreen, offline, own icon

## Controls

| Device | Move | Launch |
| --- | --- | --- |
| Tablet | drag a finger anywhere on screen | short tap |
| Mouse / touchpad | move (captured after the first click) | click |
| Keyboard | arrows or A/D | Space |

The pause button (top right, or P) opens a pause screen with Resume and Main menu.
Leaving (or closing the app) keeps the run: from the menu, a tap continues at the start of the current level,
with the score and lives it started with. New game (top left of the menu, or N) restarts from 1-1.
M mutes, S opens the hangar from the menu, Escape releases the mouse.

## Install on an iPad

1. Open https://tetienne.github.io/nebula-smash/ in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Launch the game from its new icon: it runs fullscreen, without the Safari bar, and works offline.
4. Optional: lock the child inside the game with **Guided Access**
   (Settings › Accessibility › Guided Access, then triple-click the top button while the game is open).

Hold the iPad in landscape: the game is 4:3, exactly an iPad screen.

> Saves (high score, crystals, skins) are stored per browser, and the installed app does not share them with Safari.
> Install first, then always play from the icon.

In a regular Safari tab the first tap also switches to fullscreen and keeps the screen awake.

## Run locally

Double-click `index.html`, or serve the folder (`python3 -m http.server`) to test the offline mode.

## Deployment

Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):
a syntax check, then a copy of the game files to GitHub Pages.
The service worker cache is named after the commit, so the installed app picks up a new version on its next launch.

## Code

`js/core.js` holds the loop, physics, input and state machine; each other module plugs into `window.G`:
`fx.js` (particles), `bg.js` (background), `audio.js` (synth), `levels.js` (levels and bosses),
`powerups.js` (power-ups and events), `ui.js` (menu, hangar, HUD).

The Orbitron font is bundled under the SIL Open Font License (`fonts/OFL.txt`).
