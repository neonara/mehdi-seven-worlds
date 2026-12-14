# Level 1 — story audit

Date: 2026-12-12. Delivery: **2026-12-17**. Compared: the code in the working tree against the full
story brief of 2026-12-12.

## Summary

The village can be explored. **None of the story can be played**: there is no interaction, inventory,
objective, dialogue, audio, enemy, save or ending. Level 1 cannot be started as a story or finished.

## Works

| Area | State |
|---|---|
| Movement, look, sprint | Desktop and touch; frame-rate independent down to 4 fps (`core/clock.ts`) |
| Collision | Buildings, props, bounds. Tests flood-fill from the spawn to every story location |
| App flow | Title, loading, ready, pause (graphics quality), error, rotate prompt |
| Map | Spawn gate, House A, House B, garage and church with interiors, fountain, closed rear gate |
| Atmosphere | Rain, splashes, fog, mist, lamps, forest, three quality levels |
| Tests | 41 unit, 4 browser; typecheck and build pass (last run before this audit) |

## Partial

| Area | What exists | Gap |
|---|---|---|
| Title | "MEHDI: THE SEVEN WORLDS" and New Game | No Continue, no intro sequence, no "World 1" card |
| Car | Black block with a collider | Truck prepared, not approved |
| Church | Interior with pews, altar, long table | Door is permanently open. Windows glow before there is power. No note |
| Lighting | All lamps lit from the start | Story needs a dark state, a powered state and a flickering lamp |
| Rear gate | Model and collider | Cannot be opened |
| Colliders | One static list | Door and gate need colliders that can be removed |
| Story text | `design/level-01/narrative.md` | Not in the code; intro order differs from the new brief |

## Missing

| Scene | Missing |
|---|---|
| 1 Arrival | Camera sequence, titles, narration, subtitles |
| 2 Flashlight | Interaction system, prompt, `E` / `F` keys and touch buttons, flashlight light and model, pickup |
| 3 Radio | Radio model, static, message, journal |
| 4 Components | Fuse, handle, switch, objective line, collected / missing display |
| 5 Watcher | Everything: navigation, line of sight, states, caught and retry, model, sounds |
| 6 Generator | Model and three slots, activation, power-on lighting, bell |
| 7 Church | Key, locked door, note, basement sound |
| 8 Escape | Unlock, distant Watcher, forest path light, camera move, fade, summary, ending text |
| Cross-cutting | Game state, checkpoints, save, restart, audio system, world slots, deployment |

**Seven worlds:** only the design notes mention them. The code has a single `levels/level01` folder:
no world registry, no world selection, no slots for worlds 2–7 and no names for them.

## Not yet verified

- No complete playthrough has been done, because there is nothing to complete.
- Nothing has been tested on a real phone.
- Nothing from Milestone 2 is committed.

## Changes needed to existing code

All additive; no change to map, renderer or collision model.

1. A story state module (framework-free) beside the app phase store.
2. `PlayerController` receives colliders that depend on story state, and can be reset to a checkpoint.
3. Lighting and lit windows read a "power" flag.
4. New app phases: intro, caught, complete.

Deviations from the older design notes that need a decision:

- The rear gate should stay shut until the church note has been read, or the note can be skipped.
- The church key has no position in any document. Proposed: it is released at the generator cabinet.
- The Watcher appears after the 1st component and hunts after the 2nd. The bell drives it off.
- `narrative.md` has two lines after the radio that the new brief omits. Proposed: keep them.

## Plan, in dependency order

| Stage | Content | Needs from you | Target |
|---|---|---|---|
| S1 | Story rules, dialogue data, objectives, checkpoints, full-progression tests | nothing | 12–13 Dec |
| S2 | Interaction, prompts, flashlight, subtitles, objective line, journal, restart | flashlight model | 13 Dec |
| S3 | Items, radio, generator, door, note, gate, power lighting. **Level completable** | radio model | 13 Dec |
| S4 | Watcher behaviour, tested at 30 / 60 / 144 fps | Watcher workflow, then test render | 14 Dec |
| S5 | Intro, ending, summary, seven world slots | approval of world slots | 15 Dec |
| S6 | Sound | audio choices | 15 Dec |
| S7 | Fresh playthrough on desktop and phone, fixes, deployment | your playthrough, a real phone, hosting | 16 Dec |

17 December is left empty on purpose.

### If time runs short, cut in this order

1. First-person hands (hold the flashlight without them).
2. Caretaker voice recording (subtitles over static).
3. Intro camera moves (title cards over a still view).
4. Journal screen (objective line with collected / missing counts).

## Approvals and choices

| Item | Proposal |
|---|---|
| Truck | Lantern-lit version as the car |
| Flashlight, radio | Poly Haven `small_plastic_torch` (≤8k) and `vintage_radio_transceiver` (≤15k), both CC0 |
| Generator, fuse, handle, switch, key, note | Built in code with the existing textures (no suitable CC0 model found) |
| Watcher | A hooded, cloaked figure built and rigged by script in Blender, ≤15k, idle / walk / run. No MPFB2 |
| Hands | Cut for this deadline |
| Sound | Rain loop 3 and one thunder strike (CC0, previewed); other effects generated in code with Web Audio |
| World slots | A list of seven, only World 1 playable, the rest locked and unnamed; the finale stays in World 7 |

## Progress, 2026-12-12 (after the audit above)

Stages S1–S3 are built with the current script: the level can be finished from a new game, by
keyboard or touch, with prompts, objectives, journal, flashlight, checkpoints, restart, ending and the
seven world slots. Not yet built: the Watcher, sound, the flashlight and radio models, a phone-device
test and deployment. Mehdi plays on both phone and computer, so both are tested at every stage. A
revised story is proposed in `design/story-bible-proposal.md` and is not implemented.
