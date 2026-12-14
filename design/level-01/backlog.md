# Level 1 — Implementation Backlog

Status: ☐ open, ☑ done. "Needs" lists the story that must land first.

## M0 — Audit and design
- ☑ 0.1 Audit repo, tools, assets
- ☑ 0.2 Design and architecture documents

## M1 — Playable foundation
- ☑ 1.1 Vite + React + TS + R3F project, loading and start screens
- ☑ 1.2 Collision and movement (pure, tested)
- ☑ 1.3 Desktop input: pointer lock, drag fallback, pause
- ☑ 1.4 Touch input: joystick, look drag, sprint, pause, rotate prompt
- ☑ 1.5 Ground, lighting, fog, blockout from level config
- ☑ 1.6 Browser tests

## M2 — Environment (needs M1; final art needs the model-source decision)
- ☑ 2.1 Asset registry; textures and GLBs load, missing files fail tests and the loader
- ☑ 2.2 Ground and wall PBR texture set
- ☑ 2.3 Modular building kit: walls, roofs, doors, windows
- ☑ 2.4 House A, House B, garage with interiors (structure; furniture in 2.6)
- ☑ 2.5 Church exterior and nave (pews and dressing in 2.6)
- ☐ 2.6 Car (lamps, forest, props, rear gate, fountain and west gate done; truck awaiting approval)
- ☐ 2.7 Puddles (rain, splashes, mist, fog and quality levels done)

## M3 — Interaction (needs 2.4)
- ☐ 3.1 Interaction query and prompt (keyboard and touch)
- ☐ 3.2 Inventory and game store
- ☐ 3.3 First-person hands and flashlight (needs CHAR_MEHDI_FP or a stand-in)
- ☐ 3.4 Dialogue data, subtitles, radio

## M4 — Objectives and puzzle (needs M3)
- ☐ 4.1 Derived objectives, HUD line
- ☐ 4.2 Three components and generator
- ☐ 4.3 Church key, door, note, rear gate
- ☐ 4.4 Journal
- ☐ 4.5 Save and checkpoints

## M5 — Watcher and story (needs M4)
- ☐ 5.1 Waypoint graph and line of sight
- ☐ 5.2 State machine with tests and debug view
- ☐ 5.3 Model and animation
- ☐ 5.4 Chase, caught, hiding places
- ☐ 5.5 Audio buses, ambience, effects
- ☐ 5.6 Arrival, reveal and generator cinematics (skippable)

## M6 — Ending and UI (needs M5)
- ☐ 6.1 Main menu, settings, credits, confirm on restart
- ☐ 6.2 Escape cinematic, completion stats, "to be continued"
- ☐ 6.3 Accessibility: subtitle size and background, reduced motion

## M7 — QA and performance
- ☐ 7.1 Real-device pass (desktop and phone)
- ☐ 7.2 Draw calls, texture compression, load size
- ☐ 7.3 Full playthrough test, softlock sweep
- ☐ 7.4 Deploy
