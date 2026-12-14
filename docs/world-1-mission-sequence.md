# World 1: revised mission sequence

14 December 2026. **For approval. None of the story changes here are in the game.**

In short: the three components still power the church generator. The generator now drives the
bell's mechanism instead of ringing it by itself, you ring it while the Watcher attacks, and the
first key fragment appears in the church. The rear gate stays shut.

## The sequence

| # | Mission | What you do | Objective on screen | Existing lines used |
| --- | --- | --- | --- | --- |
| 1 | **Arrival** | The opening as now. Walk into the village: broken streetlights, symbols, Nour's photograph | Find a light | `intro.*`, `arrive.*` |
| 2 | **Equipment** | Take the flashlight. Search shelves for bandages. Hear the radio | Search the houses | `flashlight.*`, `radio.*` |
| 3 | **First sighting** | Take the first component. The Watcher stands far off, then is gone. No fight | Find the generator components (1/3) | `part.1`, `watcher.seen1`, `watcher.seen2` |
| 4 | **The hunt** | It now hunts by sight and sound. Crouch, switch the flashlight off, hide, distract it | Find the generator components (2/3) | `part.2`, `watcher.chase`, `watcher.escaped` |
| 5 | **First fight** | Take the weapon in the garage. The Watcher attacks: dodge, strike, push. Stun it and it withdraws | Drive it off | none |
| 6 | **The generator** | Find the third component. Carry all three to the generator outside the church, fit each, start it | Install the components / Start the generator | `part.3`, `gen.*` |
| 7 | **The bell** | Take the key, unlock the church, work the bell while the Watcher attacks. A progress bar fills; being hit stops it but keeps what is filled | Take the church key / Unlock the church / Ring the bell | `church.locked`, `key.got` |
| 8 | **The fragment** | The bell drives the Watcher away. Take the fragment at the altar. Ending, score, World 2 unlocks | Take the fragment | ending message below |

## The three components

| Component | Where | Replaces | What fitting it does |
| --- | --- | --- | --- |
| Electrical fuse | House A, on the cabinet (unchanged) | — | Closes the generator's panel |
| Fuel canister | The garage | Generator handle | Fills the tank |
| Mechanical gear | House B | Power switch | Completes the drive to the bell |

They can be found and fitted in any order, as now. The generator starts only with all three. The
component lines (`part.1` to `part.3`) and the generator lines (`gen.*`) stay true word for word.

## Changes to what you approved before

| Now | Proposed |
| --- | --- |
| Generator handle and power switch | Fuel canister and mechanical gear |
| The bell rings by itself when the generator starts | You ring it, under attack |
| The note must be read before leaving | Optional. It explains the bell, and counts as a secret (100 points) |
| Leave through the rear gate | The gate cannot be opened. The level ends in the church |
| `escape.1` "That was too close..." and `escape.2` "At least I'm out." | Not used: you no longer leave |
| No ending message | Your message, word for word (below) |

Ending message, from your brief: *"She is still alive. Seven worlds separate you. Find the seven
fragments, Mehdi. But the Keeper knows you're coming."* Shown as title cards, with no speaker.

## One gap to decide

Nothing before the ending mentions Nour, so "She is still alive" arrives without a "she". Options:

1. **Add two opening lines** from the earlier story proposal: *"Three nights ago, Nour
   disappeared."* and *"No message. No goodbye. Only a door that was never there before."*
2. **Add one line at the photograph** in mission 1: Mehdi, *"Nour..."*.
3. Leave it, and let the photograph carry it.

I recommend 1. It needs your approval like every other line.

## What each part needs before it can be built

| Mission | Needs |
| --- | --- |
| 1 | Nour's photograph from you. Approval of the broken-lamp and symbol designs |
| 3, 4 | The Watcher's clipping and doorway attack fixed, then your approval of the model |
| 5 | Approval of the weapon |
| 6 | Approval of the canister and gear |
| 7, 8 | Approval of the bell mechanism and the fragment |

A saved game from before the component change will start the level again.
