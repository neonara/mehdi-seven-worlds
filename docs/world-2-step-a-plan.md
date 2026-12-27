# World 2, Step A: implementation plan and acceptance criteria

Status: **plan, written before any Step A code.** Approved direction: `docs/world-2-story-roles-finish.md`. Full design:
`docs/world-2-design-blueprint.md`. Step A is a development milestone (a finishable level with no enemies), **not** a
change to the final design: the Undertow, the Choir, Brine Lice, the Hauler and Siltgrasp stay in the final World 2.

## 1. Consistency check

**The Keeper line.** New wording: *"The Keeper takes what people cannot bear to lose."*

- Fits the rule under all seven worlds (`design/story-bible-proposal.md`, line 12): *"the Keeper can only keep what
  nobody comes for."* One says what it takes, the other what it can keep. They do not conflict, and together they give
  the arc: it takes what you cannot bear to lose, and keeps it only if you stop coming.
- Fits World 1's ending ("She is still alive... the Keeper knows you're coming") and the World 7 payoff ("coming for her
  was always the key").
- Fits the Choir: each drowned person was someone's unbearable loss, left unfetched.
- **Two places still say the old thing** and should change when you agree: `design/story-bible-proposal.md` line 15
  ("collects people who are loved") and the World 2 row of its table (line 25, "takes only people who are loved").
  `docs/world-1-dynamic-events-proposal.md` line 136 quotes line 15. Nothing in the shipped game uses the old line.
  I have not edited those files (World 1 documents). Say if I should.
- Nothing in World 1 code or text mentions "loved". No conflict with the shipped game.

**Nour's four bottles.** Your four map onto the blueprint's five like this (I will use your numbering):

| Yours | Blueprint | Where | Required |
|---|---|---|---|
| 1 The first message | B1 | The foot of the cliff road, against the first dead lamp post | Yes |
| 2 The harbour | B2 | The boathouse, beside the storm lantern | Optional |
| 3 The lighthouse | B3 (moved: the wreck is not in Step A) | The foot of the tower, by the door | Optional |
| 4 The next world | B5 | The lamp room, by the lens, after the lamp is lit | Yes |

The blueprint's chapel and wreck bottles are not in Step A.

**One wording clash to settle.** The blueprint's ending says the fragment is taken after the Undertow. Step A has no
Undertow, so see section 6.

## 2. Does the existing geometry support the chain?

Checked against `harbour.config.ts` and the 23 World 2 unit tests, which already walk gate to tower and up the stair.

| Step | Needs | Geometry today | Verdict |
|---|---|---|---|
| Follow the road, bottle 1 | A road down to a lamp post | Cliff road, harbour, lamp posts at z=14 | Supported |
| Storm lantern | A boathouse you can enter | Boathouse (26..36, -14..-4), door at x=31 | Supported |
| Office, checkpoint | A safe room | Office (8..16, -8..0), door at x=12 | Supported |
| Quay beacon | A pier with a beacon at its end | Beacon pier x 4..8 to z=-34, beacon at (6,-32), dry at high tide | Supported (20 m long, blueprint says 30) |
| **Cannery draining puzzle** | A flooded floor the sluice drains | Lower floor at +0.3 m, sealed from the sea. It is wet only because the *global* tide is above 0.3 m (high tide), and dry at low tide anyway | **Not supported.** See below |
| Paraffin | A store at the far end of that floor | No store | Needs a prop and a spot |
| Low-tide causeway | A crossing the tide closes | 50 m causeway, dry at low, deep at high, 4 refuge posts | Supported (16 s walk, 100 s of low tide) |
| Keeper's cottage, checkpoint | A safe room on the island | Cottage (12..20, -88..-80), door west | Supported |
| Tower, lamp | A door that stays shut without paraffin; a lamp room with valves | Open doorway, no door. Lamp room, opening and stair are tested | Door and valves to add |
| Fragment, ending | A lens to rest in | Lamp (r 0.7) in the lamp room centre | Prop to add |

