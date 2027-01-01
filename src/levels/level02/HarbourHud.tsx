/**
 * World 2's HUD (Step A): health, stamina, the tide, the objective, the use prompt, messages, the bottle card, a warning in
 * deep water, and the map with the list of objectives. DOM only; it reads the discrete state and polls the clock a few
 * times a second.
 */
import { useEffect, useState } from 'react';
import { useApp } from '../../core/appStore';
import { COMBAT } from '../../core/combat/config';
import { tideAt, untilAbove, untilBelow, type TidePhase } from '../../core/tide';
import { body } from '../../player/body';
import { useVitals } from '../../player/vitals';
import { useMap } from '../../ui/mapStore';
import { Bar } from '../../ui/Vitals';
import { AREAS, BOUNDS, CROSSING, LEVEL, SURFACES, TIDE, TOWER, WALLS } from './harbour.config';
import { useChoir } from './choir/live';
import { pipeHeld, useStreet } from './choir/streetLive';
import { toFree } from './choir/street';
import { PEOPLE } from './choir/street.config';
import { MOORING } from './boat/boat.config';
import { harbourClock, useHarbour } from './store';
import { skipClosing } from './undertow/live';
import { useUndertow } from './undertow/state';
import { bandages, objectiveLine, objectiveStates, pointsOf, promptOf, spotOf, type Quest } from './quest/quest';
import { useQuest } from './quest/store';
import { BOAT_LINES, BOAT_PIN, cardOf, CHOIR_HINT, FIGHT_HINTS, HINTS, LINES, OBJECTIVES, PEOPLE_PIN, PINS, STAIR_HINT, WHEEL_HINTS } from './quest/text';
import { waterAt } from './water';

const PHASE_NAME: Record<TidePhase, string> = { low: 'Low tide', rising: 'Tide rising', high: 'High tide', falling: 'Tide falling' };

/** Held-key and tap, shown the way the player makes it. */
const useKey = (isTouch: boolean) => (isTouch ? 'Use' : 'E');

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Re-renders a few times a second with the tide and the player's place: nothing per frame goes through React. */
function useSample(ms = 250) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return { tide: tideAt(TIDE, harbourClock.played), x: body.x, z: body.z, yaw: body.yaw };
}

/** A half dial from low (left) to high (right), with the phase and the time until it turns. */
function TideDial() {
  const { tide } = useSample();
  // The window to turn the sluice and cross the causeway is open while the water is low. It pulses as that window runs out.
  const closesIn = untilAbove(TIDE, harbourClock.played, CROSSING.limit);
  const urgent = closesIn > 0 && closesIn <= CROSSING.warn;
  const lowIn = tide.phase === 'low' ? 0 : untilBelow(TIDE, harbourClock.played, TIDE.lowLevel + 0.001);
  const angle = Math.PI * (1 - tide.fill);
  const nx = 20 + 15 * Math.cos(angle);
  const ny = 20 - 15 * Math.sin(angle);
  return (
    <div className="tide" role="meter" aria-label="Tide" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(tide.fill * 100)} data-phase={tide.phase} data-urgent={urgent}>
      <svg viewBox="0 0 40 23" aria-hidden="true">
        <path d="M5 20 A15 15 0 0 1 35 20" className="tide-arc" />
        <line x1="20" y1="20" x2={nx} y2={ny} className="tide-needle" />
      </svg>
      <span>
        {PHASE_NAME[tide.phase]} <small>{clock(tide.left)}</small>
        {lowIn > 0 && <small> · low in {clock(lowIn)}</small>}
      </span>
    </div>
  );
}

