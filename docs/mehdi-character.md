# Mehdi: the player character

**Full body: not approved, not in the game** (dev server only, `?trial=mehdi`).
**First-person arms: approved and part of the game** since 14 December 2026.

## First-person arms

On by default; `?noarms` leaves them out, for comparison. The crouch does not depend on them.

| What | Where |
| --- | --- |
| Shipped model: textures, rig, 17 clips, watch, torch | `public/assets/characters/mehdi-arms.glb` |
| Its build (reads `mehdi-test.glb` and the hands reference) | `scripts/assets/mehdi/build_arms.py` |
| Studio stills | `scripts/assets/mehdi/render_arms.py` |
| Which clip plays when; the give in the arms | `src/player/arms/animator.ts`, `sway.ts` |
| Drawing in the game | `src/levels/level01/ArmsView.tsx` |
| Beam from the lens, and walls | `src/levels/level01/torchBeam.ts` |
| Tests | `tests/unit/arms.test.ts`, `tests/e2e/arms.spec.ts`, `story.spec.ts` |
| Previews | `game_media/review/arms/` |

```sh
B=~/.local/opt/blender-5.2.5-linux-x64/blender
$B -b --factory-startup --disable-autoexec --python scripts/assets/mehdi/build_arms.py -- \
  "$PWD/game_media/trials/mehdi/mehdi-test.glb" "$PWD/public/assets/characters/mehdi-arms.glb"
```

6,974 triangles for the arms and watch plus 684 for the torch (budget 8,000). About 1.4 MB.

**Skin** detail (creases, veins, hair) is taken from the hands reference: its left hand for
both hands, its right forearm for both forearms, with the photograph's lighting divided out.

**Follows real play:** idle, walk, run (in step with the feet), jump, land, crouch,
flashlight held and switched, interact and pick up.

**Not connected:** light attack and damage, because the game has no combat. In a production
build even the debug trigger ignores them.

**Crouch:** hold `C` (or `Ctrl`), or the Crouch button on touch. Eye height 1.1 m, 1.6 m/s, no
jumping while down; the footprint and so the collisions are unchanged. No place in Level 1
needs it yet. `Ctrl+W` closes a browser tab, so the game asks before the page is left while
`Ctrl` is held.

**Walls:** the arms are drawn into the front 5 % of the depth buffer, so world geometry never
cuts them. The beam starts at the torch's lens and is drawn back to the near side of a wall
when the torch reaches through one; pressed against a wall it sits just below the eye, where it was
without the arms.

**Limits**

- The game has no real-time shadows, so the arms neither cast nor receive any.
- With the flashlight on, the right arm keeps its torch stance through jumps and crouches.
- The hands are slightly smaller on screen than in the reference.
- The flashlight lying on the car is still the old stand-in.
- Touch checked in emulation only. **Not tested on a phone.**

## Canonical references (`game_media/`)

| File | Used for |
| --- | --- |
| `Cinematic Portrait of a Doctor in Scrubs.png` | Face: the head texture is projected from it |
| `Confident Doctor in Navy Scrubs.png` | Front: proportions, scrubs, shoes, stethoscope, badge |
| `Medical Professional in Profile.png` | Side profile |
| `Rear View Medical Professional in Navy Scrubs.png` | Back |
| `First-Person Medical Scrub Hands.png` | First-person arms, sleeves, watch |
| `Doctor Investigates the Shadows.png` | Flashlight pose, badge |

The character: brown wavy hair, round black glasses, moustache, short beard, navy V-neck
scrubs, cargo trousers, light grey sneakers, stethoscope, ID badge, black watch on the
left wrist. The same file serves all seven worlds.

**The references disagree on sleeve length.** The full-body images show short sleeves; the
hands image shows sleeves down to the elbow. The test model follows each in its own view.

## How the full-body test model is built

One script, `scripts/assets/mehdi/build_test.py`, rebuilds it from nothing:

1. Base body: Blender Studio "Human Base Meshes" 1.4.1, `Body Male - Realistic` (CC0,
   stated in the asset's metadata, author Dan Ulrich).
2. The head is warped to landmarks measured on the portrait, and the portrait is projected
   onto it. Glasses and irises are painted out of the photo and modelled separately.
3. Clothes are shells taken from the body; hair, glasses, shoes, stethoscope, badge and
   watch are generated.
4. A 51-bone rig with automatic weights.
5. Clips: `idle`, `walk`, `run`, `jump`, `land`, `crouch`, `crouch_walk`, `attack`,
   `flashlight` (whole body) and `fp_idle` (arms).

```sh
B=~/.local/opt/blender-5.2.5-linux-x64/blender
$B -b --factory-startup --disable-autoexec --python scripts/assets/mehdi/build_test.py -- \
  "$PWD/game_media/downloads/blender-studio/human_base_meshes_bundle.blend" \
  "$PWD/game_media" "$PWD/game_media/trials/mehdi/mehdi-test.glb"
$B -b --factory-startup --disable-autoexec --python scripts/assets/mehdi/render_test.py -- \
  "$PWD/game_media/trials/mehdi/mehdi-test.glb" "$PWD/game_media/review/mehdi" all
```

## Previews (`game_media/review/mehdi/`)

| File | Shows |
| --- | --- |
| `compare-face.png`, `compare-body.png`, `compare-arms.png` | Reference beside the test model |
| `front.png`, `side.png`, `back.png`, `three-quarter.png` | Studio views |
| `village-*.png` | In the rainy village: four angles, face, run pose, first person |
| `animation-tests.mp4`, `animation-sheet.png` | The nine whole-body clips |

## Measurements

| Mesh | Triangles | Budget (`design/level-01/asset-checklist.md`) |
| --- | --- | --- |
| Whole body (`Mehdi`) | 34,203 | 15,000: **over** |
| First-person arms (`MehdiArms`) | 5,096 | 8,000: within |

The test file is 5.8 MB, uncompressed, holding both meshes.

## What does not match yet

- **Hair** is the weakest part: faceted ribbons, a hard hairline, bare temples.
- Jaw sides and ears: the beard has bare patches and the head is weaker from the side.
- Scrubs are smoother and brighter than the reference; the shoulder neckline is jagged.
- Sneakers are plain and bulky. Cargo pockets are flat.
- Hands are paler and smaller than in the hands reference, with no skin detail (the
  first-person arms above have since improved on this; the body has not).
- Animations are simple procedural motion. `flashlight` holds the pose without a torch.

A scripted build will not reach the photographic look of the references.

## Not done

- No combat **gameplay**: clips only, and combat is not approved.
- No shadows, reflections or cutscenes use the whole body yet.
- Not measured on a phone.

## Proposed next steps (each needs approval)

1. **Arms:** approve the updated preview, then switch them on by default.
2. **Whole body:** rebuild the hair as textured cards, texture the head sides from the
   profile image, clean up the clothes and shoes, and reduce to 15,000 triangles.
3. **Integrate the body** as one shared asset beside the arms, with its provenance recorded.

If the body is still not close enough after step 2, the alternatives are:

- **MPFB2** (Blender add-on): not installed; its licence terms have not been checked here.
- **A character artist** sculpting the head and hair on this rig.
- **An image-to-3D service:** would upload his likeness to a third party and may cost money.
