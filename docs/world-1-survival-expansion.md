# World 1 survival expansion: audit and plan

14 December 2026. **Approved the same day (decisions in section 12). Stages A and B are built and awaiting your review; M onwards are not.** It answers the brief
"World 1: Survival Horror Action Expansion" and builds on [world-1-plan.md](world-1-plan.md) and
[world-1-mission-sequence.md](world-1-mission-sequence.md).

## 1. Decisions I need from you

| # | Decision | My recommendation |
|---|---|---|
| 1 | **The deadline.** The birthday is 17 December, three days away. Stages A to F plus two new monster models do not fit. | Build in the order in section 9, which puts a finishable game first and the boss last. Cut from the end |
| 2 | **The boss against the approved bell scene.** The approved mission 7 has the Watcher attacking while Mehdi works the bell, and the bell driving it away. A boss in the church adds a second enemy to that scene. | Option B in section 6 |
| 3 | **What Retry does** after a Game Over | Start World 1 again from the beginning (new timer, score reset, best score kept). See section 3 |
| 4 | **Score values.** Your table gives +100 for an important item. Today every item gives +50 | Components, key, fragment and the pipe +100; bandages stay +50 |
| 5 | **Model budgets** for the small monster and the boss | Small monster up to 5,000 triangles, boss up to 15,000 (the limit for an approved hero asset) |
| 6 | **The touch layout** (Strike and Heavy) is still waiting for your approval | Settle it first. The new HUD changes the same screen corners |

## 2. What exists and is reused

| Need | Existing system | Where |
|---|---|---|
| Movement, sprint, jump, crouch, dodge | Fixed-step controller, `PLAYER` config | `src/player/`, `src/core/clock.ts` |
| Health, stamina, bandages | Pure rules plus a store | `src/core/combat/vitals.ts`, `src/player/vitals.ts` |
| Pipe combat | Light and heavy swings, cone and range test, stagger, hit-stop | `src/core/combat/melee.ts`, `PipeControl.tsx` |
| Enemy AI | The Watcher's states, sight cone, hearing, noise radius, pathfinding | `src/levels/level01/watcher/`, `src/core/navgrid.ts`, `navigator.ts` |
| Story facts, prompts, objectives | Pure functions over `StoryState` | `story/story.ts` |
| Saves | Versioned checkpoint save with validation | `story/save.ts` |
| Score | Awards keyed by id, per-kind limits, combo, best score | `core/combat/score.ts`, `level01/score.ts` |
| Play time | `playSeconds`, advanced only while playing and not in the opening | `story/store.ts` (`tick`) |
| Death | `dead` phase and a get-up point | `danger.ts`, `App.tsx` |
| Pause, journal, touch controls | Phases in `appStore.ts`, `TouchControls.tsx` | `src/ui/` |
| Performance tools | Quality tiers, FPS meter, navigation benchmark | `core/quality.ts`, `FpsMeter.tsx`, `watcher/bench.ts` |

## 3. Findings from the audit

1. **The story cannot be finished as approved yet.** The game still has the handle and the power
   switch (not the canister and the gear), the bell rings by itself when the generator starts,
   there is no bell interaction, no fragment, no ending message, and the level ends at the rear
   gate. The canister and gear exist only as `?trial=props` prototypes. This is more important
   than any new enemy.
2. **Nothing in the game is a countdown.** `playSeconds` counts up and is saved with the story.
   It is rewound by quitting: the save is written on progress events, so closing the tab and
   pressing Continue loses the time since the last write. A countdown needs its own record, written
   about once a second and on page hide, and Continue must take the larger of the two. localStorage
   can always be edited by a determined player; I will state that rather than pretend otherwise.
3. **Losing all health is not a Game Over today.** It stands the player up at the last safe place
   (the approved "Restart at the last checkpoint, keeping collected items"). Your brief makes it a
   Game Over. If Retry kept your progress and the clock, dying would cost nothing; if it restarts
   the mission it is a real loss. I recommend a full restart, since the mission is ten minutes.
4. **The Watcher's stage rule already matches your brief**: absent, then seen after the first
   component, then hunting after the second (`watcherStage`). It currently ends as "repelled" when
   the generator starts; that moves to the bell.
