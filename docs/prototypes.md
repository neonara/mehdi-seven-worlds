# Prototypes awaiting approval

14 December 2026. **None of this is in the normal game**, and approving a prototype is not yet
approval to integrate it. Models are in `game_media/trials/`, review images in
`game_media/review/prototypes-12-14/`.

## Steel pipe: in the game (approved 14 December)

The pipe lies on the garage floor inside the door. Look at it and press E ("Take the steel pipe"); on a
touch screen the Use button does the same. Having it is saved with the game, so Continue keeps it in
the hand, and a New Game puts it back on the floor. Until it is taken, clicks swing nothing.

| | |
|---|---|
| Swing | Left click. 0.57 s, lands at 0.26 s, 45° either side, 8 stamina, staggers for 1 s |
| Swing hard | Right click. 0.9 s, lands at 0.45 s (half way), 30° either side, 22 stamina, staggers for 1.8 s |
| Reach | 2 m from its centre; it strikes from 1.3 m and reaches 1.6 m |
| Model | 860 triangles, `public/assets/characters/mehdi-arms-pipe.glb` and `public/assets/props/PROP_SteelPipe.glb`, made by `scripts/assets/pipe/pipe_arms.py` (provenance recorded) |
| Arms | The torch stays in the right hand, the pipe is in the left. The approved arm mesh and 18 clips are unchanged; five pipe clips are added |

Fairness rules, as approved:

- The Watcher's warning is 0.8 s, so a heavy blow begun on seeing its claws rise lands at about 0.45 s.
- A heavy blow that catches the claws raised stops the strike even inside the stagger guard (2 s).
- Whoever is struck first wins: a claw that lands while Mehdi is mid-swing knocks the swing away.
- No other weapon, and no firearms.

`?nopipe` leaves it out, for comparison. **The Watcher is in the normal game** (hunting from the second component): hit it to stun it. Numbers: `MELEE` in `src/core/combat/config.ts`. The
spot is `PIPE_SPOT` in `src/levels/level01/pipeSpot.ts`; the story fact is `weapon` in `story.ts`.

### Touch attack buttons: on by default (layout 2, approved 15 December)

**Replaced on 1 January 2027** (the owner asked for a clear, organised phone screen): every touch button now sits on one grid in
`theme.css` (`--c` counts columns from the right, `--r` rows from the bottom). Menu buttons are along the top, fight buttons have an
amber edge. `phone-layout.spec.ts` checks five phone sizes in Worlds 1 to 3. What follows is the older layout.

With the pipe in hand, two buttons join the third column, left of Jump and Dodge: **Strike**
(64 × 64 px, bottom) and **Heavy** (64 × 52 px, above). The subtitle and the interaction prompt move
left to make room. **On by default** since you approved the layout: a touch screen is offered the pipe like a desktop
one. `?touchattack` is still accepted and does nothing extra; `?nopipe` leaves the pipe out. Only
emulated touch has been tested, never a real phone.

What changed from layout 1 (72 px wide, 75% opaque fill, 192 px from the right edge), after the robe
vanished behind the buttons at close range:

- **See-through**: the fill is 28% (border and label stay clear), so a robe behind a button still shows.
- **Smaller footprint**: 64 px wide instead of 72, 6 px closer to the Jump/Dodge column. Heights 64 and 52
  (were 72 and 56). Both stay above the 44 px touch minimum.
- **Nearer the edge**: not possible beyond that. The two columns on the right edge hold up to nine other
  buttons and cannot take two more.

Share of the Watcher's silhouette lying under a Strike/Heavy rectangle (measured from screenshots,
`cover.mjs`):

| Size | Distance | Layout 1 (opaque) | Layout 2 |
|---|---|---|---|
| 844 × 390 | 0.8 to 1.3 m | 0 to 0.1% | 0% |
| 667 × 375 | 0.8 m | 5.4% | 5.0%, now seen through the buttons |
| 667 × 375 | 1.0 m | 7.2% | 6.7%, now seen through the buttons |
| 667 × 375 | 1.3 m | 7.9% | 3.5%, now seen through the buttons |

Review pictures: `game_media/review/round-4-12-14/touch/` (`sheet-844x390.png`, `sheet-667x375.png`, and
`touch-close-*.png` at 0.9 m). The older `round-3-12-14` pictures show layout 1.
Tested on emulated touch (`tests/e2e/touch-pipe.spec.ts`, 11 tests), real emulated fingers, both sizes:

- Use takes the pipe; Strike and Heavy appear only afterwards, swing, and cost stamina.
- With one finger holding the stick, a second finger taps Strike, Dodge and Use: walking carries on, the
  swing starts and the dodge carries two metres.
- Every button, panel, prompt and subtitle shown at once: all on screen, none over another, none over
  the crosshair; buttons at least 64 × 64 / 64 × 52 and at most 30% filled.
- Against the Watcher at its strike distance (1.3 m), its face and the "Dodge!" warning never touch a
  button (the warning moves aside), and Heavy on its raised claws stops the strike.
- At 0.9 m: Heavy on the raised claws staggers it, Strike on a fresh wind-up staggers it, Dodge keeps
  health at 100.
- Limits: at 667 px, up close, the robe still passes behind the right-hand buttons (now visible through
  them); the buttons are drawn over the view. **No real phone has been used.**

## Story props

These four are now in the game (Stage M); the `?trial=props` page has been removed. They are copied
to `public/assets/props/PROP_FuelCanister.glb`, `PROP_Gear.glb`, `PROP_BellRope.glb` and
`PROP_KeyFragment.glb`, with their provenance in `public/assets/PROVENANCE.md`.

| Prop | Triangles | Size | Where shown |
|---|---|---|---|
| Fuel canister | 972 | 0.34 × 0.18 × 0.50 m | Garage workbench, where the handle was |
| Gear | 1,420 | 0.38 m across | On the wall in the second house, in place of the switch (moved off the window, and darkened so it does not wash out under the torch); it replaces the power switch |
| Bell rope | 1,812 | 3.9 m long | Down the tower wall inside the church; always there, and pulled by holding E |
| Key fragment | 1,600 | 0.19 × 0.25 m | On the church altar, appears once the bell has rung |

Made by `scripts/assets/props/build_props.py`. The canister, rope and brass textures are painted by
the script; the iron is the village's CC0 rust.

## Removing them

Delete the pipe's code (`PipeControl.tsx`, `melee.ts`, the pipe parts of `player/arms/`) and
`scripts/assets/pipe/` and `tests/e2e/pipe.spec.ts`. (The four story props are no longer a
prototype and stay.)
