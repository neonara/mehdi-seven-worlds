# Level 1 expansion: proposed mechanics and plan

12 December 2026. A proposal only: no game code has changed. All numbers are starting values, kept
in config and tuned by playtesting.

## Summary

Level 1 keeps its map, puzzle and order of play, and gains a threat you have to read and outwit:
you sneak, hide, distract, stun and run. **There are no weapons and the Watcher cannot be killed.**
Nothing is replaced and no dependency is added.

## Decisions needed

| # | Question | Recommendation |
|---|---|---|
| 1 | Combat: flashlight flare, shove and thrown distractions, no weapons? | Yes |
| 2 | Should the lights fail after the church note, bringing the Watcher back for a final chase to the gate? | Yes. Without it the last third of the level has no danger. The note already says "When the lights go out, do not stay." It changes the current rule that the bell drives the Watcher off for good |
| 3 | Use the revised Nour story (`design/story-bible-proposal.md`)? The opening cinematic depends on it | Yes. Still open: which object of yours is tied to the gate |
| 4 | A "Gentle" difficulty, so he can always finish his present? | Yes |
| 5 | Build the Watcher by script in Blender, with a test render before it enters the game? | Yes |
| 6 | Commit the current work to a new branch first? About 75 changed files are uncommitted | Yes, as a restore point before this much change |
| 7 | Which phone does Mehdi have? | Needed for the real-device test |

## Movement

| Action | Proposal | Keyboard and mouse | Touch |
|---|---|---|---|
| Walk | 3.2 m/s (as now) | WASD or arrows | Left joystick |
| Sprint | 8.1 m/s (was 6.5, 5.4 before that; raised 25% on 15 Dec), uses stamina | Hold Shift | Push the joystick past its ring (replaces Run) |
| Jump | about 0.55 m high | Space | Jump button |
| Crouch | 1.6 m/s, eye height 1.65 → 1.0 m, quieter and harder to see | C to toggle | Crouch button |
| Look | as now | Mouse | Swipe on the right |

- **Jump and ground detection:** real vertical velocity and gravity. Low props get a height, so you can
  clear or stand on crates and buckets; barrels, tables and walls still block. No perch puts you out of
  the Watcher's reach.
- **Stamina:** 100. Sprinting drains it in about 6 seconds (about 32 m), a jump costs 10. It recovers
  after 1 second, faster when crouched and still. When empty, no sprint until it reaches 30, and you
  hear yourself breathing.
- **Camera:** a light step bob, a dip on landing and a smooth crouch, with a "reduce camera motion"
  setting.
- **Frame rate:** movement, jumping and stamina run on the existing fixed-step clock.
- Ctrl is deliberately unused: Ctrl+W closes the browser tab.

## Survival and combat (needs your approval)

| Mechanic | How it works | Balance |
|---|---|---|
| Health | Three wounds. A hit shows a red edge, a jolt and a sound, with 2 s of protection after | One heals after 25 s unseen |
| Death and restart | The third hit fades to black; you restart at the last checkpoint and keep all progress | No lost items |
| Flashlight flare | Hold the light on the Watcher (under 9 m, clear line of sight) for 0.8 s: stunned for 3 s | 25 s cooldown, shown on the light button. Afterwards it knows where you were |
| Shove | When it winds up to strike, press interact within 0.6 s: it staggers for 1.5 s | 40 s cooldown; no damage to it |
| Throwing | Pick up stones and bottles (about 10 places, carry 2). The noise draws it; a direct hit makes it flinch for 0.5 s | Left click or the Throw button, shown only while carrying |
| Hiding | Wardrobes, under beds, a confessional in the church. Interact to get in and out; you look out through a gap | Safe unless it saw you go in |

The flare is on right mouse, or holding the Light button. Hiding places do not exist yet (the
current furniture is too small), so I would build them in code with the existing textures.

First-person arms stay cut: thrown objects leave from the lower right of the view, and the shove is
shown by camera movement.

**Gentle mode:** five wounds, a slower chase, a slower detection meter and a 15 s flare cooldown.

## Watcher

**States:** patrol → suspicious → investigate → chase → attack → search → return, plus stunned and
repelled (bell).

**Senses**

| Sense | Proposal |
|---|---|
| Sight | 110° cone, 14 m; 18 m if your flashlight is on; 8 m if you are crouched without it. Walls block it, and tall props hide you when crouched |
| Hearing | Crouch steps 1.5 m, walking 6 m, sprinting 14 m, landing 8 m, doors 8 m, thrown object 14 m. Walls halve it |
| Warning | An awareness meter fills before it commits, with a growl and a look in your direction |

**Speeds:** patrol 1.3, investigate 2.2, chase 4.2 m/s: faster than your walk, slower than your sprint.

