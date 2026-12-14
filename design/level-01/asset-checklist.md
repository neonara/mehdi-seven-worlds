# Level 1 Asset Checklist (Stage 1)

Status: **approved with conditions**, 2026-12-12:

- Only P0 Poly Haven models and textures are downloaded. No P1 assets. No rain audio until options
  have been reviewed.
- Ordinary props stay at 2k triangles. 15k only for held or hero assets approved one by one.
- Grab3D truck: isolated visual trial only (`game_media/trials/`), not in the game.
- No MPFB2 and no final character modelling until the workflow and test renders are reviewed.

The tables below are the proposal as approved. Where the conditions or results differ, the manifest
(`scripts/assets/manifest.mjs`) and `scripts/assets/report.json` are authoritative: every prop,
including the gate and door, shipped at 2k or less.

Priority: **P0** needed for M2 (environment), **P1** M3–M4 (interaction and puzzle), **P2** M5 onwards,
**P3** optional.

## 0. Audit of what the project has

| Item | Referenced by | State |
|---|---|---|
| `public/assets/ui/village-gate.webp` | `src/core/assets.ts`, `App.tsx` | In use. Only shipped asset |
| Cobblestone canvas texture | `VillageGround.tsx` | Placeholder, replaced by `T_Cobble` |
| Buildings, fountain, car, gate | `VillageBlockout.tsx` | Blockout |
| Cone trees | `VillageForest.tsx` | Placeholder |
| `game_media/` (37 PNGs) | not shipped | Reference only. No models, textures or audio |

Removed: the Poly Haven `vintage_flashlight` test files (a red box lamp). No code referenced them and
all five checksums matched the source.

## Licence evidence

| Source | Licence as stated | Evidence |
|---|---|---|
| Poly Haven | CC0 | https://polyhaven.com/license |
| Grab3D | CC0 | https://grab3d.com/license |
| 3DAssets.dev | CC0 1.0, no attribution | https://3dassets.dev/license |
| Quaternius | CC0 (per pack page) | https://quaternius.com/packs/universalanimationlibrary.html |
| OpenGameArt | per item, listed below | item page |
| MakeHuman / MPFB2 | core assets CC0, code GPL/AGPL | https://static.makehumancommunity.org/about/license.html |

MakeHuman community (third-party) clothes and skins have their own licences. Use core assets only.

## 1. Available and usable

Delivered as one GLB (textures embedded) under `public/assets/<folder>/`. "Size" is from Poly Haven
metadata (width × depth × height as listed). Source page: `https://polyhaven.com/a/<id>`. All CC0.
Judged from preview thumbnails only: topology, pivots and separable parts are unchecked until download.

### Models

