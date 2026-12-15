# MEHDI: THE SEVEN WORLDS — project instructions

A birthday game for Mehdi, due **17 December 2026**. A real first-person 3D browser game for
desktop and phone: React, TypeScript, Vite, three.js with React Three Fiber. One project, seven
worlds in the architecture; **World 1 (Level 1, the Forgotten Village) is the only world in scope.**
The user is a senior developer: be direct and technical, and ask only when it matters.

## Where things are
- `src/` code (game logic is kept apart from rendering) · `tests/unit` (Vitest) · `tests/e2e` (Playwright)
- `docs/` approved design and architecture docs · `design/` game brief and level design
- `public/assets/` shipped assets, each recorded in `PROVENANCE.md` · `game_media/` source art and review captures
- Mission sequence: `docs/world-1-mission-sequence.md`. Watcher: `docs/watcher.md`. Plans: `docs/world-1-*.md`.

## Commands
- `npm run typecheck` · `npm run build` · `npm test` (Vitest) · `npm run test:e2e` (build, then Playwright)
- The shell has `NODE_ENV=production`: install with `env -u NODE_ENV npm ci --include=dev`, or the dev tools vanish.
- Playwright runs against `dist` through `npm run preview` on port 4317. Never run `npm run build` or edit specs
  while it runs, and never start a second preview server. Use `PW_GPU=1` for real frame rates: software
  rendering gives false timing failures.

## Standing rules
- Use approved assets only. No placeholder where an approved asset exists, no emoji as objects, no 2D standing in
  for 3D, no invented asset paths, no silent handling of a missing model, no copyrighted characters or maps.
- Never replace a character reference with another character. Never invent Nour's face or belongings.
- Gameplay values live in config. Logic stays separate from rendering. Add no dependency without need and approval.
- Test every major feature. Never call work finished without verifying it.
- Report tests exactly: counts, known failures, automated versus human playtest, emulated versus real phone.
  Never claim phone or playtest verification that did not happen.
- Ask first before destructive changes, major architectural replacements, paid services or irreversible actions.
- No new story or dialogue text, character or monster model, or sound without showing it to the user first.
- Only Mehdi's seven movement sounds are on; every other sound stays muted until approved.

## Git freeze
Git is the last step and needs the user's explicit approval. Never commit, push, stage, reset, amend, rebase,
checkout, switch, stash, tag, branch, clean or change Git files. Do not investigate Git history unless asked;
read-only inspection only when an approved task needs it (use `GIT_OPTIONAL_LOCKS=0`). Restore point
`952d971` must stay reachable. `.claude/hooks/git-freeze.sh` and the deny rules in `.claude/settings.json` enforce this;
lifting them needs the user's approval.

## Feature freeze and frozen systems
Until separately approved: no four-slot inventory, firearms or new weapons, destructible objects, expanded combat,
unapproved enemies or events, small monsters (Stage C) or boss (Stage E), and no particle effects.
Do not change Stage M, Nour's photograph, the Watcher, the pipe, the dynamic events or post-processing without
explicit approval. Brainstorming is not approval. When unsure whether something is approved, stop and ask.
The world1-birthday-priority skill restates these limits.

## Studio tooling (Claude Code Game Studios, selective install)
- Skills: `/start` (do not run it), `/next-step`, `/project-stage-detect`, `/project-settings`, `/scope-check`,
  `/studio-code-review` (Claude Code's own `/code-review` is unchanged), `/architecture-review`, `/tech-debt`,
  `/qa-plan`, `/smoke-check`, `/bug-report`, `/playtest-report`, `/perf-profile`, `/asset-audit`.
- The original framework stays untouched in `../my-game`. Its skills assume folders this project does not have,
  so they report gaps; treat that as noise, not as work to do.
- A skill may write only after asking "May I write ...?". Never into `src/`, `tests/`, `design/`, `docs/`, `public/`
  or `game_media/`. Anything under `production/` needs the user's approval first.
- Studio skills are diagnostic. They do not override the freezes or the approval gates above.

## Approval workflow
Before a change: name the task, the files and systems it touches, and whether it is already approved; if it touches
an unapproved or frozen system, stop and ask. After an approved task: report what changed, the tests actually run
and their results, what was not tested, and the remaining risks. When instructions conflict, birthday readiness
and preservation of existing work come first.