5. **The Watcher is still preview-only** (`?watcher`) and not approved. Everything below works
   with it absent. The Watcher cannot be killed and stays that way.
6. **The scoring table differs** from the existing one (`item: 50`, plus an `escape: 300` that
   disappears with the rear gate). Section 7.
7. **The touch screen is full.** Up to nine buttons share two columns, and Strike and Heavy take a
   third. The Map button therefore goes in the top row next to Journal and Pause.
8. **Everything since the restore point is uncommitted** (41 files changed). The restore point is
   untouched, but one bad edit could cost a lot. I will not commit without your approval; consider
   asking for a second local restore commit before this expansion starts.

## 4. Proposed new systems

All rules are pure TypeScript with unit tests; React and three.js only draw them.

| System | Files (new unless noted) | Notes |
|---|---|---|
| Mission clock | `core/missionClock.ts`, `ui/Countdown.tsx` | 600 s of simulated time, from `tick(dt)` (already limited to `MAX_FRAME`), so it is frame-rate independent and pauses with the game. Starts when the opening ends. Not reset by buildings. Warnings at 300, 120, 60, 30 s, and a plain colour and pulse change, nothing larger |
| Game Over | `ui/GameOver.tsx`, `appStore.ts` (new phase `over`) | Two causes, `time` and `health`. Shows score, time survived, monsters defeated, objectives done. Retry, Main Menu. Best score kept, saved world progress kept |
| Run record | `story/store.ts`, `save.ts` | New facts: `kills`, `foesDown` (ids), `bossDown`, `clockLeft`. Old saves get defaults; the validity check gains the matching rules |
| Map | `ui/MapView.tsx`, `levels/level01/mapData.ts` | Drawn from `BUILDINGS`, roads and `SPOTS`, so it cannot disagree with the world. Key `M`, touch button in the top row. Does not pause the clock |
| Objective list | `story/story.ts`, `ui/Objectives.tsx` | The existing `objective()` stays; a done list is derived from facts |
| Small monster | `levels/level01/foes/` (`brain.ts`, `config.ts`, `view`) | A smaller state machine than the Watcher's, reusing its `senses.ts` and the navigator. States as in your brief |
| Boss | `levels/level01/boss/` | Separate module, phases and tells in `config.ts` |
| Score | `core/combat/score.ts`, `level01/score.ts` | New kinds `kill` and `boss`; all keyed by id |

## 5. Small monsters

Design, **for your approval before any model is built**: a hunched, wet-black crawler about
0.9 m tall, long forearms, a hairless head with no features except a pale open jaw, moving low and
in bursts. Different silhouette from the Watcher (tall, robed, upright), so you can tell them apart
at a glance in the torchlight. Made in Blender like the Watcher; no downloaded assets.

| Item | Proposal (all in `config.ts`) |
|---|---|
| Health | 3 light hits or 2 heavy (light 1 point, heavy 2, so health 3) |
| Speed | Patrol 1.0, investigate 1.8, chase 3.6 m/s; the player's run (6.5) outpaces it |
| Attack | 0.5 s visible wind-up, a lunge, 10 health. It misses if you dodge or step away |
| States | Idle, patrol, detect, investigate, chase, attack, stunned, dead |
| Senses | Sight cone and hearing from `senses.ts`; walls block sight; no x-ray |
| Rules | Never spawns within 12 m of the player or in view; paths only through the navigator, so doors and walls hold; no teleporting |
| Reactions | Knockback on a hit, stun on a heavy hit, a death animation, a flash on the body for damage |
| Score | 150 each, once per monster id, saved with the run |

Pressure curve: one lone monster near the first house; two on the road after the Watcher's first
sighting; a pair guarding the generator; one inside the second house; never more than three awake.

## 6. The boss and the bell: a conflict

The approved bell scene is: ring the bell by working it while the Watcher attacks; being hit stops
the progress but keeps what is filled; the bell drives the Watcher away; take the fragment.

