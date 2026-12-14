# Level 1 — Narrative

Speakers: **Mehdi** (journal and short lines), **Caretaker** (radio, calm and worried), **Watcher** (silent).
Do not reveal the other worlds or the birthday ending.

The spoken lines now live in `src/data/level01.dialogue.json`, which is the source of truth.
The opening follows the story brief of 2026-12-12: title cards first, then the narration.

| ID | Trigger | Speaker | Text |
|---|---|---|---|
| card.game | level start | — | MEHDI: THE SEVEN WORLDS |
| card.world | after card.game | — | WORLD 1 — FORGOTTEN VILLAGE |
| intro.1 | after card.world | — | Somewhere beyond the silence... |
| intro.2 | after intro.1 | — | Somewhere between yesterday and tomorrow... |
| intro.3 | after intro.2 | — | One forgotten village was waiting. |
| arrive.1 | after intro.3 | Mehdi | Where am I? |
| arrive.2 | | Mehdi | There's no way back... |
| arrive.3 | | Mehdi | I need to find somewhere safe. |
| flashlight.got | pickup | — | Flashlight acquired. |
| flashlight.note | | Mehdi | At least I can see where I'm going. |
| radio.1 | use radio | Caretaker | Hello... Can anyone hear me? |
| radio.2 | | Caretaker | I don't know who you are, but if you're still in the village, listen carefully. |
| radio.3 | | Caretaker | The church generator has been disconnected. |
| radio.4 | | Caretaker | You need to restore its power. |
| radio.5 | | Caretaker | Be careful... You're not alone. |
| radio.note1 | transmission ends | Mehdi | An old radio... Someone is still here. |
| radio.note2 | | Mehdi | The church may be my only way out. |
| part.1 | 1st component | Mehdi | One component found. Two more to go. |
| part.2 | 2nd component | Mehdi | I'm getting closer. |
| part.3 | 3rd component | Mehdi | That's everything. I need to reach the church generator. |
| watcher.seen1 | first reveal | Mehdi | What was that? |
| watcher.seen2 | | Mehdi | Someone is out there... |
| watcher.chase | detected | Mehdi | Run! |
| watcher.escaped | chase lost | Mehdi | I need to be more careful. |
| gen.missing1 | use, parts missing | — | The generator is incomplete. |
| gen.missing2 | | — | Find all three components first. |
| gen.ready1 | 3rd installed | — | All components installed. |
| gen.ready2 | | — | Activate the generator. |
| gen.on1 | activated | Mehdi | Finally... Power. |
| gen.on2 | | Mehdi | Now, the church. |
| church.locked | church door, no key | Mehdi | Of course... Another locked door. |
| key.got | pickup | — | Church key acquired. |
| note.1 | read note | Note | To whoever finds this... |
| note.2 | | Note | The village was never truly empty. |
| note.3 | | Note | The bell keeps them away. |
| note.4 | | Note | When the lights go out, do not stay. |
| basement | after note | Mehdi | I don't think I should stay here. |
| escape.1 | gate opens | Mehdi | That was too close... |
| escape.2 | | Mehdi | At least I'm out. |
| end.title | fade | — | FORGOTTEN VILLAGE / LEVEL COMPLETE / The first door has opened. |
| end.next | Continue | — | Something lies beyond the village... / More worlds await. / To be continued... |

`escape.1` should still land if the player was never chased; it reads as relief at leaving the village.