function HarbourMap() {
  const { tide, x, z, yaw } = useSample();
  const water = tide.level;
  const q = useQuest((s) => s.q);
  const stuck = useQuest((s) => s.stuck);
  const states = objectiveStates(q);
  const pad = 2;
  const W = BOUNDS.maxX - BOUNDS.minX + pad * 2;
  const H = BOUNDS.maxZ - BOUNDS.minZ + pad * 2;
  const px = (v: number) => v - BOUNDS.minX + pad;
  const py = (v: number) => v - BOUNDS.minZ + pad;
  return (
    <section className="map harbour-map" aria-label="Map">
      <svg className="map-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Harbour map">
        <rect className="map-sea" x={0} y={0} width={W} height={H} />
        {SURFACES.map((s, i) => {
          if (s.kind !== 'ramp' || Math.max(s.from, s.to) <= LEVEL.seabed) return null;
          // Under water now: drawn as flooded, so the map shows what the tide (and the cannery's own pool) has taken.
          const here = waterAt(s.x, s.z, harbourClock.played);
          const flooded = here - Math.min(s.from, s.to) > 0.3 && here - Math.max(s.from, s.to) > 0.3;
          const kind = flooded ? 'flooded' : Math.max(s.from, s.to) >= LEVEL.harbour ? 'land' : 'flat';
          return <rect key={i} className={`map-${kind}`} x={px(s.x - s.width / 2)} y={py(s.z - s.depth / 2)} width={s.width} height={s.depth} />;
        })}
        {WALLS.map((w, i) => (
          <rect key={i} className="map-wall" x={px(w.x0)} y={py(w.z0)} width={w.x1 - w.x0} height={w.z1 - w.z0} />
        ))}
        <circle className="map-tower" cx={px(TOWER.x)} cy={py(TOWER.z)} r={TOWER.radius} />
        {AREAS.map((a) => (
          <text key={a.label} className="map-label" x={px(a.x)} y={py(a.z)}>
            {a.label}
          </text>
        ))}
        {/* Pins only once the player has been stuck a while: the objective says what, the map does not say where. */}
        {stuck && q.bottles.includes('b1') && !q.lantern && <Pin x={px(27.2)} y={py(-9)} label={PINS.lantern} />}
        {stuck && q.lantern && !q.beacon && <Pin x={px(6)} y={py(-32)} label="Quay beacon" />}
        {stuck && q.beacon && !q.paraffin && <Pin x={px(-25)} y={py(-12.7)} label={PINS.wheel} />}
        {stuck && q.paraffin && !q.lamp && <Pin x={px(TOWER.x)} y={py(TOWER.z)} label={PINS.lamp} />}
        {/* Who is left to free, and the boat: always shown, as they are looked for and not found out. */}
        {pipeHeld(q) && toFree(q.freed).map((g) => g.count > 0 && <Pin key={g.id} x={px(g.pin.x)} y={py(g.pin.z)} label={PEOPLE_PIN(g.count)} wanted />)}
        {q.beacon && !q.sailed && !q.lamp && <Pin x={px(MOORING.x)} y={py(MOORING.z - 5)} label={q.boat ? BOAT_PIN.own : BOAT_PIN.sale} wanted />}
        <g className="map-me" transform={`translate(${px(x)} ${py(z)}) rotate(${(-yaw * 180) / Math.PI}) scale(1.6)`}>
          <path d="M0 -2.4 L1.6 1.6 L0 0.8 L-1.6 1.6 Z" />
        </g>
      </svg>
      <p className="map-legend">
        <span className="you">▲ You</span>
        <span>
          {PHASE_NAME[tide.phase]}, water {water.toFixed(1)} m
        </span>
      </p>
      <aside className="map-side" aria-label="Objectives">
        <h3>OBJECTIVES</h3>
        <ol className="objectives">
          {OBJECTIVES.map((o, i) => (
            <li key={o} className={states[i]}>
              {states[i] === 'done' ? '✓' : states[i] === 'now' ? '○' : '·'} {o}
            </li>
          ))}
        </ol>
      </aside>
    </section>
  );
}

/** The way over is the boat's: the line about the causeway would only mislead (the map's list keeps it). */
const byBoat = (q: Quest) => q.boat && q.paraffin && !q.cottage;

/** With the paraffin in hand and a boat to go to, that is said until he is in it, or gone over by the causeway. */
function BoatWaits() {
  const { z } = useSample();
  const waits = useQuest((s) => s.q.boat && s.q.paraffin && !s.q.sailed && !s.q.lamp);
  return waits && z > ISLAND_Z ? <p className="objective">{BOAT_LINES.waits}</p> : null;
}
/** North of here is the island. */
const ISLAND_Z = -70;

function Pin({ x, y, label, wanted = false }: { x: number; y: number; label: string; wanted?: boolean }) {
  return (
    <g className={wanted ? 'map-pin wanted' : 'map-pin'}>
      <circle cx={x} cy={y} r={1.6} />
      <text className="map-label small" x={x + 2.2} y={y + 0.8}>
        {label}
      </text>
    </g>
  );
}

/** What the use key would do here, with the hold bar for the wheel. */
function UsePrompt({ isTouch }: { isTouch: boolean }) {
  const target = useQuest((s) => s.target);
  const hold = useQuest((s) => (s.target === 'beacon' ? s.kindled : s.hold));
  const card = useQuest((s) => s.card);
  const words = useQuest((s) => s.target && promptOf(s.q, s.target));
  if (!target || card) return null;
  const spot = spotOf(target);
  return (
    <>
      <p className="prompt">
        <kbd>{useKey(isTouch)}</kbd> {words}
        {spot.hold > 0 && ' (hold)'}
      </p>
      {hold > 0 && (
        <div className="bell-bar" role="progressbar" aria-label={target === 'take' ? 'Taking' : target === 'set' ? 'Setting' : target === 'beacon' ? 'Lighting' : 'Turning'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hold * 100)}>
          <i>
            <b style={{ width: `${hold * 100}%` }} />
          </i>
        </div>
      )}
    </>
  );
}

