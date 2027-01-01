/** Connects the game to its sounds: what happened, where the player is, what is being said. */
import { useApp, type Phase } from '../../../core/appStore';
import { createEngine } from '../../../core/audio/engine';
import { useVolumes } from '../../../core/audio/settings';
import script from '../../../data/level01.dialogue.json';
import { body } from '../../../player/body';
import { useVitals } from '../../../player/vitals';
import { combatEvents, type CombatEvent } from '../combatEvents';
import { watcherBody, watcherSignal } from '../watcher/encounter';
import { createWatcherSound } from './watcherSound';
import { inIntro, useGame, type StoryAction } from '../story/store';
import { APPROVED_SOUNDS } from './approved';
import { watcherStage, type LineId } from '../story/story';
import {
  BELL_AT,
  CHURCH_DOOR_AT,
  createExertion,
  createFootsteps,
  createMoves,
  createOccasional,
  GENERATOR_AT,
  RADIO_AT,
  sceneLoops,
  spotAt,
  surfaceAt,
} from './scene';
import { behindOf, loadedAt, SOUNDS, VOICE_LINES } from './sounds';
import { takeLiveSteps } from '../director/live';

/** A caretaker heard over a small radio. */
const RADIO_VOICE = { highpass: 300, lowpass: 3400 };
const SPEAKING = (id: string | null) => !!id && script[id as LineId].speaker !== 'title';
/** The rustle of clothes, for moves that have no sound of their own. */
const RUSTLE = { jump: { volume: 1 }, crouch: { volume: 0.6 }, stand: { volume: 0.6 }, dodge: { volume: 1, rate: 1.15 } };

