# Audio audit

12 December 2026, before any audio work.

## Summary

**The game has no audio system.** It is silent because nothing was ever built, not because something
is broken. A search of `src`, `tools`, `tests` and `public` finds no `AudioContext`, no
`AudioListener`, no sound file and no volume control. There is therefore nothing to replace.

## 1. Existing audio assets

In the game: none. In `game_media` (git-ignored, referenced by nothing):

| File | Source | Author | Licence | Status |
|---|---|---|---|---|
| Rain loops 1 to 4 | [rain-loopable](https://opengameart.org/content/rain-loopable) | Ylmir | CC0 | Loop 3 not approved |
| Rain with long thunder | [rain-long-thunder](https://opengameart.org/content/rain-long-thunder) | WuxiaScrub | CC0 | The strike cut from it is not approved |
| Dark Rainy Night, 279 s | [rain-and-thunders](https://opengameart.org/content/rain-and-thunders) | kindland | CC0 | Starts silent, peaks above 0 dBFS |
| Rain on a window | [rain-on-window-loop](https://opengameart.org/content/rain-on-window-loop) | alxl | CC0 (one of four offered) | Unused |

`game_media/review/m3/audio/listen.html` plays them.

## 2. Existing implementation

None. These are the places in the code where sound should attach:

- `story.ts` already reports `pickup`, `radio-static`, `install`, `power-on`, `locked`, `door-open`
  and `gate-open`. The store only turns them into text.
- `brain.ts` reports the Watcher's events. The Watcher is not in the playable game.
- `senses.ts` has `footstepNoise`, which nothing calls during play.

## 3. Confirmed problems

1. Nothing plays, in any situation.
2. "[ Radio static ]" is shown as text only.
3. The `"sound": "basement"` field in the dialogue data is never read.
4. Subtitle time comes from text length alone, so a voice recording would drift out of step.
5. The story says the bell keeps them away, and no bell exists.
6. There are no volume or mute settings.

## 4. Missing sounds

All of them. Several belong to things that do not exist yet, so they can be prepared but not heard
in play:

| Sounds | Needs first |
|---|---|
| Jump, land, crouch | Those movements |
| Damage, death | Health and restart |
| Throw, melee, push | Those actions (melee was never approved) |
| All Watcher sounds, heartbeat, chase music | The Watcher in the game, after its model is approved |
| Caretaker and Mehdi voices | Recordings by real people; none exist |

## 5. Proposed fixes

| Problem | Fix |
|---|---|
| No engine | A small Web Audio manager in `src/core/audio/`, no new dependency |
| Positional sound | One `THREE.AudioListener` on the player camera; a panner per positioned sound |
| Browser autoplay rules | Create and resume the audio context on the first tap or key press |
| Duplicates and leaks | Loops are declared by name each frame, so a name can only play once |
| Loop gaps | Loop points inside padded files, so decoder delay in any browser cannot open a gap |
| Missing files | A failed load is logged once and the game carries on |
| Pause | Effects and voice stop in place and resume there; rain and music continue quietly |
| Settings | Master, music, effects, ambience and mute, saved between visits |
| Voices | A slot per dialogue line; a recording placed there also sets the subtitle's duration |
| Assets | CC0 or public domain only, built by a script from checksummed downloads, listed with licences |
| Not approved | Rain loop 3 and the earlier thunder strike stay out; other recordings are used instead |
