/**
 * The village map, drawn from the level's own data. North is up, as in the
 * world (negative z). It sits over the game without pausing anything: the
 * clock, the monsters and the player all carry on, so opening it is a choice.
 */
import { useEffect, useState } from 'react';
import { BOUNDS, LANDMARKS, mapBuildings, markers } from '../levels/level01/mapData';
import { CHURCH_TOWER } from '../levels/level01/level01.config';
import { inIntro, useGame } from '../levels/level01/story/store';
import { objectiveLog } from '../levels/level01/story/story';
import { body } from '../player/body';
import { PIPE_ENABLED } from '../player/arms/preview';
import { useMap } from './mapStore';

const PAD = 2;
const W = BOUNDS.maxX - BOUNDS.minX + PAD * 2;
const H = BOUNDS.maxZ - BOUNDS.minZ + PAD * 2;
const px = (x: number) => x - BOUNDS.minX + PAD;
const py = (z: number) => z - BOUNDS.minZ + PAD;
/** three.js turns anticlockwise seen from above; the SVG's y axis is z, so the sign flips. */
const deg = (radians: number) => (-radians * 180) / Math.PI;

/** Where the player is, about ten times a second. */
function usePlayer() {
  const [at, setAt] = useState({ x: body.x, z: body.z, yaw: body.yaw });
  useEffect(() => {
    const id = setInterval(() => setAt({ x: body.x, z: body.z, yaw: body.yaw }), 100);
    return () => clearInterval(id);
  }, []);
  return at;
}

function VillageMap() {
  const story = useGame((s) => s.story);
  const me = usePlayer();
  const pins = markers(story, { pipe: PIPE_ENABLED });
  return (
    <svg className="map-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Village map">
      <rect className="map-ground" x={px(BOUNDS.minX)} y={py(BOUNDS.minZ)} width={BOUNDS.maxX - BOUNDS.minX} height={BOUNDS.maxZ - BOUNDS.minZ} />
      {mapBuildings().map((b) => (
        <g key={b.id} transform={`translate(${px(b.x)} ${py(b.z)}) rotate(${deg(b.rotation)})`}>
          <rect className={b.enterable ? 'map-building' : 'map-building shut'} x={-b.width / 2} y={-b.depth / 2} width={b.width} height={b.depth} />
          {b.kind === 'church' && (
            <rect className="map-tower" x={CHURCH_TOWER.offsetX - CHURCH_TOWER.size / 2} y={CHURCH_TOWER.offsetZ - CHURCH_TOWER.size / 2} width={CHURCH_TOWER.size} height={CHURCH_TOWER.size} />
          )}
        </g>
      ))}
      <circle className="map-fountain" cx={px(LANDMARKS.fountain.x)} cy={py(LANDMARKS.fountain.z)} r={LANDMARKS.fountain.radius} />
      <g transform={`translate(${px(LANDMARKS.car.x)} ${py(LANDMARKS.car.z)}) rotate(${deg(LANDMARKS.car.rotation)})`}>
        <rect className="map-car" x={-LANDMARKS.car.width / 2} y={-LANDMARKS.car.depth / 2} width={LANDMARKS.car.width} height={LANDMARKS.car.depth} />
      </g>
      <text className="map-label small" x={px(LANDMARKS.gate.x) + 1.2} y={py(LANDMARKS.gate.z)}>
        {LANDMARKS.gate.label}
      </text>
      <text className="map-label small" x={px(LANDMARKS.fountain.x)} y={py(LANDMARKS.fountain.z) + 4.6} textAnchor="middle">
        {LANDMARKS.fountain.label}
      </text>
      <text className="map-label small" x={px(LANDMARKS.car.x) + 2.4} y={py(LANDMARKS.car.z) + 3}>
        {LANDMARKS.car.label}
      </text>
      {mapBuildings()
        .filter((b) => b.name)
        .map((b) => (
          <text key={b.id} className="map-label" x={px(b.x)} y={py(b.z) + b.depth / 2 + 3.4} textAnchor="middle">
            {b.name}
          </text>
        ))}
      {pins.map((m) => (
        <g key={m.id} className={`map-pin ${m.state}`} transform={`translate(${px(m.x)} ${py(m.z)})`}>
          <title>{`${m.label}${m.state === 'done' ? ' (done)' : ''}`}</title>
          <circle r={1.35} />
          {m.state === 'done' && <path d="M-0.7 0.05 L-0.2 0.6 L0.8 -0.6" />}
        </g>
      ))}
      <g className="map-me" transform={`translate(${px(me.x)} ${py(me.z)}) rotate(${deg(me.yaw)})`}>
        <path d="M0 -2.4 L1.6 1.6 L0 0.8 L-1.6 1.6 Z" />
      </g>
    </svg>
  );
}

/** What is done and what is next, without naming what lies ahead. */
export function Objectives() {
  const story = useGame((s) => s.story);
  const log = objectiveLog(story);
  const next = log.findIndex((o) => !o.done);
  const shown = log.filter((o, i) => o.done || i === next);
  return (
    <ul className="objectives">
      {shown.map((o) => (
        <li key={o.id} className={o.done ? 'done' : 'now'}>
          {o.done ? '✓' : '○'} {o.label}
        </li>
      ))}
    </ul>
  );
}

export function MapOverlay() {
  const open = useMap((s) => s.open);
  const intro = useGame((s) => inIntro(s.dialogue));
  const story = useGame((s) => s.story);
  if (!open || intro || story.complete) return null;
  const log = objectiveLog(story);
  return (
    <section className="map" aria-label="Map">
      <VillageMap />
      <p className="map-legend">
        <span className="you">▲ You</span>
        <span className="open">● To find</span>
        <span className="done">✓ Done</span>
      </p>
      <div className="map-side">
        <h3>
          Objectives {log.filter((o) => o.done).length}/{log.length}
        </h3>
        <Objectives />
      </div>
    </section>
  );
}
