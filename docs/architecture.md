# Architecture

## Layers

```
src/
  core/      framework-free: config, collision, app store, input state
  player/    movement maths (pure) + one R3F controller + device input hooks
  levels/    level01: data (config) and scene components
  ui/        DOM React: screens, touch controls
  app/       App (phases) and GameCanvas (lazy loaded)
```

Rules:

1. **Rules never import React or three.** Collision, movement, progression and AI are plain TypeScript and run under Vitest in Node.
2. **Data drives geometry.** `level01.config.ts` describes buildings once; rendering and colliders are both derived from it, so what you see is what you bump into.
3. **Per-frame values never go through React state.** Input is a mutable object the controller reads in `useFrame`. The zustand store holds discrete things (app phase, later inventory and flags).
4. **The DOM owns UI, the canvas owns the world.**
5. Folders appear when their first code does. The brief's structure is the target; empty stubs are not created ahead.

## Decisions

### React Three Fiber
Greenfield React project, and the brief's suggested scene components map directly onto it. The frame loop stays imperative inside `useFrame`.

### No Rapier
The village is a flat plane with vertical walls. The player and the Watcher are circles; the world is rotated boxes and circles. That is about 80 lines, deterministic, unit testable, and the same shapes serve the Watcher's line of sight. Rapier would add a WASM download to mobile for capabilities the level does not use. Revisit if a later world needs slopes, stairs or dynamic bodies. Constraint this creates: **no steps** — interior floors are flush with the street.

### Assets
Runtime files live in `public/assets/` (the brief's tree, under Vite's served folder) and are referenced by asset ID through one registry. Level assets load after "New Game", never at page load. Source art and downloads stay in `game_media/` and are not shipped or committed; the processed files in `public/assets/` are committed. See `asset-integration.md` for the pipeline.

### Buildings are data
`levels/level01/structures.ts` describes every building as boxes and flat polygons, with no three.js. `villageGeometry.ts` merges them into one geometry per surface (one draw call each, UVs in metres so texel density is uniform). `level01.colliders.ts` takes the boxes marked `solid`. Doorways are gaps in the data, so the drawn opening and the walkable one cannot disagree. Tests walk through each door, flood-fill from the spawn, and check face winding and window placement.

### Props are data
`levels/level01/props.ts` lists every placement. Colliders come from the model bounds that
`scripts/assets/optimise.mjs` writes to `report.json`, so a replaced model changes its collider too.
`VillageProps.tsx` draws one instanced mesh per model part. Tests reject props overlapping walls or
each other, and flood-fill from the spawn to every story location.

### Lighting
A small fixed pool of point lights (`lightPool.ts`) moves to the light sources nearest the player and
fades between them; every lamp still has a glow. A fixed count means no shader recompiles while
walking. No shadows yet, so interiors also receive moonlight.

### Weather
Rain, splashes, mist and lamp halos are instanced GPU shaders (`weatherShaders.ts`); nothing is
updated per particle on the CPU. Drops under a roof (`ROOFS`) are culled in the vertex shader.

### Frame-rate independence
`core/clock.ts` splits each frame into steps of at most 1/60 s. Movement uses it, and the Watcher
must too. A frame longer than 0.25 s is cut to 0.25 s, so below 4 fps the game runs slow instead of
letting things jump through walls.

### Quality
`core/quality.ts` holds three profiles (resolution, anti-aliasing, detail maps, light count, rain,
mist, trees, ferns). Auto picks one from the GPU name, touch and memory, and steps down if the frame
rate stays under 28. Software rendering is limited by pixel cost, so the low profile mainly cuts
resolution and material work. `core/gpu.ts` reports a missing WebGL before loading starts.

## Frame

```
input hooks ──► input state ──► PlayerController.useFrame
                                  ├─ clock.simulate(delta, step), then per step:
                                  ├─ movement(input, yaw, dt) → desired displacement
                                  ├─ collision.moveWithCollision() → position (sub-stepped)
                                  └─ camera transform
```

## Debugging

`?debug` in the URL exposes `window.__game` (`getState`, `setPose`) and `window.__renderStats()` (draw calls, triangles, renderer), used by the browser tests and `tools/measure.mjs`.

## Tool usage

- **Claude Code Game Studios** lives in `../my-game` and is not loaded in sessions started elsewhere. Its web-engine version pins and layout conventions were used as reference.
- **OpenGame** lives in `../opengame`. Its MCP server is used read-only, as an asset discovery catalog. Its game workflow creates a separate Studio project, which the brief rules out.
- **Blender** 5.2 LTS in `~/.local/opt/` is used headless by the asset pipeline for shapes meshoptimizer damages.

## Story

`levels/level01/story/story.ts` holds the rules as pure functions over a small set of facts; prompts,
the objective and the Watcher's stage are derived. `store.ts` adds dialogue timing
(`core/dialogue.ts`), checkpoints and the play clock. `interactables.ts` places each story object and
picks the one the player faces; walls block reach. `level01.colliders.ts` returns the colliders for
the current state of the church door and rear gate. Spoken lines are in `src/data/level01.dialogue.json`.
