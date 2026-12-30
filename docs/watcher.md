# The Watcher: pathfinding, behaviour and model

14 December 2026. The Watcher's look and animations were **approved** that evening and it is **in the
normal game**: it shows itself once you carry one component and hunts from two. `?nowatcher` leaves
it out (used by tests that are about something else); `?watcher` is still accepted.

## How to look at it

Start the dev server (`npm run dev`), then:

| What | Where |
|---|---|
| Play with it | `/?watcher`: it shows itself once you carry one component and hunts from two |
| Model and all nine animations, turnable, with cross-fades | `/tools/watcher.html` |
| Model, animation sheet and warning stills (current) | `game_media/review/prototypes-12-14/` |
| Pathfinding speed on any device | `/?navbench` (also works in the production build) |

The model is `public/assets/characters/watcher.glb` (a copy of the approved
`game_media/trials/watcher/watcher.glb`, recorded in `public/assets/PROVENANCE.md`). The switch is
`ON_BY_DEFAULT` in `src/levels/level01/watcher/preview.ts`.

Review material for the approval: `game_media/review/watcher-approval-12-14/`.

## The pipe against the Watcher: Resolve (15 Dec 2026, replaces "Option B")

**Changed 30 Dec 2026, at the user's request.** Once all ten bugs are dead the player can freeze it for 5 s (G, or
Freeze on touch; 15 m, no wall between, 25 s to recharge; `WATCHER.freeze`), and running out of Resolve then kills it
for good (`StoryState.foesDown`). Frozen, it takes every blow in full. The HUD counts the hits left. A bazooka rocket
(600 points, `BAZOOKA`) takes 40 Resolve, or all of it if it meets the head (`BAZOOKA.headshot`, `watcherHead`). Until the last bug is dead, what follows holds as written.
The third weapon gained, whichever it is, brings it back at full Resolve, even from the dead, and sends it to the player
(`StoryState.watcherBack`, `WATCHER.back`). The bell still drives it off.

It is never killed in World 1. It has **Resolve** (100, cut into four segments of 25), and the pipe wears it
down until it is **driven off**. Every blow that reaches it (reach 2.5 m centre to centre, the swing's 2 m plus
its body) costs Resolve and shows. Numbers: `WATCHER.resolve`, `WATCHER.blow`, `WATCHER.melee`,
`WATCHER.counter`, `WATCHER.react`; the rules are `strike`, `knockBack` and `feelsBlow` in
`watcher/brain.ts`, and how it looks is `watcher/reaction.ts` and `watcher/look.ts` (`flashLook`).

- **Damage.** Light 10, heavy 16. A blow in the **counter window** does ×2: after a strike that *missed* you
  it stays open for 1.6 s (state "Recovering"), until its next wind-up starts. A blow it shrugs off (on raised
  claws it is braced against, on a break, or inside a stagger lock) only **glances**, for half.
- **Light blow.** Staggers it for 0.6 s (state "Staggered"), then it comes straight back. For 1.6 s after, light
  blows cannot stagger it again, only flinch it (so light clicking cannot hold it). On raised claws a light blow
  does not stop the strike: it lands, and you take the 35.
- **Heavy blow.** Staggers it for 1.2 s, ignoring the lock, and **stops a strike**. After that, its next
  2 strikes are **braced** (`melee.brace`): a heavy blow only glances them, so they must be dodged. This is what
  stops heavy clicking from winning: the dodge-then-counter loop is how you win.
- **Break.** A blow that takes Resolve across a segment line (75, 50, 25) holds it for 1.5 s, pushed back 1.2 m,
  scores the stun points (+150, at most 5 a run). While it is held, or while a light blow lands on raised claws,
  a blow cannot cross another line, so a segment is broken by a clean blow, not by hits it was guarded against.
- **Drive-off.** Resolve reaching 0 holds it 1 s and then it withdraws (below). It scores +300, at most 3 a run;
  the end screen's "Watcher driven off" counts them. It is not an escape.
- **Return.** After the withdrawal it comes back with half its Resolve (never less than it had), and the HUD says
  "It is coming back" until it next notices you.
- **Knockback.** Each blow that staggers or breaks it pushes it away from you (light 0.35 m, heavy 0.9 m,
  break and finish 1.2 m, over 0.12 s), stopping at walls.
- **On the Watcher.** Each blow bends it back along its spine (more for a heavy one), holds it nearly still for a
  few frames (hit-stop), and lights it for about a tenth of a second. The view dips and tilts for a moment
  (`player/kick.ts`; none with reduced motion). A blow it takes on you plays the arms' damage clip.