| Option | What happens | Effect on the approved story |
|---|---|---|
| **A** | The boss replaces the Watcher in the church scene | The Watcher's story ends at mission 5, and "the bell drives the Watcher away" changes |
| **B (recommended)** | The Watcher still attacks while you work the bell, and is driven away as approved. The boss emerges at the church when it is gone, you defeat it, then you take the fragment | Adds a step between 7 and 8. Nothing approved is removed. Needs your approval |
| **C** | The boss comes after the fragment | Changes the ending beat; I advise against it |

Boss concept, again for approval before any model: a large, headless, four-armed mass about
3.2 m tall with a ribcage-like frame, crawling out of the church's collapsed side. Working name
"the Hollow"; the name shown at the start of the fight is yours to choose. It makes no story claim
and is not the Keeper, who is only named in your ending message.

| Phase | Health | Behaviour |
|---|---|---|
| 1 | 100 to 66% | Slow approach, one overhead swing with a 1.1 s tell. Teaches the dodge |
| 2 | 66 to 33% | Faster; adds a sweeping arc and a ground slam with a visible ring |
| 3 | below 33% | Shorter pauses, chained attacks; staggers on a heavy hit after each combo, a counterattack window |

Health: 24 points, where a light hit is 1 and a heavy hit is 2 (24 light hits, or 12 heavy), and
each phase is gated so one heavy hit cannot skip it. Damage 20 to 35 per attack, nothing unavoidable. A health bar
and name appear at the start. Score 500, once.

## 7. Score

| Event | Points | Today |
|---|---|---|
| Important item (component, key, fragment, pipe) | 100 | 50 (needs your decision) |
| Bandages | 50 | 50 |
| Small monster | 150 | new |
| Dodge | 25 | 25, limit 10 per run |
| Stagger the Watcher | 150 | 150, limit 5 per run |
| Objective | 200 | 200 |
| Secret (radio, note, other clues) | 100 | 100 |
| Boss | 500 | new |
| Complete World 1 | 500 | 500 |

Every award is keyed by an id and saved (`kill:<monster id>`, `boss:1`), so reloading or repeating
cannot score twice. The existing combo multiplier applies only to dodge and stagger; I would add
kills to it only if you want that.

## 8. Map

Top-down, from the real data. World coordinates (metres): House A (-10, -14), House B (-4, -28),
church (14, -16) with its tower, garage (27, 6), fountain (0, 0), the car (-24, 11) and the west
gate (-31). Houses C and the south house are shown unlabelled because you cannot enter them.

Objects and when they are shown:

| Object | Place | Shown when |
|---|---|---|
| Steel pipe | Garage | The garage is entered, or the radio has played |
| Fuel canister | Garage | Entering the garage |
| Fuse | House A | The radio has played |
| Gear | House B | One component found (a "clue") |
| Bell rope | Church | The generator is running |
| Key fragment | Church | The bell has been rung |

The player's arrow, the done marks and a legend are always visible. It opens over the game without
pausing it. On touch it is a full-screen sheet with a large close button.

## 9. Stages, in the order I recommend

Order differs from your A to F so that the game can be finished first.

| Stage | Contents | Why here |
|---|---|---|
| **A** | Mission clock, Game Over (time and health), survival HUD (timer, score, weapon, map button) | As you asked |
| **B** | Map and the objective list | As you asked |
| **M** | **Mission completion**: canister and gear replace handle and switch, the bell as a held action with its progress bar, the fragment, the ending message, World 2 unlock. Uses the Watcher only if you have approved it | Without this the game has no ending. It needs the canister, gear, bell mechanism and fragment approved |
| **C** | One small monster prototype: model for review, AI, combat | You asked for the prototype shown before integration |
| **D** | More monsters, pressure curve | |
| **E** | Boss prototype and phases, after you decide section 6 | The most at risk with three days |
| **F** | Score balancing, full run by keyboard and touch, polish | |

Realistic for 17 December: A, B and M are possible, and C probably. D, E and F are not, without
cutting corners that your own rules forbid (no placeholder models, test every feature). I would
rather tell you now than ship a half-built boss.

## 10. Performance and risks

