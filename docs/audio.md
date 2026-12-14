# World 1 audio: report

12 December 2026. The audit that came first is in [audio-audit.md](audio-audit.md). Nothing is
committed. **The engine is accepted. It has not run on a real phone.**

CC0 makes a sound usable, not approved.

**Since 14 December Mehdi's movement is heard, and nothing else.** You asked for it before anyone had
judged the recordings by ear. The game loads and plays only the ids listed in
`src/levels/level01/audio/approved.ts`:

| Move | Sound |
|---|---|
| Walking, running | Footsteps on cobbles, stone, floorboards or mud; faster and louder running, quiet crouched |
| Jumping | A rustle of clothing on take-off (there is no jump recording), a thud on landing |
| Crouching, standing up | A softer rustle |
| Dodging | A quicker rustle |
| After a long sprint | Heavy breathing |

Everything else is still muted. To turn a sound on, add its id to that file. The listening page plays
every one of them. "In the game" below means wired to an event, so that it is heard once turned on.
All the audio files are copied into a build, including the unused ones.

## Listening

`npm run dev`, then open `/tools/audio.html`. It lists every sound and variant with its length,
licence and source, and says whether the game uses it and whether you have approved it. It plays them through the game's own engine, and has volume, direction and distance
controls. Below them are the recordings awaiting approval, some alternatives, and the dialogue lines
still to record.

## What was fixed

The game had no audio at all, so there were no faulty systems to repair. Of the gaps in the audit:

| Gap | Now |
|---|---|
| Nothing played | A Web Audio manager (`src/core/audio/`), no new dependency |
| Radio static was only text | A burst and a static bed for as long as the radio lines are up. The caption stays |
| No bell | It rings from the church tower after the generator starts |
| Subtitles could drift from a recording | A recorded line sets its subtitle's duration |
| No volume settings | Master, music, effects, ambience and mute, on the title and pause screens, saved |
| Unused `"sound": "basement"` field | **Not done.** There is no basement and no sound for it |

Found by testing and fixed before this report: the suspense music had a near-silent loop point, a
sound fading out could come back after a pause, and pausing could click.

## Sounds

47 sounds in 89 files, 4.1 MB.

**Heard in the game**

- Environment: rain (muffled under roofs), wind, fountain, dripping water, wood
  creaking.
- Player: footsteps on cobbles, stone, floorboards and mud, faster and louder when running; heavy
  breathing after a long sprint. Landing, and clothing rustle for jumping, crouching and dodging.
- Interaction: flashlight on and off, picking up, keys, journal, church door, locked rattle, rear
  gate, fitting parts.
- Story: radio, generator start and hum, sparks, church bell.
- Music: opening, suspense (once two components are found), ending.

**Prepared, but silent until something is built**

| Sounds | Waiting for |
|---|---|
| Hurt, death | Health and restart |
| Swing or throw, impact, push | Those actions (melee is not approved) |
| Church door closing | A door that closes |
| Heartbeat | The Watcher: it follows how near and alert it is |
| Watcher: growl, steps, breathing, investigating, chase, attack, stunned, hit, fleeing | The Watcher in the game |
| Chase music | The same |

The rules for the Watcher's sounds are written and unit tested (`audio/watcherSound.ts`), but
**nothing calls them in the game**. Connecting them is part of bringing the Watcher in.

**Missing**

- All voices: 19 lines for Mehdi, 5 for the Caretaker, 4 from the note. Record them on a phone, name
  each after its line (`radio.1.wav`), put them in `game_media/voice/` and run
  `node scripts/audio/build.mjs`. No machine voices were used.
- Thunder: removed. The recording used was public domain, not CC0.
- A recording of a jump take-off, and a separate inventory sound beyond the journal.

## Mix

Speech first: while a line is up, rain and wind drop by half and music by more. Creaks
wait until nobody is talking. One piece of music at a time, often none. Footsteps and Watcher sounds
use several variants and never repeat one twice running. All levels are in `audio/sounds.ts`.

These are numbers chosen from measurements, not by ear. Expect to adjust them after listening.

## Assets and licences

Sources, authors and licences: [PROVENANCE.md](../public/assets/PROVENANCE.md). Files are rebuilt by
`node scripts/audio/build.mjs` (needs ffmpeg and unzip), which refuses a source whose checksum has
changed.

- Every sound in the build is CC0. A unit test fails on any other licence.
- Rain loop 3 and the earlier thunder strike are **not** in the game. The rain is a different
  recording, and there is no thunder at all.

## Test results, on this computer

| Check | Result |
|---|---|
| Unit tests (the whole game) | 160 of 160 |
| Browser tests (the whole game), GPU, Chromium with autoplay blocked | 22 of 22, 7 of them audio |
| First tap or click starts sound | Pass (click and emulated touch) |
| One rain source; no extras after pause and restart | Pass |
| Footsteps start and stop with walking | Pass; same rate at 30, 60 and 144 fps (unit test) |
| Radio static against subtitles | In step on every frame but the changeover |
| Bell and generator start | Pass |
| Left and right, near and far, mute | Pass, measured at the output |
| Loop points, decoded by Chromium | No jump larger than the sound's own |
| Everything at once, sliders at full | Peak 0.86 of full scale |
| Audio nodes after 2 and after 12 restarts | 16 and 16 |

Not tested: how anything sounds, Firefox, Safari, chase music in play, death (there is none), JavaScript
memory as a whole.

## Real phones

**No results.** To test, run `npm run build && npm run preview -- --host`, open the printed network
address with `/?audiodebug` added, and check on an iPhone and an Android phone:

1. Rain starts after "Tap to begin"; the panel says `running`, `failed 0`.
2. On iPhone, with the silent switch on: is there sound? (Safari 16.4 or later should play.)
3. Lock the screen or take a call, come back, tap: sound returns.
4. With headphones, turn around near the fountain: it moves from ear to ear.
5. Sliders and mute work; no crackling or stutter while walking.
