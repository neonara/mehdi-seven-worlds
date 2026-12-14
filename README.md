# Mehdi: The Seven Worlds — Level 1

First-person atmospheric adventure. Design in `design/`, architecture in `docs/`.

```bash
npm install
npm run dev          # play locally
npm run dev -- --host   # also reachable from a phone on the same Wi-Fi
npm test             # unit tests (collision, movement, village layout, assets)
npx playwright install chromium   # once
npm run test:e2e     # build, then desktop and touch browser tests
```

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move, look | WASD / ZQSD or arrows, mouse | Left thumb, right drag |
| Run, jump, crouch | Shift, Space, C (or Ctrl) | Run, Jump, Crouch |
| Dodge, use a bandage | V, H | Dodge, Heal |
| Interact, flashlight, journal, pause | E, F, J, Esc | Use, Light, Journal, Pause |

`Ctrl+W` closes a browser tab, so `C` is the safe crouch key.

Current state: **Level 1 can be played from start to finish** on keyboard or touch, without the
Watcher, with first-person arms, health, stamina, dodging, bandages and score. The story now ends
the approved way: fuel canister and mechanical gear for the generator, then **hold E (or the Use
button) at the church bell rope** until the bar fills, then take the key fragment from the altar and
read the closing message. The monster that comes out of the church (Stage E) is not built, so
today the fragment follows the bell directly (`src/levels/level01/boss.config.ts`). **The only sounds are
Mehdi moving** (steps, jumping, landing, crouching, dodging, breathing); the rest are muted (see
`docs/audio.md`). Nothing in the village can hurt you yet; add `?practice`
to the address for warned practice strikes. The car, flashlight, radio and generator are plain stand-ins. See
`docs/level-1-story-audit.md` for the plan and what is missing.

The Watcher is built but waiting for approval of how it looks, so it is not in the normal game.
Run `npm run dev` and add `?watcher` to play with it. See `docs/watcher.md`.

**World 1 has a ten-minute countdown** (top centre; it runs only while you play, not in the opening,
pause or journal, and warns at 5:00, 2:00, 1:00 and 0:30). When it reaches zero, or your health does,
the run ends in a Game Over: Retry starts World 1 again from the beginning and the best score is
kept. See `docs/world-1-survival-expansion.md`.

The village is not fixed: a small event director (`src/levels/level01/director/`) decides when something quiet happens, such as a lamp stuttering, the church door being knocked on, or a room changing while you are away. It is seeded, saved with the game, and has no hostile events yet. See section 16 of `docs/world-1-dynamic-events-proposal.md`. With `?debug`, `window.__director` shows its state and can start an event.

A steel pipe lies on the garage floor: take it with E (or Use) and swing with left and right click.
Touch attack buttons are a prototype (`?touchattack`); without that flag a touch screen is not
offered the pipe. The fuel canister, gear, bell rope and key fragment are now in the game. See
`docs/prototypes.md`.

Testing on a phone (same Wi-Fi): `npm run build && npm run preview -- --host`, open the "Network"
address on the phone and add `?fps` to see the frame rate. Graphics are automatic, can be changed in
the pause menu, or forced with `?quality=high|medium|low`. No real phone has been tested yet.

```bash
PW_GPU=1 npx playwright test      # browser tests on the graphics card instead of in software
```

`game_media/` holds the source art. It is ignored by git, so back it up separately.
