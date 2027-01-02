# World 3: The Night Ward. Design record and decisions

Written 28 Dec 2026, before implementation. Canon comes from `design/story-bible-proposal.md` (row 3 of the seven worlds)
and is not changed. Everything marked **new** was decided here because the canon is silent, and is open to correction.

## 1. Canon (kept as written)
| Fact | Source |
|---|---|
| The Night Ward, a hospital with no dawn | story bible |
| Guardian: the Matron, who hunts by sound | story bible |
| Move quietly, read the charts, bring the power back | story bible |
| Clue: a chart in Nour's name, dated tomorrow | story bible |
| Reward: fragment 3. Mehdi learns she is unhurt, but being made to forget | story bible |
| World 4 is where her memories are kept (its name is never shown while it is locked) | story bible |
| Nour never appears; no face and no belongings are invented | standing rule |

## 2. What the audit found
- World 1 is complete: combat, arsenal, bugs, Watcher, saves, audio approval list.
- World 2 ships as "Step A": objectives, tide, saves and an ending, but no enemies or boss, and its ending recorded nothing,
  so World 3 could never unlock.
- Reusable as they are: player controller, arms, vitals, melee, firearm, hitscan, arsenal, score, nav grid, navigator, audio engine,
  post-processing, quality tiers, touch controls, campaign carry-over.
- Missing for World 3: sound as a gameplay system, an enemy that hunts by it, humanoid enemies, lures, a boss, interior lighting.

## 3. New decisions
**One idea: the ward is quiet, and everything you do is heard.** The Matron is blind. She knows only what she hears, and goes to
where the sound was, not to where Mehdi is. Standing still beside her is safe until she touches you.

- **Arrival.** Mehdi steps out of the lighthouse beam into a walled courtyard in the rain. Every clock reads 5:59.
- **The staff** are empty uniforms: nobody is inside. (No gore, and no victims are beaten.)
- **Sutures** use World 1's crawler model in a pale finish. They wait under beds, bite, and go back under.
- **Orderlies** see and hear, patrol, search, stagger and collapse into empty cloth.
- **The Matron** stalks from the third chart onward and cannot be killed there. In the theatre she can.
- **Trays** can be set to fall after four seconds, so the noise is somewhere Mehdi is not.
- **Theatre lamps** are the only light she cannot bear. Under one she can be hurt.
- **Room 7.** Nour wrote one name on the wall so as not to lose it. That name is Mehdi's.
- **Ending.** The clock moves to six and the first dawn comes through the theatre's dome.

## 4. Objective chain
1. Enter the hospital. 2. Read the admissions register. 3. Find the night porter's keys (safe room, save).
4. Read the three charts in Ward Three. 5. Open the dispensary cabinet and take the fuse (code from the charts).
6. Restore the power (save). 7. Find Room 7 (save). 8. Reach the theatre and face the Matron (safe room, save).
9. Take the third fragment.

Optional: five patients' wristbands, the day room, the linen store behind a barricade, a handgun, ammunition, bandages.

## 5. The Matron, in the theatre (three phases, 300 health each)
| Phase | What she does | How she is beaten |
|---|---|---|
| 1 | Hunts by sound; reaching blow with a 0.9 s warning | Set a tray under a lamp, go quietly to its switch, light it when she arrives |
| 2 | Also screams: a ring that crosses the floor. Calls two orderlies | A pillar stops the ring; so does a dodge |
| 3 | Deaf and wild: aims, then charges in a straight line | Dodge; she hits the wall and is open |

**The lamp is taught before it is needed** (31 Dec 2026, approved by the owner on 1 Jan 2027). When the power comes back she walks to the plant room, and the lamp inside its
door comes on over her: she cowers in the same circle of light, with the same cry, and runs. The orderlies neither see nor hear him
until she does. Numbers are in `LESSON`. In the theatre the hint comes after 40 s, not 75.