/** `unapproved` lets the automated tests exercise the engine; the game never passes it. */
export function createGameAudio(context: AudioContext, unapproved = false) {
  const engine = createEngine({ context, sounds: SOUNDS, allows: (id) => unapproved || APPROVED_SOUNDS.has(behindOf(id) ?? id) });
  const footsteps = createFootsteps();
  const moves = createMoves();
  const exertion = createExertion();
  const creak = createOccasional(8, 11, 28);
  let watcherVoice = createWatcherSound();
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
        complete: story.complete,
        exertion: winded,
        // The chase music and the heartbeat stay off: see watcherSound.ts for what it does sound like.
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

    const free = !inIntro(dialogue) && !story.complete;
    if (free) {
      const footstep = footsteps.update(body.x, body.z, dt, body.y === 0);
      if (footstep) {
        engine.play(`step.${footstep.surface}`, {
          volume: footstep.running ? 1 : body.crouch > 0.5 ? 0.35 : 0.7,
          rate: footstep.running ? 1.07 : 1,
        });
      }
      // Footfalls that are not his (director event B1): the approved step recordings, from behind.
      for (const f of takeLiveSteps()) {
        engine.play(`behind.${surfaceAt(f.x, f.z)}`, {
          position: { x: f.x, y: 0.1, z: f.z },
          volume: f.running ? 0.8 : 0.6,
          rate: f.running ? 1.05 : 0.97,
          delay: f.delay,
        });
      }
      for (const move of moves.update(body.y, body.crouch, body.dash.left)) {
        if (move === 'land') engine.play('player.land');
        else engine.play('player.cloth', RUSTLE[move]);
      }
    } else {
      footsteps.reset();
      moves.reset();
    }
    winded = exertion.update(free && Math.hypot(body.vx, body.vz) > 4.2, dt);

    const speaking = SPEAKING(dialogue.current);
    if (creak.update(dt, speaking)) {
      const angle = Math.random() * Math.PI * 2;
      const reach = 8 + Math.random() * 8;
      engine.play('amb.creak', {
        position: { x: body.x + Math.sin(angle) * reach, y: 2.5, z: body.z + Math.cos(angle) * reach },
      });
    }
    watcherSounds(dt);
    apply();
  }

  /** Its steps, growl, breath and the cues for noticing, spotting and losing you. The fight itself is `onFight`. */
  function watcherSounds(dt: number) {
    // The fight sounds (windup, stagger, retreat) are played from the combat events; leave them out here.
    const events = watcherSignal.events.splice(0).filter((e) => e !== 'windup' && e !== 'stunned' && e !== 'retreating');
    if (!watcherSignal.present) return;
    const distance = Math.hypot(watcherBody.x - body.x, watcherBody.z - body.z);
    const threat = { present: true, state: watcherSignal.state, x: watcherBody.x, z: watcherBody.z, distance, speed: watcherSignal.speed };
    for (const cue of watcherVoice.update(events, threat, dt)) engine.play(cue.id, { position: cue.position });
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
          break;
        // The bell is rung by the player now, and only then. Muted with the rest until its sound is approved.
        case 'bell-rung':
          engine.play('church.bell', { position: BELL_AT });
          break;
        case 'door-open':
          engine.play('door.open', { position: CHURCH_DOOR_AT });
          break;
        case 'locked': {
          const { x, z } = body;
          const nearDoor = Math.hypot(CHURCH_DOOR_AT.x - x, CHURCH_DOOR_AT.z - z) < 5;
          engine.play('door.locked', { position: nearDoor ? CHURCH_DOOR_AT : spotAt('generator') });
          break;
        }
      }
    }
  }

  /** Where the Watcher is, for sounds that come from it. */
  const watcherAt = () => ({ x: watcherBody.x, y: 1.6, z: watcherBody.z });

  /**
   * The fight. These play only once they are in approved.ts.
   */
  function onFight(event: CombatEvent) {
    switch (event.kind) {
      case 'swing':
        engine.play('action.swing', { volume: event.heavy ? 1 : 0.8, rate: event.heavy ? 0.85 : 1 });
        break;
      case 'blow': {
        const { kind, heavy, bullet } = event.blow;
        // A bullet is a flinch and a hurt noise, not the thud of the pipe.
        if (bullet) {
          engine.play('watcher.hit', { position: watcherAt(), volume: 0.5 });
          break;
        }
        const big = heavy || kind === 'break' || kind === 'finish';
        engine.play('action.impact', { volume: big ? 1 : 0.7, rate: big ? 0.9 : 1.05 });
        if (kind === 'break') engine.play('watcher.stunned', { position: watcherAt() });
        else if (kind !== 'finish') engine.play('watcher.hit', { position: watcherAt(), volume: heavy ? 1 : 0.7 });
        break;
      }
      case 'windup':
        engine.play('watcher.attack', { position: watcherAt() });
        break;
      case 'driven':
        engine.play('watcher.retreat', { position: watcherAt() });
        break;
      // The bazooka has no recordings of its own yet: the approved gun and breaking sounds, slowed down.
      case 'blast': {
        const position = { x: event.x, y: event.y, z: event.z };
        engine.play('gun.handgun.shot', { position, rate: 0.4 });
        engine.play('prop.crate.break', { position, rate: 0.6 });
        break;
      }
      case 'shot':
        if (event.gun === 'bazooka') {
          engine.play('gun.handgun.shot', { rate: 0.6 });
          break;
        }
        engine.play(event.gun === 'handgun' ? 'gun.handgun.shot' : 'gun.rifle.shot');
        break;
      case 'dry':
        engine.play('gun.dry');
        break;
      case 'reload':
        if (event.phase === 'start') engine.play(event.gun === 'handgun' ? 'gun.handgun.reload' : 'gun.rifle.reload');
        else if (event.phase === 'cancel') engine.stop(event.gun === 'handgun' ? 'gun.handgun.reload' : 'gun.rifle.reload');
        break;
      case 'bullet':
        // On the Watcher it is the blow that sounds (its flinch). On a bug or a breakable, that thing sounds.
        if (event.on === 'wall' || event.on === 'ground' || event.on === 'prop') engine.play('bullet.impact', { position: { x: event.x, y: event.y, z: event.z } });
        break;
      case 'found':
        engine.play('item.pickup');
        break;
      // What it is made of, under the sound of taking it: the approved recordings again, quieter and slower.
      case 'handled': {
        const position = { x: event.x, y: event.y, z: event.z };
        engine.play('player.cloth', { volume: 0.7 });
        if (event.sound === 'metal') engine.play('part.install', { position, volume: 0.3, rate: 1.3 });
        else if (event.sound === 'heavy') engine.play('prop.metal.hit', { position, volume: 0.35, rate: 0.6 });
        else if (event.sound === 'weapon') engine.play('gun.dry', { volume: 0.6, rate: 0.8 });
        break;
      }
      case 'broke':
        engine.play(event.what === 'glass' ? 'prop.glass.break' : 'prop.crate.break', { position: { x: event.x, y: event.y, z: event.z } });
        // A barrel's iron hoops ring as it goes.
        if (event.what === 'barrel') engine.play('prop.metal.hit', { position: { x: event.x, y: event.y, z: event.z } });
        break;
      case 'bug': {
        const position = { x: event.x, y: 0.5, z: event.z };
        const big = event.bug === 'shellback';
        const id = (
          {
            noticed: big ? null : 'bug.skitter',
            step: big ? 'bug.large.step' : 'bug.skitter',
            windup: big ? 'bug.large.windup' : 'bug.attack',
            strike: big ? 'bug.large.strike' : null,
            hurt: big ? 'bug.large.hurt' : 'bug.hurt',
            died: big ? 'bug.large.death' : 'bug.death',
          } as const
        )[event.what];
        if (id) engine.play(id, { position });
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
        if (phase === 'over' && before === 'playing') engine.play('player.death');
        footsteps.reset();
        moves.reset();
        exertion.reset();
        creak.reset();
        watcherVoice = createWatcherSound();
        watcherSignal.events.length = 0;
        generatorFor = null;
        winded = 0;
    }
  }

  engine.setVolumes(useVolumes.getState());
  void engine.preload(loadedAt('essential'));
  onPhase(useApp.getState().phase, null);

  const unsubscribe = [
    useVolumes.subscribe((volumes) => engine.setVolumes(volumes)),
    combatEvents.on(onFight),
    useVitals.subscribe((now, then) => {
      if (now.hits > then.hits && useApp.getState().phase === 'playing') engine.play('player.hurt');
    }),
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
