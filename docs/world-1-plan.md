# World 1: implementation plan

13 December 2026. Updated 14 December: milestone 0 is approved and in the game, milestone 1 is
built and awaiting review. Milestones 2 to 6 are not built. Nothing is committed. The revised
story, awaiting approval, is in [world-1-mission-sequence.md](world-1-mission-sequence.md).

## What already works and is kept

| System | Where | Notes |
| --- | --- | --- |
| Movement, run, jump, collision | `src/player/`, `src/core/collision.ts` | Fixed-step, frame-rate independent |
| Crouch | `src/player/` | New in milestone 0, behind `?arms` |
| First-person arms and torch | `src/levels/level01/ArmsView.tsx` | Milestone 0, behind `?arms` |
| Story rules, prompts, objectives, saves | `src/levels/level01/story/` | Plain functions, unit tested |
| Watcher: pathfinding, states, sight, hearing, hiding checks, stuns | `src/levels/level01/watcher/`, `src/core/navgrid.ts` | Built and tested, **not in the game** ([watcher.md](watcher.md)) |
| Watcher model and nine clips | `scripts/assets/watcher/` | Built, not in the game |
| Audio engine and volume settings | `src/core/audio/` | Engine accepted; **no sound approved** ([audio.md](audio.md)) |
| Opening, ending, journal, pause, touch controls, seven world slots | `src/ui/` | |

## What is missing

| Mission | Missing |
| --- | --- |
| 1 Arrival | Nour's photograph and its cue, broken streetlights, symbols |
| 2 Equipment | Medical supplies, inventory screen, item descriptions |
| 3 First encounter | The Watcher appearing in the game |
| 4 The hunt | Player noise, hiding places (none exist), detection feedback, damage |
| 5 Combat | Weapon, health, stamina, light and heavy attacks, combo, dodge, push, hit detection, reactions, death and restart |
| 6 Components | Fuel canister and gear, clues, rising difficulty |
| 7 Church | Bell mechanism, progress bar, the fight around it |
| 8 Fragment | Fragment, ending cinematic, score screen, World 2 unlock |
| Across all | Score, multiplier and anti-farming, healing, new HUD |

## Where your brief differs from the game as it is

Please confirm these, because they change the story and puzzle you approved earlier.

| Now | Your brief | My proposal |
| --- | --- | --- |
| Components: fuse, generator handle, power switch | Fuel canister, electrical fuse, mechanical gear | Replace handle and switch with canister and gear, in the same places |
| Church key, then a note, then leave by the rear gate | Bell fight, then the fragment in the church ends the level | Keep the church key and door. The note stays as lore. The rear gate stays shut as scenery |
| Bell starts by itself with the generator | The player works the bell while attacked | New interaction with a progress bar |
| Watcher cannot be fought | Fought and stunned, never killed | As in your brief |
| No Nour photograph, no fragment | Both | Add them |

The wider story lines in `design/story-bible-proposal.md` are still unapproved. I would use your
brief's ending message word for word and write no other new dialogue without showing it to you.

## Design choices I would make

| Topic | Choice |
| --- | --- |
| Combat rules | Pure functions in `src/core/combat/`: health, stamina, attack timing, range and arc, stagger. The view only draws them, so a hit that shows is a hit that counts |
| Desktop dodge | Not in your control list. Proposal: `V`, or double-tap a direction |
| Right mouse | Heavy attack. No blocking: dodge and push cover it |
| Crouch | `Ctrl` and `C`. `Ctrl+W` closes a browser tab, so the game asks before leaving while `Ctrl` is held |
| Touch attacks | One Attack button (tap light, hold heavy), one Dodge button, Push appears only when the Watcher is in reach. Nine separate buttons do not fit a small phone |
| Anti-farming | One-off awards are keyed by id and saved. Stun and dodge awards have a cap per encounter |
| Restart | At the last checkpoint, keeping collected items |

## Milestones

Each ends with screenshots or a video, the changed files, test results, what is unfinished, and
your review.

| # | Milestone | Needs from you first |
| --- | --- | --- |
| 0 | Arms, torch, crouch | Approved |
| 1 | Health, stamina, dodge, healing, death and restart, score, HUD | Built, review now |
| 2 | Watcher in the game: fix clipping and the doorway attack, show it, then glimpse, hunt, hiding | Watcher approval after the fixes |
| 3 | Weapon and combat, with arm animations | Weapon approval |
| 4 | Three components, clues, escalation, opening, photograph | Photograph source |
| 5 | Bell fight, fragment, ending, score screen | Bell and fragment approval |
| 6 | Balance, phone layout, full playthroughs | A real phone |

## Assets that need your approval

None of these has been downloaded or made.

| Asset | Source I would try |
| --- | --- |
| Watcher model, after its fixes | Ours, made by script |
| Improvised weapon (a pipe or wrench) | A CC0 model, or made by script |
| Nour's photograph | **From you.** I will not invent her face |
| Fuel canister, gear, fuse, medical supplies | CC0 models, or made by script |
| Radio, world flashlight, car or truck | Still waiting from before |
| Church bell mechanism, key fragment, symbols, broken lamp | Made by script |
| Every sound, including the ones already playing | `/tools/audio.html` |

## Decisions, in order of urgency

1. **A restore point.** Everything since the first commit is uncommitted. I recommend committing
   before milestone 1. I will not do it without your yes.
2. The story table above.
3. **Sound.** The brief says no unapproved audio, but the game already plays sounds you have not
   approved. Review them, or tell me to mute them until you do.
4. Dodge key.
5. Nour's photograph.
6. Which phone Mehdi has, and where the game will be hosted.

## The date

17 December is four days away. Approvals and playtesting will set the pace more than the code. If
time runs short, I would cut in this order: persistent score records, the combo multiplier, extra
clues and symbols, heavy-attack combinations, the second hiding place type. I would not cut the
Watcher, health and restart, one weapon, the bell fight, the ending, or the phone test.