- **Estimated cost.** A monster is a skinned mesh of up to 5,000 triangles, one or two draw calls,
  plus a brain that ticks about 20 times a second. Six in total, three awake, is small beside the
  existing 5,000 raindrops and 270 trees. Path queries share the navigator's 8 ms budget per frame.
  This is an estimate. I will measure frame time and update cost on this machine's GPU, and **I
  cannot claim anything about a phone** without testing on one.
- **Timer length.** The village is about 60 m across; the route between the three buildings,
  the generator and the church is about 200 m in straight lines, one minute at a walk. Ten minutes is
  therefore generous for travel and will be spent in the hunt, the fights and the bell. I will
  measure the best route with the navigation grid, not guess, and tune the bell's duration so that a
  careful player finishes with time to spare.
- **Saves.** Saves from before the canister and gear change start the level again (already
  stated). New facts default for older saves. A version bump is not needed.
- **Story.** Option B changes the bell scene by adding a step; option A changes it more.
- **Touch.** The clock, score and objective need to share the top and left edges with the existing
  panels at 844 × 390 and 667 × 375. I would shrink the left panels, not the buttons.
- **Sound.** Monster and boss sounds do not exist and would be muted like the Watcher's. No
  unapproved audio is added.

## 11. How I will test it

Unit tests for the clock, Game Over, scoring, monster states, boss phases, save validation and the
map data. Browser tests on a fresh production build, with keyboard and with emulated touch at
844 × 390 and 667 × 375: clock pause and expiry, death and Retry, Continue, monster wall sight,
boss damage, score anti-farming, map reveal, and a full run of the level. I will report counts and
say plainly that no human played it and no real phone was used, if that is still true.

## 12. Your decisions, and Stage A

Approved: boss option B; Retry restarts World 1 (timer and run score reset, best score and world
progress kept); the score table above with bandages at +50; model budgets (small monster 5,000
triangles, boss 15,000, maximums); build order A, B, M, C, D, E, F; the monster and boss designs
are **not** approved and need your look first; the touch Strike/Heavy layout 2 was approved on 15 December and is now on by default.

### Stage A: what is built

- `src/core/missionClock.ts`: 600 s, warnings at 300, 120, 60 and 30, urgency steps, clock text.
- The clock runs on the story's play time, which only advances while playing and after the opening,
  so pause, journal and the opening do not count and frame rate does not matter.
- Its own record (`mehdi.level01.clock`) is written each second and when the page is hidden, and
  Continue takes the larger of it and the save. Leaving the page already saved the game (the pause
  that hiding the page causes); the extra record covers a browser that kills the tab silently.
- Game Over (`over` phase) replaces the old "You fell" restart, for both causes. It drops the save,
  so there is nothing to continue; Retry is a new game. Best score and world progress are untouched.
- The HUD has the clock (top centre), the weapon (Steel pipe or Unarmed, only where the pipe is
  enabled), and the existing health, stamina, score, bandages and objective.
- Removed with it: the get-up point (`safe`), `fall()` and the `timesCaught` count, which a Game Over
  makes meaningless.
- Added to the story state: `foesDown` (monster ids; nothing fills it before Stage C), so the Game Over
  summary has its "Monsters defeated" line.

Not in Stage A, on purpose: the map button (it has nothing to open until Stage B).

### Stage B: what is built

- **Map** (`M` on a keyboard, a **Map** button in the top row on touch). It is drawn over the game
  and takes no touches; the clock, the monsters and the player carry on underneath. Closing it is the
  same key or button.
- **Drawn from the real data**: `BUILDINGS`, `CHURCH_TOWER`, the fountain, car and west gate, and the
  object positions in `SPOTS` and `PIPE_SPOT` (`levels/level01/mapData.ts`). The village has no
  separate roads (the whole square is cobbled), so none are drawn.
- **Reveals by exploration and clues**: the flashlight at the start; the radio once you have a light;
  the generator once the radio has spoken or you carry a part; what is inside House A, House B and
  the garage only after you have been inside (`explored` is saved); the key, door, note and rear gate
  as the story reaches them. Finished things stay, marked done.