- **Words.** The warning box (`ui/Threat.tsx`) names the state for as long as it lasts: "It is listening", "It has
  seen you", "Dodge!", "Staggered", "Recovering", "Driven off", "It is coming back", with a four-segment Resolve bar.
  It keeps clear of the face, the touch buttons and the panels (`ui/placeWarning.ts`).
- The pipe reaches it by its body (0.45 m), not only its centre: `inSwing` in `core/combat/melee.ts`. A swing
  asks "did I hit?" for 0.1 s from its contact mark, so a Watcher that steps into reach a frame late is still hit.
- A blow on a Watcher that is withdrawing or not hunting is no contact: the arms do not stop on it
  (`watcherGuard`, read by `PipeControl.tsx`), and the "Driven off" label says why.

## It never just stands beside you (15 Dec 2026, night)

Reported: the Watcher came right up to the player and did nothing. What was found and changed:

- **Before the second component it is a glimpse, and the distant introduction is unchanged** (`watcherStage`: 1 of 3
  components = `glimpse`; it shows itself far off and leaves). The player's screenshot showed exactly that stage
  (objective "Search the houses", only the fuel canister carried).
- **The first close encounter is a fight (decision of 16 Dec).** Walk up to the glimpse Watcher within
  `WATCHER.glimpse.provoke` (8 m, with a clear line, not through a wall) and it turns on you: `Encounter.provoked`
  makes the stage `hunting` for this one fight, so it stops retreating, chases, shows the strike warning and
  attacks for real. The pipe staggers it and drives it off like any hunt. When it is driven off (or loses you),
  `fought` is set: it goes back to being a glimpse (walks to the nearest dark edge and leaves), and it does not
  provoke again. Combat never touches the story: no objective, item, part or door is completed by the fight. The
  story's own hunt still starts with the second component. It is never aggressive from the start of the level.
  Damage and Resolve numbers are unchanged.
- **A hunter that sees you but has no route** (its path search finds nothing, or it is wedged) used to stay in
  `chase` for good. It now presses in on you directly (`pressIn`), and if even that gets it nowhere and you are
  within claw reach, it winds up and strikes. Found by placing the Watcher inside a prop in a real browser run
  (a placement error, not a case the village scan produced).
- An `alert` that has run out (awareness back to 0, nothing sensed) goes back to its round instead of standing.
- Checked and found sound: 6,817 player positions across the village (0.75 m grid) with a hunter 7 m off,
  120 random 60-second runs with a moving, dodging, striking player, and a static player in every state at 0.9 to 2.5 m.
  A hunting Watcher always wound up within about 2 s of reaching you. Still by design: it does not notice a silent
  player 1.5 to 2 m beside or behind it while on its round, and after a drive-off it withdraws and holds for 9 s.

## Fight effects and weapon slots (15 Dec 2026, night)

All of this is presentation or opt-in; none of it changes the Resolve rules above.

- **Sparks.** A blow throws a short burst from the Watcher's chest towards you (`SPARKS` in `core/combat/config.ts`:
  light 8, flinch 4, heavy 16, break 26, finish 36; a third as many with reduced motion). Pure core in
  `levels/level01/impactSparks.ts`, drawn by `ImpactSparks.tsx`: round soft dots, additive, gone within 0.45 s, faded
  out as they near the eye. Combat only; there are no ambient particles.
- **Screen feedback** (`KICK`, `player/kick.ts`): a blow landed dips the view; heavy blows, breaks and drive-offs
  also tremble it and punch the field of view in (heavy 1.2 deg, break 2.2, finish 3; a blow taken 2). A break and a
  drive-off start a slow beat (0.18 s at 0.3 speed, 0.35 s at 0.2) in which only the Watcher's animation and the arms
  run slower. The rules keep real time: the beat is not slow-motion for the game. With reduced motion the kick,
  shake, field of view and beat are all off.
- **Combat events** (`levels/level01/combatEvents.ts`): swing, blow, windup, driven. The sparks and the sounds listen.
- **Sounds.** `action.swing`, `action.impact`, `watcher.hit`, `watcher.stunned`, `watcher.attack`, `watcher.retreat`,
  `player.hurt` and `player.death` are called from `audio/runtime.ts`. **None is in `APPROVED_SOUNDS`, so the game is
  silent for all of them** until the owner picks sounds from the listening sheet.
