# Level 1 — Gameplay Specification

## Controls

| Action | Desktop | Touch |
|---|---|---|
| Move | WASD / ZQSD (physical keys) or arrows | left joystick |
| Look | mouse (pointer lock), or drag if lock is unavailable | drag right half |
| Sprint | Shift (hold) | button (toggle) |
| Interact | E | button (M3) |
| Flashlight | F | button (M3) |
| Pause | Esc | button |

## Progression

State holds only facts: `inventory`, `installedComponents`, `flags` (radioHeard, generatorOn,
churchUnlocked, noteRead, gateOpen). **The current objective is derived from those facts**, never
stored as a pointer, so collecting out of order cannot desynchronise it.

| Objective | Done when |
|---|---|
| FIND_FLASHLIGHT | flashlight collected |
| DISCOVER_RADIO | radioHeard, or all three components held |
| FIND_FUSE / HANDLE / SWITCH | that item collected |
| RESTORE_GENERATOR | generatorOn |
| COLLECT_CHURCH_KEY | key collected |
| UNLOCK_CHURCH | churchUnlocked |
| ESCAPE_VILLAGE | gateOpen |

### Softlock rules

- Components are collectible before the radio is heard.
- The radio can be replayed. "Radio signal discovered" may end as "No".
- No item can be dropped, lost or consumed except by installing it.
- The church key is not consumed; it opens both the door and the rear gate.
- A loaded save with an impossible combination is rejected and the level restarts from a clean state.
- The Watcher never blocks a required doorway: it has no patrol point within 6 m of an interactable.

## Generator

Three slots, any order, one interaction per component, each with its own sound and visible change.
Activation is a fourth, separate interaction and is unavailable until all three are installed.

## The Watcher (M5)

`IDLE → PATROL → ALERT → SEARCH → CHASE → RETURN`, pure TypeScript, unit tested.

| Value | Start point |
|---|---|
| Patrol / chase speed | 1.6 / 4.2 m/s (player: walk 3.2, sprint 5.4) |
| Sight | 14 m, 100° cone, blocked by walls |
| Flashlight on | sight ×1.5 |
| Hearing | sprinting within 7 m |
| Alert delay | 1.0 s of continuous sight before chase |
| Search | 6 s at last known position |
| Caught | within 0.9 m → fade, respawn at checkpoint, Watcher returns to patrol start |

Sprint is faster than the chase, so breaking line of sight always works. It cannot enter hiding places
or interiors. After two catches, sight range drops to 10 m.

## Saving (M4)

Versioned JSON in `localStorage` (the save is a few hundred bytes, so IndexedDB adds nothing),
validated on load. Saved on each pickup, installation and door.
