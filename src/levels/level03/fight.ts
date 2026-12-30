/** Turns presses into swings and shots, and works out what each meets. World 1's rules and state; World 3's targets. */
import { useApp } from '../../core/appStore';
import { WEAPON_ORDER } from '../../core/combat/arsenal';
import { BUGS, FIREARMS, MELEE, PIPE_DAMAGE } from '../../core/combat/config';
import { segmentHitsBox, type Vec2 } from '../../core/collision';
import { stepGun } from '../../core/combat/firearm';
import { aim, shoot, type Target } from '../../core/combat/hitscan';
import { ready, waiting } from '../../core/combat/loadout';
import { inSwing, landBlow, newMelee, stepMelee } from '../../core/combat/melee';
import { input } from '../../core/input';
import { body } from '../../player/body';
import { kick } from '../../player/kick';
import { useVitals } from '../../player/vitals';
import { useArsenal } from '../level01/arsenal';
import { combatEvents } from '../level01/combatEvents';
import { gunLive, useGunHud } from '../level01/firearm';
import { useLoadout } from '../level01/loadout';
import { pipe, useSwing } from '../level01/melee';
import { hitBarricade, hitMatron, hitOrderly, hitSuture, live, noise, solidWalls } from './live';
import { useWard } from './store';
import { doorBox, DOORS, MATRON, NOISE, ORDERLY } from './ward.config';

const open = (to: Vec2) => !solidWalls().some((w) => segmentHitsBox(body, to, w));
const LINEN = doorBox('linen');

/** A blow he takes before his own lands knocks it away. Returns the function that stops listening. */
export const watchSwing = () =>
  useVitals.subscribe(({ v }, before) => {
    if (v.health >= before.v.health || !pipe.melee.swing) return;
    pipe.melee = newMelee();
    useSwing.setState((s) => ({ cut: s.cut + 1 }));
  });

export function stepFight(dt: number, eyeY: number, random: () => number = Math.random) {
  const asked = input.attack;
  const reload = input.reload;
  const pulled = input.fire || input.pulled;
  input.attack = null;
  input.reload = input.pulled = false;
  const ward = useWard.getState();
  if (useApp.getState().phase !== 'playing' || ward.card || ward.keypad !== null) return;
  useLoadout.getState().tick(dt);
  const l = useLoadout.getState().l;
  swing(dt, ward.q.pipe && ready(l) && !waiting(l) && l.active === 0 ? asked : null);

  const id = l.active > 0 ? (WEAPON_ORDER[l.active] as 'handgun' | 'rifle') : null;
  if (gunLive.id !== id) {
    if (gunLive.id && gunLive.gun.reload > 0) combatEvents.emit({ kind: 'reload', gun: gunLive.id, phase: 'cancel' });
    gunLive.gun = { ...gunLive.gun, reload: 0, cool: 0, held: input.fire, bloom: 0 };
    gunLive.id = id;
    useGunHud.setState({ reload: 0 });
  }
  if (!id) return;
  const spec = FIREARMS[id];
  const arsenal = useArsenal.getState();
  const kit = arsenal.a[id];
  if (!kit.owned) return;
  const step = stepGun(gunLive.gun, kit, spec, { pull: pulled, reload }, dt, ready(l));
  gunLive.gun = step.gun;
  if (step.kit.mag !== kit.mag || step.kit.reserve !== kit.reserve) arsenal.setKit(id, step.kit);
  const share = step.gun.reload > 0 ? 1 - step.gun.reload / spec.reload : 0;
  if (share !== useGunHud.getState().reload) useGunHud.setState({ reload: share });
  for (const event of step.events) {
    if (event === 'reloadStart') combatEvents.emit({ kind: 'reload', gun: id, phase: 'start' });
    else if (event === 'reloadEnd') combatEvents.emit({ kind: 'reload', gun: id, phase: 'end' });
    else if (event === 'reloadCancel') combatEvents.emit({ kind: 'reload', gun: id, phase: 'cancel' });
    else if (event === 'dry') {
      useGunHud.setState((s) => ({ empty: s.empty + 1 }));
      combatEvents.emit({ kind: 'dry', gun: id });
    } else if (event === 'shot') {
      combatEvents.emit({ kind: 'shot', gun: id });
      kick.recoil(spec.recoil.pitch, spec.recoil.roll);
      noise({ x: body.x, z: body.z, loud: NOISE.shot });
      const radius = (spec.spread + step.gun.bloom) * Math.sqrt(random());
      const angle = random() * Math.PI * 2;
      bullet(id, eyeY, aim(body.yaw, body.pitch, radius * Math.cos(angle), radius * Math.sin(angle)));
    }
  }
}

