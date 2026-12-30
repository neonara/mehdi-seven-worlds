/**
 * The bugs: draws them, runs their minds (core/combat/bug.ts) and turns their blows into the player's. They wait at
 * the configured points, wake once the player has the pipe, and each is scored once when it dies.
 */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, Group, Mesh, MeshStandardMaterial, Vector3, type Material } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { damageBug, newBug, stepBug, type Bug, type BugEvent, type Mover } from '../../core/combat/bug';
import { BUGS, PIPE_DAMAGE } from '../../core/combat/config';
import { inSwing } from '../../core/combat/melee';
import { moveWithCollision, segmentHitsBox } from '../../core/collision';
import { body } from '../../player/body';
import { combatEvents } from './combatEvents';
import { BUG_SPAWNS } from './bugSpawns';
import { makeRig, pose, type Rig } from './bugRig';
import { onSmash, useBugs } from './bugsLive';
import { useBroken } from './breakables';
import { strikePlayer } from './danger';
import { collidersFor, wallsFor } from './level01.colliders';
import { BOUNDS } from './level01.config';
import { COLLIDER_OF } from './props';
import { useScore } from './score';
import { register } from './targets';
import { powerOwned } from './freeze';
import { inIntro, useGame } from './story/store';
import { watcherBody } from './watcher/encounter';

const URL = (name: string) => `${import.meta.env.BASE_URL}assets/enemies/${name}.glb`;
const FLASH = 0.16;

interface Live {
  bug: Bug;
  group: Group;
  rig: Rig;
  materials: MeshStandardMaterial[];
  flash: number;
  stepClock: number;
  speed: number;
  last: { x: number; z: number };
}