| P | Project file | Source id | Size (m) | Tris now → target | Use |
|---|---|---|---|---|---|
| P0 | `environment/ENV_DoorChurch.glb` | large_castle_door | 2.01×0.34×2.97 | 12.6k → keep | church door |
| P0 | `environment/ENV_GateRear.glb` | large_iron_gate | 2.95×0.10×2.93 | 38.1k → keep (thin bars decimate badly) | rear exit |
| P0 | `props/PROP_StreetLampPost.glb` | street_lamp_01 | 0.70×0.39×3.87 | 30.6k → 5k | streets |
| P0 | `props/PROP_StreetLampWall.glb` | street_lamp_02 | 0.39×0.81×1.68 | 20.3k → 4k | house walls |
| P0 | `props/PROP_Barrel.glb` | wine_barrel_01 | 0.74×0.76×0.87 | 10.8k → 2k | cover |
| P0 | `props/PROP_CrateA.glb` | wooden_crate_02 | 1.17×0.53×0.46 | 5.2k → 2k | cover |
| P0 | `props/PROP_CrateB.glb` | wooden_crate_01 | 0.83×0.41×0.35 | 6.6k → 2k | garage |
| P0 | `props/PROP_Table.glb` | wooden_table_02 | 1.13×0.71×0.80 | 196 | houses |
| P0 | `props/PROP_TableLong.glb` | WoodenTable_01 | 1.80×0.66×0.55 | 952 | nave, note table |
| P0 | `props/PROP_Chair.glb` | painted_wooden_chair_02 | 0.64×0.66×1.26 | 1.2k | houses |
| P0 | `props/PROP_Shelf.glb` | wooden_bookshelf_worn | 1.37×0.58×2.06 | 10.1k → 2k | interiors |
| P0 | `props/PROP_Cabinet.glb` | painted_wooden_cabinet | 1.20×0.62×1.18 | 2.2k | interiors |
| P0 | `props/PROP_Pew.glb` | painted_wooden_bench | 1.17×0.50×0.89 | 630 | church (recolour dark) |
| P0 | `props/PROP_Candle.glb` | wooden_candlestick | 0.10×0.10×0.22 | 3.3k → 1k, textures to 256 px | light source |
| P0 | `props/PROP_Lantern.glb` | wooden_lantern_01 | 0.22×0.24×0.53 | 8.3k → 3k | light source |
| P0 | `props/PROP_Frame.glb` | standing_picture_frame_01 | 0.20×0.10×0.25 | 1.6k | photos (replace picture) |
| P0 | `props/PROP_Bucket.glb` | wooden_bucket_01 | 0.37×0.34×0.55 | 5.1k → 1.5k | dressing |
| P0 | `environment/ENV_Fern.glb` | fern_02 | 1.97×1.72×0.43 (set) | 6.2k → 1.5k | forest edge |
| P1 | `props/PROP_Flashlight.glb` | small_plastic_torch | 0.10×0.23×0.06 | 13.3k → 8k (held) | recolour yellow → black, as in the references |
| P1 | `props/PROP_Radio.glb` | vintage_radio_transceiver | 0.62×0.42×0.43 | 42.4k → 15k | House A |
| P3 | `props/PROP_Toolbox.glb` | metal_toolbox | 0.40×0.29×0.35 | 14.2k → 2k | garage |

### Textures (P0)

1k JPG albedo, OpenGL normal and ARM from `https://polyhaven.com/a/<id>`, saved as
`textures/T_<Name>_{albedo,normal,arm}.webp`, ≤1024 px.

| Name | Source id | Tile (m) | Use | Raw MB |
|---|---|---|---|---|
| T_Cobble | cobblestone_floor_04 | 4 | streets | 1.6 |
| T_StoneWall | rustic_stone_wall_02 | 3 | houses, boundary walls | 2.7 |
| T_StoneBlock | stone_brick_wall_001 | 3 | church, tower, gate | 0.8 |
| T_Plaster | plastered_stone_wall | 3 | house upper walls | 2.4 |
| T_Slate | roof_slates_03 | 3 | roofs | 2.3 |
| T_Planks | weathered_brown_planks | 2 | doors, beams, floors | 0.7 |
| T_Mud | brown_mud_leaves_01 | 4 | forest ground | 3.7 |
| T_Rust | rusty_metal_02 | 2 | generator, car, metalwork | 1.1 |
| T_Flagstone | monastery_stone_floor | 3 | church floor | 2.5 |

Tile sizes are starting values to tune in game.

### Trial item (keep only if it holds up in a night render)

| P | Project file | Source | Details | Concern |
|---|---|---|---|---|
| P0 | `props/PROP_Car.glb` | https://grab3d.com/models/vehicles/vintage-truck/ | CC0, GLB 1.6 MB, 19.7k tris, 1.98×5.44×2.02 m (as listed) | Coral, toy-like shapes. Needs dark rusty materials. Cab interior unchecked |

### Audio

| P | Project file | Source (OpenGameArt, CC0 on page) | Use |
|---|---|---|---|
| P2 | `audio/AMB_Rain.ogg` | /content/rain-loopable (Ylmir) | rain loop |
| P2 | `audio/AMB_Thunder.ogg` | /content/rain-long-thunder (WuxiaScrub) | thunder |
| P2 | `audio/AMB_Night.ogg` | /content/rain-and-thunders (kindland) | night bed |

