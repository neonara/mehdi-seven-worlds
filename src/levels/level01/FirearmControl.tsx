/** Turns the trigger into shots and works out what each meets. Draws nothing: the arms and the sparks do. */
import { useFrame } from '@react-three/fiber';
import { useEffect } from 'react';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { WEAPON_ORDER, type Firearm } from '../../core/combat/arsenal';
import { BAZOOKA, FIREARMS } from '../../core/combat/config';
import { stepGun } from '../../core/combat/firearm';
import { aim } from '../../core/combat/hitscan';
import { ready } from '../../core/combat/loadout';
import { input } from '../../core/input';
import { body } from '../../player/body';
import { kick } from '../../player/kick';
import { scope, scoped, showScope } from '../../player/scope';
import { combatEvents } from './combatEvents';
import { gunLive, resetGun, useGunHud } from './firearm';
import { offerFor, useFindOffer } from './finds';
import { hands, handsBusy, wanted } from './hands';
import { useArsenal } from './arsenal';
import { useLoadout } from './loadout';
import { hittables, bullets } from './targets';
import { trace } from './aiming';
import { launch, rockets, stepRockets } from './rockets';
import { COVER_PREFIX } from './cover';
import { inIntro, useGame } from './story/store';

export default function FirearmControl() {
  const run = useGame((s) => s.run);
  useEffect(
    () => () => {
      resetGun();
      lower();
    },
    [],
  );
  // Nothing in the air is carried into another run.
  useEffect(() => void ((rockets.length = 0), (bullets.blasts = bullets.headshots = 0)), [run]);

  useFrame(({ camera }, delta) => {
    const asked = input.reload;
    input.reload = false;
    const pulled = input.fire || input.pulled;
    input.pulled = false;
    const { dialogue, story, target } = useGame.getState();
    if (useApp.getState().phase !== 'playing' || inIntro(dialogue) || story.complete) return lower();
    const dt = Math.min(delta, MAX_FRAME);
    stepRockets(dt);
    // A gun or ammunition within reach. What the story offers comes first, as with the pipe.
    const offered = target === null && !handsBusy() ? offerFor(body, useArsenal.getState().a, story.churchOpen) : null;
    if (offered !== useFindOffer.getState().offered) useFindOffer.setState({ offered });
    const l = useLoadout.getState().l;
    const id = l.active > 0 ? (WEAPON_ORDER[l.active] as Firearm) : null;
    // The weapon in the hand changed: a new gun starts fresh, a dropped reload loses nothing.
    if (gunLive.id !== id) {
      if (gunLive.id && gunLive.gun.reload > 0) combatEvents.emit({ kind: 'reload', gun: gunLive.id, phase: 'cancel' });
      gunLive.gun = { ...gunLive.gun, reload: 0, cool: 0, held: input.fire, bloom: 0 };
      gunLive.id = id;
      useGunHud.setState({ reload: 0 });
    }
    if (id !== 'bazooka') lower();
    if (!id) return;
    const spec = FIREARMS[id];
    const arsenal = useArsenal.getState();
    const kit = arsenal.a[id];
    if (!kit.owned) return;
    const usable = ready(l) && !hands.left;
    // As with the pipe: the shot waits for the hand, which hurries.
    if (hands.left && pulled) wanted.pull = wanted.hurry = true;
    const pull = pulled || (usable && wanted.pull);
    if (!hands.left) wanted.pull = false;
    const step = stepGun(gunLive.gun, kit, spec, { pull, reload: asked }, dt, usable);
    gunLive.gun = step.gun;
    if (step.kit !== kit && (step.kit.mag !== kit.mag || step.kit.reserve !== kit.reserve)) arsenal.setKit(id, step.kit);
    const reload = step.gun.reload > 0 ? 1 - step.gun.reload / spec.reload : 0;
    if (reload !== useGunHud.getState().reload) useGunHud.setState({ reload });

    if (id === 'bazooka') {
      scope.wanted = usable && step.gun.reload <= 0 && (input.scope || input.touchScope);
      if (scoped()) {
        const seen = trace({ x: body.x, y: camera.position.y, z: body.z }, aim(body.yaw, body.pitch), spec.range);
        showScope(true, seen.kind === 'none' ? null : Math.round(seen.distance), seen.head);
      } else showScope(false);
    }

    for (const event of step.events) {
      switch (event) {
        case 'reloadStart':
          combatEvents.emit({ kind: 'reload', gun: id, phase: 'start' });
          break;
        case 'reloadEnd':
          combatEvents.emit({ kind: 'reload', gun: id, phase: 'end' });
          break;
        case 'reloadCancel':
          combatEvents.emit({ kind: 'reload', gun: id, phase: 'cancel' });
          break;
        case 'dry':
          useGunHud.setState((s) => ({ empty: s.empty + 1 }));
          combatEvents.emit({ kind: 'dry', gun: id });
          break;
        case 'shot': {
          combatEvents.emit({ kind: 'shot', gun: id });
          kick.recoil(spec.recoil.pitch, spec.recoil.roll);
          fire(id, spec, camera.position.y, step.gun.bloom);
          break;
        }
      }
    }
  }, -1.4);

  return null;
}

/** Takes the eye from the scope, and does not raise it again by itself. */
function lower() {
  scope.wanted = false;
  input.touchScope = false;
  showScope(false);
}

/** One bullet: from the eye along the aim, strayed by the gun's spread and the burst so far. */
function fire(id: Firearm, spec: (typeof FIREARMS)[typeof id], eyeY: number, bloom: number) {
  const radius = (spec.spread + bloom) * Math.sqrt(Math.random());
  const angle = Math.random() * Math.PI * 2;
  const direction = aim(body.yaw, body.pitch, radius * Math.cos(angle), radius * Math.sin(angle));
  const origin = { x: body.x, y: eyeY, z: body.z };
  const result = trace(origin, direction, spec.range);
  if (id === 'bazooka') {
    // It leaves the tube a little ahead of the eye, unless what it hits is nearer than that; through the scope, along
    // the very line of sight.
    const lead = Math.min(0.7, result.distance * 0.5);
    const drop = scoped() ? 0 : 0.06;
    const from = { x: origin.x + direction.x * lead, y: origin.y + direction.y * lead - drop, z: origin.z + direction.z * lead };
    launch(from, direction, spec.range - lead, scoped() ? BAZOOKA.scope.speed : BAZOOKA.speed);
    return;
  }
  if (result.kind === 'none') return;
  const { x, y, z } = result.point;
  if (result.kind === 'target') {
    if (result.id === 'watcher') {
      bullets.hits += 1;
      combatEvents.emit({ kind: 'bullet', gun: id, on: 'watcher', x, y, z });
      return;
    }
    if (result.id.startsWith(COVER_PREFIX)) {
      combatEvents.emit({ kind: 'bullet', gun: id, on: 'wall', x, y, z });
      return;
    }
    const h = hittables.get(result.id)!;
    combatEvents.emit({ kind: 'bullet', gun: id, on: h.kind, x, y, z });
    h.hit({ damage: spec.damage, gun: id, point: result.point, direction });
    return;
  }
  combatEvents.emit({ kind: 'bullet', gun: id, on: result.kind, x, y, z });
}
