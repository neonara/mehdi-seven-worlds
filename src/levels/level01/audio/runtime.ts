/** Connects the game to its sounds: what happened, where the player is, what is being said. */
import { useApp, type Phase } from '../../../core/appStore';
import { createEngine } from '../../../core/audio/engine';
import { useVolumes } from '../../../core/audio/settings';
import script from '../../../data/level01.dialogue.json';
import { body } from '../../../player/body';
import { inIntro, useGame, type StoryAction } from '../story/store';
import { APPROVED_SOUNDS } from './approved';
import { watcherStage, type LineId } from '../story/story';
import {
  BELL_AT,
  CHURCH_DOOR_AT,
  createExertion,
  createFootsteps,
  createOccasional,
  GATE_AT,
  GENERATOR_AT,
  RADIO_AT,
  sceneLoops,
  spotAt,
} from './scene';
import { loadedAt, SOUNDS, VOICE_LINES } from './sounds';

/** A caretaker heard over a small radio. */
const RADIO_VOICE = { highpass: 300, lowpass: 3400 };
const SPEAKING = (id: string | null) => !!id && script[id as LineId].speaker !== 'title';

/** `unapproved` lets the automated tests exercise the engine; the game never passes it. */
export function createGameAudio(context: AudioContext, unapproved = false) {
  const engine = createEngine({ context, sounds: SOUNDS, allows: (id) => unapproved || APPROVED_SOUNDS.has(id) });
  const footsteps = createFootsteps();
  const exertion = createExertion();
  const creak = createOccasional(8, 11, 28);
  let time = 0;
  /** Null while the generator is off. */
  let generatorFor: number | null = null;
  let winded = 0;
  let early = false;

  function apply() {
    const { story, dialogue } = useGame.getState();
    const { phase } = useApp.getState();
    if (phase !== 'playing' && phase !== 'complete') return;
    if (story.generatorOn) generatorFor ??= Infinity;
    else generatorFor = null;
    engine.duck(SPEAKING(dialogue.current));
    engine.setLoops(
      sceneLoops({
        x: body.x,
        z: body.z,
        time,
        intro: inIntro(dialogue),
        line: dialogue.current,
        stage: watcherStage(story),
        generatorOn: story.generatorOn,
        generatorFor: generatorFor ?? 0,
        escaped: story.escaped,
        exertion: winded,
        // The Watcher is not in the game yet: see watcherSound.ts.
        chase: false,
        danger: 0,
      }),
    );
  }

  /** Once per played frame. */
  function tick(dt: number) {
    if (useApp.getState().phase !== 'playing') return;
    const { story, dialogue } = useGame.getState();
    time += dt;
    if (generatorFor !== null) generatorFor += dt;

    const free = !inIntro(dialogue) && !story.escaped;
    if (free) {
      const footstep = footsteps.update(body.x, body.z, dt, body.y === 0);
      if (footstep) {
        engine.play(`step.${footstep.surface}`, {
          volume: footstep.running ? 1 : 0.7,
          rate: footstep.running ? 1.07 : 1,
        });
      }
    } else footsteps.reset();
    winded = exertion.update(free && Math.hypot(body.vx, body.vz) > 4.2, dt);

    const speaking = SPEAKING(dialogue.current);
    if (creak.update(dt, speaking)) {
      const angle = Math.random() * Math.PI * 2;
      const reach = 8 + Math.random() * 8;
      engine.play('amb.creak', {
        position: { x: body.x + Math.sin(angle) * reach, y: 2.5, z: body.z + Math.cos(angle) * reach },
      });
    }
    apply();
  }

  function onAction({ events, gained }: StoryAction) {
    for (const event of events) {
      switch (event) {
        case 'torch-on':
          engine.play('torch.on');
          break;
        case 'torch-off':
          engine.play('torch.off');
          break;
        case 'pickup':
          engine.play(gained === 'key' ? 'item.key' : 'item.pickup');
          break;
        case 'radio-static':
          engine.play('radio.burst', { position: RADIO_AT });
          break;
        case 'install':
          engine.play('part.install', { position: GENERATOR_AT });
          break;
        case 'power-on':
          generatorFor = 0;
          engine.play('part.install', { position: GENERATOR_AT });
          for (const delay of [0.2, 0.55, 1.5]) engine.play('generator.spark', { position: GENERATOR_AT, delay });
          // After "Now, the church."
          engine.play('church.bell', { position: BELL_AT, delay: 4.6 });
          break;
        case 'door-open':
          engine.play('door.open', { position: CHURCH_DOOR_AT });
          break;
        case 'locked': {
          const { x, z } = body;
          const nearGate = Math.hypot(GATE_AT.x - x, GATE_AT.z - z) < 5;
          const nearDoor = Math.hypot(CHURCH_DOOR_AT.x - x, CHURCH_DOOR_AT.z - z) < 5;
          engine.play('door.locked', { position: nearGate ? GATE_AT : nearDoor ? CHURCH_DOOR_AT : spotAt('generator') });
          break;
        }
        case 'gate-open':
          engine.play('gate.open', { position: GATE_AT });
          void engine.load('music.ending');
          break;
      }
    }
  }

  function onLine(line: string | null, before: string | null) {
    if (before && VOICE_LINES[before]) engine.stop(`voice.${before}`);
    if (!line || !VOICE_LINES[line]) return;
    engine.play(`voice.${line}`, script[line as LineId].speaker === 'Caretaker' ? RADIO_VOICE : {});
  }

  function onPhase(phase: Phase, before: Phase | null) {
    switch (phase) {
      case 'playing':
        engine.resume();
        if (before === 'journal') engine.play('journal.close', { ui: true });
        if (!early) {
          early = true;
          void engine.preload(loadedAt('early'));
        }
        break;
      case 'paused':
      case 'journal':
        engine.pause();
        if (phase === 'journal') engine.play('journal.open', { ui: true });
        break;
      case 'complete':
        // The scene is no longer ticking, so the ending music is started from here.
        engine.duck(false);
        apply();
        void engine.load('music.ending').then(apply);
        break;
      default:
        // Title, loading, a restart or an error: nothing carries over.
        engine.stopAll(0.5);
        footsteps.reset();
        exertion.reset();
        creak.reset();
        generatorFor = null;
        winded = 0;
    }
  }

  engine.setVolumes(useVolumes.getState());
  void engine.preload(loadedAt('essential'));
  onPhase(useApp.getState().phase, null);

  const unsubscribe = [
    useVolumes.subscribe((volumes) => engine.setVolumes(volumes)),
    useApp.subscribe((now, then) => now.phase !== then.phase && onPhase(now.phase, then.phase)),
    useGame.subscribe((now, then) => {
      if (now.action && now.action !== then.action) onAction(now.action);
      if (now.dialogue.current !== then.dialogue.current) onLine(now.dialogue.current, then.dialogue.current);
    }),
  ];

  return {
    engine,
    tick,
    dispose() {
      for (const stop of unsubscribe) stop();
      engine.dispose();
    },
  };
}