Not listened to. Loop points and quality need an ear check.

## 2. Available but unsuitable

| Candidate | Reason |
|---|---|
| Poly Haven `covered_car` | Tarp covered, cannot hold the flashlight |
| Poly Haven `signal_flashlight`, `pastic_torch_6v` | Box lamp and large lantern torch, not the hand torch in the references |
| Poly Haven `portable_generator` | Modern, and 0.8 m against a 2 m church generator |
| Poly Haven `Barrel_01`, `barrel_03` | Modern steel drums, one with a hazard label |
| Poly Haven pines, stumps, rock sets | 20k–100k tris, too heavy to repeat |
| 3DAssets.dev knife switch, fuse, brass key, fountain | Flat untextured low-poly, clashes with PBR assets |
| Grab3D lever switch, key ring | Pastel toy look |
| Quaternius Medieval Village MegaKit | Good kit, but bright stylised fantasy. Usable only if the whole art direction changes |
| OpenGameArt `monk` (CC0) | Cheerful round monk, idle only. Not the Watcher |
| OpenGameArt `low-poly-fps-rifle-and-hands` (CC0) | Low-poly, built around a rifle |
| Catalog entries marked "Royalty Free" | Not CC0 |
| `game_media/Screenshot From …` | Other people's work |

## 3. Missing / custom required

Nothing suitable and CC0 was found for these in the sources searched.

| P | Project file | Target | Use | Proposed route |
|---|---|---|---|---|
| P0 | `environment/ENV_House_{A,B,C,South}.glb` or code modules | ≤8k each; sizes in `assets.csv` | village | Modular kit in code with the textures above |
| P0 | `ENV_Garage` | ≤8k, 11×9×5 m | handle | same kit |
| P0 | `ENV_Church_{Exterior,Interior}` | ≤8k each, 11×17×10 m, tower 19 m | landmark, note | same kit |
| P0 | `ENV_Gate_West` | ≤8k, 8×2×6 m | arrival | same kit |
| P0 | `ENV_Fountain` | ≤4k, radius 2.6 m | landmark | code (lathe geometry) |
| P0 | `ENV_Pine` | ≤1k, 6–10 m, instanced | boundary | code, layered needle cards |
| P0 | `PROP_RoadSign` | ≤300, 2 m | west gate | code |
| P1 | `props/PROP_Generator.glb` | ≤8k, 2×1.2×1.4 m | puzzle | custom |
| P1 | `props/PROP_Fuse.glb` | ≤800, 0.15 m | component | custom |
| P1 | `props/PROP_GeneratorHandle.glb` | ≤800, 0.45 m | component | custom |
| P1 | `props/PROP_PowerSwitch.glb` | ≤1.5k, 0.3×0.4×0.15 m, separate lever node | component | custom |
| P1 | `props/PROP_ChurchKey.glb` | ≤800, 0.18 m | key | custom |
| P1 | `props/PROP_Note.glb` | ≤200 | story | custom, on `PROP_TableLong` |
| **P1** | `characters/CHAR_Mehdi_FirstPerson.glb` | ≤8k, rigged; `Idle`, `Walk`, `Hold`, `Interact`; navy scrubs, black watch on left wrist | first person | see below |
| **P2** | `characters/CHAR_Watcher.glb` | ≤15k, ~2.2 m, rigged; `Idle`, `Walk`, `Run` | enemy | see below |
| P2 | `audio/SFX_*.ogg` | footsteps, doors, pickups, radio, generator, Watcher | feedback | not yet researched |
| P2 | `audio/AMB_{Wind,Forest,Bell}.ogg`, `MUS_*.ogg` | loops and cues | mood | not yet researched |
| P3 | `audio/VO_Caretaker_*.ogg` | radio lines | story | your own recording; subtitles work without it |
| P3 | `characters/CHAR_Mehdi.glb` | ≤15k | cutscene | recommend cutting from Level 1 |