function swing(dt: number, asked: 'light' | 'heavy' | null) {
  pipe.hitStop = Math.max(0, pipe.hitStop - dt);
  const step = stepMelee(pipe.melee, dt, asked, (cost) => useVitals.getState().spend(cost));
  pipe.melee = step.melee;
  if (step.started) {
    useSwing.setState((s) => ({ count: s.count + 1, kind: step.started! }));
    combatEvents.emit({ kind: 'swing', heavy: step.started === 'heavy' });
  }
  const kind = step.contact;
  if (!kind) return;
  const damage = PIPE_DAMAGE[kind];
  const heavy = kind === 'heavy';
  const reach = (at: Vec2, radius: number) => inSwing(body, at, kind, radius) && open(at);
  let met = false;
  const m = live.matron;
  if (m && m.state !== 'dead' && reach(m, MATRON.radius)) met = hitMatron(damage, heavy) || met;
  for (const o of live.orderlies) if (o.state !== 'dead' && reach(o, ORDERLY.radius)) met = hitOrderly(o, damage, heavy) || met;
  for (const s of live.sutures) if (s.bug.state !== 'dead' && reach(s.bug, BUGS.crawler.radius)) met = hitSuture(s, damage) || met;
  if (live.barricade > 0 && inSwing(body, DOORS.linen, kind, 0.8)) met = hitBarricade(damage) || met;
  if (!met) return;
  // One blow lands once; the arms stop on it, the view dips, and it is heard.
  pipe.melee = landBlow(pipe.melee);
  pipe.hitStop = MELEE.hitStop;
  kick.landed(kind);
  noise({ x: body.x, z: body.z, loud: NOISE.impact });
}

function bullet(gun: 'handgun' | 'rifle', eyeY: number, direction: ReturnType<typeof aim>) {
  const targets: Target[] = [];
  const m = live.matron;
  if (m && m.state !== 'dead') targets.push({ id: 'matron', shape: 'cylinder', x: m.x, z: m.z, radius: MATRON.radius, y0: 0, y1: MATRON.height });
  for (const o of live.orderlies) if (o.state !== 'dead') targets.push({ id: o.id, shape: 'cylinder', x: o.x, z: o.z, radius: ORDERLY.radius, y0: 0, y1: ORDERLY.height });
  for (const s of live.sutures) if (s.bug.state !== 'dead') targets.push({ id: s.bug.id, shape: 'cylinder', x: s.bug.x, z: s.bug.z, radius: BUGS.crawler.radius * 1.15, y0: 0, y1: BUGS.crawler.height + 0.15 });
  if (live.barricade > 0) targets.push({ id: 'linen', ...LINEN, shape: 'box', depth: LINEN.depth + 0.05, y0: 0, y1: 3 });
  const { damage, range } = FIREARMS[gun];
  const hit = shoot({ x: body.x, y: eyeY, z: body.z }, direction, range, targets, solidWalls());
  if (hit.kind === 'none') return;
  if (hit.kind !== 'target') return combatEvents.emit({ kind: 'bullet', gun, on: hit.kind, ...hit.point });
  if (hit.id === 'matron') hitMatron(damage, false);
  else if (hit.id === 'linen') hitBarricade(damage);
  else {
    const o = live.orderlies.find((x) => x.id === hit.id);
    const s = live.sutures.find((x) => x.bug.id === hit.id);
    if (o) hitOrderly(o, damage, false);
    else if (s) hitSuture(s, damage);
    combatEvents.emit({ kind: 'bullet', gun, on: s ? 'bug' : 'prop', ...hit.point });
  }
}
