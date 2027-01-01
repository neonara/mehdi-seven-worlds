/** Turns presses into swings and works out what each one meets. Draws nothing. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { MELEE } from '../../core/combat/config';
import { inSwing, landBlow, newMelee, stepMelee } from '../../core/combat/melee';
import { segmentHitsBox } from '../../core/collision';
import { input } from '../../core/input';
import { PIPE_FLOOR_URL, SLOTS_ENABLED } from '../../player/arms/preview';
import { body } from '../../player/body';
import { useVitals } from '../../player/vitals';
import { smash } from './breakableLive';
import { smashBugs } from './bugsLive';
import { combatEvents } from './combatEvents';
import { AIM, REACH } from './interactables';
import { wallsFor } from './level01.colliders';
import { useLoadout } from './loadout';
import { ready, waiting } from '../../core/combat/loadout';
import { forget, hands, handsBusy, wanted } from './hands';
import { pipe, resetPipe, usePipeItem, useSwing } from './melee';
import { PIPE_SPOT } from './pipeSpot';
import { inIntro, useGame } from './story/store';
import { watcherBody, watcherGuard } from './watcher/encounter';

export default function PipeControl() {
  const lying = useLoader(GLTFLoader, PIPE_FLOOR_URL);
  const taken = useGame((s) => s.story.weapon);
  const run = useRef(-1);
  useEffect(
    () => () => {
      resetPipe();
      useLoadout.getState().reset();
    },
    [],
  );
  useEffect(() => {
    // Seen from above with the torch on it, bare metal on the floor burns out to white.
    lying.scene.traverse((o) => {
      const material = o instanceof Mesh ? o.material : null;
      if (!(material instanceof MeshStandardMaterial) || material.name !== 'pipe_steel') return;
      material.color.setScalar(0.1);
      material.roughness = 0.85;
      material.metalness = 0.25;
    });
  }, [lying]);
  // Whoever is struck first wins: a blow he takes before his own lands knocks it away.
  useEffect(
    () =>
      useVitals.subscribe(({ v }, before) => {
        if (v.health >= before.v.health || !pipe.melee.swing) return;
        pipe.melee = newMelee();
        useSwing.setState((s) => ({ cut: s.cut + 1 }));
      }),
    [],
  );

  useFrame((_, delta) => {
    const asked = input.attack;
    input.attack = null;
    const { dialogue, story, run: now } = useGame.getState();
    if (now !== run.current) {
      run.current = now;
      forget();
      resetPipe();
      useLoadout.getState().reset();
    }
    if (useApp.getState().phase !== 'playing' || inIntro(dialogue) || story.complete) return;
    const dt = Math.min(delta, MAX_FRAME);
    // The hand changes between weapons whether or not the pipe has been found yet.
    if (SLOTS_ENABLED) useLoadout.getState().tick(dt);
    if (!story.weapon) {
      const walls = wallsFor({ churchOpen: story.churchOpen });
      // Whatever the story offers comes first.
      const offered =
        useGame.getState().target === null &&
        !handsBusy() &&
        inArm(body, PIPE_SPOT) &&
        !walls.some((wall) => segmentHitsBox(body, PIPE_SPOT, wall));
      if (offered !== usePipeItem.getState().offered) usePipeItem.setState({ offered });
      return;
    }
    pipe.hitStop = Math.max(0, pipe.hitStop - dt);
    // The pipe is swung only with the pipe in hand: not while another weapon is, and not while one is put away
    // and the next brought up. Nor does a new swing start while a change waits for this one to end.
    let allowed = asked;
    if (hands.left) {
      // The hand is taking something: it hurries, and strikes when it has the pipe again.
      if (asked) Object.assign(wanted, { attack: asked, hurry: true });
      allowed = null;
    } else {
      allowed ??= wanted.attack;
      wanted.attack = null;
    }
    if (SLOTS_ENABLED) {
      const l = useLoadout.getState().l;
      if (!ready(l) || waiting(l) || l.active !== 0) allowed = null;
    }
    const step = stepMelee(pipe.melee, dt, allowed, (cost) => useVitals.getState().spend(cost));
    pipe.melee = step.melee;
    if (step.started) {
      useSwing.setState((s) => ({ count: s.count + 1, kind: step.started! }));
      combatEvents.emit({ kind: 'swing', heavy: step.started === 'heavy' });
    }
    const contact = step.contact;
    if (!contact) return;
    const walls = wallsFor({ churchOpen: story.churchOpen });
    // The Watcher first: whoever is in the sweep and would feel it. A blow it would not feel (stunned, guarded,
    // pulling back) is no contact, and nothing stops the arms.
    const onWatcher =
      watcherBody.radius > 0 &&
      inSwing(body, watcherBody, contact, watcherBody.radius) &&
      watcherGuard[contact] &&
      // Not through a wall.
      !walls.some((wall) => segmentHitsBox(body, watcherBody, wall));
    if (onWatcher) {
      // It met something: this swing lands once, and is not asked about again in its window.
      pipe.melee = landBlow(pipe.melee);
      pipe.hits.push(contact);
      pipe.hitStop = MELEE.hitStop;
      return;
    }
    // Otherwise whatever else is in the sweep: a bug, or something breakable. One blow lands once.
    const bug = smashBugs(body, contact);
    const broke = smash(body, contact);
    if (bug || broke) {
      pipe.melee = landBlow(pipe.melee);
      pipe.hitStop = MELEE.hitStop;
    }
    // After the player has moved, before the arms and the Watcher take it in.
  }, -1.5);

  return taken ? null : (
    <primitive object={lying.scene} name="pick:pipe" position={[PIPE_SPOT.x, PIPE_SPOT.y, PIPE_SPOT.z]} rotation-y={PIPE_SPOT.yaw} />
  );
}

/** Near enough to pick up, and near enough to straight ahead: the same as for story objects. */
function inArm(from: { x: number; z: number; yaw: number }, at: { x: number; z: number }) {
  const dx = at.x - from.x;
  const dz = at.z - from.z;
  const distance = Math.hypot(dx, dz);
  const facing = (-Math.sin(from.yaw) * dx - Math.cos(from.yaw) * dz) / (distance || 1);
  return distance <= REACH && Math.acos(Math.max(-1, Math.min(1, facing))) <= AIM;
}
