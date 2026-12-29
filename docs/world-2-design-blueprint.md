# World 2: The Drowned Lighthouse: design blueprint

20 December 2026. **Design proposal for approval. No code, asset, sound or dialogue line has been changed or added.**
All story text below is a draft. Under the project rules, every line, model and sound must be shown to and approved
by you before it goes into the game. Section 0 lists the decisions I need from you, each with my recommendation.

---

## 0. Decisions needed before any code

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | **World 2 concept** | (a) The Drowned Lighthouse, World 2 in the story proposal (`design/story-bible-proposal.md`), developed here. (b) A different world | **(a)**. It keeps the seven-world story consistent. Note that the story proposal itself was never formally approved beyond World 1, and it says "no combat", which the combat expansion has since overturned |
| D2 | **Time pressure** | (a) A global countdown with Game Over, as in World 1 (10 min). (b) No countdown: the **tide** is the clock (local, predictable, never ends the run) | **(b)**. A global timer fights with careful horror pacing in a 25 to 35 minute world. A par time gives bonus points instead |
| D3 | **Death and restart** | (a) Full restart of the world, as you chose for World 1. (b) Restart at the last checkpoint | **(b)**. World 2 is three times longer than World 1, and a full restart would turn fear into chores. Details in section 7 |
| D4 | **What carries over from World 1** | Pipe; firearms owned; ammunition; health; score | Pipe always. Firearms owned carry over with ammunition **capped** (handgun ≤ 12+12, rifle ≤ 30+30). Health always starts at 100. Score is per world, plus a campaign total. World 2 must be beatable with the pipe alone, plus what it hands you |
| D5 | **Vertical space** (the lighthouse stairs) | (a) Extend collision with **floor layers and stair ramps** (pure TS, unit tested). (b) Keep the world flat: the climb becomes an interaction transition | **(a)**, kept small: one stair helix and two floors. Worlds 3 to 7 (hospital floors, archive) will need it anyway. `docs/architecture.md` already names "no steps" as the constraint to revisit |
| D6 | **World plumbing** | (a) A small world registry: World 1 is wrapped in an adapter and its logic is not touched; the UI asks the active world for objective, prompts, map and ending. (b) World 2 as a separate app branch that duplicates the UI | **(a)**. It changes import sites in `App.tsx`, `GameCanvas.tsx`, `Hud.tsx`, `TouchControls.tsx`, `useDesktopInput.ts`, `Ending.tsx` and the screens, never World 1's rules. Acceptance: the existing unit and browser suites unchanged and green |
| D7 | **Nour's messages in bottles** | (a) You write them (her words, your choice). (b) I draft, you rewrite or approve | **(a)**. They are Nour's words: I will not invent them. Section 2 gives what each message has to do in the story, and how long it can be |
| D8 | **New creatures** | Five threats (section 5). Model budgets: small ≤ 5,000 triangles, large ≤ 15,000 (your World 1 rule) | Approve the **roles** now. Each model is designed and shown before modelling, as with the Shellback |
| D9 | **New tools** | Storm lantern (a placeable light) and hand flares (a thrown consumable) | Both are needed: light *is* World 2's mechanic. Neither is a weapon slot, so the three-slot arsenal stays |
| D10 | **Target length** | 15 / 25–35 / 45+ minutes on a first play | **25–35 min** first play, about 15 min for an expert |

Also outside this design: **World 1 has not had a human playthrough or a real-phone test** (as of 19 Dec). World 2
builds on World 1's player, combat and HUD, so a bug found later in World 1 is a bug in World 2. I recommend your World 1
playtest before Stage 2 (section 16) starts.

---

## 1. Project audit: what exists, and what World 2 can reuse

### 1.1 World 1 as built (from code, not assumption)

| System | Where | State | Reusable in World 2? |
|---|---|---|---|
| Story and ending | `levels/level01/story/story.ts`, `store.ts`, `data/level01.dialogue.json` | Eight missions; fragment 1 at the altar; end cards "She is still alive… But the Keeper knows you're coming."; `completeWorld(1)` on completion | Pattern yes (pure facts → derived prompts/objective); content no |
| World unlock | `core/worlds.ts` (`mehdi.worlds` list, `isUnlocked`) | Works. **But `WorldsScreen` calls the same `onPlay` for every world, and only World 1 has a name**, so World 2 shows "Unlocked / Not built yet" | Yes, with a world id passed through |
| Player | `player/` (movement, `PlayerController`, crouch, jump, gait, kick, view motion) | Walk 3.2, run 8.1 m/s, crouch 1.6, jump 0.55 m, gravity 18. **Ground is always y = 0** (`fall()`) | Yes. Stairs need D5 |
| Collision | `core/collision.ts` | 2D circles against rotated boxes and circles. Flat. Pure and tested | Yes, plus floor layers (D5) |
| Vitals | `core/combat/vitals.ts`, `COMBAT` | 100 health, 100 stamina (≈7 s run), dodge 25 stamina, 0.35 s evade, 0.8 s hit safety, bandage +40, low health at 30 | Yes, unchanged |
| Melee | `core/combat/melee.ts`, `MELEE`, `PIPE_DAMAGE` | Light 30 / heavy 70 on bugs; timing matches the arm clips | Yes |
| Firearms | `core/combat/firearm.ts`, `hitscan.ts`, `arsenal.ts`, `FIREARMS` | Handgun (12 mag, 28 dmg), rifle (30 mag, 16 dmg, auto), reload, spread, bloom. Slots 1–3; slots 2/3 locked until found | Yes. The arsenal is saved inside `mehdi.level01`, so carry-over needs a small campaign record (D4) |
| Bugs | `core/combat/bug.ts` | Pure state machine: idle → chase → windup → strike → recover, hurt, dead; armour arcs; exposed belly | Yes, as the base of the Brine Lice; the Hauler and Siltgrasp need new states |
| Watcher | `levels/level01/watcher/` (906-line brain) | Sight cone, awareness meter, hearing (`NOISE`), search, withdraw, Resolve segments, counter window | Senses and noise model: yes, moved to core. Brain: no (World 1 only) |
| Navigation | `core/navgrid.ts`, `core/navigator.ts` | Grid A* plus smoothing, already generic | Yes, per floor layer |
| Score | `core/combat/score.ts` (generic), `levels/level01/score.ts` (store, `mehdi.level01.best`) | Every award keyed by id, counted once, caps per kind, combo ×3 for fighting | Yes. The rules are already anti-farming |
| Event director | `levels/level01/director/` | Seeded, fair (`fairness.ts`), phases, channels, zones, saved | Engine yes (move to core); events are new |
| Mission clock | `core/missionClock.ts` | 600 s, warnings, Game Over | Only if D2 = (a) |
| Save | `levels/level01/story/save.ts` | One checkpoint, validated facts, arsenal, director, score | Pattern yes; key `mehdi.level02` |
| HUD / UI | `ui/` | Health, stamina, ammo, hit marker, threat, objective, map, journal, countdown, touch controls | Yes, after D6 |
| Audio | `core/audio/engine.ts`, `levels/level01/audio/approved.ts` | Approval list; unapproved sounds muted | Engine yes; every new sound needs your listening approval |
| Post-processing | `app/post/` | Vignette, bloom, cold grade, grain | Yes, with its own World 2 grade (needs your approval) |
| Quality / perf | `core/quality.ts`, `lightPool.ts` | 3 tiers; fixed point-light pool (6/4/2); auto step-down below 28 fps | Yes. World 2's darkness and water must fit the same budget |
| Boss | `levels/level01/boss.config.ts` | `BOSS.enabled = false`. Not built | No. World 2's boss is new |
| Tests | `tests/unit` (44 files), `tests/e2e` (22 specs) | Last reported 602 unit / 211 browser passing; **no human playtest, no real phone** | Patterns and helpers yes |

### 1.2 What World 2 has to add

1. **A world registry and active-world adapter** (D6), plus world select by number and per-world save keys.
2. **A campaign record** (`mehdi.campaign`): fragments, carried arsenal, campaign score (D4).
3. **Tide**: a pure function from play time to water level, plus which zones flood and how deep.
4. **Light field**: a pure "is this point lit, and by what?" test combining torch cone, lantern, lamp posts, flares and
   the lighthouse beam. It drives the Choir and the boss, so it must be exact and unit tested.
