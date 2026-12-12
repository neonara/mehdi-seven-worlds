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
Runtime files live in `public/assets/` (the brief's tree, under Vite's served folder) and are referenced by asset ID through one registry. Level assets load after "New Game", never at page load. Source art stays in `game_media/` and is not shipped or committed.

## Frame

```
input hooks ──► input state ──► PlayerController.useFrame
                                  ├─ movement(input, yaw, dt) → desired displacement
                                  ├─ collision.moveWithCollision() → position (sub-stepped)
                                  └─ camera transform
```

## Debugging

`?debug` in the URL exposes `window.__game.getState()` (position, look, phase), used by the browser tests.

## Tool usage

- **Claude Code Game Studios** lives in `../my-game` and is not loaded in sessions started elsewhere. Its web-engine version pins and layout conventions were used as reference.
- **OpenGame** lives in `../opengame` and its MCP server is not registered. Its game workflow creates a separate Studio project, which the brief rules out, so only its handbooks (3C controls, asset sourcing, QA gates) are used.
