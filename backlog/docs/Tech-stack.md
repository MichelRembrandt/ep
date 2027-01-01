---
id: doc-1
title: Tech stack
created_date: '2027-01-01T13:12:21Z'
updated_date: '2027-01-01T14:38:54Z'
---
ep is a 1v1 2D platformer for two players on one computer. It runs in the browser, so players only need to open a link.

It is loosely based on [Superfighters](https://www.newgrounds.com/portal/view/575163), a chaotic platform fighter with melee, guns and random weapon drops.

**Status:** Michel has decided the items marked *Decided*. Items marked *Proposed* are recommendations that still need confirmation.

## Summary

| Area | Choice | Status | Why |
| --- | --- | --- | --- |
| Language | TypeScript | Decided | Widest choice of browser game libraries and examples |
| Multiplayer | Both players on one machine, no server | Decided | Nothing to run but static files. Adding online play later would mean reworking a good part of the game |
| Hosting | GitHub Pages, from this repo | Decided | Free while the repo is public. A private repo would need a paid GitHub plan |
| Publishing | GitHub Actions, on every push to `main` | Decided | The live game always matches `main`, with no manual steps |
| Game engine | Phaser 4 | Decided | Physics, input, sound and animation in one package, unlike PixiJS, which mainly draws |
| Physics | Matter.js, included in Phaser | Decided | Objects can tumble, stack and roll as in Superfighters. Tight movement is harder to tune than with Arcade Physics, whose boxes don't rotate |
| Build tool | Vite | Decided | Live reload while developing, and static files that GitHub Pages can serve |
| Controls | Keyboard first, gamepads later | Decided | Keeps the first phase focused on game feel |
| Tests | Vitest | Proposed | Shares Vite's setup |

## Versions

These were the latest releases on 2027-01-01. A minimal Phaser scene with Matter.js was type-checked, built and loaded in Chromium, and a sample Vitest test passed.

| Package | Version |
| --- | --- |
| phaser | 4.3.0 |
| typescript | 7.1.2 |
| vite | 8.4.6 |
| vitest | 5.1.2 |

Vite 8.4.6 needs Node.js 20.19 or later in the 20 series, or 22.12 or later. Only developers need Node.js.

## Setup notes

- Vite's `base` is `./`, so the built page finds its files in the `/ep/` subfolder and anywhere else.
- In the repository's **Settings → Pages**, set the source to **GitHub Actions**. This is needed once. After that, `.github/workflows/pages.yml` builds and publishes every push to `main`.
- The game's address will be `https://michelrembrandt.github.io/ep/`, unless a custom domain is set.
- Run `tsc --noEmit` as a separate check, because Vite does not check types.
- As a starting point for tight movement, lock the players' rotation and set their speed directly in code. Leave fully simulated motion to the objects around them.
- Keep game rules such as scoring, damage and timers separate from Phaser scenes, so they can be tested without a browser.

## Development order

1. **Game feel:** movement, jumping and fighting, with placeholder shapes and both players on one keyboard.
2. **Gamepads:** the finished game should work with keyboard, gamepads or one of each. Keep input reading separate from player logic so gamepads can be added without changing the movement code.
3. **Look and assets:** pixel art inspired by [Superbrothers: Sword & Sworcery EP](https://www.nintendo.com/us/store/products/superbrothers-sword-and-sworcery-ep-switch/) and [Animal Well](https://www.nintendo.com/us/store/products/animal-well-switch/).

Some keyboards miss key presses when many keys are held at once. Choose the two players' keys with that in mind and test them on real keyboards.