export default function BugsView() {
  const crawler = useLoader(GLTFLoader, URL('crawler'));
  const shellback = useLoader(GLTFLoader, URL('shellback'));
  const run = useGame((s) => s.run);
  const root = useRef<Group>(null);
  const live = useRef<Live[]>([]);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);

  const made = useMemo(
    () =>
      BUG_SPAWNS.map((spawn) => {
        const source = spawn.kind === 'crawler' ? crawler.scene : shellback.scene;
        const group = new Group();
        const model = clone(source);
        const materials: MeshStandardMaterial[] = [];
        model.traverse((o) => {
          o.frustumCulled = false;
          const mesh = o as Mesh;
          if (!mesh.isMesh) return;
          // Each bug owns its materials, so one flashing when hit does not light the rest.
          const own = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m: Material) => {
            const c = (m as MeshStandardMaterial).clone();
            materials.push(c);
            return c;
          });
          mesh.material = Array.isArray(mesh.material) ? own : own[0];
        });
        group.add(model);
        return { spawn, group, rig: makeRig(spawn.kind, model), materials };
      }),
    [crawler, shellback],
  );

  // A fresh set of bugs for each run (a retry too). One killed already this run (its score is recorded) lies where it fell.
  useEffect(() => {
    const given = useScore.getState().score.given;
    const items: Live[] = made.map(({ spawn, group, rig, materials }) => {
      let bug = newBug(spawn.kind, spawn.id, spawn.x, spawn.z, spawn.yaw);
      if (given.includes(`${spawn.kind}:${spawn.id}`)) bug = { ...bug, health: 0, state: 'dead', t: 9 };
      return { bug, group, rig, materials, flash: 0, stepClock: 0, speed: 0, last: { x: spawn.x, z: spawn.z } };
    });
    live.current = items;
    root.current?.clear();
    for (const l of items) root.current?.add(l.group);

    const hit = (l: Live, damage: number, from: { x: number; z: number }) => {
      const out = damageBug(l.bug, damage, from);
      if (!out.taken && !out.events.length) return;
      l.bug = out.bug;
      l.flash = FLASH;
      announce(l, out.events);
    };
    const announce = (l: Live, events: BugEvent[]) => {
      for (const what of events) {
        combatEvents.emit({ kind: 'bug', bug: l.bug.kind, what, x: l.bug.x, z: l.bug.z });
        if (what !== 'died') continue;
        useScore.getState().add(l.bug.kind, l.bug.id);
        if (powerOwned()) useGame.getState().tell('You can now freeze the Watcher');
        // The kill is what the power rests on: keep it even if the page is closed now.
        useGame.getState().checkpoint();
      }
    };
    const off = items.map((l) =>
      register(`bug:${l.bug.id}`, {
        kind: 'bug',
        target: () =>
          l.bug.state === 'dead'
            ? null
            : { shape: 'cylinder', x: l.bug.x, z: l.bug.z, radius: BUGS[l.bug.kind].radius * 1.15, y0: 0, y1: BUGS[l.bug.kind].height + 0.15 },
        hit: ({ damage }) => hit(l, damage, body),
      }),
    );
    const offSmash = onSmash((from, kind) => {
      let reached = false;
      for (const l of items) {
        if (l.bug.state === 'dead') continue;
        const spec = BUGS[l.bug.kind];
        if (!inSwing(from, l.bug, kind, spec.radius)) continue;
        hit(l, PIPE_DAMAGE[kind], from);
        reached = true;
      }
      return reached;
    });
    // For tests (?debug): where they are and what they are doing, and a way to put one somewhere.
    let debug: (() => void) | null = null;
    if (new URLSearchParams(location.search).has('debug')) {
      window.__bugs = {
        list: () => items.map((l) => ({ id: l.bug.id, kind: l.bug.kind, state: l.bug.state, x: l.bug.x, z: l.bug.z, yaw: l.bug.yaw, health: l.bug.health })),
        place: (id, x, z, yaw = 0) => {
          const l = items.find((i) => i.bug.id === id)!;
          l.bug = { ...l.bug, x, z, yaw };
          l.last = { x, z };
        },
        wake: (id) => {
          const l = items.find((i) => i.bug.id === id)!;
          if (l.bug.state === 'idle') l.bug = { ...l.bug, state: 'chase', t: 0 };
        },
      };
      debug = () => delete window.__bugs;
    }
    return () => {
      off.forEach((f) => f());
      offSmash();
      debug?.();
      root.current?.clear();
      useBugs.setState({ hunting: 0 });
    };
  }, [made, run]);

  useFrame(({ clock, camera }, delta) => {
    camera.getWorldDirection(ahead);
    const { phase } = useApp.getState();
    const { story, dialogue } = useGame.getState();
    const playing = phase === 'playing' && !inIntro(dialogue) && !story.complete;
    const dt = playing ? Math.min(delta, MAX_FRAME) : 0;
    // Asleep until the pipe is in hand: the first minutes are the village and the Watcher.
    const awake = playing && story.weapon;
    const gone = useBroken.getState().keys;
    const colliders = [watcherBody, ...collidersFor({ churchOpen: story.churchOpen }).filter((c) => ![...gone].some((k) => COLLIDER_OF.get(k) === c))];
    const walls = wallsFor({ churchOpen: story.churchOpen });
    const mover: Mover = (from, d, radius) => moveWithCollision(from, d, radius, colliders, BOUNDS);
    let hunting = 0;
    for (const l of live.current) {
      if (awake && l.bug.state !== 'dead') {
        const sees = !walls.some((w) => segmentHitsBox(l.bug, body, w));
        const step = stepBug(l.bug, { player: body, sees }, dt, mover);
        l.bug = step.bug;
        for (const what of step.events) {
          if (what === 'died') continue;
          combatEvents.emit({ kind: 'bug', bug: l.bug.kind, what, x: l.bug.x, z: l.bug.z });
        }
        if (step.blow) strikePlayer(step.blow.damage, step.blow.attack);
        if (l.bug.state !== 'idle') hunting += 1;
      } else if (l.bug.state === 'dead' && dt > 0) {
        l.bug = { ...l.bug, t: l.bug.t + dt };
      }
      const moved = dt > 0 ? Math.hypot(l.bug.x - l.last.x, l.bug.z - l.last.z) / dt : 0;
      l.speed += (moved - l.speed) * Math.min(1, dt * 10);
      l.last = { x: l.bug.x, z: l.bug.z };
      // The sound of it on the move.
      if (l.speed > 0.6 && l.bug.state === 'chase') {
        l.stepClock -= dt;
        if (l.stepClock <= 0) {
          l.stepClock = l.bug.kind === 'shellback' ? 0.55 : 0.42;
          combatEvents.emit({ kind: 'bug', bug: l.bug.kind, what: 'step', x: l.bug.x, z: l.bug.z });
        }
      }
      l.group.position.set(l.bug.x, 0, l.bug.z);
      l.group.rotation.y = l.bug.yaw;
      // Each is some twenty draws: one wholly behind the camera is not drawn.
      l.group.visible = (l.bug.x - camera.position.x) * ahead.x + (l.bug.z - camera.position.z) * ahead.z > -BEHIND;
      pose(l.rig, l.bug, l.speed, clock.elapsedTime, dt, still.matches);
      // A hit shows as a flash of warm light on the shell, gone in a fraction of a second.
      l.flash = Math.max(0, l.flash - dt);
      const glow = l.flash > 0 ? l.flash / FLASH : 0;
      for (const m of l.materials) {
        if (m.userData.eye === undefined) m.userData.eye = m.emissive.getHex() !== 0;
        if (m.userData.eye) continue;
        m.emissive.copy(WARM).multiplyScalar(glow);
        m.emissiveIntensity = glow * 1.4;
      }
    }
    if (useBugs.getState().hunting !== hunting) useBugs.setState({ hunting });
  }, -1);

  return <group ref={root} />;
}

const WARM = new Color('#ffb070');
const ahead = new Vector3();
/** Metres behind the camera at which a bug is no longer drawn: more than the largest one reaches. */
const BEHIND = 3;
