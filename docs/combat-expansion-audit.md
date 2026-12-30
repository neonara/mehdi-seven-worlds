# World 1 combat expansion: Stage A audit and asset proposal (16 Dec 2026)

Brief: three weapon slots (pipe, handgun, assault rifle), ammunition and reload, two bug enemies, destructible
objects, kill score. Approved by the owner on 16 Dec. Nothing is built yet; this is the audit (stage A) and the
asset proposal the brief requires before any download.

## 1. What exists and what it means for the brief

| Area | What is there | Reuse / conflict |
| --- | --- | --- |
| Weapon slots | `core/combat/loadout.ts` (pure): holster 0.25 s then draw 0.45 s, `choose` refuses a disabled slot, the same slot, a swing in progress or a change in progress. `levels/level01/loadout.ts` (store), keys 1/2, HUD `Slots`, touch Switch, `?slots` flag (default off). 2 slots. | **Reuse the state machine.** Change: 3 slots, each with a kind (melee or firearm), on by default, ownership per slot (only collected weapons selectable), and a reload/fire lock added to `choose`. The `?slots=test` fake pipe goes. |
| Pipe | `core/combat/melee.ts`, `PipeControl.tsx`, `melee.ts`: light (8 stamina) and heavy (22), contact frames matched to the arm clips, buffered chain. `story.weapon` (boolean) is the pipe pickup and feeds the score. | Untouched. Firearm ownership goes in its own store and save field, never in `story`, so no objective can depend on it. |
| Arms and clips | `mehdi-arms.glb` and `mehdi-arms-pipe.glb`, built by Blender scripts in `scripts/assets/{mehdi,pipe}` (own work on a CC0 base mesh). Clips are keyed in `player/arms/animator.ts` (`PIPE_CLIP_SECONDS`). | **Largest cost.** There are no firearm clips: idle, walk, run, fire, reload, draw, holster. They have to be authored in the same Blender pipeline (Blender is not on `PATH` here: to be located). |
| Combat rules | `core/combat/config.ts` (`COMBAT`, `MELEE`, `KICK`, `SPARKS`), `vitals.ts` (health, stamina, 25-point dodge), `dodge.ts`. | Reuse for the player. Firearm numbers go in a new `FIREARMS` config next to `MELEE`: capacity, reserve, damage, rate, recoil, range, reload time, switch time, all configurable. |
| Hit feedback | `ImpactSparks` (pool of 96, soft dots, thinned under reduced motion), `kick.ts` (shake, FOV punch, slow beat), `combatEvents.ts` (swing, blow, windup, driven). | Reuse for muzzle flash, impact and recoil. Add `shot`, `reload`, `dry` and `kill` events. Recoil must respect reduced motion (`kick.mute()`). |
| Enemy brain | `watcher/brain.ts` is pure and written for one unkillable enemy (Resolve, stagger, return). `core/navgrid.ts` and `navigator.ts` give `buildNavGrid(colliders, bounds, radius)`, `findPath`, `nearestOpen`. | **Do not extend the Watcher brain.** A separate small `bugs/brain.ts` (idle, chase, windup, strike, recover, hit, dead). Reuse navgrid with a smaller radius for crawlers (their own grid per radius). The Watcher stays as it is. |
| Colliders | `level01.colliders.ts`: `FIXED` plus doors; `collidersFor({churchOpen})`; walls for line of sight via `wallsFor`. Props have `solid?` in `props.ts`. The Watcher's nav grid is built once from the fixed colliders. | Destructibles need **dynamic** colliders. Plan: a `destructibles` registry whose live objects are appended to the player's colliders (as `watcherBody` already is) and to each enemy grid, rebuilt only when something breaks. The Watcher's grid keeps ignoring them, so it cannot be affected. |
| Score | `core/combat/score.ts`: `award(kind, id)` counts once per `kind:id`; `POINTS`, `LIMITS`, combo for fighting awards. `levels/level01/score.ts` store with `last`. `story/save.ts` rejects a score with unknown or duplicate ids. `ui/Screens.tsx` end screen counts `driven:`. | Add kinds `crawler` (50) and `bug` (150), unique id per enemy so a kill counts once, no per-kind limit, outside the combo so farming is not rewarded. Update the save validator and the end screen (bug kills separate from drive-offs). Watcher +300 is unchanged. |
| Audio | `audio/approved.ts` allow-list; `audio/sounds.ts` mix table; manifest in `src/data/audio.manifest.json`. No gunshot, reload, dry-fire, bug or glass sound exists. | New recordings are needed, and each must be shown to you before it is approved. |
| HUD and touch | `ui/Vitals.tsx` (health, stamina, Slots), `TouchControls.tsx` (stick, look, Run, Jump, Dodge, Strike, Heavy, Switch). | Add ammo (magazine / reserve), reload state, score and kill count; touch Fire, Aim, Reload. Layout must be checked at 844x390 and 667x375 so nothing hides the Watcher warning (the existing touch tests guard that). |
| Input | Left click light, right click heavy for the pipe; R unused; 1/2 keys. | Firearm: left click fires, right click aims, R reloads, 1/2/3 select. The pipe mapping is unchanged while the pipe is in hand. |

