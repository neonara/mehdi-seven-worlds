# Level 1 — Forgotten Village: Level Design

Geographic source of truth: `game_media/Foggy Midnight Village Map.png`.
Axes: +X east, −Z north, Y up. Units are metres. Playable area about 72 × 68.
The live numbers are in `src/levels/level01/level01.config.ts`; change them there.

## Layout (read from the map)

| Place | x, z | Role |
|---|---|---|
| Fountain | 0, 0 | Landmark, journal discovery |
| West gate (spawn) | −29.5, 4 | Arrival |
| Abandoned car | −24, 11 | Flashlight |
| House A | −10, −14 | Radio, fuse |
| House B | −4, −28 | Power switch |
| House C | −15, 11 | Optional discovery, hiding place |
| South house | 1, 22 | Set dressing, hiding place |
| Garage | 27, 6 | Generator handle |
| Church | 14, −16 | Generator (side), key, note |
| Rear gate | 24, −30 | Exit to the forest path |
| Far light | 34, −37 | Final shot (the lit structure in the map's north-east corner) |

### Differences from the brief's coordinate table

The map puts the gate and car in the **west**, the church **north-east** of the fountain and the
garage **east**. The brief had spawn due south and the church due north. The brief also says the
approved layout wins, so this follows the map. House B moved because the church occupies north-east.

## Flow

```
Gate ─► Car (flashlight) ─► House A (radio, fuse) ─► Garage (handle) ─► House B (switch)
                                   └──────── Watcher patrols the main street ───────┘
     ─► Church side (generator) ─► Church door (key) ─► Nave (note) ─► Rear gate ─► Forest
```

The three components can be collected in any order. The order above is the suggested one.

## Pacing

Critical path is roughly 170 m, about 55 s of pure walking at 3.2 m/s. **Estimate, not measured:**
a first play with searching, dialogue and one chase is 5–8 minutes; a replay 2–3. The brief's
2–3 minute target and the 15-minute total for seven worlds need a playtest after M5. Levers:
shorten dialogue delays, brighten component silhouettes, move House B closer.

## Interiors

Enterable: House A, House B, garage, church. Doors at least 1.4 m wide, floors flush with the
street (no steps to collide with). All other buildings are solid shells.

## Sight lines

- From spawn, the church tower shows through the fog (first goal without a marker).
- The Watcher's first reveal is between House A and the church.
- After the generator starts, church lamps turn the north-east quadrant warm, pulling the player there.