- **Weapon slots** (on by default since 16 Dec; `core/combat/loadout.ts`, `core/combat/arsenal.ts`,
  `levels/level01/loadout.ts`, `levels/level01/arsenal.ts`): three slots, keys 1, 2 and 3: 1 steel pipe, 2 handgun,
  3 assault rifle. A slot can be chosen only once its weapon is found (the pipe: `story.weapon`; the firearms: the
  arsenal, which the story never reads). The HUD shows the slot row, the one in hand lit and an unfound one a dash that
  flashes when asked for. Touch has a Switch button, shown only when two weapons are owned; the Strike and Heavy buttons
  are for the pipe and go while another weapon is in hand. Switching puts the weapon away (0.25 s, arms empty), then
  raises the next (0.45 s); it works while walking. Nothing can be swung in between. A change asked for during a swing is
  kept and made when the swing ends (a swing is never interrupted, and no new one starts meanwhile); one asked for during another change waits
  for it. **No firearm can be found in play yet** (no approved model, no pickup): tests find one through `?debug`'s
  `__arsenal`, and a firearm slot shows empty hands and fires nothing. The arsenal (found guns, ammunition, the weapon in
  hand) is saved with the checkpoint and validated on load; see docs/combat-expansion-audit.md section 1b.
- **Enemy roles** are not built: that needs new enemies and models, which need the owner's approval first.

## When it withdraws

A drive-off (or a shove, which is not wired in the game) no longer ends in a search at the same spot. When the
hold wears off the Watcher walks to the dark edge of the village that is farthest from you, taking the walk it
would really make: never one that brings it nearer to you than it is, and preferring one it can reach in
12 s. There it stands for 9 s, blind and deaf to you and out of reach of blows, then returns to its round and may
notice you again as usual. The withdrawal is not counted as an escape. `WATCHER.withdraw` holds the two times; the
state is `withdraw`, drawn with the existing run and idle clips. The bell still drives it away for good.

## In the game

| Part | File |
|---|---|
| What it is told about you, and what its actions do (lines, strikes, score) | `watcher/encounter.ts` |
| Drawing, animation, collision body | `WatcherView.tsx` |
| The on-screen warning, the only one there is while the game is silent | `ui/Threat.tsx` |

- A strike takes 35 health, so three bring you down. It then stays away for 6 s and has to find you.
- Dodging scores whether the dodge made you invulnerable or carried you out of reach.
- The first sighting stands somewhere out of your view, waits until you have looked, and tries
  again later if you never did.
- With the torch in hand, the beam draws back towards your eye when the Watcher is close, as it
  already does near a wall. From the lens it would light only a spot on its chest.
- Once it is near enough to strike it comes no nearer.
- The warning text ("Dodge!") is placed by `ui/placeWarning.ts` over or under the face, or beside
  it when neither fits, and is tested never to overlap it at three screen sizes.
- Fairness: the strike warning is 0.8 s; a heavy pipe blow on raised claws stops the strike unless it is braced
  (see above); a claw that lands first knocks Mehdi's swing away.
- Hitting it is part of the pipe. On desktop, left click is light and right click heavy; the click that
  takes the mouse back after a pause is not a swing. On a touch screen the Strike and Heavy buttons
  are on by default in the code (`TOUCH_ATTACK` in `src/player/arms/preview.ts`); whether that default
  is approved is still to be confirmed by the user.
- Not yet connected: hiding places (there are none), throwing something to distract it, stunning it
  with the light, and pushing it.

## Implementation

| Part | File |
|---|---|
| Grid A*, 0.5 m cells, radius 0.45 m, smoothing checked against the real shapes | `src/core/navgrid.ts` |
| Waypoint fallback and the switch to it | `src/core/navigator.ts` |
| States, stages, stuns, searching, hiding checks | `src/levels/level01/watcher/brain.ts` |
| Sight, hearing, flashlight | `watcher/senses.ts` |
| Patrol, entry, exit and waypoint positions | `watcher/posts.ts` |
| Every tunable number | `watcher/watcher.config.ts` |
| Clip choice and `AnimationMixer` cross-fades | `watcher/animator.ts` |
| Model, textures, skeleton and clips, all generated | `scripts/assets/watcher/build_watcher.py` |
| Compression, studio renders | `optimise_watcher.mjs`, `render_watcher.py` |

- Paths are recalculated when the target has moved 1.5 m, the next leg is blocked or it is stuck, at
  most four times a second. A target in plain sight needs no search.