5. **Floor layers and stair ramps** (D5).
6. **Water rendering**: one animated sea plane and flood planes per zone that rise with the tide. No reflections on Medium and Low.
7. **Four creature brains** (Brine Lice reuse `bug.ts`) and one boss.
8. **Two tools**: storm lantern and flares.
9. **World 2 content**: map data, props, story rules, dialogue, map view, ending.

---

## 2. Creative concept and story

### 2.1 One-line concept

*A drowned harbour at night where the dark itself moves: Mehdi carries light out across a tide that is always coming
back, to relight a dead lighthouse and free the people the sea is keeping.*

### 2.2 Pillars for World 2

1. **Light is ground.** Every light Mehdi restores or carries takes space back from the dark, and the player sees it on the
   map and in the world. Progress is literally the harbour lighting up behind you.
2. **The sea keeps time.** The tide floods and drains the level on a cycle the player can read: buoy bell, water marks,
   tide clock. Planning beats panic.
3. **What you fear is not what is evil.** The Drowned Choir are the most frightening thing in the world, and they turn
   out to be victims. The real enemy is what holds them under.

### 2.3 Story

**Where World 1 ended:** Mehdi holds fragment 1. "She is still alive. Seven worlds separate you. Find the seven fragments,
Mehdi. But the Keeper knows you're coming."

**World 2.** The rear gate of the village, shut all through World 1, is open when he returns to it (its light is the only
continuity line). Beyond it a cliff road runs down to a fishing harbour in a storm without rain: wind, salt spray, a sea
too high for its walls. Out on a tidal island stands a lighthouse whose lamp went out long ago. The harbour is half
drowned. Lamps stand everywhere, all dead.

Things stand in the shallows. They are still while you look at them in the light, and closer when you look back. At
night you hear them hum: a single held chord, like a congregation waiting for a hymn to start.

The harbourmaster's log tells the story in pieces. The harbour lost its people one by one to the sea. Each was someone
who was loved, and each waited for the ones who loved them to come and fetch them. Some families came looking for
a while, then stopped. Those who were never fetched became the **Choir**. They sing so that someone will hear and come.
The Keeper's servant in this world, the **Undertow**, holds them under the bay and put out the lighthouse, so that no one
can find the way.

Nour passed through here. She left **messages in bottles** in her own handwriting (D7: written by you), set adrift
for Mehdi, because she knew he would come. The fragment is sealed inside the lighthouse lens.

Mehdi relights the harbour, crosses the tide, climbs the tower and lights the lamp. The Undertow rises to drown the light.
When Mehdi defeats it, the beam turns again, and the Choir, freed by a light that finally came for them, walk into it and
are gone. The fragment rests in the lens.

**What Mehdi learns (story proposal):** *the Keeper takes only people who are loved.* So Nour is loved, and the Keeper
is counting on Mehdi to stop coming. He will not.

**Ending cards (draft, for approval):**
1. "The light came back for them."
2. "The Keeper takes only those who are loved."
3. "It is waiting for you to stop coming."
4. "Two pieces of the key. Five to go."

### 2.4 Nour's bottles: what each message has to do (you write the words, D7)

