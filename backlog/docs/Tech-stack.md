---
id: doc-1
title: Tech stack
created_date: '2027-01-01T13:12:21Z'
---
ep is a 1v1 2D platformer for two players on one computer. It runs in the browser, so players only need to open a link.

**Status:** Michel has decided the items marked *Decided*. Items marked *Proposed* are recommendations waiting for confirmation.

## Summary

| Area | Choice | Status |
| --- | --- | --- |
| Language | TypeScript | Decided |
| Multiplayer | Both players on one machine, no server | Decided |
| Hosting | Directly from this GitHub repo | Decided |
| Hosting method | GitHub Pages, deployed by GitHub Actions | Proposed |
| Game engine | Phaser 4 | Proposed |
| Physics | Arcade Physics, included in Phaser | Proposed |
| Build tool | Vite | Proposed |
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

Arcade Physics uses simple boxes and circles, which suits a platformer. Phaser also includes Matter.js if the game needs realistic rotation and collisions.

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

## Open questions

- What kind of 1v1 is it: a platform fighter, a shooter, a race or something else? This could change the physics choice.
- Do players share one keyboard, use gamepads, or both? Some keyboards miss key presses when many keys are held at once, which matters if two players share one.
- Is Phaser confirmed as the engine?
