/**
 * World 2's HUD for Stage 2: health, stamina, the tide, a warning in deep water, and the map. No objective yet: the
 * story arrives in Stage 4. DOM only; it reads the harbour's discrete state and polls the clock a few times a second.
 */
import { useEffect, useState } from 'react';
import { useApp } from '../../core/appStore';
import { COMBAT } from '../../core/combat/config';
import { tideAt, type TidePhase } from '../../core/tide';
import { body } from '../../player/body';
import { useVitals } from '../../player/vitals';
import { useMap } from '../../ui/mapStore';
import { Bar } from '../../ui/Vitals';
import { AREAS, BOUNDS, LEVEL, SURFACES, TIDE, TOWER, WALLS } from './harbour.config';
import { harbourClock, useHarbour } from './store';

const PHASE_NAME: Record<TidePhase, string> = { low: 'Low tide', rising: 'Tide rising', high: 'High tide', falling: 'Tide falling' };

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
  const angle = Math.PI * (1 - tide.fill);
  const nx = 20 + 15 * Math.cos(angle);
  const ny = 20 - 15 * Math.sin(angle);
  return (
    <div className="tide" role="meter" aria-label="Tide" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(tide.fill * 100)} data-phase={tide.phase}>
      <svg viewBox="0 0 40 23" aria-hidden="true">
        <path d="M5 20 A15 15 0 0 1 35 20" className="tide-arc" />
        <line x1="20" y1="20" x2={nx} y2={ny} className="tide-needle" />
      </svg>
      <span>
        {PHASE_NAME[tide.phase]} <small>{clock(tide.left)}</small>
      </span>
    </div>
  );
}

function HarbourMap() {
  const { tide, x, z, yaw } = useSample();
  const water = tide.level;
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
          // Under water now: drawn as flooded, so the map shows what the tide has taken.
          const flooded = water - Math.min(s.from, s.to) > 0.3 && water - Math.max(s.from, s.to) > 0.3;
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
    </section>
  );
}

export default function HarbourHud({ isTouch }: { isTouch: boolean }) {
  const playing = useApp((s) => s.phase === 'playing');
  const health = useVitals((s) => Math.ceil(s.v.health));
  const stamina = useVitals((s) => Math.floor(s.v.stamina));
  const exhausted = useVitals((s) => s.v.exhausted);
  const wet = useHarbour((s) => s.wet);
  const mapOpen = useMap((s) => s.open);
  if (!playing) return null;
  return (
    <>
      {mapOpen && <HarbourMap />}
      <div className="hud-left">
        <div className="vitals">
          <Bar name="health" label="Health" value={health} max={COMBAT.maxHealth} state={health <= COMBAT.lowHealth ? 'low' : ''} />
          <Bar name="stamina" label="Stamina" value={stamina} max={COMBAT.maxStamina} state={exhausted ? 'spent' : ''} />
        </div>
        <p className="stage-tag">World 2 · greybox for review (Stage 2)</p>
      </div>
      <TideDial />
      <div className="crosshair" />
      {wet === 'deep' && <p className="notice">Get to higher ground</p>}
      {wet === 'wading' && <p className="notice quiet">Wading</p>}
      {!isTouch && <p className="hint">Shift run · Space jump · C crouch · V dodge · M map · Esc pause</p>}
    </>
  );
}