- The grid is given up for the waypoints if it takes over 500 ms to build or eight queries average
  over 8 ms.
- The model is original work made by script, so it has no third-party licence.
- Nothing was added to the dependencies. Story and dialogue are unchanged.

### Model

| | |
|---|---|
| Height | about 2.2 m, stooped (tallest pose 2.27 m; doors are 2.4 m) |
| Width | at most 1.2 m in any animation (house doors are 1.6 m) |
| Triangles | 14,856 (limit 15,000), 4 draw calls |
| Skeleton | 40 bones, at most 4 per vertex |
| Textures | cloth 1024 × 1024 (colour 43 kB, normal 191 kB, roughness 18 kB); skin 512 × 512 (colour 14 kB, normal 77 kB) |
| File | 901 kB `watcher.glb`, meshopt and WebP |
| Clips | idle, walk, run, alert, investigate, attack, stunned, search, return |

## Clipping and doorway fixes (14 December)

| | Before | After |
|---|---|---|
| Widest point of the attack | 3.1 m | 1.15 m |
| Highest point of the attack | 2.59 m | 2.27 m |
| Search sweep, width | 2.1 m | 1.2 m |
| Claws ahead of its centre when running | 1.61 m | 1.12 m |
| Leg showing through the robe when running (average / worst) | 17% / 26% | 3% / 6% |
| Leg showing through the robe when walking (average / worst) | 7% / 14% | 1% / 4% |

The attack now raises the claws beside its head instead of spreading them.

Two later changes came from playing it with the pipe: the strike leans less, so its bowed head no
longer fills the lower screen; and the stagger is a recoil with the arms flung back, not hands over
the face.

## Tests

`tests/unit/watcher.test.ts`, `navigation.test.ts` and `encounter.test.ts` cover the behaviour;
`tests/e2e/watcher.spec.ts` plays it in the production build, including that every animation fits a
house door, by keyboard and on two emulated phone sizes. **Nothing has been tried on a real phone.**

## Remaining limitations

**No sound is on** for it: the calls exist but are muted until the sounds are approved, so its warnings are only visual.

**The model**

- Under the flashlight it was much paler and browner than in the studio renders. In the game its
  cloth, face and shine are now held back (`WATCHER.look`, applied by `watcher/look.ts`): measured, the
  figure is about a quarter darker than the ground behind it where before it was close to it. The
  hands stay lighter so that raised claws read. Judge it in the game.
- The rags are flat strips and look it from very near.
- A few pale specks show where tears in the cloth let the background through.
- The cloth follows the bones; there is no cloth simulation, so a little leg can still show through.
- Claws can still pass into a wall it faces closely: they reach up to 1.3 m ahead of its centre.
- You can walk up to 0.8 m from it, where it fills much of the view.

## Its sound (16 Dec 2026)

The owner turned on the Watcher and fight sounds (`audio/approved.ts`): growl, step, breath, investigate, chase,
attack, stunned, hit, retreat, plus the blow, swing, `player.hurt` and `player.death`. They had been wired but muted.
- **Presence** (`watcherSound.ts`, fed by `watcherSignal` in `encounter.ts`, drained in `runtime.ts`): steps as it
  walks (closer together when it runs), a growl every 11-25 s while it is quiet, breath within 9 m when it is not on
  you, and one voice for noticing (`investigate`), spotting (`chase`) and losing you (`investigate`).
- **Fight** (`runtime.ts` `onFight`, from the combat events): windup -> `watcher.attack`, blows -> `action.impact` and
  `watcher.hit` / `watcher.stunned`, driven off -> `watcher.retreat`. The brain's own windup, stunned and retreating
  events are filtered out of the presence sounds so nothing plays twice.
- Still off: `music.chase`, `player.heartbeat`, and every other unapproved sound. Not yet judged by ear in play.
- Test: `tests/e2e/watcher-sound.spec.ts` samples what really sounds in the browser with the real approval list.

## Bullets (16 Dec 2026)
A bullet from the handgun or rifle is a `{kind: 'bullet'}` stimulus. It records a flinch (`bullet: true`, damage 0) and
tells the sound and the sparks, and does nothing else: no Resolve lost, no stagger, no interruption of an attack, no
drive-off. It is only taken in the `hunting` stage. Tests: `tests/unit/watcher.test.ts` ("a bullet only shows") and
`tests/e2e/combat-expansion.spec.ts`.