### Arms and Watcher

Both need Blender (free, not installed; would go in a user folder, not system wide).

- **Arms, preferred:** MPFB2 body with core CC0 assets, keep the forearms and hands, add sleeves and
  watch, rig and animate by script.
- **Arms, fallback:** OpenGameArt `fps-arms-rigged-only` (para, CC0, ~8k tris, `.blend`/`.fbx`,
  rigged, no animation). Needs the same clothing, watch, animation and export work.
- **Watcher:** MPFB2 body with stretched proportions, custom hood and cloak, clips keyframed or
  retargeted from the Quaternius Universal Animation Library (CC0). There is no reference art.

Scripted character work may not reach the quality of the reference art. Each model gets rendered
previews for approval before it enters the game. No placeholder geometry ships as the final version.

## Budgets and payload

- `docs/asset-integration.md` caps props at 2k tris. Proposed: held and hero props ≤15k, repeated
  dressing ≤2k (≤5k for lamps and lanterns), single-instance gate and door as sourced.
- Raw 1k downloads total about 70 MB (textures ~18 MB, models ~52 MB). Target ≤25 MB shipped, using
  meshopt, WebP and 512 px textures on small props. Not yet measured.
- `assets.csv` names KTX2 textures. Proposed: WebP first, KTX2 only if mobile memory requires it.
- Tools needed: `@gltf-transform/cli` and `meshoptimizer` as dev dependencies.

## M2 stages (after approval)

| Stage | Content | Check |
|---|---|---|
| 2A | Fetch script (checksums, provenance), optimise, asset registry with missing-asset report | unit tests, every file loads |
| 2B | PBR textures on ground and blockout | screenshots, payload size |
| 2C | Modular kit: houses, garage, church, west gate, with matching colliders | walk every doorway |
| 2D | Props, lamps, fountain, forest, car, rain and fog, quality levels | screenshots, draw calls, FPS |

## Stage results (2026-12-12)

- `PROP_Candle` (wooden candlestick) excluded: 213k triangles as downloaded. Lanterns cover the
  candle light. Its row above is superseded.
- Rear gate kept at 2k triangles.

### Truck (trial, not integrated)

Grab3D "vintage truck", CC0 (https://grab3d.com/license),
https://grab3d.com/models/vehicles/vintage-truck/, downloaded 2026-12-12, source SHA-256 starts
`091e5489`. Repainted with Poly Haven `rusty_metal_02` (CC0), reduced to 14,919 triangles, 0.40 MB:
`game_media/trials/vintage-truck/truck-15k.glb`. If approved: hero asset at 15k, scale 0.9, and the
car collider changes from 1.9 × 4.4 m to about 1.8 × 4.9 m.

### Rain audio options (not integrated)

Measured with ffmpeg; nobody has listened to them yet. All from https://opengameart.org/content/...

| File | Page | Licence on page | Length | Loudness | Finding |
|---|---|---|---|---|---|
| loop 3 | rain-loopable (Ylmir) | CC0 | 45 s | -22 LUFS | steadiest, cleanest join: recommended bed |
| loop 1 | rain-loopable | CC0 | 27 s | -18 LUFS | more hiss, 2 dB step at the join |
| loop 2 | rain-loopable | CC0 | 26 s | -13 LUFS | heavier and louder |
| loop 4 | rain-loopable | CC0 | 38 s | -31 LUFS | very quiet drizzle |
| rain-thunder | rain-long-thunder (WuxiaScrub) | CC0 | 44 s | -20 LUFS | one strike at 21.5 s: cut as a one-shot |
| Dark Rainy Night | rain-and-thunders (kindland) | CC0 | 279 s, 6.8 MB | -20 LUFS | starts from silence, peaks above 0 dBFS |
| window loop | rain-on-window-loop (alxl) | lists CC-BY 3.0/4.0, OGA-BY and CC0 | 11 s | -17 LUFS | short; mixed listing |

Listening page: `game_media/review/m3/audio/listen.html`.