### Conflicts and decisions I need from you

1. **Bullets against the Watcher.** The brief says keep its Resolve, stagger and drive-off exactly. I propose that bullets
   do not reduce Resolve: a hit only makes it flinch (the existing `flinch` reaction). Otherwise a rifle trivialises the
   drive-off and the +300 reward. Say if you want something else.
2. **Ammunition is scarce, so where it lies is a design choice.** Proposed start: handgun 12 per magazine and 12 spare,
   rifle 30 per magazine and 30 spare, all configurable, with a few small pickups in houses. Guns themselves are found in
   the village, after the pipe, not given at the start. Tell me if you want different places or numbers.
3. **No gun inside the story.** Finding a weapon is not an objective and gates nothing. It is optional loot.
4. **Fire while moving.** Allowed. Sprint stops when you fire or aim.

## 1b. Ownership and save-state design (confirmed before Stage B, 16 Dec)

Checked against `story/save.ts`, `story/store.ts` (`newGame`, `resume`, `writeSave`) and the loadout store.

- **One source of truth per weapon.** The pipe is owned when `story.weapon` is true (as now; never copied). The
  handgun and rifle are owned only in a new `Arsenal` (`core/combat/arsenal.ts`, pure), which is not part of
  `story`: no objective, door or generator can read it.
- **`Arsenal`** = `{ handgun: {owned, mag, reserve}, rifle: {owned, mag, reserve}, equipped: 'pipe'|'handgun'|'rifle' }`.
  Slots are fixed: 1 pipe, 2 handgun, 3 rifle. A slot is selectable only if its weapon is owned.
- **Collecting** (`collect(arsenal, id)`) is idempotent: a second pickup of the same weapon changes nothing, so a gun or
  its starting ammunition can never be duplicated. A first pickup gives the starting load from config
  (`FIREARMS`: handgun 12 + 12, rifle 30 + 30). Loose ammunition (stage C) only adds to `reserve`, capped at `carry`.
- **Save**: an optional `arsenal` field beside `health`, `score` and `director`. An older save without it means an
  empty arsenal (nothing owned, pipe equipped). `parseSave` rejects a save whose arsenal is impossible: non-integer or
  negative counts, `mag` above capacity, `reserve` above the carry cap, ammunition on an unowned weapon, or an equipped
  firearm that is not owned. It is written with every checkpoint (`writeSave`), loaded by `resume`, cleared by `newGame`.
  A Game Over drops the save and Retry starts World 1 again, so a retry starts with the pipe only (as it does now).
- **Equipped weapon** is saved in the arsenal and restored on Continue only if that slot is still selectable.
- **No fake weapon.** There is no pickup for a firearm until its model is approved, so slots 2 and 3 cannot be
  reached in play. For tests only, `?debug` exposes `__arsenal.collect(id)`. Nothing is drawn in the hands for a
  firearm slot (no model), and nothing can fire: Stage B stops at ownership, switching, controls and HUD.
