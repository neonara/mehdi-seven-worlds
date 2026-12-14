# Open-source repository evaluation

12 December 2026. Evaluation only: nothing was installed, and no dependency or source file changed.
The task mentioned ten repositories and listed seven; these are the seven.

## Verdict

**Add nothing before 17 December.** One of the seven (meshoptimizer) is already in the game and should
stay. None of the other six solves a problem we have in Level 1 at a price worth paying.

The two real gaps are content, and none of these projects fills them: **there is no Watcher model or
animation, and no first-person arms.**

The one technical task ahead is Watcher pathfinding. A small grid A* over our existing collision
shapes covers it with no dependency.

## Our stack, for reference

React 19, TypeScript, three.js 0.187, React Three Fiber, zustand. Flat ground, no steps, rotated-box
and circle collision (`src/core/collision.ts`, 116 lines, unit tested). The built JavaScript is about
**355 kB gzipped**; the sizes below are compared with that.

## Compatibility table

| Project | What it is | Licence | Works with our stack? | Extra download (gzipped) | Verdict |
|---|---|---|---|---|---|
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | Mesh simplification and compression | MIT | Yes, already in use | none | **Keep** |
| [recastnavigation](https://github.com/recastnavigation/recastnavigation) | Navigation mesh and pathfinding (C++) | Zlib | Yes, through [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) (WASM, MIT, has a three.js helper) | about 210–260 kB (+60–75%) | Not now |
| [ozz-animation](https://github.com/guillaumeblanc/ozz-animation) | Skeletal animation runtime (C++17) | MIT | No JavaScript binding; we would write one | not measurable, we would build it | Reject |
| [Effekseer](https://github.com/effekseer/Effekseer) | Particle effect editor and runtimes | MIT | Yes, through [EffekseerForWebGL](https://github.com/effekseer/EffekseerForWebGL), with render-loop work | about 410 kB (more than doubles) | Reject for Level 1 |
| [FastNoise2](https://github.com/Auburn/FastNoise2) | SIMD noise library (C++17) | MIT | Compiles to WASM; no official JavaScript binding | not measured, we would build it | Reject |
| [JoltPhysics](https://github.com/jrouwe/JoltPhysics) | Rigid-body physics (C++) | MIT | Yes, through [JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js) (WASM) | about 880 kB (2.5 times all our JavaScript) | Reject |
| [material-maker](https://github.com/RodZill4/material-maker) | Desktop texture authoring tool, built on Godot | MIT | As an offline tool only; its textures would enter our pipeline as images | none in the game | Optional, later |

Sizes are `gzip -9` of the published files, before any tree shaking. All seven repositories are active
and none is archived; all licences allow our use.

## Project by project

### 1. meshoptimizer — keep

- **Now:** `scripts/assets/optimise.mjs` simplifies and compresses every model, and the game decodes
  them with the `meshopt_decoder` that ships with three.js. Blender takes over where simplification
  damaged a shape (the gate and the barrel, for example).
- **Requirements:** none new.
- **Benefit and cost:** high benefit, already paid. It matters for all seven worlds.
- **Action:** send every new model through the same script. Check the Watcher by eye after
  simplification: a skinned mesh can deform badly even when the still model looks right.
- **Simpler alternative:** none needed.

### 2. recastnavigation — not now

- **What it offers:** Recast builds a navigation mesh, Detour finds paths on it, DetourCrowd moves
  groups.
- **Requirements:** WASM loaded asynchronously, triangle geometry generated from our collision boxes,
  and regeneration or a separate layer when the church door or gate changes state.
- **Benefit and cost:** built for slopes, stairs, multiple floors and crowds. We have one pursuer on
  flat ground. The cost is download size and a second description of the world to keep in step.
- **Simpler alternative (measured):** grid A* at 0.5 m over the 110 existing colliders, Watcher radius
  0.35 m, run in a temporary folder on this computer:

  | Measure | Result |
  |---|---|
  | Grid | 138 × 138, 16,207 cells reachable from the spawn |
  | Build, once | 266 ms |
  | Path, median of 500 random pairs | 0.41 ms |
  | Path, 99th percentile / worst | 3.5 ms / 6.5 ms |
  | Unreachable pairs | 0 |

  A phone will be slower; I have not measured one. The Watcher needs a new path only a few times a
  second, and the grid can be built on the loading screen.
- **Also available:** [three-pathfinding](https://github.com/donmccurdy/three-pathfinding) (MIT, about
  4 kB) needs a hand-made navigation mesh. The recast-navigation-js README points to
  [navcat](https://github.com/isaac-mason/navcat), a pure JavaScript version of the same algorithms;
  I did not evaluate it.
- **Level 1:** no. **Later:** yes, if a world has stairs, slopes or bridges over paths.

### 3. ozz-animation — reject

- **What it offers:** fast sampling and blending of skeletal animation, with a converter from glTF.
- **Requirements:** Emscripten (not installed here), a hand-written JavaScript binding, a conversion
  step, and copying bone poses from WASM into three.js every frame.
- **Benefit and cost:** its strength is many characters. We have one Watcher. It supplies no rigs or
  animation clips, which are what we are missing.
- **Simpler alternative:** three.js already has what we need: `AnimationMixer` with `crossFadeTo` and
  weights for idle / walk / run blending, additive clips, `SkeletonUtils`, and `CCDIKSolver` if a hand
  has to reach an object.
- **Level 1 and later:** no.

### 4. Effekseer — reject for Level 1

- **What it offers:** artist-made particle effects from a desktop editor, played by a WebGL runtime.
- **Requirements:** a WASM runtime added by script tag (I found no npm package under the names I
  tried), taking over React Three Fiber's render step, calling `renderer.resetState()` every frame
  because it shares our WebGL context, and shipping effect files and textures. A newer
  [EffekseerForWeb](https://github.com/effekseer/EffekseerForWeb) is being written, so the current
  package is about to be replaced.
- **Benefit and cost:** good for spells or boss effects. The generator needs sparks, an exhaust puff
  and a light flicker.
- **Simpler alternative:** our rain and mist are already instanced GPU shaders
  (`weatherShaders.ts`). Sparks and smoke are one more draw call each in the same style.
- **Level 1:** no. **Later:** possibly, if a finale needs elaborate magic effects.

### 5. FastNoise2 — reject

- **What it offers:** very fast noise generation through node graphs, with a web version of its editor.
- **Requirements:** our own Emscripten build and binding (official bindings are C#, Rust, Java and
  Unreal).
- **Benefit and cost:** built for generating large volumes of noise, such as voxel or open-world
  terrain. Our ground is flat and authored.
- **Simpler alternative:** `ImprovedNoise` and `SimplexNoise` are already in three.js; material
  variation can be noise in the shader. Its README recommends
  [FastNoise Lite](https://github.com/Auburn/FastNoiseLite) for basic needs.
- **Level 1:** no. **Later:** only for a large generated landscape.

### 6. JoltPhysics — reject

- **What it offers:** full rigid-body physics, character controllers, deterministic simulation.
- **Requirements:** WASM loaded before play; replacing our collision, movement and line-of-sight code.
  Its multithreaded builds would also need cross-origin isolation headers on the host.
- **Benefit and cost:** nothing in Level 1 falls, rolls or stacks. This is a major architecture change
  with the largest download of the seven. `docs/architecture.md` already decides against a physics
  engine for the same reason.
- **Simpler alternative:** what we have. If a later world needs slopes, three.js includes `Capsule`
  and `Octree` collision examples, worth trying before any engine.
- **Level 1:** no. **Later:** only if a world's puzzle depends on real physics.

### 7. material-maker — optional, later

- **What it offers:** node-based procedural textures and model painting.
- **Requirements:** a desktop application (about 99 MB on Linux). It is not a Godot plugin and does
  not change our project; export settings need checking before we rely on it.
- **Benefit and cost:** useful if a later world needs a surface we cannot find, such as runes or
  stylised stone. No runtime cost beyond the textures. It costs authoring time.
- **Simpler alternative:** the Poly Haven CC0 materials already in the game.
- **Level 1:** no. **Later:** possibly.

## Your six priorities

| Priority | Best route | From these repositories |
|---|---|---|
| Watcher navigation | Grid A* plus our line of sight (`segmentHitsBox`), path smoothing, a few authored patrol points | nothing |
| First-person arms and character animation | Arms are on the current plan's cut list. If you want them back: MPFB2 or the CC0 arms already noted in the asset checklist, animated with `AnimationMixer`. Needs your approval | nothing |
| Animation blending | `AnimationMixer` | nothing |
| Generator and environment effects | Instanced shaders, as for rain | nothing |
| Terrain and materials | Existing CC0 materials | material-maker, later at most |
| Optimisation and performance | Current pipeline, quality tiers, a real-phone test | meshoptimizer (already in) |

## Integration risks

| Risk | Applies to | Mitigation |
|---|---|---|
| Time: five days to the 17th, and the Watcher, sound and phone test are still open | any new library | Add none before the 17th |
| WASM on a phone: more download, memory and startup time, and a new way to fail on iOS | recast, Jolt, Effekseer, ozz, FastNoise2 | Require a phone measurement before adopting any |
| Two descriptions of the world drifting apart | recast, Jolt | Derive everything from the collider data |
| Own C++ toolchain to maintain for two years of worlds | ozz, FastNoise2 | Prefer published packages |
| Shared WebGL state corrupting the render | Effekseer | Trial on a branch first |
| Grid A* slower on the phone than expected | our own code | Nearby-collider lookup when building; limit path requests; authored waypoints as fallback |
| Textures or presets with their own licences | material-maker | Check each one and record it in `PROVENANCE.md` |

One finding outside the seven: the built game has no licence notices for the code it ships (three.js,
React, the meshopt decoder and so on), which MIT licences ask for. A short third-party notices file
linked from the title screen would settle it.

## Staged proposal

| Stage | When | Work | New dependencies |
|---|---|---|---|
| 1 | by 14 Dec (plan stage S4) | Grid A* in `src/core/`, unit tested; Watcher states tested at 30 / 60 / 144 fps; Watcher animation with `AnimationMixer` once the model is approved | none |
| 2 | 15–16 Dec (S5–S7) | Generator effects with instancing, sound, licence notices, real-phone and computer playthrough | none |
| 3 | after the birthday, before World 2 | Move pathfinding, animation state and effect emitters into shared modules once a second world shows what is common | none |
| 4 | when a world's design calls for it | Trial one library on a branch: recast (stairs or floors), Effekseer (spectacle), Jolt (physics puzzle), with a measured phone budget | one at a time, with your approval |

The stage 1 change to plan: the audit proposed a hand-placed waypoint graph. A grid built from the
colliders is less work per world and cannot fall out of step with the map. It does not change the
architecture.

## Limits of this evaluation

- I read each project's README and licence, and weighed published packages. I did not run any of the
  third-party libraries.
- Frame costs of the libraries are not measured. Download sizes and our own pathfinding times are.
- Nothing here was measured on a phone.