| # | Where | Required? | Its job in the story | Length |
|---|---|---|---|---|
| B1 | The cliff road, washed against the first lamp | **Yes**, the hook | She was here; she knew he would follow | 1–2 short sentences |
| B2 | The boathouse, beside the storm lantern | Optional | Something only Mehdi would understand: proof it is really her | 1–2 sentences |
| B3 | The wreck of the *Constance*, at low tide only | Optional (secret) | She is not afraid, or is trying not to be | 1–2 sentences |
| B4 | The chapel bell loft | Optional (secret) | A memory of the two of you (supports World 5's "one memory of him") | 1–3 sentences |
| B5 | The lamp room, after the boss | **Yes**, the resolution | Points him onward: World 3 | 1–2 sentences |

They appear as a close-up of a rolled paper in a handwriting-style font. Never her photograph and never her face.
Whether her handwriting can be imitated in a font is also your call.

---

## 3. The player: Mehdi in World 2

**Role.** The one who comes. In World 1 he survived; in World 2 he *brings light*, and the light is what saves others. This
is the world where Mehdi stops only defending himself and starts rescuing.

**Why he is here.** The fragment, and Nour's trail: the first bottle proves she passed through.

**What he must do.** Relight the lighthouse and take fragment 2.

**What he protects.** The light he carries: the lantern, the lamps he lit, the beam. Losing a light means losing ground.

**What he fears losing.** Nour, and the certainty that she is still reachable. The Choir show him what happens to the
loved when nobody comes.

### 3.1 Abilities

| Ability | Input (desktop / touch) | Source | World 2 purpose |
|---|---|---|---|
| Walk, run, crouch, jump | WASD, Shift, C/Ctrl, Space / stick, Run, Crouch, Jump | Existing | Run is noisy and splashes in water; crouch hides from the Hauler and quietens wading |
| Dodge | V / Dodge button | Existing | Hook throws, Siltgrasp bubbles, boss chain sweep |
| Interact / inspect | E / Use | Existing | Wheels, valves, lamps, bottles, logs |
| Flashlight | F / Torch | Existing | **Freezes the Choir** inside its cone; reveals Siltgrasp under water |
| Pipe, handgun, rifle | Click, right-click, 1–3, R / Strike, Heavy, Switch, Reload | Existing | Lice, Siltgrasp, Hauler, boss heart |
| Heal | H / Heal | Existing | Bandages (+40) |
| **Storm lantern** | E at a lantern hook to hang or take; carried in the torch hand when the torch is off | **New** | A movable safe pool (5 m) that holds the Choir. Oil limited |
| **Hand flare** | G / Flare button | **New** | Thrown 12 m; burns 25 s; light radius 7 m; repels Lice; makes the Hauler and the boss recoil |
| Map, journal | M, J | Existing | Tide clock and lit areas shown on the map |

### 3.2 Limitations (capable but vulnerable)

- 100 health; most single hits do 10–30; two Hauler mistakes leave you critical.
- One hand holds the torch *or* the lantern, never both lit at once: the beam is aimed, the lantern is a pool. That choice is the World 2 skill.
- Lantern oil: **3 refills' worth** in the world, each lasts 120 s carried; a hung lantern burns until it is taken down (so hanging is "free" but leaves you without it).
- Flares: carry at most 3; **6 in the world**.
- Wading (water > 0.3 m): speed ×0.6, no sprint, every step is noise 8 m. Deep water is impassable (section 7).
- Ammunition: tight (section 8). The Choir cannot be killed, so shooting them wastes rounds.

---

## 4. Objectives and win conditions

### 4.1 Main objective chain (shown one at a time)

| # | Objective on screen | Done when |
|---|---|---|
| M1 | Follow the road down to the harbour | Reach the harbour gate (reads bottle B1 on the way: it is on the path and auto-prompts) |
| M2 | Find a light that lasts | Take the storm lantern in the boathouse |
| M3 | Reach the harbourmaster's office | Enter it: safe room, checkpoint, tide clock, log 1 |
| M4 | Light the harbour beacon | Light the quay beacon at the end of the main quay (first big light; turns the quay safe) |
| M5 | Find paraffin for the lighthouse | Drain the cannery's lower floor (sluice puzzle P1) and take the paraffin drum key → **paraffin cans** |
| M6 | Cross the causeway at low tide | Reach the keeper's cottage on the island (safe room, checkpoint) |
| M7 | Climb the tower and light the lamp | Fill and light the lamp (puzzle P3) |
| M8 | Survive the Undertow | Boss defeated (section 11) |
| M9 | Take the second fragment | Fragment taken from the lens → ending, `completeWorld(2)`, World 3 unlocked |

**Victory condition:** M9 done. Everything optional stays optional.

### 4.2 Secondary objectives (listed in the journal, never on the main HUD line)

| Objective | Reward |
|---|---|
| **Light the harbour**: light all 5 harbour lamp posts (oil from refills) | +100 each, +300 for all 5; each lit post is a permanent safe pool and a map landmark |
| **The lifeboat**: find the lifeboat-house key (net lofts) and launch the line ferry | Shortcut from the cannery pier to the island jetty, usable at any tide (great after a death) |
| **Keeper's log**: find all 4 log pages | +100 each; together they explain the Choir |
| **Read Nour's bottles** B2–B4 | +100 each (secrets) |

### 4.3 Hidden objectives and challenges

| Hidden | How it is found |
|---|---|
| The wreck of the *Constance* | Visible only at low tide, from the chapel path. Bottle B3, the rifle (if not owned) or rifle ammunition |
| The chapel bell loft | A ladder behind the altar, reached by moving a fallen pew (Siltgrasp under the crypt grating) |
| "Count the Choir" | Look at each of the 7 Choir members in torchlight at least once before the boss: +200, and the ending names them as "seven" |
| Untouched | Finish with no Choir embrace: +300 |
| Light-keeper | Never let the carried lantern run dry: +150 |
| Par time | Under 25 minutes of play: +300 |

---

## 5. Enemy ecosystem

Five threats with five different jobs. None is a reskin of another's behaviour.

| Role | Threat | Killable | Main counter |
|---|---|---|---|
| Small, fast pressure | **Brine Lice** | Yes | Light and movement, then pipe |
| Strong, controls space | **The Hauler** | Yes, or sneak past | Cover, baiting the hook, attacking its back |
| Ambush | **Siltgrasp** | Yes | Reading the water |
| Psychological | **The Drowned Choir** | **No**: freed at the end | Light |
| Boss | **The Undertow** | Yes | Beam timing (section 11) |

### 5.1 Brine Lice (small, fast; packs of 3)

- **Look:** pale, wet, segmented crawlers with crusted shells, the size of a small dog. To save budget I propose a **variant
  of the existing crawler model**: new wet, barnacled material plus extra leg spines (≤ 5,000 triangles). The design is
  shown first (D8).
- **Story:** the sea's scavengers; they strip what the tide brings in.
- **Combat role:** pressure. They surround the player, punish standing still on wet ground, and force movement while the Choir punish
  movement in the dark. That combination is the world's core tension.
- **Senses:** sight 12 m (90° cone), hearing: any step-noise source within its range (`NOISE` table), **light-averse**.
- **Speed:** 4.0 m/s (faster than walking, slower than running).
- **Behaviour:** a pack picks *flank slots* around the player (120° apart) and attacks one at a time, so the player is never hit by
  three at once. A burning flare or the lantern within 4 m makes them **scatter** for 3 s, then circle at the edge of the light.
  The torch beam makes a louse in the cone hesitate for 0.4 s (no lock). They never enter safe rooms.
- **Attack:** lunge bite. Windup 0.35 s (chitter plus shell clack, body rears), damage 8, recovery 0.7 s.
- **Health:** 20 (one pipe light blow, one handgun shot, two rifle rounds).
- **Weakness:** fire (a flare kills on direct hit), light (scatters them).
- **Death:** curls up, a short crackle; the body sinks into the water or lies on the stones.
- **Score:** 40 each, capped at 12 per run.
- **Spawns:** fixed nests: 4 harbour nests (3 each, wake when the tide rises past "mid") and the causeway (2 packs on the rising tide).
  **They never respawn.** A dead nest is marked on the map as clear.
- **Scaling:** Act 2 one pack at a time; Act 3 two packs may overlap; never more than 6 alive.

### 5.2 The Hauler (strong; controls the cannery yard)

- **Look:** a huge drowned fisherman, about 2.6 m, bound in rotten net and chain, an iron hook on a chain in one hand and an
  old **jar lantern** caged on its back, glowing a dirty green. Barnacled shell over the chest. A large-model budget
  (≤ 15,000 triangles). Design first.
- **Story:** the Undertow's net-man, who hauls the drowned under. It is chained to a mooring post: it guards and never wanders.
- **Combat role:** owns the cannery yard (24 × 18 m), the only way into the cannery. The player chooses: fight, sneak or bait it.
- **Senses:** sight 20 m, 120° cone; **lantern light** on it widens its awareness (like the Watcher's `flashlight` rate); hearing as `NOISE`.
  Leash 14 m from its post: it never leaves the yard.
- **Speed:** 1.4 m/s walking; 0 while throwing.
- **Attacks:**
  1. **Hook throw** (4–16 m): it swings the chain overhead (rattle and whoosh, **1.1 s** telegraph, hook glints in light), then throws in a straight line.
     Dodge sideways or put a solid object (crate stack, net rack) in the line. Hit: **15 damage** and you are **dragged 4 m** toward it,
     straight into the anchor slam's range.
  2. **Anchor slam** (≤ 2.4 m): raises the anchor two-handed (groan, **1.0 s** telegraph), slam with a 2.4 m shockwave ring. **30 damage**.
     Jump or dodge out.
- **Defence:** front barnacle shell takes ×0.5 damage. Below 50% health it wraps its front in net (×0.3) and turns
  faster (more back-guarding).
- **Vulnerabilities:** **the back lantern ×2**. After a **missed hook throw** it must reel the chain in for **2.0 s**, standing still,
  back half-turned: the counter window (blows ×1.5, matching World 1's counter idea). A flare hit makes it recoil for 2 s
  (it fears fire for its lantern).
- **Player strategies:** bait a throw from behind cover, then rush its back; or crouch along the net racks (noise 1.5 m) and slip
  into the cannery without a fight; or soften it with handgun shots to the lantern from cover.
- **Health:** 240 (about 5 heavy pipe blows to the lantern; 9–10 handgun lantern hits).
- **Death:** the lantern bursts, green light floods out and dies, and it kneels and sinks into the yard's flood water. It drops the **cannery
  side-door key** (the front door is the sneaking route).
- **Score:** 250 once. Sneaking past instead: +150 "Unseen" (once).
- **Spawn:** one, fixed. It is alive again after a checkpoint restart only if it was alive at that checkpoint.

### 5.3 Siltgrasp (ambush; flooded floors and mudflats)

- **Look:** almost nothing: long grey arms and a narrow skull in the silt. Only arms, head and shoulders are modelled (≤ 5,000 triangles).
- **Story:** the drowned who stopped hoping; they pull others down to keep them company.
- **Combat role:** punishes careless wading. It makes the player *read the water*.
- **Placement:** **8 fixed spots** (cannery lower floor 3, chapel crypt 2, causeway mudflats 3). Not random.
- **Tells (all fair, all learnable):**
  1. Over a Siltgrasp, **the surface is still**: wind ripples and spray marks are absent in a 1.2 m disc.
  2. The torch pointed at the water within 6 m shows a **pale shape** below.
  3. Before a grab: **bubbles and a wet click for 0.5 s**.
- **Trigger:** the player stands within 1.2 m for 0.6 s, or *runs* within 2 m.
- **Attack:** grab the ankle. **12 damage**, held 2 s at 20% speed, then another 12 unless freed. A pipe blow, a shot at the arm
  or a dodge (it costs stamina as normal) frees you at once. A dodge during the bubbles avoids the grab entirely.
- **Health:** 40; ×0.5 while submerged, ×1 once surfaced (after a grab, or when lit for 1.5 s).
- **Death:** it lets go and slides back down; the disc ripples again (the "all clear" tell).
- **Score:** 75 each.
- **Scaling:** mudflat spots are only active below mid-tide; cannery spots only once the floor is drained (silt).

### 5.4 The Drowned Choir (psychological pressure; the world's guardian)

The centre of World 2. Seven figures, cannot be killed, and moving **only where it is dark**.

- **Look:** life-sized drowned villagers in Sunday clothes, heads slightly bowed, water dripping, faces smoothed and unreadable,
  never gore. **They never move on camera while lit.** A ≤ 5,000-triangle base mesh with 3 clothing variants and posed
  silhouettes (no walk animation is ever seen in light, which is cheap and frightening). Design first.
- **Story:** the people nobody came for. Their hum is a call. They are not evil, and the ending reveals it.
- **The one rule (shown to the player in log 1 and the first encounter):** *they move only in the dark.*
- **"Lit" test (core rule, pure and unit tested):** a member is lit when any part of its body is
  - inside the torch cone: half-angle 25°, range 12 m (the Watcher's beam exposure numbers), with a clear line; or
  - within 5 m of a burning lantern (carried or hung), 6 m of a lit lamp post or beacon, or 7 m of a flare; or
  - in the lighthouse beam (boss); or in a safe room.
- **States:** `dormant` (under water, unseen) → `standing` (has risen, still) → `stalking` (moves while unlit) → `frozen` (lit) →
  `embrace` (contact) → `sunk` (after an embrace, returns in 45 s).
- **Movement:** while unlit, it walks toward the player along the navgrid at **2.6 m/s** (slower than walking, so the player can
  always leave, but every look away costs ground). It stops at the edge of any lit pool and **never enters light**.
- **Relocation (the "where did it go" fear), with strict fairness:** a member that has been unlit, unseen and more than 18 m away
  for 6 s may reappear at another **dark node** near the player's path, only outside the view cone, never within 10 m,
  and never inside or beside a lit area. Seeded, so a reload reproduces it.
- **Detection:** they always know where the player is (that is the dread), but they can only *act* in the dark.
- **Tells:** each member hums a note of the chord. Volume and direction come from distance, so you **hear where they are**. A
  member within 6 m and unlit adds a breath and drip. Wet footsteps only while it moves. **The game never flickers the torch
  while a member is within 8 m** (a fairness rule in the director).
- **Contact ("embrace"):** a member that reaches 0.8 m holds the player: **20 damage**, the screen goes under water for 1.2 s,
  the player is pushed 2 m back toward the last lit area, and the member sinks (gone 45 s). At most one embrace every 8 s.
- **Weapons:** a pipe blow or shot **disperses** it for 1.5 s (it falls apart into water, then re-forms where it stood). No
  damage, no score. They teach the player that weapons are not the answer here.
- **Score:** none for contact or freezing (no farming). See "Count the Choir" (section 4.3).
- **Active count by act:** Act 1: 1 (scripted, cannot reach the player); Act 2: 2; Act 3 harbour: 3; causeway: 4; tower: 2;
  boss: all 7 at the arena edge (section 11).
- **Release (ending):** when the beam turns, all seven walk into it and are gone.

### 5.5 The Undertow (boss): section 11

---

## 6. Stress, fear and the tension curve

### 6.1 Tools of fear, and where each is used

| Tool | How World 2 uses it |
|---|---|
| Darkness and limited view | The world is dark except where *you* lit it. Light is visible progress |
| Unexplained sounds | Hum chords from directions with nothing visible; a buoy bell that rings when the tide turns, and once when it should not |
| Environmental movement | Hanging nets swaying; the tide; a dinghy knocking against the quay |
| Uncertain enemy positions | Choir relocation (fair rules); Siltgrasp under still water |
| Limited resources | Oil, flares, ammunition, bandages |
| Useful safe areas | Harbourmaster's office and keeper's cottage: real light, checkpoint, supplies, tide clock. Nothing enters them |
| Sudden change | The tide rising on the causeway; the Undertow putting out the beam |
| Psychological doubt | The Choir are "closer each time"; a log page that seems to describe the player; Nour's bottles |

### 6.2 Tension curve (first play, about 30 min)

```
tension
 10 |                                                         ████ boss P3
  9 |                                              ███        ████
  8 |                             ██              ████ tower ████
  7 |                            ████ Hauler     ██████     ██████
  6 |              ██           ██████          ███████ causeway
  5 |            ██████  ░░     ███████   ░░   ████████
  4 |   ██      ███████  ░░    ████████   ░░  █████████
  3 |  ████    ████████  ░░   █████████   ░░ ██████████            ░░ release
  2 | █████   █████████  ░░  ██████████   ░░███████████            ░░
  1 |██████  ██████████  ░░ ███████████   ░░███████████            ░░
    +------------------------------------------------------------------------
     cliff  harbour/   office  cannery   cottage causeway tower   boss   end
     road   lantern    (safe)  yard+P1   (safe)                          ░ = relief
     0      4          9       12        20      22      26     28-33
```

| Beat | Minutes | Feeling | Scripted / dynamic / random |
|---|---|---|---|
| Cliff road: bottle B1, first Choir figure on the beach | 0–4 | Exploration → suspicion | Scripted (the figure is placed so that it cannot reach you) |
| Harbour, boathouse, lantern; first Lice nest | 4–9 | Anticipation → danger | Scripted lantern; dynamic Lice (wake on the tide) |
| Harbourmaster's office | 9–11 | **Relief**: tide clock, log 1, map, bandages | Scripted |
| Quay beacon: the first big light; 2 Choir test the rule | 11–13 | Danger → mastery | Dynamic Choir |
| Cannery yard (Hauler), sluice puzzle at low tide, Siltgrasp in the drained floor | 13–20 | Escalation | Fixed Hauler; tide-timed puzzle; fixed Siltgrasp |
| Optional: net lofts, chapel, wreck | +5–10 | Curiosity under threat | Fixed |
| Causeway crossing (rising tide, 4 refuge posts, 4 Choir, Lice) | 20–23 | Peak dread | Tide deterministic; Choir dynamic |
| Keeper's cottage | 23–24 | **Relief** | Scripted |
| Tower climb: the lamp-room lights die, 2 Choir on the stairs | 24–27 | Claustrophobic escalation | Scripted light failure; dynamic Choir |
| Lamp lit | 27 | Brief triumph | Scripted |
| The Undertow, 3 phases | 28–33 | Major confrontation | Scripted phases; dynamic attacks |
| Release, fragment, ending | 33–35 | Resolution | Scripted |

### 6.3 Event director for World 2 (reusing the World 1 engine)

Atmosphere events, all non-damaging and limited per phase. Each needs your approval, as in World 1.

| Id | Event | Phase | Fairness rule |
|---|---|---|---|
| W2-A1 | Buoy bell rings out of turn | 2+ | Never during a threat within 15 m |
| W2-A2 | A dead lamp glows for one breath, then dies | 1+ | Never one the player has lit |
| W2-A3 | Hum swells with no member in range | 2+ | Max once per 4 min |
| W2-B1 | Wet footprints appear on dry stone ahead | 2+ | Never on the main path when Choir ≥ 2 are near |
| W2-B2 | A door that was open is shut (rooms already visited) | 3+ | Never a door the player needs within 2 min |
| W2-E1 | A fog bank rolls in over the bay (view 30 → 15 m) | 2+ | Never on the causeway (the crossing must stay readable) |

**Random events can never** block a door, kill a light the player lit, change the tide, move an item or damage the player.

---

## 7. Health, damage and failure

### 7.1 Health

- Start **100** (not carried over: D4). Bandages +40 (existing). **6 bandages in World 2** (4 on the main path, 2 optional).
- Low-health feedback at ≤ 30: existing pulse and heartbeat (the heartbeat sound is still unapproved and stays off until you approve it).

### 7.2 Damage table

| Source | Damage | Telegraph |
|---|---|---|
| Brine Louse bite | 8 | 0.35 s rear-up and chitter |
| Hauler hook | 15 + drag 4 m | 1.1 s overhead swing and rattle |
| Hauler anchor slam | 30 | 1.0 s raise and groan |
| Siltgrasp grab | 12 + 12 if not freed in 2 s | Still water; 0.5 s bubbles |
| Choir embrace | 20 | Hum direction and volume; it cannot move while lit |
| Deep water (current) | 6 per second after 6 s (3 s until 29 December 2026) | Water-depth vignette, current sound, "Mehdi can't swim. Let the current carry you." |
| Undertow attacks | 15–30 (section 11) | Section 11 |

### 7.3 Lose conditions

| Condition | Cause | Warning | What happens | Recovery |
|---|---|---|---|---|
| **Health 0** | Any damage | Low-health pulse from 30 | Existing death fade, Game Over screen with the cause ("Pulled under", "Taken by the Choir"…) | Retry from the last checkpoint |
| **Drowning** (health 0 in deep water) | Staying in deep water: the causeway at high tide, or past the harbour wall | 3 s grace with a growing vignette and current sound; the current pushes toward the nearest refuge or shore at 1.5 m/s | Same as health 0 | Same; it is never instant |

No timer failure (D2). No failure for a missed optional thing. The main path cannot become impossible: every key item
is placed at fixed points and saved, and the tide always comes back down.

### 7.4 Checkpoints and what a restart restores

| Checkpoint | Where |
|---|---|
| C1 | World start (cliff road top) |
| C2 | Harbourmaster's office (entering it) |
| C3 | Cannery, after the floor is drained (paraffin taken) |
| C4 | Keeper's cottage |
| C5 | Boss: start of each phase (P1, P2, P3) |

On death the game **restores the snapshot taken at the checkpoint**: position, health (at least 50, so you never restart
near-dead), items, oil, flares, ammunition, lamps lit, killed enemies stay killed, tide **reset to the checkpoint's tide
phase** (a crossing always restarts at low tide). Lost: progress since then. Score: the run total keeps what was earned before
the checkpoint. Deaths are counted, and each costs the "no death" bonus. On every death the Game Over screen says what killed you
and how to counter it (one line).

---

## 8. Weapons, combat and resources

**Weapons (existing, unchanged):**

| Weapon | Strength | Weakness in World 2 |
|---|---|---|
| Pipe (light 30 / heavy 70) | Free, kills Lice in one blow, frees a Siltgrasp grab | Close range: the Hauler's slam and Lice packs punish it |
| Handgun (12 mag, 28 dmg) | Precise: Hauler lantern from cover, boss heart | Slow; ammo scarce |
| Rifle (30 mag, 16 dmg, auto) | Lice packs, boss heart windows | Noisy (Hauler hears, 20 m); ammo scarcer |

**Tools:** storm lantern; flares (direct hit: 30 damage to Lice, kills; 0 to others; light and recoil effects as in section 5).

**Ammunition budget** (World 2 placed totals, separate from what is carried over):

| | Handgun | Rifle |
|---|---|---|
| Gun itself | At the harbourmaster's office if not owned (guaranteed); otherwise +12 rounds there | Wreck of the *Constance* (secret) if not owned |
| Ammunition finds | 5 × 12 = 60 | 3 × 30 = 90 |
| Enemy health to clear everything | Lice 12×20 + Siltgrasp 8×40 + Hauler 240 ≈ 800 | |
| Boss need | Pipe alone is enough (section 11) | |

About 60% of everything killable could be shot with all ammunition found, so shooting has to be chosen. The pipe always works.
Ammunition is never unlimited: no respawning finds, no drops from enemies.

**Resources:**

| Resource | In the world | Carry limit |
|---|---|---|
| Bandages | 6 | No limit (existing) |
| Lantern oil | 3 refills | 1 in the lantern + 1 spare |
| Flares | 6 | 3 |
| Handgun / rifle rounds | Above | Existing `carry` |

**Breakables (existing system):** crates (sometimes flares or rounds), barrels; new: **rotten net racks** (break to open
a line through the cannery yard; also cut cover, a real choice).

**Feedback (existing):** sparks, hit marker, kick, slow beat on big hits, kill confirmation sound and marker. New: Lice
crack and curl; Hauler lantern crack (×2 visual); Choir dispersal splash (clearly "nothing happened to it").

---

## 9. Level design

### 9.1 Map (about 120 × 95 m, north is -Z; ≈ 2.5 × World 1's area, but more than half of it is water)

```
                               -Z  (sea)
          ┌──────────────── LIGHTHOUSE ISLAND (tide-safe) ────────────────┐
          │   lamp room (F2) ◄ stair helix ◄ [TOWER base]   keeper's       │
          │            Gallery Rocks (boss arena, Ø 24 m)   cottage (C4)   │
          │   island jetty ◄── line ferry (shortcut)                       │
          └──────────────────────────────┬─────────────────────────────────┘
   wreck of the                          │ causeway, 60 m, 4 refuge posts
   "Constance" (low tide only)           │  R4   R3   R2   R1   (mudflats: Siltgrasp ×3)
 ~~~~~~~~~~~~~~~~~~~~~~~~~ THE BAY ~~~~~~│~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
   CHAPEL      NET LOFTS     CANNERY     │ QUAY ──────── quay beacon (M4)    LIFEBOAT
  (crypt,      (log 2,       PIER ═══════╪═══ harbour basin (floods)          HOUSE
  bell loft)   lifeboat key) (ferry)     │                                    (shortcut)
  ── chapel ── ─────────── CANNERY YARD (Hauler) ── HARBOURMASTER'S ── BOATHOUSE
     path       net racks    CANNERY (P1 sluice,      OFFICE (C2,        (lantern,
                             lower floor floods)      tide clock)        bottle B2)
       ════════════════════ Harbour street (5 lamp posts) ════════════════════
                                 cliff road switchbacks (ramps)
                                 START: the open gate (C1)  +Z
```

### 9.2 Areas

| Area | Purpose | Floods? | Threats | Resources | Landmark |
|---|---|---|---|---|---|
| Cliff road (start) | Opening; first Choir sighting; B1 | No | 1 Choir (scripted, cannot reach) | — | The open gate behind you; the dead lighthouse ahead on the skyline |
| Harbour street | Hub; 5 lamp posts | Low end at high tide | Lice nest 1; Choir 1–2 | 1 bandage, 1 flare | The street slopes to the sea; lamp posts in a line |
| Boathouse | The lantern (M2), B2 | Floor at high tide | Lice nest 2 under the slip | Lantern, oil 1 | Upturned boats |
| Harbourmaster's office | **Safe room**, C2, tide clock, log 1, map of the bay | Never | None | 2 bandages, handgun or rounds | A warm window, the only one |
| Quay and beacon | M4: first big light, makes the quay safe | Basin side at high tide | Choir 2 test | Flare | The beacon's brazier cage |
| Cannery yard | The Hauler's ground | Puddles | Hauler | Rounds in a crate | Hauler's mooring post and chain |
| Cannery | P1 sluice; lower floor (paraffin) | Lower floor until drained | Siltgrasp ×3 | Paraffin (key item), oil 1, bandage | Rusted conveyor and hanging hooks |
| Net lofts (optional) | Log 2, lifeboat key | No | Lice nest 3 | Flare, rounds | Nets hanging like curtains |
| Chapel (optional) | Crypt, bell loft, B4, log 3 | Crypt always (shallow) | Siltgrasp ×2 | Flare, bandage | Fishermen's votive boats on the ceiling |
| Wreck of the *Constance* (secret) | B3, rifle or rounds | Visible and reachable only at low tide | Lice nest 4 | Rifle or 30 rounds | A trawler on its side |
| Causeway | The crossing | **Yes**, fully at high tide | Choir 4, Lice 2 packs, Siltgrasp 3 (low tide) | — | 4 refuge posts (raised wooden huts on stilts) |
| Keeper's cottage | **Safe room**, C4, log 4 | Never | None | 1 bandage, oil 1, 2 flares | Keeper's chair facing the window |
| Tower | Stair helix (F0→F2), lamp room | No | Choir 2 on the stairs | — | The lens |
| Gallery Rocks | Boss arena | Rises per phase | Undertow, Lice, Choir ring | 1 flare on each pylon | Three bronze lamp pylons |
| Lifeboat house (optional) | Ferry shortcut | No | — | — | A winch and line out to the island |

**Shortcuts:** the line ferry (cannery pier ↔ island jetty) after the lifeboat key; the cannery side door (after the Hauler)
back to the harbour street.

**Locked areas:** cannery lower floor (sluice); island (tide); tower door (needs paraffin: "The lamp is dry. No point climbing
without fuel."); lifeboat house (key).

**Orientation:** the lighthouse is visible from almost everywhere (main landmark); lit lamps are landmarks you made; the map
shows lit areas, tide state and the current objective; the street slopes down to the sea, so "down" is always "toward the sea".

### 9.3 Tide

| Phase | Seconds | Water | Effect |
|---|---|---|---|
| Low | 100 | -0.4 m | Causeway, wreck and mudflats open; Siltgrasp mudflat spots active |
| Rising | 50 | to +0.6 m | Buoy bell rings once at the start; causeway shallows (wading); Lice wake |
| High | 70 | +0.9 m | Causeway impassable (deep); harbour basin and boathouse floor wade-deep |
| Falling | 50 | back down | Bell rings twice |

One cycle is 4.5 min. **It never surprises**: the buoy bell, the visible water marks, the tide clock on the office wall and the map
icon all show it. A crossing at the start of low tide needs ≈ 30 s walking, plenty of margin; started late, the refuge posts save you.

---

## 10. Puzzles and interactions

### P1: The cannery sluice (observation and timing)

- **The player sees:** the cannery's lower floor under 1 m of dark water; a big sluice wheel on the sea wall; water marks on the wall.
- **Clue:** log 1 (office): *"Shut the sluice when the green buoy shows its chain, or you are only shutting the sea in."* The green buoy
  floats in the harbour, visible from the sluice.
- **Actions:** turn the wheel (hold E or Use for 4 s, noisy: 14 m; the Hauler hears it if it is alive and you are in its yard).
- **Solution:** close at low tide (the buoy's chain visible); the floor drains over 20 s through the floor drains.
- **Mistake:** closing at high tide traps the water: "The sea's inside now." Open it again (4 s), wait for low tide and close. Costs time, never progress.
- **After success:** the floor drains and silt shows: Siltgrasp now lurk in silt, with the still-surface tell replaced by a "dry patch" tell.
  The paraffin store is reachable.

### P2: The quay beacon (light-placement teaching puzzle)

- **Sees:** the beacon brazier at the end of the quay, 30 m of dark quay, 2 Choir members at the sides.
- **Discover:** the lantern holds them; the beacon needs the lantern's flame to light.
- **Actions:** hang the lantern on hooks along the quay to make a lit path, carry it, or use torch, flares.
- **Solution:** many valid ones: hang the lantern halfway, light the beacon with a flare, and so on. The beacon lights from the lantern or a flare.
- **After success:** the quay becomes permanently safe and a big landmark; from then on the hum sounds further off.

### P3: The lamp room (reasoning)

- **Sees:** the great lens with a brass clockwork drive; three valves (paraffin feed, air pump, vaporiser) and a brass plate of
  instructions, half corroded: "1 — AIR … 3 — FLAME", the middle number gone.
- **Discover:** the order air → feed → vaporiser → flame. Log 4 (cottage) describes the keeper's nightly routine in prose ("pumped it
  up, then let the oil through, warmed the vaporiser, and only then the match").
- **Actions:** each valve has two states; the match (E) at the burner.
- **Mistake:** wrong order makes the burner flare and gutter: a 2 s flame burst (no damage; you hear and see what went wrong) and the valves
  reset. Always clear and always fixable.
- **Success:** the lamp lights, the room floods with light, the lens stays still (the drive is jammed), and the boss starts.

### Common interactions

Every one has a prompt from the derived story state (the existing pattern), an arm action or animation (existing interaction
pose), a sound (approved later), and a real result in the facts, which is saved.

---

## 11. Boss: The Undertow

**Story:** the Keeper's servant in World 2. It holds the Choir under the bay. A shape the height of two men, made of black
water, kelp, chains and the hands of the drowned; in its chest a **cage of stolen lamps** (the harbour's lights) glows faintly
and pulses. When it is lit, the cage opens.

**Arena:** the Gallery Rocks: a round rock platform at the foot of the tower, 24 m across, three bronze **lamp pylons** at
120°, a low wall, and the sea all round. The beam above sweeps the arena. Seven Choir members stand in the surf at the edge.

**Core mechanic (tests what World 2 taught):** like the Choir, *the Undertow moves only in the dark, and light exposes its heart.*
Every damage window comes from **putting it in light**, not from mashing.

| Phase | What changes | Its attacks | Your windows |
|---|---|---|---|
| **P1 The Hymn** (heart 3 segments) | The beam is lit but jammed: it shines a fixed 40° sector across the arena | **Chain sweep**: drags a chain at knee height in a 180° arc (rattle, chains pulled taut through the water, **1.0 s**): jump or dodge. 15 damage. **Grasp**: two arms from the water at your feet (bubbles **0.6 s**): dodge. 20 damage | Lure it into the lit sector (it moves only in the dark, so it comes round the dark side; step so the sector falls between you). Lit, it freezes for 4 s and the cage opens: blows and shots to the heart. Light pipe 1 segment-share, heavy 2 |
| **P2 The Turning** (3 segments) | It smashes the jam: the beam **turns**, one sweep every 10 s, visible and audible (a lens hum). The tide rises: the outer ring floods (wading) | Adds **wave slam**: rears up (water lifts, **1.2 s**), surge ring outward, jump over it. 25 damage. Summons one Lice pack (max 3) | Stay where the beam will cross it, so position ahead of the sweep. Flares on a pylon light it and give a second, fixed light pool |
| **P3 The Dark** (3 segments) | It throws water over the lamp: **the beam goes out**. Only your torch, the lantern, flares and the pylons | Faster (3.4 m/s); all attacks; **the Choir begin to move** (in the dark, but toward *it*, not you: the turn) | **Relight two of three pylons** (2 s hold each, under pressure). Each lit pylon is a fixed pool; push or lure it into pool light. Your torch also freezes it for 1.5 s only (cooldown 8 s), enough for one heavy blow |

**Health balance:** 9 segments. Each window allows about 1 segment with the pipe (two heavy blows) or about 1.5 with guns. Expected about
3–4 windows per phase on a first try; 6–8 minutes overall. No giant health bar to grind.

**Boss UI:** a thin bar of 9 segments at the top, only during the fight; the phase name shows once.

**Victory:** the last segment → the Choir reach it and pull it under; the beam relights by itself and turns; the Choir walk into it.
Cinematic beat, 20 s, skippable after first viewing.

**Defeat:** health 0 → Game Over → **restart at the start of the current phase** (C5), health ≥ 50, flares restored to what you
had at the phase start, pylons as they were.

**Telegraph rule:** every attack has a sound *and* a body or water tell of at least 0.6 s, readable in darkness with only the torch
(the water tells carry it).

---

## 12. Rewards, score and progression

Reuse `core/combat/score.ts` as is (ids, once each, caps, combo for fighting). New award kinds for World 2:

| Kind | Points | Cap / id |
|---|---|---|
| item (lantern, paraffin, keys, fragment) | 100 | once each |
| supply (bandage, oil, flare) | 50 / 25 / 25 | once each, by id |
| objective (M1–M8) | 200 | once each |
| lamp (harbour posts) | 100, +300 for all | 5 |
| secret (bottles B2–B4, logs, wreck, bell loft) | 100 | once each |
| louse | 40 | 12 |
| siltgrasp | 75 | 8 |
| hauler / unseen | 250 / 150 | 1 (one or the other) |
| boss | 1,000 | 1 |
| level | 500 | 1 |
| Bonuses at the end: no death +500, untouched (no embrace) +300, light-keeper +150, count the Choir +200, par time (< 25 min) +300 | | once each |

**No farming:** nothing respawns, every award is keyed by id, fighting awards are capped, and dispersing the Choir is worth nothing.

**Progression and carry-over:** a new `mehdi.campaign` record on world completion: fragments (2/7), campaign score (sum of each
world's **best**), carried arsenal (D4). The World select shows World 2's name once unlocked, best score and fragments.

---

## 13. UI and sound

### 13.1 HUD (immersion first: as World 1, plus only what light and tide need)

| Element | Where | When |
|---|---|---|
| Health, stamina | Existing | Existing rules |
| Weapon and ammo | Existing | When a gun is out |
| **Light**: lantern oil (small flame icon and bar), flares count | Bottom left beside health | When the lantern or flares are carried |
| **Tide**: a small arc dial (low → high) | Top right, beside the objective | Always; pulses on a turn |
| Objective | Existing | Existing |
| Interaction prompt | Existing | Existing |
| Boss bar (9 segments) | Top centre | Fight only |
| Damage / hit / low health | Existing | Existing |
| Map (M) | Existing view | Adds lit areas (warm), tide state, cleared nests, refuge posts |
| Death screen | Existing Game Over | Adds the cause and a one-line counter hint |
| Victory | Existing Ending | World 2 summary: time, lamps lit, bottles found, Choir counted, score, best, fragments 2/7 |
| Pause | Existing | Unchanged |

Touch: one new button, **Flare** (only shown once a flare is carried); lantern hang and take use the existing Use button.
The layout must be shown to you and tested at 844×390 and 667×375 before it is turned on, as with the Strike/Heavy layout.

### 13.2 Sound (every new sound needs your listening approval; until then it stays muted, the existing rule)

| Group | Sounds | Existing to reuse |
|---|---|---|
| Ambience | Surf on rocks, wind (exists), spray gusts, mooring ropes creak, dinghy knock, distant foghorn (once per tide), buoy bell (tide signal) | `amb-wind`, `amb-creak-*`, `amb-drip` |
| Footsteps | Stone (exists), wood (exists), wet stone, **wading**, silt | `step-*` |
| Choir | Seven hum notes forming a chord (layered per member), drip and breath, wet steps, embrace (under-water rush), dispersal splash | — |
| Lice | Skitter, chitter, bite, death | `bug-*` (already in the game) |
| Hauler | Chain rattle, hook whoosh, hook impact, anchor groan and slam, lantern crack, death | Partly `prop-metal-hit-*` |
| Siltgrasp | Bubbles, wet click, grab, release | — |
| Tools | Lantern light and hang, oil pour, flare strike, flare burn loop, flare land | `torch-on/off` |
| Puzzles | Sluice wheel turn (strained metal), drain gurgle, valve squeak, burner flare, lamp ignite whoomp, lens hum | — |
| Boss | Rise, chain sweep, grasp, wave slam, cage open shimmer, beam out, phase stingers, defeat (the chord resolving into one major chord) | — |
| Music | Quiet, only at the causeway (pulse), tower (rising), boss, release | `music-*` exist but are unapproved |
| Victory, failure | The Choir's chord resolves; failure: the chord collapses under water | — |

Sources: CC0 only (your asset rules), with a listening sheet as in World 1 before anything is downloaded.

---

## 14. Difficulty and balance

**Intended difficulty:** challenging but fair for someone who plays first-person games now and then, with one setting (no
difficulty menu). Mehdi has to be able to finish it, so nothing is a skill wall: every hard thing has a slower, careful alternative.

| Teaching step | Where | Safe to fail? |
|---|---|---|
| The Choir rule | Cliff road: a scripted member that *cannot* reach you; log 1 states the rule | Yes |
| The lantern | Boathouse: the first Lice scatter from it | Lice only (8 damage) |
| Light placement | Quay beacon, 2 Choir | Yes: an embrace pushes you back to light |
| Tide | Office tide clock, then the sluice | Yes |
| Hauler (cover, bait, back) | Cannery yard: crates and net racks placed to make baiting obvious | Moderate; C2 is close |
| Siltgrasp tells | First spot in the cannery is in plain torchlight with bubbles before you can step in | Yes |
| Everything at once | Causeway, then tower | Refuge posts, C4 |
| Final test | Boss, per-phase checkpoints | Yes |

**Enemy combinations:** Lice + Choir (move vs. stay lit) from Act 2; Hauler alone (it is a "room"); Siltgrasp + Lice on the mudflats
(read the water while being pressed); Choir + tide on the causeway; everything in the boss.

**Recovery:** 6 bandages, 2 safe rooms, health ≥ 50 on every restart, no more than 6 Lice alive at once, and the Choir can always be outwalked.

**Tuning plan:** all numbers in config (existing rule); bot runs like World 1's for the boss; your playtest decides final numbers.

---

## 15. Technical architecture

### 15.1 Layout

```
src/
  core/
    worlds.ts            + name for World 2; registry of world modules (lazy)
    campaign.ts          NEW  fragments, carried arsenal, campaign score (pure + storage)
    tide.ts              NEW  waterLevel(t), phase(t), depthAt(zone, t): pure
    light.ts             NEW  isLit(point, sources, occluders): pure, the Choir's rule
    floors.ts            NEW  floor layers + stair ramps: heightAt(x, z, floor) (D5)
    ai/senses.ts         MOVED from level01/watcher/senses.ts (re-exported there: World 1 untouched)
    combat/…             unchanged; bug.ts extended only with optional fields
  levels/
    level01/             unchanged except a small adapter file (world01.ts)
    level02/
      world02.ts         the module: Scene, story, save key, HUD adapters, ending
      level02.config.ts  map data (areas, buildings, refuges, posts, hooks, water zones)
      structures.ts      harbour buildings as data (same approach as World 1)
      story/             story.ts (pure facts and rules), store.ts, save.ts
      choir/             brain.ts (pure), config.ts, view
      hauler/ siltgrasp/ lice/  brains (pure) and configs
      boss/              undertow.ts (pure phases), config.ts, view
      tools/             lantern.ts, flares.ts (pure) and views
      director/          events for World 2 only (engine from core)
      HarbourScene.tsx, Water.tsx, …
  data/level02.dialogue.json
```

### 15.2 Rules kept

- Rules never import React or three (World 1's rule 1). Choir, tide, light, floors, boss and puzzles are unit-tested pure functions.
- Data drives geometry and colliders (World 1's `structures.ts` approach).
- Per-frame values never go through React state.
- Every gameplay number lives in config.
- **World 1's files change only at import sites** (D6), and its full unit and browser suites must pass unchanged after Stage 1.
- **No new dependency.** Water is a custom shader material on a plane (as the weather shaders are).

### 15.3 Performance budget (Medium = phones)

| | Budget |
|---|---|
| Draw calls | ≤ 150 (merged structures as in World 1) |
| Triangles on screen | ≤ 400k High, ≤ 250k Medium |
| Point lights | the existing fixed pool (6/4/2). Lit lamp posts and the lantern share it by nearness; flares use emissive and a cheap fake light pool decal when the pool is full |
| Water | one sea plane (normal-map scroll, fresnel only) plus flood planes; no reflection or refraction on Medium/Low |
| Creatures | skinned meshes only for Hauler and boss; Choir are static poses (no skinning); Lice instanced (as the bugs) |
| Loading | World 2 assets load only when World 2 is chosen (its own chunk) |

### 15.4 Save

`mehdi.level02` (same shape as World 1: version, facts, checkpoint, health, score, arsenal, director, **plus tide phase and
lights lit**), validated like World 1's (each step needs the one before it). `mehdi.campaign` is new. `mehdi.level01` is never
read or written by World 2 except at its completion, to build the carry-over once.

---

## 16. Development stages (each ends in a report and waits for your review)

| Stage | Content | Approval needed before |
|---|---|---|
| **S0** | This blueprint; decisions D1–D10 | Everything |
| **S1 Plumbing** | World registry and adapter, World select by number, World 2 placeholder *screen* (not a fake level: a "World 2 is being built" screen), `campaign.ts`. **World 1 regression: full unit and browser suites** | Your D6 approval; ideally your World 1 playtest first |
| **S2 Greybox and tide** | World 2 map as data, flat greybox, collision, tide, water planes, floors and the stair helix, map view. Playable to walk, no threats | S1 accepted |
| **S3 Core loop prototype** | Light field, lantern, flares, **the Choir**. Cliff road to quay beacon playable | Choir design (look) shown first; **your playtest of the core loop: if the Choir are not frightening and fair, stop and redesign before building more** |
| **S4 Content and puzzles** | Story facts, objectives, P1–P3, safe rooms, checkpoints, saves, logs and bottles (with your text) | Dialogue and bottle text approved |
| **S5 Enemies** | Brine Lice (crawler variant), Siltgrasp, Hauler | Each creature design approved before modelling |
| **S6 Causeway and tower** | Crossing set piece, tower climb | — |
| **S7 Boss** | Undertow, three phases, arena | Boss design approved before modelling |
| **S8 Score, HUD, ending, unlock** | Awards, bonuses, ending cards, World 3 unlock, campaign | Ending text approved |
| **S9 Art, lighting, sound** | Final materials, grade, sounds (after your listening approval) | Listening sheet, grade screenshots |
| **S10 QA** | Full automated runs, the test plan below, perf on the machine; **then your human playthrough and a real phone** | — |

Asset approvals are the critical path: 5 creature designs, around 25 props, around 40 sounds. I recommend approving designs in
batches at S3 and S5.

---

## 17. Test plan

Levels: **U** unit (Vitest) · **B** browser (Playwright, emulated touch included) · **H** human playtest (you) · **P** real phone.
A feature is accepted only at **H**, and touch features at **P**. I can do U and B; only you can do H and P.

| Feature | U | B | H | P |
|---|---|---|---|---|
| World select starts World 2; World 1 unaffected (full World 1 suites) | ✓ | ✓ | ✓ | ✓ |
| Carry-over from World 1 (pipe, capped guns, fresh health) | ✓ | ✓ | ✓ | |
| Movement on stairs and floors; no wall or floor passing | ✓ | ✓ | ✓ | ✓ |
| Tide: phases, flooding, wading, deep-water current, never instant death | ✓ | ✓ | ✓ | |
| Light field: every source, occlusion, edge cases | ✓ | ✓ | ✓ | |
| Lantern: carry, hang, take, oil, refill | ✓ | ✓ | ✓ | ✓ |
| Flares: throw, light, Lice scatter, Hauler recoil, carry limit | ✓ | ✓ | ✓ | ✓ |
| Choir: never moves lit; never enters light; relocation fairness; embrace once per 8 s | ✓ | ✓ | ✓ | |
| Brine Lice: flank slots, one attacker at a time, cap 6, no respawn | ✓ | ✓ | ✓ | |
| Hauler: hook line blocked by cover, drag, slam, back ×2, reel window, leash | ✓ | ✓ | ✓ | |
| Siltgrasp: tells, trigger, free by blow/shot/dodge | ✓ | ✓ | ✓ | |
| Every interaction prompt and result | ✓ | ✓ | ✓ | ✓ |
| Every weapon against every killable enemy | ✓ | ✓ | ✓ | ✓ |
| Damage and healing values | ✓ | ✓ | | |
| P1 sluice (both tides), P2 beacon (several solutions), P3 valves (every wrong order) | ✓ | ✓ | ✓ | |
| Checkpoints: what is restored (section 7.4) | ✓ | ✓ | ✓ | |
| Save and reload anywhere (pause, page close) | ✓ | ✓ | ✓ | ✓ |
| Death and restart at each checkpoint | ✓ | ✓ | ✓ | |
| Boss: each phase, each telegraph, per-phase restart, victory | ✓ | ✓ | ✓ | ✓ |
| Score: every award once, caps, bonuses, no farming | ✓ | ✓ | | |
| Victory, fragment 2/7, World 3 unlocked, campaign record | ✓ | ✓ | ✓ | |
| Keyboard full run | | ✓ | ✓ | |
| Touch full run (incl. Flare button layout at 844×390 and 667×375) | | ✓ emulated | | ✓ |
| Performance: fps per quality tier, draw calls, load time | | ✓ (`PW_GPU=1`) | | ✓ |
| Fear and fun: is the Choir frightening and fair, are the tide and the causeway tense, is the boss readable | | | ✓ | |

---

## 18. Risks and dependencies

| Risk | Impact | Mitigation |
|---|---|---|
| World 1 still has no human playtest or real-phone test | World 2 inherits its bugs | Your World 1 playtest before S2 |
| Stage 1 touches World 1's import sites | Regression in a finished world | Adapter only; full World 1 suites before and after; your quick replay |
| Git freeze: no restore point covers the current World 1 working state | A bad change has no clean way back | **Your decision:** a restore point before S1 (I make no Git changes) |
| The Choir mechanic (move-only-in-dark) can read as unfair or as trivial | The world's core fails | S3 playtest gate; numbers in config; relocation fairness rules |
| Asset approvals (5 creatures, props, sounds) | Schedule | Batch reviews; reuse the crawler, World 1 props and textures where they fit |
| Darkness, water and light pool on phones | Frame rate | Budgets in 15.3; Medium/Low cut water and lights; measured on a real phone at S3 and S10 |
| Floors and stairs extension | Collision bugs on stairs | Pure, unit tested, one helix only; D5 (b) is the fallback |
| Nour's bottle texts | Story incomplete without them | Needed by S4; D7 |
| Scope (World 2 is ≈ 3× World 1) | Long schedule | S3 is a cut point: if the core loop is not good, stop |
| Two Claude sessions in the same repo | Conflicting edits and test servers | As before: check for the other session's processes before test runs |

---

## 19. Complete gameplay flow (first play)

1. **Load.** From World select: "World 2: The Drowned Lighthouse". Load screen, ready prompt. Carry-over applied once (pipe; capped guns).
2. **Cliff road (C1).** Night, wind, no rain. Behind: the rear gate, open, faint light. Ahead below: a dark harbour; on the island, a dead lighthouse.
   Objective: *Follow the road down to the harbour.* Bottle B1 against the first dead lamp post: Nour's words. Mehdi (draft): "She was here."
3. **First Choir.** On the beach below, a figure in Sunday clothes stands in the surf. The torch on it: still. Look away and back: it is
   on the sand, closer. A hum. It cannot reach the road (scripted, out of its leash). The player learns the rule by seeing it.
4. **Harbour street.** Five dead lamp posts. Faint hum from two directions. A Lice nest under the slipway skitters as the buoy bell rings (rising tide).
5. **Boathouse (M2).** The storm lantern on a hook: *Find a light that lasts* done. A pool of warm light; the Lice rush in and scatter
   from it. First fight in the lantern pool: pipe. Bottle B2 (optional).
6. **Harbourmaster's office (M3, C2).** Safe room: warm window, tide clock, map of the bay, log 1 (the Choir rule and the sluice clue),
   2 bandages, the handgun (or rounds). Relief.
7. **Quay beacon (M4, P2).** 30 m of dark quay, 2 Choir. Hang the lantern halfway, torch the far one, run, light the brazier. The quay
   floods with firelight: permanent safety, the hum recedes.
8. **Optional (any time):** net lofts (log 2, lifeboat key, Lice), chapel (crypt Siltgrasp, bell loft, B4, log 3), harbour lamp posts with oil.
9. **Cannery yard.** The Hauler on its chain. Choice: sneak behind the net racks (crouched) to the front door, or fight: bait a hook throw
   from behind cover, then hit the lantern on its back in the reel window.
10. **Cannery and P1.** Lower floor flooded. Read the clue, watch the green buoy, close the sluice at low tide. The floor drains. Siltgrasp:
    the first one in plain torchlight, bubbles, a dodge. Take the paraffin (M5, C3).
11. **Causeway (M6).** Wait in the office or on the quay for low tide (bell, map dial). Cross: 60 m, mudflat Siltgrasp, 4 Choir in the dark
    between the refuge posts, Lice on the rising tide. Use the lantern and flares to hold the Choir. If late: climb a refuge post and wait out the high tide.
12. **Keeper's cottage (C4).** Safe room; log 4 (the keeper's lighting routine: P3's clue); oil, 2 flares, bandage. Optional: the line ferry,
    if the lifeboat key was found.
13. **Tower.** The door opens with the paraffin. Halfway up the helix, the stair lamps die. Two Choir on the stairs, above and below. Lantern,
    torch, a flare thrown up the stairwell.
14. **Lamp room (M7, P3).** Air → feed → vaporiser → flame. The lamp lights; the lens is jammed. Below, the sea rises around the rocks. Mehdi (draft): "Something's coming up."
15. **The Undertow (M8).** On the Gallery Rocks. P1 the fixed beam; P2 the turning beam and rising tide; P3 the dark, the pylons, the Choir turning
    on it. Checkpoint at each phase.
16. **Release.** The Choir pull the Undertow under, the beam turns, and they walk into it one by one. Silence, then the surf.
17. **Fragment (M9).** Back in the lamp room, the fragment rests in the lens; bottle B5. Ending cards (section 2.3). Summary screen. World 3
    unlocked. Fragments 2/7.

**Defeat at any point:** Game Over with the cause and a counter hint → Retry at the last checkpoint (section 7.4) or Menu.
