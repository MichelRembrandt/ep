---
id: doc-1
title: Tech stack
created_date: '2027-01-01T13:12:21Z'
updated_date: '2027-01-01T13:15:31Z'
---
ep is a 1v1 2D platformer for two players on one computer. It runs in the browser, so players only need to open a link.

It is loosely based on [Superfighters](https://www.newgrounds.com/portal/view/575163), a chaotic platform fighter with melee, guns and random weapon drops.

**Status:** Michel has decided the items marked *Decided*. Items marked *Proposed* are recommendations that still need confirmation.

## Summary

| Area | Choice | Status |
| --- | --- | --- |
| Language | TypeScript | Decided |
| Multiplayer | Both players on one machine, no server | Decided |
| Hosting | Directly from this GitHub repo | Decided |
| Hosting method | GitHub Pages | Decided |
| Publishing | GitHub Actions, on every push to `main` | Proposed |
| Game engine | Phaser 4 | Decided |
| Physics | Arcade Physics, included in Phaser | Proposed |
| Build tool | Vite | Decided |
| Controls | Keyboard first, gamepads later | Decided |
| Tests | Vitest | Proposed |

## Why these choices

### TypeScript

It has more browser game libraries and examples than ClojureScript, the Lisp option we considered. Emacs Lisp was ruled out because every player would need Emacs.

### Local multiplayer only

The published game is a set of static files. There is no game server, account system or database to run.

Adding play between two machines later would mean reworking a good part of the game.

### GitHub Pages

- It is free for public repositories, and this repository is public. Making it private would require a paid GitHub plan to keep the site.
- A GitHub Actions workflow would build and publish the game on every push to `main`.
- The address would be `https://michelrembrandt.github.io/ep/`, unless a custom domain is set.
- A published site can be at most 1 GB, with a soft limit of 100 GB of traffic per month.

### Phaser

It includes physics, keyboard and gamepad input, sound and animation, so we don't have to build or combine them ourselves. PixiJS, the alternative we considered, mainly handles drawing.

Arcade Physics is proposed because it uses simple boxes and circles, and gives direct control over speed, acceleration and jumps. That suits a first phase focused on game feel. Its boxes don't rotate, so tumbling crates or ragdolls would need Matter.js, which Phaser also includes. Superfighters itself uses Box2D, a full physics engine. Switching later would mean retuning movement, so this is best settled early.

### Vite

Browsers can't run TypeScript directly. Vite runs the game locally with live reload during development, and bundles it into static files for publishing. Players never need it.

Vite does not check types, so the TypeScript checker (`tsc --noEmit`) has to run separately.

### Vitest

It uses the same setup as Vite. It is meant for game rules such as scoring, damage and timers, which should be kept separate from Phaser scenes so they can be tested without a browser.

## Versions

These were the latest releases on 2027-01-01. A minimal Phaser scene using them was type-checked, built and loaded in Chromium, and a sample Vitest test passed.

| Package | Version |
| --- | --- |
| phaser | 4.3.0 |
| typescript | 7.1.2 |
| vite | 8.4.6 |
| vitest | 5.1.2 |

Vite 8.4.6 needs Node.js 20.19 or later in the 20 series, or 22.12 or later. Only developers need Node.js.

## Setup notes

- Set Vite's `base` to `/ep/`, because the site is served from a subfolder. Otherwise the published page won't find its files.
- In the repository's **Settings → Pages**, set the source to **GitHub Actions**. Pages is not turned on yet.

## Development order

1. **Game feel:** movement, jumping and fighting, with placeholder shapes and both players on one keyboard.
2. **Gamepads:** the finished game should work with keyboard, gamepads or one of each. Keep input reading separate from player logic so gamepads can be added without changing the movement code.
3. **Look and assets:** pixel art inspired by [Superbrothers: Sword & Sworcery EP](https://www.nintendo.com/us/store/products/superbrothers-sword-and-sworcery-ep-switch/) and [Animal Well](https://www.nintendo.com/us/store/products/animal-well-switch/).

Some keyboards miss key presses when many keys are held at once. Choose the two players' keys with that in mind and test them on real keyboards.

## Open question

- Should crates, bodies and other objects tumble and rotate realistically? If so, use Matter.js instead of Arcade Physics.
