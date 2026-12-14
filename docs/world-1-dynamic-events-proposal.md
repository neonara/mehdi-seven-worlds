# World 1: dynamic events and horror gameplay (proposal)

14 December 2026. **A design proposal only. Nothing in it is in the game.** No code was changed, no
asset or sound was added, nothing was committed or pushed, and restore point `952d971` is untouched.
I want you to review the events, where they happen, how hard they hit and what they cost before any of
it is built.

Stage M (canister, gear, held bell, fragment, ending) is built but still waiting for your approval.
This proposal builds on it and does not change it.

## 0. Contents

1. Why the village feels empty today (the facts)
2. The rules every event obeys
3. The story thread the events follow
4. The event catalogue (24 events)
5. Progression across the ten minutes
6. Map and location plan
7. Trigger, cooldown and anti-repetition rules
8. Optional discoveries and rewards
9. Memorable moments
10. The event director (architecture)
11. Performance
12. Testing scenarios
13. Implementation roadmap
14. Decisions I need from you
15. What this document does not know

## 1. Why the village feels empty today

I read the code and the design documents, not only the screens. You are right, and these are the
reasons:

- **Nothing happens between objectives.** The systems that act on the player in the normal game are
  the clock (`core/missionClock.ts`), the street lamps coming on when the generator starts
  (`VillageLighting.tsx`, `props.ts`), and nothing else. There is no event system of any kind.
- **There is no enemy in the normal game.** The Watcher is preview only (`?watcher`, not approved), the
  small monsters are Stage C and not built, and the boss is Stage E. Nothing can hurt Mehdi.
- **It is almost silent.** Only Mehdi's seven movement sounds are on (`audio/approved.ts`: the game
  loads and plays nothing else). The rain, wind, fountain, creaks, drips, radio, generator and monster
  recordings all exist in `public/assets/audio/` but are muted until you approve them. So today even
  the weather is silent, and every event that wants a sound needs that sound approved first.
- **The critical path is short and linear.** About 170 m, roughly 55 s of walking (the level design
  document, an estimate that has never been measured by a human playthrough). The three components
  can be collected in any order, but nothing in the village reacts to which one you take or when.
- **The village never changes.** Lighting, fog (`FOG_DENSITY` 0.028), props, doors and windows are
  fixed from the first frame to the last, except the lamps at the moment the generator starts and the
  church door leaves when it is unlocked.
- **The note already promises more than the game delivers.** The church note says "The village was
  never truly empty", "The bell keeps them away" and "When the lights go out, do not stay". None of
  that can currently happen. These three sentences are the spine of this proposal.

What the engine already gives me to build on, so that nothing here needs a new system for its own sake:

| Existing system | Where | What it lets an event do |
|---|---|---|
| Pooled lamp lights (a fixed count, intensity and position reassigned per frame) | `lightPool.ts`, `VillageLighting.tsx` | Flicker, fail or surge any lamp with no new light and no shader recompile |
| Lit and dark window surfaces | `structures.ts` (`WindowLit`, `WindowDark`) | Make a window glow or go dark by changing a material value |
| Instanced props with per-instance matrices | `VillageProps.tsx` | Turn a pew, chair or lantern while the player is not looking |
| Church door leaves that swing on a hinge | `VillageProps.tsx` (`Swing`) | Rattle the door |
| Fog and moonlight | `VillageLighting.tsx` | Thicken the mist for a while |
| Flashlight spot light with its own intensity | `StoryLights.tsx` | Stutter or cut the torch |
| Watcher AI: patrol, glimpse, hunt, search, stun, nav grid, spawn out of view from the village edges | `watcher/` | Reuse the walking, the sight and hearing model, the spawn rules and the first-sighting logic |
| Player noise model (steps 6 m, sprint 14 m, landing 8 m, doors 8 m) | `watcher.config.ts` `NOISE` | Monsters that investigate what you do |
| Threat warning with a bearing | `ui/Threat.tsx` | Tell the player which way something is, without a radar |
| Dialogue with urgent lines, notices | `core/dialogue.ts`, store `notice` | Subtitles for radio and Mehdi |
| Held-button progress (the bell) | `bell.ts` | A hold-to-repair for the generator |
| Score awards by id, once each, with ceilings | `core/combat/score.ts` | Discoveries that cannot be farmed |
| Map markers revealed by rules | `mapData.ts` | Reveal a clue's location after an event |
| Saves with validation | `story/save.ts` | Remember which events already happened |

## 2. The rules every event obeys

These are not preferences. Each one becomes a test in section 12.

**Fairness**