**Frame rate of the fight** (2 Jan 2027, automated, the owner's laptop, high): 60 fps in every phase at 1920x1200, worst frame 28 to 34 ms;
it was 54 to 56 fps with 100 ms when she died. None of it changes the picture. `thrift.ts` skips lamps that add nothing, never lights what is hidden,
and draws his arms first. `Warm.tsx` draws everything once behind the loading screen. The hitch at her death was the walking map
being made again as the doors opened: `core/navgrid.ts` now makes the same map without testing cells far from a wall.
A frame costs about 16.2 ms of the 16.7 there are, so there is little room for more in the theatre.

**Three moments with the Matron** (1 Jan 2027, asked for and approved by the owner; numbers in `SCARES`), each once, with her own model and sounds:
she walks past the dispensary as he turns from the cabinet, and the dead corridor lamp flickers on over her (asked for and approved by the owner the same day); the first time he stands still near her she comes, bends over him, listens
and goes (any noise and she strikes); and she is in Room 7's doorway when he turns from the wall, where nothing he does brings her in.

**The five names** (1 Jan 2027, a reward asked for and approved by the owner; `VIGIL`). With every wristband found, five warm lights burn at the far
end of the theatre. Once in each fight the blow that would have killed him leaves him 45 health instead: the lights flare, the
Matron reels and can be hurt, and they go out. They burn again at dawn.
As they save him: "Five names. They remembered me back." (approved by the owner on 2 Jan 2027).

**The noise mark** by the vitals: an ear and four waves (crouch, walk, run or blow, shot). It turns red when somebody turns to it. Kept by the owner on 1 Jan 2027.

**Shut doors** say why when he walks up to them.

## 6. Audio
World 3 has its own list, `level03/audio/approved.ts`: everything World 1 has on, plus doors, keys, pickups, the generator, drips,
creaks and three pieces of music, turned on by the owner on 31 Dec 2026. World 1's list is unchanged. The torch click and
paper followed on 1 Jan 2027; only cards that are paper rustle. Music (`audio/score.ts`): none until the Matron walks, then suspense; chase while hunted and in the theatre; the
ending from the fragment on. Approved by the owner on 1 Jan 2027.

## 7. World 4
Finishing World 3 calls `completeWorld(3)`. World 4 then shows as unlocked and "Not built yet"; it cannot be entered.

## 8. Launch and review route
`npm run dev`, then open the address Vite prints. World 3 opens from **Worlds** once World 2 is finished.

To review it without finishing World 2, use a private browser window (so a real save is not touched), and in its console run
`localStorage.setItem('mehdi.worlds', '[1,2]')`, then reload and choose World 3. Entered that way, he has no weapon until the
pipe in the porter's lodge.

This route contains spoilers. North is ahead on arrival.
1. **Courtyard.** Cross it and go in by the porch.
2. **Entrance hall.** Read the register on the desk. The day room is east: one orderly, a wristband, a bandage, ammunition.
3. **Porter's lodge**, west of the hall. Safe, and it saves. Pipe, keys, a note, a bandage.
4. **Main corridor**, then **Ward Three** to the west. Three charts at the beds. Crouch: things under the beds wake at footsteps.
5. **Dispensary**, east of the corridor. The cabinet code is the three doses in the order they were given: 4 1 7.
6. **Plant room**, east, further along. Fit the fuse. It saves, and the noise brings company.
7. **Linen store**, west, behind the barricade: the handgun and a wristband. Optional.
8. **Rooms 5, 6 and 7**, west side of the north corridor. Wristbands in 5 and 6. Read the wall in 7; it saves.
9. **Scrub room**, at the north end, east. Safe, and it saves. Then the **theatre**.
10. **The Matron.** Knock a tray over under a lamp, crouch to that lamp's switch, throw it when she comes, and strike while her
    bar is gold. When she starts to charge, dodge so that she hits a wall.
11. Take the fragment. World selection then shows 3 of 7 fragments.
