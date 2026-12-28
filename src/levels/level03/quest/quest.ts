/** World 3's story as rules: what can be used, what it does, and what comes next. Pure; no key press is ever a win. */
import type { Vec2 } from '../../../core/collision';
import { LAMPS, TRAYS, type DoorId } from '../ward.config';
import type { CardId } from './text';

export const CODE = '417';
export const CHARTS = ['chart1', 'chart2', 'chart3'] as const;
export type ChartId = (typeof CHARTS)[number];
export type CheckpointId = 'C1' | 'C2' | 'C3' | 'C4' | 'C5';

export interface Quest {
  entered: boolean; register: boolean; keys: boolean; charts: ChartId[]; fuse: boolean; power: boolean; room7: boolean;
  scrub: boolean; boss: boolean; fragment: boolean; ended: boolean;
  linen: boolean; pipe: boolean; bands: string[]; supplies: string[]; healsUsed: number; notes: string[];
}
export const newQuest = (pipe = false): Quest => ({
  entered: false, register: false, keys: false, charts: [], fuse: false, power: false, room7: false, scrub: false, boss: false, fragment: false, ended: false,
  linen: false, pipe, bands: [], supplies: [], healsUsed: 0, notes: [],
});
export const bandages = (q: Quest) => q.supplies.length - q.healsUsed;

/** Index into OBJECTIVES, or null when the world is finished. The first thing not yet done. */
export function objectiveIndex(q: Quest): number | null {
  const done = [q.entered, q.register, q.keys, q.charts.length === CHARTS.length, q.fuse, q.power, q.room7, q.scrub, q.boss, q.fragment];
  const at = done.indexOf(false);
  return at < 0 ? null : at;
}
export const isOpen = (q: Quest, door: DoorId) => ({ ward: q.keys, shutter: q.power, theatre: q.room7, linen: q.linen })[door];

export type SpotKind = 'read' | 'take' | 'use' | 'tray' | 'lamp';
export interface Spot extends Vec2 { id: string; kind: SpotKind; label: string; y: number }
const s = (id: string, kind: SpotKind, label: string, x: number, z: number, y = 1): Spot => ({ id, kind, label, x, z, y });
export const SPOTS: readonly Spot[] = [
  s('register', 'read', 'Read the register', 0, 23.05, 1.12),
  s('keys', 'take', "Take the porter's keys", -16, 21.5, 0.85),
  s('porter', 'read', 'Read the note', -15.2, 21.5, 0.85),
  s('pipe', 'take', 'Take the steel pipe', -12.4, 24.5, 0.1),
  s('chart1', 'read', 'Read the chart', -16.5, 13.4), s('chart2', 'read', 'Read the chart', -6, 13.4), s('chart3', 'read', 'Read the chart', -10, 4.7),
  s('cabinet', 'use', 'Open the cabinet', 13, 12, 1.2),
  s('generator', 'use', 'Fit the fuse and start it', 12.7, 0, 1.1),
  s('room7', 'read', 'Read the wall', -9.6, -23.6, 1.4),
  s('fragment', 'take', 'Take the key fragment', 0, -50.5, 0.9),
  s('dayroom', 'read', 'Look at the chairs', 16, 25, 0.8),
  s('band-1', 'take', 'Take the wristband', 19.5, 19.5, 0.1), s('band-2', 'take', 'Take the wristband', -20, 13.3, 0.8), s('band-3', 'take', 'Take the wristband', -20, -3.3, 0.1),
  s('band-4', 'take', 'Take the wristband', -4, -13.3, 0.1), s('band-5', 'take', 'Take the wristband', -4, -19.3, 0.1),
  s('heal-lodge', 'take', 'Take the bandage', -18, 27.5, 0.8), s('heal-disp', 'take', 'Take the bandage', 8, 11.5, 0.95),
  s('heal-day', 'take', 'Take the bandage', 16.6, 23.2, 0.8), s('heal-scrub', 'take', 'Take the bandage', 8.9, -21, 0.95), s('heal-room5', 'take', 'Take the bandage', -8.2, -10.6, 0.8),
  s('handgun', 'take', 'Take the handgun', -16, -2.5, 0.85),
  s('ammo-day', 'take', 'Take the ammunition', 15.4, 24.6, 0.8), s('ammo-plant', 'take', 'Take the ammunition', 8, 4.9, 1), s('ammo-scrub', 'take', 'Take the ammunition', 8.9, -23, 0.95),
  ...TRAYS.map((t) => s(t.id, 'tray', 'Set the tray to fall', t.x, t.z, 0.9)),
  ...LAMPS.map((l) => s(l.id, 'lamp', 'Throw the lamp switch', l.switch.x, l.switch.z, 1.4)),
];
export const spotOf = (id: string) => SPOTS.find((x) => x.id === id)!;