1. **No damage without a warning.** From the first moment something can be perceived to the first
   moment it can hit, there are at least **3 s**. The attack itself still has its own wind-up (the
   Watcher's is 0.8 s).
2. **No spawning in view or close.** Anything hostile enters from a village edge (`EDGES`) or an
   authored post, at least **20 m** away (the Watcher already uses `spawnDistance: 20`) and outside the
   player's 65-degree half view (`OUT_OF_VIEW`). Never in front of Mehdi, never behind a door he just opened.
3. **Every threat has more than one answer.** Each hostile event can be solved by at least two of:
   fight, hide (crouch behind cover with the torch off), escape (break sight, run, lit ground).
   Running always works for a short burst: sprint is 6.5 m/s, the Watcher chases at 4.2.
4. **Damage opportunities are budgeted.** The director causes at most **6** possible hits in a run,
   and when health is 25 or less with no bandage, hostile events are capped at intensity 2 until
   he recovers. Game Over from health must come from a mistake, never from the schedule.
5. **No hostile event** in the first **45 s**, in the last **30 s** of the clock, while a story line is
   urgent, during the opening or the ending, while the map is open, or while the bell hold is
   underway (the bell scene has its own script).

**Pacing**

6. **Relief is a rule, not luck.** After an intensity 3 event there are at least 25 s with nothing at
   intensity 2 or more; after intensity 4, at least 45 s. Details in section 7.
7. **Anticipation first.** Every event of intensity 3 or more has a *tell* (a sound, a light, a prop
   moving) before it does anything to the player. The tell is the event.
8. **Not every event is a scare.** Of the 24, only 7 can ever hurt (C1 to C5, E2, E3). Thirteen are
   atmosphere or story, and four are discoveries, repairs or decisions (D2, D3, D4, D6).

**Clock and technical**

9. **Time tax is capped.** Events that make the player stop or detour (repairing the generator, a
   blocked street) may cost at most **45 s** of the 600 in a normal run, and each one is skippable
   or avoidable.
10. **Nothing breaks the approved sequence.** The eight missions, the item order, the bell and the
    fragment are untouched; events sit around them.
11. **No new assets, no new sounds without your approval.** Every sound named below is an existing
    recording already in `public/assets/audio/` that you have not yet heard in the game. All stay
    muted until you approve them one by one (section 14).
12. **Keyboard and touch.** No event needs a gesture the touch layout cannot do. The only new input
    is a hold of the existing Use button, the same one the bell uses.

**Tags used below** (what each event is waiting for):

| Tag | Meaning |
|---|---|
| **now** | Needs nothing that is not already in the game |
| **A** | Uses an existing sound recording that is still muted. Needs your listening approval |
| **L** | Needs a new line of dialogue or a new on-screen text. Needs your approval of the words |
| **G** | A small visual change made in code with the village's own materials (a door leaf, a glow). No file added, but it is something you have not seen |
| **W** | Needs the Watcher approved for the normal game |
| **S** | Needs the small monster (Stage C) designed, approved and built |
| **B** | Needs the church's collapsed side and the boss (Stage E) |
| **P** | Needs something from you: Nour's photograph or an object of hers. I will not invent her face or her belongings |

Intensity scale: **1** a detail you might miss; **2** you notice and feel uneasy; **3** you must react;
**4** you are in danger; **5** a set piece.

## 3. The story thread the events follow

I am not adding lore. Everything below is already in your documents:

- The Keeper "can only keep what nobody comes for" and "collects people who are loved, and waits for
  those who love them to give up" (`design/story-bible-proposal.md`).
- The Caretaker's radio: "You're not alone."
- The church note: "The village was never truly empty. The bell keeps them away. When the lights
  go out, do not stay."
- The ending: "But the Keeper knows you're coming."

From those, the events follow one idea: **the village is a place that stopped waiting, and it is
noticing that someone has come.** So it does not simply attack. It *reacts to Mehdi*:

1. First it shows signs that someone was here and gave up (set tables, turned chairs, a lamp nobody lit).
2. Then it shows that it knows him (the radio says his words back, steps copy his steps).
3. Then it tries to make him stop (the lights fail, things come when it is dark).
4. Then the bell, the one thing the villagers believed in, answers back.

**The visible rule the player learns:** *light is safety, dark is not.* The first event teaches it
(a lamp stutters and recovers). The middle events test it (the mist, the torch). The late events
punish forgetting it (the blackout), and the note says it in words. A player who works it out feels
clever; one who does not still has fair warnings.

Nour appears only as traces (a photograph, an object, "a woman came through before you"), never as a
character, and only with what you provide.

## 4. The event catalogue

Twenty-four events. Each has the same fields. "Zone" names are on the map in section 6; coordinates
are metres, +X east, −Z north, taken from the real layout (`level01.config.ts`, `interactables.ts`).
Everything about *where* is a proposal until checked on the navigation grid when built.

Sounds are given by their id in the audio manifest and are muted until you approve them.

### A. Environmental horror

#### A1. The Lamp Stutters

| | |
|---|---|
| Intensity / needs | 1 / **now** (a hum on `generator.spark` is optional, **A**) |
| Location | The first street lamp, (−25, −1.5), seven metres from where Mehdi starts |
| Trigger | Opening finished, at least 20 s played, player within 7 m of an emergency lamp and facing it, not yet fired |
| Sees / hears | The lamp's light shivers three times, dims for a moment, and comes back steady |
| Player does | Nothing. It teaches that light can fail |
| Damage | None |
| Reward / info | None. It plants the rule "light is safety" |
| Repeats | Once per emergency lamp (three lamps: (−25, −1.5), (−5, 4), (21, 8)), at most twice a run |
| Ends | The lamp returns to steady |
| Next | Raises the "uneasy" count that unlocks B1 and B4 |

#### A2. The Church Knocks

| | |
|---|---|
| Intensity / needs | 2 / **now** (door shudder), **A** for `door.locked` |
| Location | The church door, (10.3, −8.7) |
| Trigger | Door still locked, no key yet, the player within 4 m for the first time |
| Sees / hears | Three slow knocks from inside; the door leaves shudder (the leaves are already separate nodes that swing). Then silence |
| Player does | Nothing needed. A reason to find the key |
| Damage | None |
| Reward / info | Tells the player the church is not empty. Raises the value of the key |
| Repeats | Once. If the player stays beside it more than 6 s, one more knock, then it never repeats |
| Ends | Silence |
| Next | Makes D5 land harder: the congregation was the thing knocking |

#### A3. The Room Remembers You

| | |
|---|---|
| Intensity / needs | 1 / **now** (objects), **A** optional |
| Location | House A (−10, −14) and House B (−4, −28); the objects are chairs, lanterns, the radio |
| Trigger | The player left a house after at least 20 s inside, was out of sight of its door for at least 60 s, and returns. Applied while he is out of sight of the interior |
| Sees / hears | One thing changed: a chair pulled out from the table, the lantern on the table now lit, the radio turned to face the door |
| Player does | Notice. No interaction |
| Damage | None |
| Reward / info | Atmosphere. The radio-turned-to-the-door detail sets up B3 |
| Repeats | At most twice a run, never the same house twice in a row |
| Ends | The new arrangement stays |
| Next | Can feed B3 ("it knows you are back") |

Safety note: only yaw or a shift of 0.4 m or less on props whose colliders stay valid. Nothing may
block a doorway.

#### A4. The Power Surge (and the dead lamp)

| | |
|---|---|
| Intensity / needs | 3 / **now** (lights), **A** for `generator.spark` and the existing `generator.run` |
| Location | Church generator, (15.7, −8.9), then outward over the whole village |
| Trigger | The moment the generator is started |
| Sees / hears | Today every lamp comes on at once. Instead the lights run outward from the generator in a wave, lamp by lamp over about 4 s, ending at the spawn gate. **One lamp never comes on**: the wall lamp on House C |
| Player does | Watch. The route to the church is now lit |
| Damage | None |
| Reward / info | Shows where the power reaches. The dead lamp is the reveal that "not everything obeys the generator", and leads into B4 |
| Repeats | Once |
| Ends | Lights hold |
| Next | Starts the late-game clock for D2 and E3 |

### B. Psychological horror

#### B1. Footsteps Behind You

| | |
|---|---|
| Intensity / needs | 2 / **now** (the four `step.*` files are already approved). Using them behind the player is a new use, so I list it for your confirmation |
| Location | Open ground on the main street: between the car and House A, and later between the fountain and the church |
| Trigger | Early-to-middle game, tension low, the player has walked 3 s or more in the open without entering a building, no other event running, "uneasy" at least 1 |
| Sees / hears | Footsteps on the cobbles at the player's own pace, about 5 m behind and slightly to one side. When he stops, they stop half a step *later*. If he turns round, they stop and there is nothing there. If he keeps walking, one extra step arrives after a silence |
| Player does | Whatever he likes. Nothing is there |
| Damage | None |
| Reward / info | Pure dread. It makes the later, real footsteps (C events) mean something |
| Repeats | At most twice a run, at least 150 s apart. The second time on wood inside House B |
| Ends | 8 to 12 s after it starts, or 4 s after he stops |
| Next | Lowers the cost of the next ambient event, and primes C2 |

#### B2. The Watcher on the Wall  `W`

| | |
|---|---|
| Intensity / needs | 3 / **W** (it is the Watcher model) |
| Location | The top of the west gate wall (x = −31, running from z = −10 to 18 except the gateway, 5 m high; I have assumed a flat top and will check it). Seen from the street 18 to 30 m away, the range the Watcher's first sighting already uses |
| Trigger | One component carried (when its first sighting is already due), the player looking back toward the west gate, not seen before |
| Sees / hears | A tall figure standing on the wall, in silhouette against the fog. If looked at for about a second it is gone (this is the Watcher's existing first-sighting rule, with a different post) |
| Player does | Nothing; it is a glimpse |
| Damage | None |
| Reward / info | "It followed you in." Pays off the line "There's no way back..." |
| Repeats | Once. The ordinary glimpse posts stay as they are |
| Ends | It disappears after being watched, or after 20 s |
| Next | Starts the Watcher's first patrol; moves the Watcher stage to "glimpse" |

#### B3. The Radio Knows Your Name

| | |
|---|---|
| Intensity / needs | 3 / **L** (new words), **A** (`radio.static`, `radio.burst`) |
| Location | The radio, House A, (−12.4, −13.8) |
| Trigger | Mehdi has heard the radio once, has two components or more, and passes within 12 m of House A |
| Sees / hears | The radio comes on by itself: static, then, through it, **Mehdi's own words from the arrival** ("There's no way back...") in someone else's voice, then one word, **"Mehdi."** Static again |
| Player does | May enter and use the radio, or leave. Using it plays the normal Caretaker message |
| Damage | None |
| Reward / info | Raises the stakes; sets up the ending ("the Keeper knows you're coming"). Unlocks D3 if the player uses the radio afterwards |
| Repeats | Once |
| Ends | The radio falls silent |
| Next | Makes D3 available; raises tension for the next hostile event |

New text needed: a speaker label for the unknown voice (I suggest none, with the line in italics) and
the single word. All other words already exist. There are no voice recordings in the game, so this is
subtitles over static until there are.

#### B4. The Lit Window

| | |
|---|---|
| Intensity / needs | 2 / **now** (window glow) |
| Location | The front windows of House C, (−15, 6): a closed shell, nothing inside |
| Trigger | Before the generator runs, the player more than 10 m away and looking at it from the street |
| Sees / hears | The dark windows glow warm for 5 s as if a lamp were lit inside, then go dark. There is no way in and nothing inside |
| Player does | Nothing, or walk over to find a sealed wall |
| Damage | None |
| Reward / info | Someone, or something, is lighting rooms. After the surge (A4) the same windows **stay dark**, which tells the player the power is not what lit them |
| Repeats | Once before the power, never after |
| Ends | The window goes dark |
| Next | The dead lamp and the dark windows form the "unlit zone" the blackout (E3) will use as an approach path |

#### B5. The Fountain Falls Silent

| | |
|---|---|
| Intensity / needs | 1 / **A**: the fountain and rain recordings must be approved first, because there is no fountain sound in the game today for it to cut |
| Location | The fountain, (0, 0), radius 2.6 |
| Trigger | The player within 8 m, approaching, middle game, not fired |
| Sees / hears | The fountain's trickle stops and only the rain bed remains. For 7 s the centre of the village is dead quiet. When he walks on, the water returns, loud, behind him |
| Player does | Nothing |
| Damage | None |
| Reward / info | A familiar place feels wrong |
| Repeats | Once |
| Ends | The water resumes |
| Next | None |

### C. Enemy encounters  (all `S` unless marked `W`)

A "small monster" here means the Stage C enemy, which does not exist yet and whose design I will show
you before modelling. Numbers marked *proposal* are starting points for that design, not decisions.

#### C1. Waiting Behind the Crates

| | |
|---|---|
| Intensity / needs | 3 / **S**, **A** |
| Location | Three authored ambush posts, each beside real cover that already stands in the village: the crates and barrels at (−8.4, 7.6) and (−7.2, 8.5) west of the fountain; the barrels and crate at (10.2, 5.4) and (11.1, 5.9) east of it; the bucket and crates in front of House B, at about (−5.1, −24.0) and (−0.7, −24.5) |
| Trigger | Middle game, the player heading along the street within 14 m of a post with at least 3 s of approach, the post not used |
| Sees / hears | From 10 m the torch catches two wet eye-glints at ground level and a slow breath loop rises from that side; a barrel rocks. It stays crouched |
| Player does | **Avoid**: keep 4 m away, crouch-walk, or switch the torch off. **Fight**: pipe from a flank. **Run**: it follows only if it saw him |
| Damage | Yes, *proposal*: 15 on a hit, 0.7 s wind-up, only after it has noticed him |
| Reward / info | Kill +150 (the approved value), dodge +25 |
| Repeats | One monster per post, at most two posts a run, at least 120 s apart |
| Ends | It is killed, loses him for 8 s, or he leaves its zone |
| Next | A monster that flees becomes C4 |

#### C2. It Heard That

| | |
|---|---|
| Intensity / needs | 3 / **S**, **A** |
| Location | Wherever the noise is made, with the monster arriving from the nearest village edge |
| Trigger | The player makes a loud noise (sprints within 14 m, lands from a jump, a heavy blow) while a monster budget remains and none is active, middle game |
| Sees / hears | Four to six seconds later a cry from an edge, the threat warning shows its bearing, then it comes walking down the nav grid toward where the noise was |
| Player does | Choose: **hold a doorway** and fight, **crouch behind cover with the torch off** and let it search, or **leave** (breaking line of sight ends the hunt after 8 s) |
| Damage | Only if it reaches and notices him |
| Reward / info | Kill +150; a stealth escape scores nothing (it cannot be farmed) |
| Repeats | At most 3 a run, at least 90 s apart. Never twice from the same edge in a row |
| Ends | It loses him, is killed, or reaches the noise and wanders off |
| Next | Teaches the player that noise has a price; makes quiet play valuable |

#### C3. The Street Is Full

| | |
|---|---|
| Intensity / needs | 3 / **S** |
| Location | The main street at the fountain, (0, 0) |
| Trigger | Middle game, the player on the west side (x below −12) with an objective east of the fountain |
| Sees / hears | Two small monsters loiter by the fountain, heads down. They are in plain view from 15 m. Nothing attacks until noticed |
| Player does | **Detour** north by House A's lane or south by House South (both exist), **sneak** past crouched, **lure** them with a noise away from the route, or **fight** one at a time with the pipe |
| Damage | Only if noticed |
| Reward / info | Optional kills (+150 each) |
| Repeats | Once. They wander off after 45 s regardless, so the street always reopens |
| Ends | They disperse, die or give up |
| Next | A survivor feeds C4 |
| Time tax | Up to 20 s, and always avoidable by waiting less than they last |

#### C4. It Comes Back Another Way

| | |
|---|---|
| Intensity / needs | 3 / **S**, **A** |
| Location | Village edges (`EDGES`): (−30, −30), (−30, 26), (32, 24), (33, −12), (6, −35), (8, 29) |
| Trigger | A small monster was driven off (stunned and retreated, or below 30% health and fled) |
| Sees / hears | It runs to one edge and is gone. 35 to 50 s later a cry comes from a **different** edge, at least 40 m from the first, then it returns, cautious and faster |
| Player does | Be ready: the earlier fight taught him where to expect it, the cry tells him it is not there now |
| Damage | Only on contact |
| Reward / info | Kill +150 (once per monster id) |
| Repeats | Each monster once |
| Ends | Killed, or lost |
| Next | None |

#### C5. The Watcher's Round  `W`

| | |
|---|---|
| Intensity / needs | 3 / **W**, **A** |
| Location | Its existing patrol: (−19, 2) → (−8, 1) → (−2, 9) → (10, 11) → (19, 3) → (9, −4) → (3, −13) → (−4, −20) → (−17, −16) → (−17, −3) |
| Trigger | Two components carried (its existing "hunting" stage), director uses it to time a pass when the player is inside a building |
| Sees / hears | He crouches in House A or the garage and watches the Watcher walk the street 20 to 30 m away through the doorway. If the torch is on and facing it, it turns its head |
| Player does | Switch the torch off and stay low (it passes), or be seen and fight |
| Damage | Only if it hunts him down (35 per hit, existing) |
| Reward / info | Pure tension. No points for hiding |
| Repeats | At most twice a run |
| Ends | It leaves its round, or hunts |
| Next | Raises tension; a hunt makes the director back off for 40 s |

### D. Interactive events

#### D1. Scratching Under the Rubble  `B`

| | |
|---|---|
| Intensity / needs | 3 / **B**, **A** (`amb.creak` or `amb.drip`) |
| Location | Inside the church, at the collapsed side. Where that side is is a Stage E decision; the east wall's middle, (17.8, −12.7), is my suggestion |
| Trigger | Church open, the player within 10 m of that wall |
| Sees / hears | Dust sifts from the ceiling, loose stones shift, something heavy drags behind the wall in a slow rhythm. It stops when he looks straight at the spot |
| Player does | Nothing. It tells him the church has a second occupant |
| Damage | None |
| Reward / info | Foreshadows the boss (the thing that will emerge from this wall during the bell) |
| Repeats | Twice: once when he first enters, once louder when he starts the bell hold |
| Ends | Silence |
| Next | Builds into the bell sequence; the boss emerges from here in Stage E |

#### D2. The Generator Falters

| | |
|---|---|
| Intensity / needs | 2 / **now** (lights, hold), **A** |
| Location | The generator, (15.7, −8.9) |
| Trigger | The generator is on, at least 90 s since it started, the player within 30 m of the church, no hostile event running |
| Sees / hears | The lamps sag and pulse in time with a stutter from the machine. The prompt on the generator changes to **"Steady the generator (hold)"**. Holding Use for 3 s steadies it (the same hold the bell uses) |
| Player does | Steady it, or ignore it. If ignored for 25 s **and he is still near the church**, the lamps fail: E3 |
| Damage | None directly |
| Reward / info | Steadying it is quiet and safe. It teaches the hold and the link between the machine and the light |
| Repeats | At most twice. Never in the last 90 s of the clock |
| Ends | Steadied, or it fails into the blackout |
| Next | Failure starts E3; success delays the next one |
| Time tax | About 3 s plus the short walk back, only if he is already within 30 m |

#### D3. The Signal (a hidden frequency)

| | |
|---|---|
| Intensity / needs | 2 / **L**, **A** |
| Location | The radio, (−12.4, −13.8); the clue is at the garage, behind the stacked crates at the back corner, about (28.0, 1.3) |
| Trigger | B3 has played, the generator is on, the player uses the radio again |
| Sees / hears | The Caretaker is faint and fragmentary. "…the garage… behind the crates… she left it for whoever came next…" |
| Player does | Go to the garage, search behind the crates (a Use) |
| Damage | None |
| Reward / info | **+100** (the logbook, section 8) and a map pin. Information about the village. Leaves a trace of Nour (**P**: the object is yours to choose) |
| Repeats | Once |
| Ends | The cache is taken |
| Next | The logbook is read in Journal; it frames the bell as the villagers' last hope |

#### D4. The Lit Road or the Dark Lane

| | |
|---|---|
| Intensity / needs | 3 / **now** for the choice, **S** for the danger |
| Location | Between House A and the church door. The **dark lane** is the direct line from House A's door (−6.8, −9.5) to the church door (10.3, −8.7), along z of about −9, past the two lamp posts at (−8, −7) and (7, −7), which stay dark until the generator runs. The **lit road** is the longer way round the fountain, under the lamp at (−5, 4) that burns from the start |
| Trigger | The player carries two or more components, or the key, toward the church |
| Sees / hears | Two ways to the same place. The lane is shorter and unlit and passes House A's east corner, (−4, −13.4), a place to wait behind. The road is longer, lit, and crosses the Watcher's round |
| Player does | Choose. Both always reach the church |
| Damage | Only on the lane, and only if the ambush at the corner is not avoided |
| Reward / info | The lane's cache: one extra bandage and a **+100** secret (section 8) |
| Repeats | Persistent: it is a place, not an event |
| Ends | He arrives |
| Next | Whichever he took changes which monsters are waiting at the generator |

Route lengths, the lane's width and what stands along it are not measured. I will check them on the
navigation grid before giving numbers, and drop the lane if it is too narrow for a fair fight.

#### D5. The Congregation (the locked building's discovery)

| | |
|---|---|
| Intensity / needs | 3 / **now** (turning the pews), **A** for the bell |
| Location | The church nave. The ten pews are at x = ±1.45 and z = −3 to 3 in the church's own frame (`props.ts`) |
| Trigger | The church is unlocked. Decided when the door opens, so nothing visibly moves |
| Sees / hears | Mehdi steps in and **every pew is turned to face the door**, toward him. Lanterns burn on the altar. No one is there |
| Player does | Walk the aisle to the altar and the note. Nothing attacks |
| Damage | None |
| Reward / info | The note is read in this room: "The village was never truly empty." The bell rope is beside the pews |
| Repeats | Once |
| Ends | When the bell **rings, all the pews swing round to face the altar** over about 0.6 s. "The bell keeps them away." |
| Next | The turn is the player's proof that the bell works. It leads into the Watcher's attack |

Pews are symmetrical, so turning them leaves their collision unchanged. The existing church
collision is static and stays that way.

#### D6. The Keepsake on the Fountain  `P`

| | |
|---|---|
| Intensity / needs | 2 / **P**, **L** |
| Location | The fountain's rim, (0, 0) |
| Trigger | Middle game, first time the player walks within 5 m of the fountain |
| Sees / hears | A small object that does not belong, set on the rim and clean in the rain. A faint chime |
| Player does | Take it (Use). Doing so starts E4: the mist |
| Damage | None directly |
| Reward / info | **+100** (the `photograph` award, already in the score table). Mehdi recognises it |
| Repeats | Once |
| Ends | Taken |
| Next | Triggers E4 |

I need you to tell me what the object is (and, for the arrival, supply the photograph). I will not
make her face or choose her belongings.

### E. Survival events

#### E1. The Torch Stutters

| | |
|---|---|
| Intensity / needs | 2 / **now** |
| Location | The dark lane (D4) and House B's interior, (−4, −28): two places with no street lamp |
| Trigger | Middle game, the player carrying the flashlight in either place for more than 4 s, no hostile within 15 m |
| Sees / hears | The beam flickers for 2 s (the warning), then dies for about 6 s. It cannot be switched back on in that time. The world is rain and the dim lamp-glow |
| Player does | Wait, feel along a wall, or move toward a lamp. Nothing hostile is allowed to approach during it |
| Damage | None |
| Reward / info | Teaches how much the player depends on the light |
| Repeats | At most twice a run, never together with a monster event |
| Ends | The torch returns |
| Next | Raises the weight of the blackout |

This is not a battery: nothing drains and nothing has to be managed.

#### E2. The Generator Calls Them

| | |
|---|---|
| Intensity / needs | 4 / **S**, **A** |
| Location | The generator, (15.7, −8.9) |
| Trigger | The moment the generator starts, plus 25 s |
| Sees / hears | The machine's noise carries (`generator.run`). Cries from two edges. Two small monsters start toward it |
| Player does | **Fight** at the generator (the church wall behind him), **take the key** (1.4 m away) **and unlock the door** (two presses) to get inside, or **hide** |
| Damage | Yes, if they arrive and he is noticed |
| Reward / info | Kills +150. The mission still advances if he goes straight for the key |
| Repeats | Once |
| Ends | Both dead or lost, or he is inside |
| Next | After it, a quiet window of at least 45 s, then D2 may begin |

#### E3. The Blackout

| | |
|---|---|
| Intensity / needs | 4 / **S**, **A** |
| Location | The whole village, then the generator and the church |
| Trigger | D2 ignored for 25 s with the player still near the church, **or**, if D2 never fired, 120 s after the generator started with the church still locked. Never once the church is open (that is P4) |
| Sees / hears | The lamps go out in a wave, away from the generator, in about 3 s. Only his torch and the lantern glows remain. The note's words are literally true. Distant cries from three edges |
| Player does | **Steady the generator** (hold, 3 s) to bring the light back; **or hide** crouched with the torch off; **or**, if the church is already unlocked, run for the altar lanterns |
| Damage | Possible. The monsters take at least 8 s to arrive; the light returns when the generator is steadied |
| Reward / info | Surviving it is the way on |
| Repeats | Once |
| Ends | Light returns, or the monsters are dead or have lost him |
| Next | The player now understands the rule. The Watcher's attack at the bell follows |

#### E4. The Mist Comes In

| | |
|---|---|
| Intensity / needs | 2 / **now** |
| Location | The main street around the fountain |
| Trigger | The keepsake (D6) is taken, or, if that does not exist, middle game with a 2-minute minimum since the start of play |
| Sees / hears | The fog thickens from 0.028 to about 0.06 over 4 s and stays 20 s. Lamp halos swell. Sight is short for everyone: monsters' sight range is cut to 60% for the same time, so it is fair |
| Player does | Move carefully, listen. Use the lit lamps as landmarks |
| Damage | None by itself |
| Reward / info | Atmosphere; the world changes shape |
| Repeats | Once |
| Ends | The mist thins |
| Next | Never starts a hostile event while it is thick |

#### Rule R. Fight, hide or run

Not an event. Every hostile event (C1 to C5, E2, E3) is authored with all three answers and tested
for them: a doorway or wall that makes fighting fair, cover that already exists (`COVER`), and a lit
area or a sight-breaking corner to run to.

### Coverage against your list

| You asked for | Events |
|---|---|
| Lights flickering or going out | A1, A4, E3, B4 |
| Doors opening or closing | A2 (door shudder). House doorways have no doors, so real doors would be **G**; I have not proposed them |
| Objects moving when not looked at | A3, D5 |
| Strange sounds from buildings | A2, D1, B3 |
| Shadows in the distance | B2, C5 |
| A familiar place made unfamiliar | D5, B5, E4, A3 |
| False footsteps | B1 |
| A silhouette in a window | B2 (on the wall: the houses are shells with windows that cannot be stood behind) |
| A place temporarily different | A4 (lit to dark), B4, D5 |
| Radio interference with messages | B3, D3 |
| A sensation of something behind | B1 |
| Small monsters from fair places | C1 to C4 |
| Enemies investigating sounds | C2 |
| Monsters blocking a route | C3 |
| Avoidable ambushes | C1 |
| Enemies retreating and returning another way | C4 |
| A locked building with a discovery | A2 then D5 |
| A mysterious object that triggers an event | D6 |
| Generator malfunction | D2 |
| Radio signal leading to a clue | D3 |
| A dangerous shortcut against a safer route | D4 |
| Temporary loss of flashlight power | E1 |
| An attack while interacting with an objective | E2, and the bell (already designed) |
| A temporary environmental hazard | E4, E3 |
| Fight, hide or escape | Rule R, C1 to C5 |

## 5. Progression across the ten minutes

**Events are tied to what the player has done, not to timestamps.** Each phase has an intensity
ceiling. Time only pushes the ceiling up if the player is slow.

| Phase | Starts when | Ceiling | Feeling | Events that may start |
|---|---|---|---|---|
| **P0 Arrival** | The opening ends | 1 | Quiet. Learn the rule "light is safe" | A1 |
| **P1 Search** | Flashlight taken | 2 | Something is wrong. Signs, not threats | A1, A2, A3, B1, B4, B5, D6, B2 (**W**) |
| **P2 Hunt** | Two components carried, **or** 6:00 or less on the clock | 3 | It knows you are here | The above, plus B3, C1 to C4, C5 (**W**), E1, E4, D4 |
| **P3 Power** | The generator is started | 4 | The village reacts | A4 (first), E2, D2, E3, D3, plus ambient events |
| **P4 Church** | The church is unlocked | 3, hostile only from the bell script | The room itself | D5, D1; nothing else hostile until the bell |
| **P5 Bell** | The bell hold begins | Scripted | Fight at the rope: the Watcher | Owned by the bell scene |
| **P6 Climax** | The bell rings | Scripted | The boss | Owned by Stage E |
| **Ending** | The fragment is taken | None | Cards | Nothing |

**Time pressure.** With 6:00 left the player counts as being in P2 at least; with 3:00 left the ceiling
rises by one (never above 4); with 1:00 left hostile events become *rarer*, not more frequent, because
the clock and its warnings already supply the panic. With 0:30 left nothing new starts.

**Intended shape of a typical run** (illustrative, not scheduled; the timings come from a player who
takes about 8 minutes):

| About | Player is | What he may meet |
|---|---|---|
| 0:00 to 0:45 | Arriving, finding the car | Nothing hostile. A1 on the first lamp. Rain, wind |
| 0:45 to 2:30 | With the flashlight, searching houses | A3 in a house he left. B1 on the street. B4 across the road. B2 when he looks back (**W**) |
| 2:30 to 4:30 | Two components in hand, hunted | B3 (the radio speaks), C1 at a post, E4 mist, C2 if he runs; C5 through a doorway (**W**) |
| 4:30 to 6:30 | At the generator | A4 the surge and the dead lamp; E2 the call; a quiet window; D2 the stutter |
| 6:30 to 8:00 | Church open | D5 the pews; D1 the scratching; the note; E3 if the generator was ignored |
| 8:00 to 9:00 | The bell | The Watcher, then the boss (Stage E) |
| Last 30 s | Anything | No new event |

Rough counts per run: **12 to 16 events**, of which about 8 are atmospheric (intensity 1 to 2), 4 are
reactive (3), and 2 or 3 are dangerous (4). At least 40% of the time passes with nothing
happening at all: that is the relief.

## 6. Map and location plan

One character is 2 m wide and 4 m tall (north is up). `#` buildings, `*` street lamps, letters are
landmarks. Real coordinates are in the table below.

```
          0    5    0    5    0    5    0    5
  -38 ....................................
  -34 ............#####...................
  -30 ............##B##...........R.......
  -26 ............#####.....#####.........
  -22 ..........###........########.......
  -18 ........#######....####T####........
  -14 ........###A###...########..........
  -10 ..........##*.......*d##g...........
   -6 ....................................
   -2 ....*...........F..........######...
    2 .G............*............######...
    6 .......####................*##K##...
   10 ....C..##H#................######...
   14 .......####.......*.................
   18 ..............######................
   22 ..............###S##................
   26 ..............######................
   30 ....................................

G west gate (spawn)   C car   A House A   B House B   H House C (shell)   S House South (shell)
F fountain   K garage   T church   d church door   g generator   R rear gate
```

Column c is x = 2c − 33; each row is 4 m of z, starting at the number shown.

| Zone | Where | Events that use it |
|---|---|---|
| **Gate and car** | (−29.5, 4) to (−24, 11) | A1 (lamp at (−25, −1.5)), B2 (the wall, **W**) |
| **West street** | between the car and the fountain | B1, B4 (House C's front, around (−15, 7.5)), C1 post west |
| **Fountain** | (0, 0), r 8 | B5, D6, E4, C3 |
| **House A** | (−10, −14), door (−6.8, −9.5) | A3, B3 (radio (−12.4, −13.8)), C5 look-out |
| **Dark lane** | the line from House A's door (−6.8, −9.5) to the church door (10.3, −8.7), past the corner of House A at (−4, −13.4) | D4, E1, an ambush at the corner |
| **House B** | (−4, −28), door (−3.5, −23) | A3, E1, B1 (wood variant) |
| **East street** | fountain to the garage | C1 post east, C2, C3 |
| **Garage** | (27, 6), door (21, 6) | C5 look-out, D3 cache (crates at the back, about (28.0, 1.3)) |
| **Church front** | door (10.3, −8.7), generator (15.7, −8.9), key (14.1, −8.4) | A2, A4, D2, E2, E3 |
| **Nave and tower** | church interior; bell rope (9.2, −15.2); altar and fragment (18, −20.5); note (14.9, −22.4) | D5, D1, bell, boss |
| **South** | House South (1, 22) and the street loop | C3 detour, D4 alternative |
| **Edges** | (−30, −30), (−30, 26), (32, 24), (33, −12), (6, −35), (8, 29) | Where hostile things enter and leave (C2, C4, E2, E3) |

Lamps in play: the three that burn from the start are at (−25, −1.5), (−5, 4) and (21, 8); the others
at (7, −7), (−8, −7) and (4, 15) wait for the generator, and so do the wall lamps on House C and House
South. (`props.ts`: `EMERGENCY_POSTS`.) That asymmetry is what gives A1, A4 and E3 their shape.

## 7. Trigger, cooldown and anti-repetition rules

**Every event has:** a phase window, preconditions on the player's place and the story, a cost
(its intensity), a cooldown, a maximum number of times per run, and a list of events it cannot
overlap.

**Global spacing** (after an event ends):

| Last event intensity | Quiet gap before the next event of intensity 2 or more | Before an intensity 1 |
|---|---|---|
| 1 | 12 s | 6 s |
| 2 | 20 s | 10 s |
| 3 | 30 s | 15 s |
| 4 | 45 s | 25 s |

**Concurrency.** Events own *channels*. Two events may run together only if they use different
channels and the combined intensity is 3 or less.

| Channel | Used by |
|---|---|
| Light | A1, A4, B4, D2, E1, E3 |
| Audio, positional | B1, B3, B5, A2, D1 |
| Props | A3, D5 |
| Fog | E4 |
| Monsters | C1 to C5, E2, E3 |
| Radio | B3, D3 |
| HUD or hold | D2, D6, bell |

Examples that **never** run together: E3 and E4; any two Monster events unless the event says so; E1
and anything with a monster; B1 and C2; D2 and E2.

**Anti-repetition.**
- Each event has a `max` per run (most are 1).
- The same category is not chosen three times in a row.
- Choosing weights drop by 75% for every time an event already ran this run.
- The same place cannot host two events within 60 s.
- Which edge a monster uses is never the same as the last.

**Randomness.** A seeded generator (the seed is saved with the run), so a run can be reproduced in
a test and Continue does not reshuffle. Selection is weighted by phase fit, place fit, tension fit and
novelty, never uniform.

**Tension.** A number from 0 to 100 that rises when the player is exposed (dark ground, noise, low
health, many seconds since anything happened) and falls in safe places (lit interiors, after a fight).
The director picks events whose intensity is near the target for the phase. Long calm raises the
chance of an event; a recent event lowers it. This is what makes a quiet minute feel threatening
without scheduling it.

**Refuges.** The lit interiors (House A, House B, the garage while lanterns burn) are never the
start of a hostile event, and tension falls faster in them. The Watcher can still walk in through the
doorways, so refuge is relief, not immunity.

**What a saved game remembers:** the seed, the number of times each event ran, the end time of the last
event, the tension. Not an event in progress: on Continue, an unfinished event is counted as done and
not replayed.

## 8. Optional discoveries and rewards

Every discovery is a `secret` (+100) or `photograph` (+100) or `supply` (+50), each with its own id,
so the existing anti-farming rule (once per id) applies with no new system. Kills keep their approved
+150, once per monster, and I propose a ceiling of **8 kills** a run in case the director ever
respawns one.

| id | Discovery | Where | What it shows | Risk | Needs |
|---|---|---|---|---|---|
| S1 | **The photograph** | Near the car, the first thing after the arrival | Nour's photograph, from you | None | **P** |
| S2 | **The keepsake** | The fountain rim (D6) | An object of hers | Triggers the mist (E4) | **P**, **L** |
| S3 | **The Signal** | The radio after B3 (D3) | A second, hidden message | None | **L**, **A** |
| S4 | **The Caretaker's logbook** | Behind the crates at the back of the garage, about (28.0, 1.3) | A page in the Journal about the villagers who gave up waiting for someone who never came | The garage is on the Watcher's round | **L** |
| S5 | **The set table** | House B's table, about (−2.5, −29.3) | A table laid for two; Mehdi's reaction | None | **L** |
| S6 | **The dark lane cache** | The dark lane (D4) | An extra bandage (`supply` +50) and a secret (+100) | An ambush post (C1) | **S** |
| S7 | **The seven marks** | Seven small carved marks on the gate pillar, the car, the fountain basin, House A's doorframe, the garage beam, House B's shelf, the church door | Seven marks for seven worlds; the Journal counts them. Completing the set is the reward (+100) | Time: they are spread across the whole village | **G**, symbol design from you |

Possible bonus from discoveries: about +600 (S1 to S6) plus +100 for the marks, compared with about
2,100 for a normal run today. That is a real reason to explore, without letting exploration
overtake the main route.

**The honest problem with this section.** The clock is ten minutes, and most players will not stop for a
secret under a countdown. Three ways to deal with that, my recommendation first:

1. **Put the discoveries on or beside the critical path.** S1, S3, S4, S5 and S6 are all within a few
   metres of places the player must go anyway (the car, House A, the garage, House B, the lane).
2. **Accept it:** discoveries are for a second run, when the player knows the map.
3. **Give a few discoveries a small time reward** (say +10 s each, at most 30 s a run). This changes
   the Game Over balance, so I would only do it if you ask.

Environmental storytelling that costs nothing and needs no interaction: the lit lanterns on tables in
House A, House B and the garage; the pews turned to the door; the lamp posts; the windows. They are
placed by A3, B4 and D5, not by extra props.

## 9. Memorable moments

Six moments I think this level should be remembered for. Each is built from the events above.

1. **The pews turn.** Mehdi opens the church. Every pew faces him, as if the congregation has been
   waiting for him to come in. He reads the note beside them: "The village was never truly empty." Then
   he rings the bell, and the moment it rings all the pews swing back to face the altar. The note said
   the bell keeps them away, and now he sees it do it. (D5, A2, bell.)
2. **The radio says his own words.** Static in House A. Out of it, in a voice that is not his, "There's
   no way back..." and then "Mehdi." The player realises the Keeper has been listening since the first
   second of the game. It pays off the last line of the ending. (B3, D3.)
3. **The wave of light, and the lamp that stays dark.** The generator starts and the lamps come on,
   one after another, outward through the fog, until the whole village is lit. One lamp, on House C,
   does not. Minutes earlier, the same windows lit up with nobody inside. (A4, B4.)
4. **The late footstep.** On an empty street, steps behind him in time with his own. He stops. They stop,
   half a step late. He turns: nothing. He turns back and walks, and one more step comes after a
   silence. (B1.)
5. **When the lights go out, do not stay.** The note's sentence becomes a mechanic. The lamps die in a
   wave. The generator can be steadied (a hold, three seconds, with things coming) or he can run
   for the lit altar. The player works out that light is safety and feels what the note meant. (D2,
   E3.)
6. **The Watcher on the wall.** He looks back at the gate he came through. A tall silhouette stands on
   top of it against the fog. When he looks again it is gone. "There's no way back..." has become
   true. (B2, **W**.)
7. *(Stage E)* **The scratching in the wall**, which turns out to be the boss. (D1.)

## 10. The event director (architecture)

A small, pure-TypeScript director that decides *what happens when*. The existing systems do the
*how*. Nothing continuous is added.

```
src/levels/level01/director/
  director.ts     pure: step(state, snapshot, dt) -> { state, commands }   (no React, no three.js)
  events.ts       the event table: id, category, intensity, phase window, preconditions, cooldown, max, channels, tell
  zones.ts        pure zone lookup from BUILDINGS and the layout
  tension.ts      the tension number: how it rises and falls
  fairness.ts     the guards of section 2 as functions (spawn distance, view cone, damage budget)
  rng.ts          seeded generator, saved with the run
  effects.ts      command types: light.flicker, light.fail, window.glow, prop.turn, fog.to,
                  audio.cue, radio.say, monster.spawn, hold.begin, hud.cue
  DirectorView.tsx   reads commands and applies them (lights, props, fog); one small component
  director.store.ts  tiny zustand store for the HUD and the test hook (window.__director with ?debug)
```

**Inputs** (a snapshot, rebuilt twice a second): story state, `left` on the clock, the player's position,
facing, speed and crouch, whether the torch is on, health, the Watcher (if enabled) and monster
positions, the open phase (map, pause), the zone the player is in.

**Outputs**: a short list of commands. The view layer consumes them: it does not decide anything.

**Tick rate.** The director thinks at **2 Hz**, not per frame. Effects that animate (a flicker, a
turn) run for a few seconds in the existing frame loop and then stop.

**How it fits what exists**

- `StoryPlayer.onFrame` already runs every frame: it advances a half-second timer and calls the director.
- Lamps: `assignLights` already ranks and fades. The director adds a per-lamp *gain* (0 to 1) that
  multiplies the intensity. The number of real lights never changes, so there is no shader recompile.
- Windows: a material emissive value, shared by the front windows of one building.
- Props: instance matrices for the ten pews and a handful of chairs and lanterns, written once per
  event.
- Monsters: they use the Watcher's walking, nav grid, spawn-out-of-view and senses code, with
  different numbers (Stage C).
- Score, save, map: `storyAwards` gains discovery ids; `save.ts` gains one optional field
  (`director`), so old saves still load; `mapData.ts` reveals a pin for D3 and S6.
- Audio: every cue goes through the existing engine, so it respects the approved list
  (`APPROVED_SOUNDS`): an unapproved cue is silent, and the event still works.

**Adding an event** later means adding one row in `events.ts` and, if it is new, one command. The
director itself does not change.

## 11. Performance

| Concern | Plan |
|---|---|
| CPU | The director runs twice a second over about 24 event rows: far below one millisecond. No per-frame allocation. |
| Lights | No new lights. Gain on the existing pool. |
| Draw calls | None added. The pews and chairs are existing instances; windows and fog change a value. |
| Monsters | At most **3** small monsters plus the Watcher alive at once. The nav request limits already in place (0.25 s minimum interval per agent) apply. |
| Audio | The engine's voice caps per sound apply; positional cues are few and short. |
| Memory | No new models or textures, other than whatever the small monster and the boss need (their budgets are already set: 5,000 and 15,000 triangles at most). |
| React | The director does not re-render the interface per frame. The HUD changes only on commands. |
| Phones | The mist, the blackout and the surge reduce, not add, what is drawn. The low quality tier already has fewer lights; the gain works the same there. |

Target: **less than 0.3 ms per frame on average** for director plus effects. I have **not measured**
any of this. I would measure it with `?fps` and `?navbench` on the first build, and I will not claim
anything about phones until a real phone has run it.

## 12. Testing scenarios

All of these are automated; none replaces you playing it.

**Unit tests (pure director, many seeded runs)**

1. Over 1,000 seeded runs with simulated player paths (fast, slow, lingering, running): no hostile
   event before 45 s; none in the last 30 s; none during the opening or ending.
2. No two events overlap on the same channel; no two intensity-3-or-more events inside their quiet
   gap; the concurrency table holds.
3. Each event's maximum per run holds; the same category never three in a row.
4. Every hostile event spawns 20 m or more from the player and outside the view cone.
5. The first perceptible cue is 3 s or more before any possible hit.
6. The damage budget (6 possible hits) holds; with health 25 or less and no bandage, the ceiling is 2.
7. Time tax stays at 45 s or less in a simulated normal run.
8. Same seed, same run; the saved state reproduces the same next choice after Continue.
9. A save with no `director` field loads; one with a damaged one is rejected, not guessed.
10. Phase ceilings: nothing above 1 in P0, above 2 in P1, and so on.

**Browser tests (production build, `?debug` with a `window.__director` hook that can force an event)**

11. Each event runs, ends, and leaves the game playable: A1, A2, A3, A4, B1, B3, B4, B5, D2, D3, D5, E1, E3, E4.
12. A3 and D5 leave every doorway passable (walk the nav grid before and after).
13. D2's hold works on keyboard and by emulated touch at 844 × 390 and 667 × 375; its prompt and bar
    never overlap a button.
14. E3 can be survived three ways: steady the generator, run into the church, and hide.
15. A full World 1 run by keyboard and by emulated touch with the director on: completes, the clock
    and Game Over still work, and no event breaks the bell or the fragment.
16. Score: each discovery scores once, and a second visit or a Retry does not score it again within a
    run.
17. A frame-time check with all effects active (tolerance set once measured).
18. Retry: a new run reseeds and forgets what happened; best score and world progress are kept.

I will report counts honestly and say whether any human played it and whether a real phone was used.

## 13. Implementation roadmap

Prioritised by how much each step changes the feel against how much it risks. Nothing starts without
your approval, and each step can be approved or cut on its own.

| Step | What | Events | Needs from you | Size |
|---|---|---|---|---|
| **R1** | The director, zones, tension, fairness, seeded randomness, save field, debug hook, unit tests | none visible yet | The architecture | Medium |
| **R2** | Atmosphere with nothing new to approve but how it looks | A1, A3, A4, B4, E1, E4, D5 (pews), A2 (shudder) | Approve each event | Medium |
| **R3** | The generator and the radio | D2, E3 (lights only, no monsters yet), B3, D3 and the discoveries S3, S4, S5 | Wording of new lines (**L**); the audio you choose to turn on | Medium |
| **R4** | Your photograph and object | S1, S2, D6 | **P**, from you | Small |
| **R5** | Small monsters in the village | C1 to C4, E2, E3 with monsters, D4's lane, S6 | **S** (design shown first, then approval) | Large (Stage C) |
| **R6** | The Watcher | B2, C5, the Watcher's attack at the bell | **W** | Medium |
| **R7** | The boss foreshadow | D1 | **B** | Small, with Stage E |
| **R8** | Sound pass | Cues for every event, one at a time | Your listening approval per sound | Small |
| **R9** | Balance and a human playtest | all | You playing it | Yours |

My recommendation: **R1 and R2 first.** Together they give the village a pulse (lamps stutter,
rooms change, the church knocks, the pews turn) with no enemy, no new sound and no new asset, and
they can be judged by looking at screenshots and playing. R3 and R4 follow. R5 and R6 are where it
gets dangerous, and they depend on decisions that are yours.

## 14. Decisions I need from you

1. **Which events do you want, cut, or change?** Say yes, no or "change" for each ID, or approve
   tiers: R2 (atmosphere), R3 (generator and radio), and so on.
2. **Exploration against the clock** (section 8): put discoveries on the critical path, accept it, or
   add a small time reward.
3. **New words** (**L**): B3's single word "Mehdi." and the unknown voice, D3's radio message, the
   logbook page, the set table reaction, the keepsake reaction. I will write exact lines for you to
   approve before any of them is used.
4. **Nour's photograph and an object of hers** (**P**): what they are. I will not choose or draw.
5. **Small monsters** (**S**): approve Stage C's design step, and whether 15 damage per hit with a
   0.7 s warning is the right feel.
6. **The Watcher** (**W**): still waiting on your approval of its look. B2, C5 and the bell attack
   depend on it.
7. **Sounds**: no sound will be switched on without your listening. I will prepare a sheet that lists
   the event, the recording and what it does, one line each.
8. **House doors** (**G**): the houses are open doorways. Doors that swing would make "doors opening
   by themselves" possible, but that is a visual change. I have not proposed it. Say if you want it.
9. **The seven marks** (S7): a collectible set, needs your approval of the idea and the symbols.
10. **Scoring**: only existing kinds (+100 secret or photograph, +50 supply, kills as approved). I
    propose a ceiling of 8 kills a run. Say if you want anything else.

## 15. What this document does not know

- **No human has played the current build for time.** The 55-second critical path and the 5 to 8
  minute run are the earlier estimates in `design/level-01/level-design.md`, never measured by a
  person. The event counts and the "typical run" table depend on them.
- **Places are not yet checked on the nav grid.** I checked the coordinates against the building
  footprints and the existing props, but not whether, for example, the dark lane is wide enough for a
  fair fight, or whether the east wall of the church is the right place for the collapsed side.
  Those checks come first in R1.
- **The small monster does not exist.** Every number about it here is a proposal for Stage C's design.
- **No sound was listened to.** Cue choices are by name in the manifest, not by ear.
- **No performance was measured.** Section 11 is a plan and a target.
- **The Watcher is still preview only.** Events marked W cannot ship until you approve it.
- **Stage M is not yet approved**, and this builds on it.
- I did not touch any code, asset, sound, test or save format, and nothing is committed.

## 16. Built so far: R1 and the first atmosphere events

*(Added when R1 was built. Sections 1 to 15 above are the proposal and were not changed.)*

You approved the director (R1) and seven atmosphere events. This is what exists, as built. Nothing is
committed. Stage M is built but **not yet approved**; A4 (The Power Surge) and D5 (The Congregation)
wait on it and are **not built**. B3, B5 and D3 are concept only. Nothing hostile exists.

**The director** is pure TypeScript in `src/levels/level01/director/`:

| File | What it is |
|---|---|
| `rng.ts` | Seeded random (mulberry32). Every chance is drawn from it; its position is saved. |
| `zones.ts` | Where the player is: house A/B, garage, church, gate, fountain, dark lane, church front, House C front, and so on. |
| `tension.ts` | 0 to 100. Rises slowly outdoors, faster in the dark, falls in a lit room and after an event. |
| `fairness.ts` | Written and tested now for the hostile events to come: nothing spawns within 20 m or inside 65 degrees of view, none in the first 45 s or last 30 s, six possible hits per event, 45 s time tax. |
| `events.ts` | The seven events: when each may start, what it picks, what it does while it runs. |
| `director.ts` | Phases 0 to 5 with a ceiling on strength, the quiet after each event (12, 20, 30, 45 s by strength), one event at a time, no two sharing a channel, the same family never three times running, each repeat a quarter as likely. Decides twice a second. |
| `effects.ts` | The shapes: lamp dip, door knock, window glow, torch flicker, mist. Plain numbers the renderer reads. |
| `save.ts` | An optional `director` field in the save. A save from before it still loads; a damaged one is refused like any other damaged save. |
| `live.ts`, `snapshot.ts`, `debug.ts`, `DirectorView.tsx`, `changes.ts` | The running director, the read of the game it is given, `window.__director` under `?debug`, the House C windows and the mist, and the room changes. |

**The seven events, as built** (every one is intensity 1 or 2; none can hurt):

- **A1 The Lamp Stutters.** One of the three lamps lit from the start (not the unlit ones), when you
  are within 7 m and looking at it. About 2.8 s: it dips, goes out for a breath, and steadies. Light,
  halo and bulb all follow. Once per lamp, at most twice a run. No sound.
- **A2 The Church Knocks.** At the locked church door (no key, door shut), within 4 m and looking at
  it: the two leaves shudder three times and settle. **Silent**: the door's own sounds are not approved.
- **A3 The Room Remembers You.** After 20 s in House A or B, leaving, and 60 s away out of sight, one
  small change: a chair drawn back 0.35 m and turned (House A, House B), or the radio on House A's
  table turned (second change in House A). Kept in the save. At most two a run, never the same house
  twice running. The change moves what is drawn, not the collision.
- **B1 Footsteps Behind You.** After you have walked outdoors for 3 s with some unease built up:
  footfalls follow about 5 m back along your own path, from the **existing approved step recordings**
  placed behind you (no new file). It stops half a step late when you stop, ends silently if you turn
  to face it, and gives one last step if you move again after standing still. At most twice, 150 s apart.
- **B4 The Lit Window.** Before the power is on, from the street in front of House C at 10 to 35 m,
  looking at it: both front windows glow warm for about 5 s and go dark. Once.
- **E1 The Torch Stutters.** Torch on, 4 s in the dark lane or House B, in the middle phases: two flickers, about 6 s of dark
  (the torch is still "on"; the lens goes dark too), then flickers back. At most twice a run.
- **E4 The Mist Comes In.** Near the fountain, after 2 minutes, with some tension: the fog roughly
  doubles in density over 4 s, holds 20 s and thins over 6 s. Once.

**Things you should know:**

- **Sound.** No sound was switched on. The approved list is unchanged (the seven movement sounds). B1
  plays those same step recordings from behind you, under four new internal ids (`behind.cobble` and so
  on) that are allowed only while the matching `step.*` is approved. It is the one place an approved
  sound is used in a new way. If you would rather B1 were silent until you have heard it, say so.
- A1 and the others are not "events that replace scripted beats": the director adds nothing to the
  story's critical path, gives no points and no time.
- **Not measured by a person.** All of this was checked by unit tests and by an automated browser,
  in software rendering. Nobody has judged how it feels, and a real phone has not been used.
- A1: the lamp's own halo and bulb are dimmed with its light. The lamp's glass material is not.
- A3: a drawn-back chair keeps its old collision box (35 cm off). It is not near any doorway.
- B1 reads your recent path, so it needs a few seconds of walking before it can begin.
