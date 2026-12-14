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
Watcher, with first-person arms, health, stamina, dodging, bandages and score. **It is silent:** no
sound is approved yet (see `docs/audio.md`). Nothing in the village can hurt you yet; add `?practice`
to the address for warned practice strikes. The car, flashlight, radio and generator are plain stand-ins. See
`docs/level-1-story-audit.md` for the plan and what is missing.

The Watcher has pathfinding, behaviour and a model waiting for approval; none of it is in the playable
game yet. See `docs/watcher.md` for how to preview it and measure pathfinding on a phone.

Testing on a phone (same Wi-Fi): `npm run build && npm run preview -- --host`, open the "Network"
address on the phone and add `?fps` to see the frame rate. Graphics are automatic, can be changed in
the pause menu, or forced with `?quality=high|medium|low`. No real phone has been tested yet.

```bash
PW_GPU=1 npx playwright test      # browser tests on the graphics card instead of in software
```

`game_media/` holds the source art. It is ignored by git, so back it up separately.