/** A message from a bottle, read in full. A click, a tap, or Space, Enter or E closes it. */
function BottleCard({ isTouch }: { isTouch: boolean }) {
  const card = useQuest((s) => s.card);
  if (!card) return null;
  const b = cardOf(card);
  return (
    <div className="bottle-card" role="dialog" aria-label="Message in a bottle" onPointerDown={() => useQuest.getState().dismiss()}>
      <article>
        <h3>{b.where}</h3>
        <p>{b.text}</p>
        <small>{isTouch ? 'Tap to close' : 'Press E, Space or click to close'}</small>
      </article>
    </div>
  );
}

/** Under water while one of them holds the player, and a faint mark at the edge of the screen where one is near in the dark, or
 * where the Undertow is about to strike from out of sight. */
function ChoirSigns() {
  const { under, ...near } = useChoir();
  const attack = useUndertow();
  const street = useStreet();
  const [left, right, behind] = (['left', 'right', 'behind'] as const).map((k) => near[k] || attack[k] || street[k]);
  return (
    <>
      {left && <div className="choir-near left" aria-hidden="true" />}
      {right && <div className="choir-near right" aria-hidden="true" />}
      {behind && <div className="choir-near behind" aria-hidden="true" />}
      {under && <div className="choir-under" aria-hidden="true" />}
    </>
  );
}

export default function HarbourHud({ isTouch }: { isTouch: boolean }) {
  const playing = useApp((s) => s.phase === 'playing');
  const health = useVitals((s) => Math.ceil(s.v.health));
  const stamina = useVitals((s) => Math.floor(s.v.stamina));
  const exhausted = useVitals((s) => s.v.exhausted);
  const wet = useHarbour((s) => s.wet);
  const mapOpen = useMap((s) => s.open);
  const kits = useQuest((s) => bandages(s.q));
  const objective = useQuest((s) => ((s.showObjective || mapOpen) && !byBoat(s.q) ? objectiveLine(s.q) : null));
  const notice = useQuest((s) => s.notice);
  const flare = useQuest((s) => s.flare);
  const hint = useUndertow((s) => s.hint);
  const above = useChoir((s) => s.above);
  const told = useChoir((s) => s.told);
  const wheel = useQuest((s) => s.wheel);
  const fight = useStreet((s) => s.hint);
  const points = useQuest((s) => pointsOf(s.q));
  const armed = useQuest((s) => pipeHeld(s.q));
  const freed = useQuest((s) => s.q.freed.length);
  const light = useStreet((s) => s.light);
  const scene = useUndertow((s) => s.scene);
  const skips = useUndertow((s) => s.skips);
  if (!playing) return null;
  // The closing scene is left alone on the screen: no words, only a way out of it for whoever has seen it.
  if (scene) {
    return (
      <>
        {mapOpen && <HarbourMap />}
        {skips && (isTouch ? <button className="scene-skip" onPointerDown={() => skipClosing()}>Skip</button> : <small className="scene-skip">Press Space to skip</small>)}
      </>
    );
  }
  return (
    <>
      {mapOpen && <HarbourMap />}
      <div className="hud-left">
        <div className="vitals">
          <Bar name="health" label="Health" value={health} max={COMBAT.maxHealth} state={health <= COMBAT.lowHealth ? 'low' : ''} />
          <Bar name="stamina" label="Stamina" value={stamina} max={COMBAT.maxStamina} state={exhausted ? 'spent' : ''} />
          <p className="tally">
            <span className="kits">
              Bandages {kits}
              {!isTouch && kits > 0 && health < COMBAT.maxHealth && <> · press H</>}
            </span>
            {(armed || points > 0) && <span className="points"> · Points {points}{armed && ` · Freed ${freed} of ${PEOPLE.length}`}</span>}
          </p>
        </div>
        {objective && <p className="objective">{objective}</p>}
        <BoatWaits />
      </div>
      <TideDial />
      <div className="crosshair" />
      {/* Nothing is written over the map. */}
      {mapOpen ? null : notice ? <p className="notice">{notice}</p> : wet === 'deep' ? <p className="notice deep">{LINES.deepWater}</p> : wet === 'wading' ? <p className="notice quiet">{LINES.wading}</p> : fight ? <p className="notice help">{FIGHT_HINTS[fight][isTouch ? 'touch' : 'keys']}</p> : hint ? <p className="notice help">{HINTS[hint]}</p> : above ? <p className="notice help">{STAIR_HINT}</p> : told ? <p className="notice help">{CHOIR_HINT}</p> : wheel ? <p className="notice help">{WHEEL_HINTS[wheel]}</p> : null}
      {flare && <div className="lamp-flare" aria-hidden="true" />}
      <ChoirSigns />
      {light > 0 && (
        <div className="bell-bar" style={{ top: '47%' }} role="progressbar" aria-label="Freeing" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(light * 100)}>
          <i>
            <b style={{ width: `${light * 100}%` }} />
          </i>
        </div>
      )}
      <UsePrompt isTouch={isTouch} />
      <BottleCard isTouch={isTouch} />
      {!isTouch && <p className="hint">{armed && 'Click hit · Right click hit hard · '}Shift run · Space jump · C crouch · V dodge · E use · H bandage · M map · Esc pause</p>}
    </>
  );
}