- **Switching rules** (pure, `core/combat/loadout.ts`): refused when the slot is not owned or already in hand; asked for
  during a swing, reload or change it is kept and done when the hand is free (no new swing starts meanwhile); while moving it
  is allowed; the pipe cannot be swung while another weapon is in hand or while changing. `busy` is one input, so
  reload and firing (stage C) plug in without changing the machine.
- `?slots` is retired: three slots are on by default. `?slots=test` (a fake second pipe) is removed, because a
  placeholder weapon must never be equippable.

## 2. Asset proposal (nothing downloaded yet)

Licences below are what the catalogue lists. I have **not** opened the files or read the source pages, so each licence
must be checked on its source page before anything is downloaded, and the result recorded in `PROVENANCE.md`.

### Handgun
- **Service Pistol** (Poly Haven, Mateusz Sadek), CC0: https://polyhaven.com/a/service_pistol. My pick: the same
  source and licence as the textures already in the game.
- Alternative: Service pistol, "FPS Guns and Shooting Range" (3dassets.dev), CC0.

### Assault rifle
- **Battle rifle**, "FPS Guns and Shooting Range" (3dassets.dev), CC0, listed as downloadable. Closest CC0 match I can
  download, and it matches the pistol set above. I have not seen whether it reads as an automatic rifle.
- Not usable as listed: "Attacker Assault Rifle" (Tactical Shooter Hill Town) is CC0 but marked not downloadable.
  The Poly Haven bolt-action rifle is CC0 but is not automatic.
- **If the battle rifle does not look right, there is a gap** and I would propose an original model built in our own
  Blender pipeline (own work, CC0), as with the pipe.

### First-person animation
No catalogue model comes with first-person arm clips that fit our arms. I would parent the gun mesh to the hand in our
arms rig and author the idle, walk, run, draw, holster, fire and reload clips in the existing Blender pipeline (own
work). Recoil, muzzle flash and the slide are driven in code. This is the biggest piece of work in the brief.

### Small crawler
- **Spider (Rigged, Animated & Fur)** (BlenderKit, Nik Kottmann), listed CC0 and downloadable: rigged and animated, so
  it may already carry walk and attack. To verify: that it is really CC0 (BlenderKit mixes licences), its polygon count
  and its clips. Scaled small and darkened it could be the crawler.
- Not CC0 (listed "Royalty Free", which does not meet our CC0-only rule): the Fishing Spider, Alien hive bug and the other
  BlenderKit/polyfork bugs.

### Large bug
**I found no CC0 model I can download.** The only candidates listed are "Royalty Free" or not downloadable. Options:
1. **Build it ourselves** in the Blender pipeline: an armoured, heavy-bodied bug, rigged with idle, walk, windup, strike,
   hit and death clips. Original, CC0, and fits the village. Slowest and most controllable.
2. Scale up the same spider model with a heavier look. Cheapest, but the two enemies would read as one kind.

### Your two reference images
- The dark spider-like creature (prompthero.com): an AI image of unknown licence, so it is a mood and silhouette
  reference only, and I cannot build from it.
- "Armored Beetle" (gameassetdeals.com): a commercial store asset. Not usable, and I will not copy its design. What I
  can take from it is the idea: a heavy armoured body, big front claws, a tail, a readable windup.
If you want me to match a look, tell me what you like about them and I will draw original designs for you to approve
before modelling.

### Sounds (also need your approval)
Pistol shot, rifle shot, reload (magazine out and in, bolt), dry fire, shell, bug skitter, bug hit and death, wooden
crate break, glass break. None exists. I will show CC0 candidates on a listening sheet, as before.

## 3. Build plan and tests (stages B to H)

B weapon slots and switching (no assets needed) -> C firearm rules, ammo, reload, HUD and touch -> D destructibles
(crate, barricade, glass, container) with story objects protected by an allow-list -> E crawler -> F large bug ->
G score, HUD and end screen -> H full loop. Each stage: pure rules with unit tests first, then a real-browser test on
keyboard and emulated touch. The full browser suite runs at the end, with flaky tests reported by name.

