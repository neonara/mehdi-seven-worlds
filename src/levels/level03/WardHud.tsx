/** World 3's HUD: vitals, objective, prompt, notices, cards, the cabinet's keypad, the boss, and the map. DOM only. */
import { useEffect, useState } from 'react';
import { useApp } from '../../core/appStore';
import { COMBAT } from '../../core/combat/config';
import { body } from '../../player/body';
import { useVitals } from '../../player/vitals';
import { Ammo } from '../../ui/Ammo';
import { HitMarker } from '../../ui/HitMarker';
import { useMap } from '../../ui/mapStore';
import { Bar } from '../../ui/Vitals';
import { useLoadout, useSlots } from '../level01/loadout';
import { useScore } from '../level01/score';
import { shutDoors } from './live';
import { bandages, objectiveIndex, spotOf } from './quest/quest';
import { CARDS, OBJECTIVES } from './quest/text';
import { useWard } from './store';
import { BOUNDS, DOORS, MATRON, ROOMS, WALLS, YARD } from './ward.config';

const LABELS: readonly [string, number, number][] = [
  ['Courtyard', 0, 40], ['Entrance', 0, 26.5], ['Lodge', -15, 25], ['Day room', 16, 24], ['Ward Three', -12, 9], ['Dispensary', 8.3, 12], ['Plant', 10, 0], ['Linen', -18, -1],
  ['5', -6.2, -11], ['6', -6.2, -17], ['7', -6.2, -23], ['Scrub', 6.2, -22], ['Theatre', 0, -40],
];
function WardMap() {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, []);
  const q = useWard((s) => s.q);
  const now = objectiveIndex(q);
  const x = (v: number) => v - BOUNDS.minX + 2;
  const y = (v: number) => v - BOUNDS.minZ + 2;
  const [w, h] = [BOUNDS.maxX - BOUNDS.minX + 4, BOUNDS.maxZ - BOUNDS.minZ + 4];
  return (
    <section className="map ward-map" aria-label="Map">
      <svg className="map-svg" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Hospital plan">
        {[YARD, ...ROOMS].map((r) => <rect key={r.id} className={'safe' in r && r.safe ? 'map-safe' : 'map-ground'} x={x(r.x0)} y={y(r.z0)} width={r.x1 - r.x0} height={r.z1 - r.z0} />)}
        {WALLS.map((a, i) => <rect key={i} className="map-wall" x={x(a.x0)} y={y(a.z0)} width={a.x1 - a.x0} height={a.z1 - a.z0} />)}
        {shutDoors().map((d) => <rect key={d} className="map-shut" x={x(DOORS[d].x - DOORS[d].width / 2)} y={y(DOORS[d].z) - 0.35} width={DOORS[d].width} height={0.7} />)}
        {LABELS.map(([t, a, b]) => <text key={t} className="map-label" x={x(a)} y={y(b)}>{t}</text>)}
        <g className="map-me" transform={`translate(${x(body.x)} ${y(body.z)}) rotate(${(-body.yaw * 180) / Math.PI})`}><path d="M0 -2.4 L1.6 1.6 L0 0.8 L-1.6 1.6 Z" /></g>
      </svg>
      <p className="map-legend"><span className="you">▲ You</span><span className="done">Lit rooms are safe</span></p>
      <aside className="map-side" aria-label="Objectives">
        <h3>OBJECTIVES</h3>
        <ol className="objectives">
          {OBJECTIVES.slice(0, now === null ? undefined : now + 1).map((o, i) => <li key={o} className={i === now ? 'now' : 'done'}>{i === now ? '○' : '✓'} {o}</li>)}
        </ol>
        <p>Names found {q.bands.length} / 5</p>
      </aside>
    </section>
  );
}