- **Legend** (you, to find, done) under the map; on screens 900 px wide or more, an objectives panel
  beside it showing what is done and what is next, never what lies further ahead. The Journal shows
  the same list.
- **What it shows**: since Stage M, the fuel canister and gear (instead of the handle and switch), the
  bell rope once the church is open, and the key fragment once the bell has rung.

## 13. Stage M: the story now ends the approved way

Written 14 December 2026. Nothing is committed or pushed; `952d971` is untouched.

### What the player now does

1. Canister (garage workbench), gear (House B wall) and fuse (House A) replace the handle and the
   power switch. They install in the church generator exactly as before.
2. After the church is open, **the bell rope** hangs down the tower wall. **Pressing E does nothing;
   holding E (or the touch Use button) pulls.** A bar under the prompt fills in 8 seconds of
   unbroken pulling (`BELL.seconds` in `levels/level01/bell.ts`). Letting go or looking away stops
   the pull but keeps what is pulled. A blow knocks Mehdi off the rope for 1.2 seconds
   (`BELL.stagger`), also keeping what is pulled. The rope progress is saved.
3. When the bar is full the bell rings (+200, the bell objective), the Watcher stage becomes
   "repelled", and the key fragment appears on the altar.
4. Taking the fragment (+100, then +500 for the level) shows the four ending cards, one sentence each,
   4.5 s per card, over the dark church: "She is still alive." / "Seven worlds separate you." /
   "Find the seven fragments, Mehdi." / "But the Keeper knows you're coming." Then the Ending screen.
5. World 1 is marked complete when the fragment is taken, which unlocks World 2 on the Worlds
   screen. World 2 is not built, so that entry reads "Unlocked, Not built yet" and cannot be entered.

### Scoring now

Important finds (flashlight, the three generator components, the steel pipe, the key, the fragment)
+100; bandages +50; the radio and the note as secrets +100; objectives +200 (components installed,
power on, church open, bell rung); level +500. Dodge and stagger keep their ceilings. The best score
is now updated whenever a run ends, including Game Over from health or time, and keeps the highest
across all runs; Retry resets only the run's score and timer.

### Where Stage M differs from what you asked, or goes beyond it

- **The monster is not built.** With the Stage C and E models not approved, the story goes bell, then
  fragment. The step is already in the rules behind one switch: `BOSS.enabled` in
  `levels/level01/boss.config.ts`. When it is on, the fragment needs `bossDefeated`, and a "Defeat the
  monster" objective appears between the bell and the fragment. Unit tests cover both settings.
  Option B (the monster emerging from the collapsed side of the church) is therefore **not yet
  playable**.
- **The Watcher does not attack during the bell** in the normal game, because it is preview only
  (`?watcher`). The hold, stagger and keep rules work with any blow taken (tested with a direct strike).
  With `?watcher` the Watcher is repelled when the bell rings.
- **World 2 unlocks at the moment the fragment is taken**, not after the last ending card, so closing
  the page during the cards cannot lose it. Say if you want it only after the cards.
- **Old saves** made before this stage (with a handle or switch) are invalid and are dropped: there is
  no Continue for them; the level starts again.
- The rear gate no longer opens. Its collider is always shut; the way on is the fragment. The "escape"
  lines (`escape.1`, `escape.2`) are still in the dialogue file, unused.
- The bell, fragment and ending have **no sound** (unapproved audio stays muted): `church.bell` is
  wired to the bell ringing but off.
- "The bell tolls" is a HUD notice written by me, not an approved script line.
- The Ending screen's own words ("The first door has opened.", "Something lies beyond the village...")
  are untouched.

### Tests

Unit: `tests/unit/bell.test.ts` (rope rule, frame-rate independence, stagger, store flow, ending
cards and timing, scores, best score, world unlock) plus the updated story, map, interaction and
survival tests. Browser: `tests/e2e/bell.spec.ts` (hold, release, look away, blow, resume from a save,
the fragment, and touch at 844 × 390 and 667 × 375) and `tests/e2e/story.spec.ts`, which now plays
the whole level from the title screen to the Worlds screen by keyboard and by emulated multi-touch
at both sizes. All touch testing is emulated; **no real phone and no human played it.**

