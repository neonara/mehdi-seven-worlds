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

## Light blows stagger, heavy blows drive it off (Option B, 15 Dec 2026)

- A **light** pipe blow only staggers it: it reels for 0.6 s (the stunned clip, cut short) and comes
  straight back at you. It scores nothing.
- A **second light blow within 4 s** of the first stuns it for 1 s, and a **heavy** blow stuns it for
  1.8 s. Either drives it off (below) and scores the stun points (+150, at most 5 a run).
- Numbers: `WATCHER.melee` (`stagger`, `followUp`, `stun`); the rule is `react` and `feelsBlow` in
  `watcher/brain.ts`.
- The pipe reaches it by its body (0.45 m), not only its centre: `inSwing` in `core/combat/melee.ts`.
- A blow it would not feel (already stunned, in its guard, pulling back, or not hunting) is no contact:
  the arms do not stop on it (`watcherGuard`, read by `PipeControl.tsx`).

## After a stun it withdraws

A stun (heavy 1.8 s, or a second light blow at 1 s) no longer ends in a search at the same spot. When it wears off the
Watcher walks to the dark edge of the village that is farthest from you, taking the walk it would
really make: never one that brings it nearer to you than it is, and preferring one it can reach in
12 s. There it stands for 9 s, blind and deaf to you and out of reach of more stuns (so a stun cannot
be farmed for points), then returns to its round and may notice you again as usual. The withdrawal is
not counted as an escape. `WATCHER.withdraw` holds the two times; the state is `withdraw`, drawn with
the existing run and idle clips. The bell still drives it away for good.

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
- Fairness: the strike warning is 0.8 s; the guard after a stun is 2 s (a stagger has none, its
  follow-up always counts); a heavy pipe blow on raised claws stops the strike regardless; a claw that
  lands first knocks Mehdi's swing away.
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

**No sound**, so its warnings are only visual.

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