function Card({ isTouch }: { isTouch: boolean }) {
  const card = useWard((s) => s.card);
  if (!card) return null;
  return (
    <div className="bottle-card" role="dialog" aria-label={CARDS[card].title} onPointerDown={() => useWard.getState().dismiss()}>
      <article>
        <h3>{CARDS[card].title}</h3>
        <p>{CARDS[card].text}</p>
        <small>{isTouch ? 'Tap to close' : 'Press E or Space to close'}</small>
      </article>
    </div>
  );
}
/** The cabinet's three dials: typed on a keyboard, tapped on a phone. */
function Keypad({ isTouch }: { isTouch: boolean }) {
  const typed = useWard((s) => s.keypad);
  if (typed === null) return null;
  return (
    <div className="keypad" role="dialog" aria-label="Cabinet dials">
      <article>
        <h3>In the order the doses were given</h3>
        <output aria-label="Digits">{typed.padEnd(3, '–').split('').join(' ')}</output>
        <div>
          {'1234567890'.split('').map((d) => <button key={d} onPointerDown={() => useWard.getState().digit(d)}>{d}</button>)}
          <button className="wide" onPointerDown={() => useWard.setState({ keypad: null })}>Leave it</button>
        </div>
        {!isTouch && <small>Type three numbers · Backspace to undo · E to leave it</small>}
      </article>
    </div>
  );
}
function Boss() {
  const boss = useWard((s) => s.boss);
  if (!boss) return null;
  return (
    <div className="boss" data-open={boss.open} role="meter" aria-label="The Matron" aria-valuemin={0} aria-valuemax={MATRON.health} aria-valuenow={boss.health}>
      <span>THE MATRON{boss.open && <em> · hurt her now</em>}</span>
      <i>
        <b style={{ width: `${(boss.health / MATRON.health) * 100}%` }} />
        <u style={{ left: '33.33%' }} /><u style={{ left: '66.66%' }} />
      </i>
    </div>
  );
}
/** How loud he is, as waves from an ear: one crouching, two walking, three running, four for a shot. Lit when somebody turns to it. */
function Ear() {
  const loud = useWard((s) => s.loud);
  const overheard = useWard((s) => s.overheard);
  return (
    <svg className={`ward-ear${overheard ? ' heard' : ''}`} data-loud={loud} viewBox="0 0 46 24" aria-hidden="true">
      <path className="lobe" d="M4 9a5 5 0 0 1 10 0c0 4-4 4-4 8a3 3 0 0 1-5 2" />
      {[1, 2, 3, 4].map((n) => <path key={n} className={n <= loud ? 'on' : ''} d={`M${15 + n * 6} ${12 - 2 - n * 2}q${2 + n} ${2 + n * 2} 0 ${4 + n * 4}`} />)}
    </svg>
  );
}
function Weapons() {
  const slots = useSlots();
  const active = useLoadout((s) => s.l.to ?? s.l.active);
  const owned = slots.map((s, i) => ({ ...s, i })).filter((s) => s.enabled);
  if (!owned.length) return null;
  return <>{owned.map((s) => <span key={s.id} className={s.i === active ? 'on' : ''}>{s.i + 1} {s.name}</span>)}</>;
}

export default function WardHud({ isTouch }: { isTouch: boolean }) {
  const playing = useApp((s) => s.phase === 'playing');
  const health = useVitals((s) => Math.ceil(s.v.health));
  const stamina = useVitals((s) => Math.floor(s.v.stamina));
  const spent = useVitals((s) => s.v.exhausted);
  const mapOpen = useMap((s) => s.open);
  const q = useWard((s) => s.q);
  const target = useWard((s) => s.target);
  const notice = useWard((s) => s.notice);
  const hint = useWard((s) => s.hint);
  const alarm = useWard((s) => s.alarm);
  const reading = useWard((s) => s.card !== null || s.keypad !== null);
  const score = useScore((s) => s.score.total);
  if (!playing) return null;
  const now = objectiveIndex(q);
  const kits = bandages(q);
  return (
    <>
      {alarm !== 'calm' && <div className={`alarm ${alarm}`} aria-hidden="true" />}
      {mapOpen && <WardMap />}
      <div className="hud-left">
        <div className="vitals">
          <Bar name="health" label="Health" value={health} max={COMBAT.maxHealth} state={health <= COMBAT.lowHealth ? 'low' : ''} />
          <Bar name="stamina" label="Stamina" value={stamina} max={COMBAT.maxStamina} state={spent ? 'spent' : ''} />
          <p className="tally"><span className="kits">Bandages {kits}{!isTouch && kits > 0 && health < COMBAT.maxHealth && <> · press H</>}</span> <span>Score {score}</span></p>
          <p className="tally ward-weapons"><Weapons /></p>
          <Ear />
        </div>
        {now !== null && <p className="objective" key={now}>{OBJECTIVES[now]}</p>}
        {hint && <p className="ward-hint">{hint}</p>}
        {alarm !== 'calm' && <p className={`ward-alarm ${alarm}`} role="status">{alarm === 'hunted' ? 'They have you' : 'Something is listening'}</p>}
      </div>
      <Boss />
      <div className="crosshair" />
      <HitMarker />
      <Ammo isTouch={isTouch} />
      {notice && !reading && <p className="notice ward-notice">{notice}</p>}
      {target && !reading && <p className="prompt"><kbd>{isTouch ? 'Use' : 'E'}</kbd> {spotOf(target).label}</p>}
      <Card isTouch={isTouch} />
      <Keypad isTouch={isTouch} />
      {!isTouch && <p className="hint">C crouch, and they hear less · click strike · right click heavy · V dodge · F light · H bandage · M map · Esc pause</p>}
    </>
  );
}
