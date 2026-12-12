# Mehdi: The Seven Worlds — Level 1

First-person atmospheric adventure. Design in `design/`, architecture in `docs/`.

```bash
npm install
npm run dev          # play locally
npm run dev -- --host   # also reachable from a phone on the same Wi-Fi
npm test             # unit tests (collision, movement, layout)
npx playwright install chromium   # once
npm run test:e2e     # build, then desktop and touch browser tests
```

Current state: **Milestone 1** (movement, collision, controls, blockout village). The buildings are
stand-ins; see `design/level-01/backlog.md`.

`game_media/` holds the source art. It is ignored by git, so back it up separately.
