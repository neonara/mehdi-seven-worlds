# Asset Integration

## What exists

37 PNGs in `game_media/`. **No 3D models, textures, audio or fonts.** Full list of needs: `design/level-01/assets.csv`.

| Use | Reference files |
|---|---|
| Mehdi (canonical) | Cinematic Portrait…, Confident Doctor…, Medical Professional in Profile, Rear View…, Doctor Investigates…, First-Person Medical Scrub Hands |
| Layout | Foggy Midnight Village Map |
| Night mood and lighting | Moonlit*, Rainy* |
| Church | Moonlit Gothic Church Village, Gothic Cathedral Candlelit Altar, Gothic Church Crypt… |
| House / garage interiors | Abandoned Medieval Cottage by Firelight, Moonlit Village Garage Workshop |
| Forest exit | Moonlit Forest Path to Ruins, Moonlit Path to Forgotten Ruins |
| Shape and material only (daylight) | Bell Tower, Ivy wall and window, Doorway, Rooftop, Chimney, Gate, Courtyard, Barrels, Pillar, Carriage |
| Do not use | the five `Screenshot From …` files |

The screenshots are captures of other people's work (one looks like *Resident Evil Village*, two are
commercial 3D-model listings). Nothing from them goes into the game.

**Period.** The art is medieval; the story needs a car, a radio and a generator. Treat it as an old
village where 1930s–50s technology was added later, as the garage and gate art already suggest.

## Acceptance rules for a GLB

- Y-up, metres, pivot at the base centre (props: at the grab point).
- One material per surface type; textures ≤ 1024 px (hero props ≤ 2048).
- Triangle budget: building ≤ 8k, prop ≤ 2k, character ≤ 15k, FP arms ≤ 8k.
- Characters rigged, clips named `Idle`, `Walk`, `Run`, `Hold`, `Interact`.
- Licence and source recorded in `public/assets/PROVENANCE.md`.

Drop files into `public/assets/<category>/` with the names in the CSV. From M2 the registry loads them
and reports any that are missing; until then nothing reads GLBs.

## Ways to get the models

| Route | Cost | Result | Good for |
|---|---|---|---|
| Image-to-3D (Meshy, Tripo, Rodin) from the references | paid account, yours | closest to the art; needs cleanup and auto-rig | Mehdi's arms, Watcher, hero props |
| CC0 libraries (Poly Haven, ambientCG, Quaternius) | free | consistent PBR textures; limited medieval variety | ground and walls, barrels, furniture |
| Procedural geometry written in code | free | controlled and light, stylised-realistic at best | buildings, gate, fountain, forest |

Recommended mix: procedural buildings with CC0 PBR textures, image-to-3D for arms, Watcher and hero props.
The painted concept art is beyond what a mobile browser will render; night, fog and rain narrow the gap.

A first-person arm mesh with fingers is the hardest item to fake. Code geometry will look wrong there.
