# Asset Integration

## What exists

Source art: 37 PNGs in `game_media/`. Third-party: CC0 models and textures from Poly Haven, listed in
`public/assets/PROVENANCE.md`. Still missing: characters, audio, the custom props. Full list of needs:
`design/level-01/assets.csv`.

## Pipeline

```bash
node scripts/assets/fetch.mjs      # download approved sources, verify md5 → game_media/downloads/
node scripts/assets/optimise.mjs   # simplify, WebP, meshopt → public/assets/, report.json, provenance
npm run dev                        # then /tools/viewer.html?models=/path.glb
node tools/render-compare.mjs out  # source vs optimised sheets (dev server on port 5199)
npm run build && node tools/measure.mjs out   # screenshots, draw calls, fps, payload, load time
node tools/truck-trial.mjs         # truck under trial; preview on the dev server with ?trial=truck
```

`scripts/assets/manifest.mjs` is the allow-list: add an entry only after the asset is approved. A model
over its budget is written to `game_media/review/` instead of `public/`. Blender is needed only to
regenerate the two models marked `decimator: 'blender'` (override the path with `BLENDER=`).

## Reference art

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
- Triangle budget: building ≤ 8k, prop ≤ 2k (up to 15k only for a held or hero asset approved by name),
  character ≤ 15k, FP arms ≤ 8k.
- Characters rigged, clips named `Idle`, `Walk`, `Run`, `Hold`, `Interact`.
- Licence and source recorded in `public/assets/PROVENANCE.md`.

Files live in `public/assets/<category>/`. The unit tests fail if a registered or approved file is
missing or over budget.

## Model sources

Free CC0 only. No paid services. Buildings are code geometry with CC0 PBR textures; props are CC0
libraries or custom. No placeholder geometry for the first-person arms or the Watcher in the final game.