/** Whether a spot is there to be used at all. `taken` is the arsenal's own list of finds. */
export function available(q: Quest, spot: Spot, taken: readonly string[] = []): boolean {
  const { id } = spot;
  if (id === 'pipe') return !q.pipe;
  if (id === 'keys') return !q.keys;
  if (id === 'cabinet') return !q.fuse;
  if (id === 'generator') return !q.power;
  if (id === 'fragment') return q.boss && !q.fragment;
  if (id.startsWith('band-')) return !q.bands.includes(id);
  if (id.startsWith('heal-')) return !q.supplies.includes(id);
  if (id === 'handgun' || id.startsWith('ammo-')) return !taken.includes(id);
  if (spot.kind === 'lamp') return q.scrub && !q.boss;
  return true;
}

export interface Used { q: Quest; card?: CardId; line?: 'keys' | 'pipe' | 'cabinetEarly' | 'noFuse' | 'power' | 'bandage' | 'band' | 'allBands'; keypad?: true; checkpoint?: CheckpointId; loud?: 'generator' }
/** Using a story spot. Trays, lamps and guns have their own state and are handled by the store. */
export function useSpot(q: Quest, id: string): Used {
  switch (id) {
    case 'register': return { q: { ...q, register: true }, card: 'register' };
    case 'keys': return { q: { ...q, keys: true }, line: 'keys' };
    case 'pipe': return { q: { ...q, pipe: true }, line: 'pipe' };
    case 'chart1': case 'chart2': case 'chart3': return { q: q.charts.includes(id) ? q : { ...q, charts: [...q.charts, id] }, card: id };
    case 'cabinet': return q.charts.length === CHARTS.length ? { q, keypad: true } : { q, line: 'cabinetEarly' };
    case 'generator': return q.fuse ? { q: { ...q, power: true }, line: 'power', checkpoint: q.power ? undefined : 'C3', loud: 'generator' } : { q, line: 'noFuse' };
    case 'room7': return { q: { ...q, room7: true }, card: 'room7', checkpoint: q.room7 ? undefined : 'C4' };
    case 'fragment': return q.boss ? { q: { ...q, fragment: true, ended: true }, card: 'ending' } : { q };
    case 'porter': case 'dayroom': return { q: q.notes.includes(id) ? q : { ...q, notes: [...q.notes, id] }, card: id };
  }
  if (id.startsWith('band-') && !q.bands.includes(id)) {
    const bands = [...q.bands, id];
    return { q: { ...q, bands }, line: bands.length === 5 ? 'allBands' : 'band' };
  }
  if (id.startsWith('heal-') && !q.supplies.includes(id)) return { q: { ...q, supplies: [...q.supplies, id] }, line: 'bandage' };
  return { q };
}
/** The cabinet: opens only for the code, and only once the charts have been read. */
export const tryCode = (q: Quest, code: string): { q: Quest; ok: boolean } =>
  code === CODE && q.charts.length === CHARTS.length ? { q: { ...q, fuse: true }, ok: true } : { q, ok: false };

export const REACH = 2.1;
/** The spot in reach that is most nearly ahead. `clear` says whether nothing solid stands between. */
export function nearestSpot(q: Quest, p: Vec2, yaw: number, taken: readonly string[], clear: (to: Vec2) => boolean): Spot | null {
  let best: Spot | null = null;
  let most = 0.35;
  for (const spot of SPOTS) {
    const dx = spot.x - p.x;
    const dz = spot.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > REACH || !available(q, spot, taken)) continue;
    const facing = d < 0.4 ? 1 : (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d;
    if (facing <= most || !clear(spot)) continue;
    [best, most] = [spot, facing];
  }
  return best;
}

export const CHECKPOINTS: Record<CheckpointId, Vec2 & { yaw: number }> = {
  C1: { x: 0, z: 45.5, yaw: 0 }, C2: { x: -14, z: 26, yaw: -Math.PI / 2 }, C3: { x: 11.3, z: 0, yaw: Math.PI / 2 }, C4: { x: -5, z: -23, yaw: -Math.PI / 2 }, C5: { x: 6, z: -22, yaw: Math.PI / 2 },
};