## 4. Risks

- First-person firearm animation is custom work. Placeholder guns must not ship, so B and C are built and tested with
  the final rules but are not "done" until the models and clips are approved.
- Dynamic colliders touch the player and enemy grids, never the Watcher's.
- Bug groups must stay capped and spawn from configured points only. Target: at most 4 crawlers and 1 large bug alive.
- All human-feel items (recoil, scarcity, bug speed) need your own playtest.

## 5. As built (16 Dec 2026, evening)

The owner answered the asset questions with "take the best decision" and the stages C to G were built on that. All of it
is uncommitted and none of it has been played by the owner. Automated tests only; no real phone; no sound heard.

**Weapons.** Handgun: Poly Haven Service Pistol (CC0, Mateusz Sadek), decimated and split into parts. Assault rifle: an
original model. Both are held in the left hand's pipe grip (the arms rig has no gun clips), with the kick, slide or bolt,
magazine and muzzle flash moved by code (`heldGuns.ts`). The numbers are in `FIREARMS` (`core/combat/config.ts`):
handgun 12+12, semi-automatic, 28 damage; rifle 30+30, automatic, 16 damage; carry 36 and 90.

**Finds.** One gun and one magazine of ammunition each, drawn lying where they are (`FindsView.tsx`, `finds.ts`):
handgun on the stacked crates in house B, handgun ammunition on the stacked crates in the garage, rifle on a church pew,
rifle ammunition on another. E takes it; each is taken once, saved with the checkpoint, and forgotten on a new game.
The garage ammunition and the rifle were moved off the fuel canister and the note, whose prompts come first.

**Bugs.** Crawler (30 health, fast, 50 points, up to 4 alive) and Shellback (150 health, armoured front, belly exposed
during its windup and recovery, 150 points, 1 alive). Rigid parts on named hinges, posed by `bugRig.ts`; there is no
skeleton. They sleep until the pipe is in hand. Five spawn points, all clear of the story (`bugSpawns.ts`).

**Breakables.** Crates, barrels, the picture frame, barricades (four), bottles and jars (small glass on the ground).
An allow-list; nothing within 1.6 m of a story object, the pipe or a find. Broken things leave the colliders.

**The Watcher.** A bullet only makes it flinch: no Resolve, no stagger, no interruption, no drive-off. Unit test and a
browser test.

**Score.** `crawler:<spawn>` and `shellback:<spawn>`, once each, no combo multiplier, kept by checkpoints. "Bugs killed"
shows on the end and game-over screens once there is one.

**Sounds.** 18 new ids, all CC0, switched on in `approved.ts`, chosen from metadata and a decode check. **Not listened
to.** The "Gunshot Sounds" zip on OpenGameArt is marked CC0 but its own licence file says CC BY 3.0; it was not used.

**Not done / needs the owner.** Feel (recoil, rate of fire, scarcity, bug speed, hold position of each gun), the sounds,
the look of the bugs under the torch (the Shellback reads bronze, not black), and a real phone. The right hand stays
empty while a gun is held; the rifle is held one-handed by its pistol grip.

## 6. Effects pass (12-17)

- Found while capturing effects in play: solid breakable props (barricade, crate, barrel) were also listed as bullet cover with the same footprint, so a bullet stopped on the cover and never reached the breakable. Bullets could not break them (pipe blows could). `cover.ts` now leaves out anything in `BREAKABLES`; unit test in `breakables.test.ts`, e2e "a bullet breaks a barricade, a crate and a barrel".
- Ichor, dust, wood and glass bursts were additive and almost invisible on lit cobbles. They are now drawn as solid flecks (second `Points`, normal blending, per-spark alpha); metal sparks stay additive. Bug hits and deaths use the heavier bursts.
- Casings are small brass cylinders (instanced mesh) that tumble, bounce, roll and shrink away, spawned at the gun's side of the view. Still skipped under reduced motion.
- Captures and the Shellback v1/v2 comparison: `game_media/review/shellback-v1-v2/index.html`.