**It never cheats**

- It only moves along a path at its own speed. It never teleports.
- It first appears far away and out of your view.
- It knows only what it has seen or heard, and searches your last known position.
- It opens your hiding place only if it saw you enter. During a search it may check one nearby hiding
  place, never more.
- Lose its sight for 8 s and it searches for 20 s, then goes back to patrol.

**Through the story:** a distant glimpse after the first component, hunting after the second, driven
off when the bell rings, back for the final chase if you approve decision 2.

**Pathfinding:** a grid built from the existing collision shapes (measured in the repository
evaluation at 0.4 ms per typical path on this computer).

## Audio

One audio manager on the browser's Web Audio, with no library:

- Volume sliders for master, music, effects, ambience and voice, plus mute; saved between visits.
- Positional 3D sound for the Watcher, generator, bell and doors.
- Starts on the first tap, as phones require, and pauses with the game. Subtitles never depend on it.
- On an iPhone the silent switch can mute web game audio; the title screen will say so.

| Sound | Source |
|---|---|
| Rain and thunder | The CC0 candidates you have not yet approved (rain loop 3, one thunder strike) |
| Wind, heartbeat, flashlight, doors, items, generator, bell, radio static | Generated in code |
| Footsteps by surface, breathing, growls, enemy steps | Generated first. Growls and breathing may sound weak; I would shortlist CC0 recordings |
| Ambient music and chase music | Generated layers that react to the Watcher, or CC0 tracks I shortlist |
| Dialogue | Subtitles and radio static. A recording of Nour's lines in your own voice is optional |

Every sound, recorded or generated, goes on a listening page. Nothing enters the game until you have
approved it.

## Cinematics

Rendered live in the game, skippable, with subtitles. No video files.

| Moment | Content | Length |
|---|---|---|
| Opening | Nour's disappearance in title cards and narration, then the arrival at the village | about 30 s |
| First encounter | A figure under a lamp; the view is drawn toward it, then it walks out of the light | about 4 s |
| Generator and church | Lamps come on in sequence, the bell swings, the Watcher recoils and flees | about 10 s |
| World completion | The gate opens onto the forest path, Nour's voice, key fragment 1, summary | about 25 s |

No character appears on screen without your approval; Nour is present through words and her object.

## Architecture

The same React, three.js and React Three Fiber game, with rules kept separate from drawing.

| Area | Change |
|---|---|
| `src/core/` | New: vertical movement and stamina, noise events, navigation grid, audio manager |
| `src/core/collision.ts` | Extended with obstacle heights |
| `src/levels/level01/` | New: Watcher brain (plain functions) and drawing, hiding places, throwables, cinematics |
| Story, save, HUD, controls, menus | Extended: health, stamina, new buttons, audio settings, difficulty. Old saves still load |

## Testing

- **Unit:** movement, jump, crouch and stamina at 30, 60 and 144 fps; detection and hearing; scripted
  Watcher scenarios (escape, search, hiding, no teleporting); paths; save loading.
- **Browser:** new controls by keyboard and emulated touch, button overlap on small screens, caught and
  restart, and a full playthrough with both difficulties.
- **Audio positioning:** automated checks of the sound placement values, plus a headphone checklist for
  you.
- **Performance:** frame rate on this computer. **Mobile is only reported as tested after a run on a
  real phone**, using a checklist and the `?fps` overlay.
- All 68 unit tests and the existing browser tests keep passing.

## Schedule

My share of each stage is hours. The dates depend on how soon you can playtest and approve.

| Stage | Content | Playable by | From you |
|---|---|---|---|
| 1 | Movement: sprint stamina, jump, crouch, touch buttons | 13 Dec | 15 minutes on computer and phone |
| 2 | Watcher, health and restart, hiding; model test render in parallel | 14 Dec | Playtest, approve the model |
| 3 | Flare, shove, throwing, difficulty | 14 Dec | Playtest |
| 4 | Audio | 15 Dec | Listen and approve |
| 5 | Story lines and cinematics | 15 Dec | Watch |
| 6 | Full playthrough, phone tuning, fixes, deployment | 16 Dec | Real phone, hosting choice |

17 December stays empty.

**This is tight.** Code is the smaller risk; the larger ones are how the chase feels and how it runs on
a phone, which only playing will show. If time runs short, cut in this order:

1. Shove.
2. Standing on props (keep a plain hop).
3. Throwing.
4. Generator cinematic beyond the lamps and bell.
5. Ambient music (keep the heartbeat and chase music).
6. First-encounter camera move (keep the sighting).

Never cut: the Watcher, hiding, health and restart, crouch and stamina, core sound, opening, ending and
the phone test.
