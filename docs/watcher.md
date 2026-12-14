# The Watcher: pathfinding, behaviour and model

12 December 2026. The Watcher is **not in the playable game yet**: it waits for approval of how it looks.

## How to look at it

Start the dev server (`npm run dev`), then:

| What | Where |
|---|---|
| Model and all nine animations, turnable, with cross-fades | `/tools/watcher.html` |
| Standing in the village | `/?trial=watcher&clip=idle` (`wx`, `wz`, `wyaw` place it) |
| Still renders, animation sheet and video | `game_media/review/watcher/` |
| Pathfinding speed on any device | `/?navbench` (also works in the production build) |

## Implementation

| Part | File |
|---|---|
| Grid A*, 0.5 m cells, radius 0.35 m, smoothing checked against the real shapes | `src/core/navgrid.ts` |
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
| Height | about 2.2 m, stooped (tallest attack pose 2.33 m; doors are 2.4 m) |
| Triangles | 14,856 (limit 15,000), 4 draw calls |
| Skeleton | 40 bones, at most 4 per vertex |
| Textures | cloth 1024 × 1024 (colour 43 kB, normal 191 kB, roughness 18 kB); skin 512 × 512 (colour 14 kB, normal 77 kB) |
| File | 901 kB `watcher.glb`, meshopt and WebP |
| Clips | idle, walk, run, alert, investigate, attack, stunned, search, return |

## Test results

| Check | Result |
|---|---|
| Unit tests | 117 of 117 pass |
| Browser tests (full story by keyboard and by touch, on this computer's GPU) | 9 of 9 pass |
| Routes into every enterable building; 150 random trips | Every leg clear for the Watcher's size |
| Shut church door | No route in; opening it gives one |
| Line of sight, cone, range, crouching behind cover, hearing through walls, flashlight | Pass |
| Flare, push, melee, thrown object, cooldowns | Pass |
| Escape, search, return to patrol; at most one hiding place checked per search | Pass |
| Bell retreat, glimpse, farewell | Pass; none of them attacks |
| No teleporting over four minutes of play | Never faster than its chase speed, never inside an object |
| Fairness: an unseen, silent player in two different places | Identical behaviour |
| 30, 60 and 144 fps | Same events in the same order; final positions within 0.6 m |
| Compression | No clip moves the surface by more than 2 mm |
| Foot sliding | Planted feet: walk 1.29 (target 1.3), investigate 2.19 (2.2), run 4.25 (4.2), return 1.49 (1.5) m/s |

Pathfinding on this computer, in the browser: grid built in 27 ms, average route 0.85 ms, worst
3.9 ms, Watcher thinking 0.03 ms a frame. **Nothing has been measured on a phone.**

## Remaining limitations

**Not connected to the game.** After approval it still needs: drawing from the behaviour's position,
footstep noises from the player, a hit to do something (health and restart), and checkpoints.

**Player actions that do not exist yet.** It reacts to a flare, a push, a melee hit and a thrown
object, but there is no control for any of them, and no crouch. Melee was not part of the combat
proposal and no weapon has been added. There are no hiding places in the level.

**No sound**, so its warnings are only visual.

**The model**

- Up close in the flashlight the face can be made out: a gaunt, pale shape rather than a blank.
- The rags are flat strips and look it from very near.
- A few pale specks show where tears in the cloth let the background through.
- The cloth follows the bones; there is no cloth simulation, so a long stride can push a leg through.
- The attack spreads its arms about 2 m, wider than a 1.6 m house door, so the claws will pass
  through the frame there.
- The studio renders are brightened so the shapes can be judged. The village shots are as played.
