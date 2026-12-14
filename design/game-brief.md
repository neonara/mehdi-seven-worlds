# MEHDI: THE SEVEN WORLDS — Game Brief

**Pitch.** A first-person atmospheric horror adventure made as a birthday present for Mehdi.
Seven short worlds; only **Level 1, Forgotten Village** is in scope.

## Pillars

1. **Personal.** Mehdi is recognisably the protagonist (hands, scrubs, portrait, voice of the journal).
2. **Atmosphere over challenge.** Rain, fog, sound and light carry the tension. Nobody should get stuck.
3. **Short and complete.** A beginning, a scare, a puzzle, an escape, an ending.

## Scope

| In | Out |
|---|---|
| Level 1, desktop + mobile web, English, local save | Levels 2–7, birthday ending, combat, accounts, multiplayer, battery mechanic |

## Build order

M0 audit & design → M1 movement foundation → M2 environment → M3 hands, flashlight, interaction →
M4 objectives & puzzle → M5 Watcher & story → M6 menus & ending → M7 QA & performance.
Details: [level-01/backlog.md](level-01/backlog.md).

## Standing decisions

| Decision | Choice |
|---|---|
| Stack | Vite + React + TypeScript + three.js via React Three Fiber |
| Physics | Own kinematic circle-vs-box collision; no Rapier (see docs/architecture.md) |
| Orientation | Landscape on mobile; portrait shows a rotate prompt |
| Caught by the Watcher | Fade to black, respawn at last checkpoint, keep inventory |
| Geography | Follows the approved village map, not the brief's initial coordinate table |
| Character reference | The photoreal navy-scrubs set (portrait, front, side, rear, action, hands) |

## Open decisions

- Source of 3D models (paid image-to-3D, free CC0 + procedural, or hand-supplied). Blocks final art, not code.
- ~~Delivery date~~ Decided: the birthday is 2026-12-17. Plan in `docs/level-1-story-audit.md`.