**The cannery is the one real gap.** With the global tide, the lower floor floods every high tide and drains every low
tide by itself, so the sluice would mean nothing. The blueprint wants the floor flooded about 1 m until the sluice is
closed at low tide. I plan: lower the floor to -0.7, give the cannery its **own water level** (separate from the sea),
and have the sluice control it. Detail in section 3.

## 3. Missing mechanics and technical dependencies

| # | Missing | Plan | Touches |
|---|---|---|---|
| 1 | World 2 story state and objective chain | A pure state machine in `levels/level02/story/` (facts, derived objective, prompts), like World 1's, but its own. Saved facts only | New |
| 2 | Interaction ("E" / Use) and prompts | An interactables list (position, radius, prompt, condition, action) and the nearest-target finder; hold-to-use for the wheel (4 s) | New, `HarbourPlayer` |
| 3 | Items | Lantern, paraffin, fragment, four bottles read. Carry state in the story facts | New |
| 4 | Light | Carried lantern as a point light; the beacon lit and unlit; warm pool, greybox shapes. No post-processing changes | `HarbourScene` |
| 5 | **Local water body (cannery) and sluice** | `waterAt(x, z, played)`: the cannery rectangle uses its own level (flooded to +0.3 until the sluice is closed at low tide, then draining over 20 s; closed at high tide it traps the water; reopened it follows the sea again). `supportAt`/`depthAt`/`wetness`, the map and a second water plane use it. Sluice wheel at the harbour wall near the cannery pier root; a green buoy in the basin whose chain shows at low tide | `water.ts`, `harbour.config.ts`, scene, map, tests |
| 6 | Tower door | A state-dependent collider: shut until paraffin is held. Needs the colliders passed to the player to change at run time (today they are a constant array) | `HarbourPlayer`, `harbour.config.ts` |
| 7 | Lamp puzzle (P3) | Three valves and the match at the lamp, order air, feed, vaporiser, flame; wrong order gives a 2 s flare with no damage and resets | New, scene |
| 8 | Beam and lens | A rotating light cone from the lamp room once lit (greybox), the lens prop, the fragment resting in it | Scene |
| 9 | **Checkpoints, save, death** | C1 gate, C2 office, C3 after the paraffin, C4 cottage. Save to `localStorage` (World 2's own key, never World 1's). **Deep-water drowning** (6 health a second after 3 s, from the blueprint) so that checkpoints and Game Over actually matter. Game Over shows the cause; Retry restores the checkpoint (health at least 50, tide reset to the checkpoint's phase) | `store.ts`, new save, `Screens` |
| 10 | HUD for the chain | Objective line, prompt line, notice line, bottle card, map pins for the current objective and lit places | `HarbourHud`, `Screens` |
| 11 | Touch | World 2 touch has no Use button. Add **Use** (and hold for the wheel). Must work at 844x390 and 667x375 | `TouchControls` |
| 12 | Ending | The fragment taken, then the ending cards, then a summary that says "Step A build". **No `completeWorld(2)`, no World 3 unlock, no fragment 2 in the campaign record.** See section 6 | `Screens`, `campaign` untouched |
| 13 | One text file | Every string the player reads lives in one file, `levels/level02/story/text.ts`, so you can read and edit all of it | New |

**Dependencies.** No new packages. No new assets: props are greybox shapes, labelled "greybox for review" like the rest.
No sounds: everything stays muted, including the wheel, the beacon and the lamp. Bottle text shows on a plain paper card
in the existing UI font (a handwriting font would be a new asset, so it waits for your decision on Nour's handwriting).
World 1, the Watcher and Shellback are not touched. The shared files I will edit are `PlayerController.tsx` (colliders
prop, no behaviour change for World 1), `Screens.tsx`/`TouchControls.tsx` (World 2 branches only), and `water.ts`.

## 4. Build order inside Step A

1. Water model: `waterAt`, the cannery pool, sluice, buoy, lowered floor; tests.
2. Story state machine and `text.ts`; tests.
3. Interaction system, items, bottles, HUD, touch Use button.
4. Lantern, beacon, office and cottage checkpoints, save/resume, drowning, Game Over and Retry.
5. Paraffin, tower door, lamp puzzle, beam, fragment, ending.
6. Full run (unit, e2e, recorded completion), fixes, report.

## 5. Acceptance criteria

The level is accepted when all of these hold, each backed by a test or a recording:

1. **Finishable by a player** from World select with World 1 done: gate to ending with no debug help, desktop keyboard and
   emulated touch. The only waiting is for the tide.
2. **One objective at a time**, in order, matching your nine lines, none skippable. The Undertow line is shown as part of
   the final version and is not an active step.
3. **Bottles 1 and 4 are required** (progress stops until read); **2 and 3 are optional**; text exactly as you supplied.
4. **Storm lantern** taken, carried (light moves with you), and lights the beacon. The beacon stays lit.
5. **Cannery puzzle works both ways:** closing the sluice at low tide drains the floor in about 20 s; closing it at high
   tide traps the water and tells you; reopening and trying again always works. The paraffin cannot be taken while the
   floor is flooded.
6. **Paraffin opens the tower door**; without it the door is shut and says why.
7. **Causeway:** crossable in the low phase; caught by the tide you can climb a refuge post and wait; deep water drowns
   after 3 s, and the current still returns you to shelter. Never impossible.
8. **Checkpoints C1 to C4** restore position, health (at least 50), items and tide phase; **Continue** after a reload
   resumes from the last one; World 1's saves and clock are never touched (the existing guards stay, with a test).
9. **Lamp puzzle:** the right order lights the lamp; a wrong order gives the flare and resets, never stuck.
10. **Fragment and ending cards** play after the lamp. **World 3 stays locked**, fragment 2 is not recorded, and the
    summary says it is the Step A build.
11. **Touch:** every step is possible at 844x390 and 667x375 (emulated; not a real phone).
12. **No enemies, no boss, no new art, no sound, no new dependency.**
13. **Regression:** the World 1 unit and browser suites pass as before; the full browser suite is green except any
    failures I show you with their cause.

**What I will report:** changed files, unit and browser counts, the recorded run from gate to ending with timestamps, and
what was not verified: your own playthrough, a real phone, and any sound or final art (none exist).

## 6. One decision I made, so you can overrule it

The blueprint ends World 2 with the fragment taken after the Undertow, then World 3 unlocking. Step A has no Undertow
and World 3 must stay gated, so Step A ends like this: the lamp lights and the beam turns, the fragment is found resting
in the lens, the ending cards play, and the summary says **"Step A: the Undertow and the rest of World 2 are still to
be built; World 3 stays locked."** When the full World 2 is built and approved, the Undertow fight goes between the lamp
and the fragment and the unlock switches on.

## 7. What I still need from you

The paste I received contained the approval but **not the text of your four bottle messages or your revised nine
objective lines**. Both are story text, so I will not write them myself. Please send them. Everything else (prompts such
as "The lamp is dry. No point climbing without fuel.", the sluice clue, the valve plate, the ending cards) is listed in
section 8 for your approval; those strings come from the blueprint.

## 8. Every other string the player will read (from the blueprint, for your approval)

| Where | Text |
|---|---|
| Tower door, no paraffin | "The lamp is dry. No point climbing without fuel." |
| Sluice clue (a page in the office) | "Shut the sluice when the green buoy shows its chain, or you are only shutting the sea in." |
| Sluice shut at high tide | "The sea's inside now." |
| Valve plate in the lamp room | "1 — AIR … 3 — FLAME" (the middle number worn away) |
| Mehdi, lamp lit (draft) | "Something's coming up." (Step A: not used, since there is no Undertow) |
| Mehdi at bottle 1 (draft) | "She was here." |
| Ending cards | 1 "The light came back for them." 2 "The Keeper takes what people cannot bear to lose." 3 "It is waiting for you to stop coming." 4 "Two pieces of the key. Five to go." (card 4 is shown in the Step A build; say if it should wait for the full World 2) |
| Deep water | "Get to higher ground" (already in the game) |
| Prompts (E / Use) | "Take the lantern", "Light the beacon", "Turn the wheel", "Read the message", "Take the paraffin", "Open the valve", "Strike the match", "Take the fragment" (generic verbs, not story) |

Anything not in this table will not appear. If I find I need another line, I will stop and show it to you first.
