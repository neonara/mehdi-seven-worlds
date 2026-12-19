/**
 * Where things go on the screen. Pure arithmetic, so it is tested without a browser; CinematicPlayer.tsx only
 * turns these numbers into styles.
 */
import { LAMPS, SPAWN } from '../levels/level01/level01.config';
import { PLAYER } from '../player/player.config';
import { IMAGES, NOUR_IMAGE, type Card, type ImageId, type Place, type PictureId, type Script } from './script';
import { stillLayout, type StillLayout, type Viewport } from './timeline';

/** `#rrggbb` as a CSS colour with an alpha. */
export function hexToRgba(hex: string, alpha: number): string {
  const channel = (i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)} / ${Math.round(Math.min(1, Math.max(0, alpha)) * 1000) / 10}%)`;
}

export interface PoolBox {
  cx: number;
  cy: number;
  radius: number;
}

/** The empty pool of light: left of centre, where Mehdi (on the right) is looking. */
export function poolBox(v: Viewport): PoolBox {
  return {
    cx: v.width * 0.25,
    cy: v.height * 0.5,
    radius: Math.min(v.height * 0.52, v.width * 0.32),
  };
}

/** The strip of the screen a still stands in. Its left edge is where the pool's side ends. */
const STRIP = {
  right: { from: 0.45, to: 1 },
  center: { from: 0, to: 1 },
} as const;

/**
 * Top-left corner of a still drawn at `layout`: centred in its strip, and standing on the bottom edge of the screen. The
 * studio floor in each picture is its brightest part, so letting it run off the screen leaves no hard line where the
 * picture ends. The slow push grows upward from that edge.
 */
export function stillPlacement(v: Viewport, layout: StillLayout, side: 'right' | 'center') {
  const strip = STRIP[side];
  const from = v.width * strip.from;
  const width = v.width * (strip.to - strip.from);
  return {
    left: from + (width - layout.width) / 2,
    top: v.height - layout.height,
  };
}

/**
 * The grey of each picture's studio backdrop at its side edges (measured from the files). The cinematic continues it a
 * little above the picture and fades it to black, so the top edge is not a line. It adds backdrop; no pixel of him changes.
 */
export const BACKDROP: Record<ImageId, string> = {
  portrait: '#2e2e37',
  front: '#292a31',
  profile: '#363641',
  rear: '#373740',
};

/**
 * How much bigger the slow push draws a still than its resting size. A ratio, so the browser scales a finished picture
 * on the graphics card instead of laying it out again each frame; it never exceeds the picture's own pixels.
 */
export function pushRatio(image: ImageId, v: Viewport, push: number, side: 'right' | 'center'): number {
  const rest = stillLayout(IMAGES[image], v, 1, side).scale;
  return stillLayout(IMAGES[image], v, push, side).scale / rest;
}

/** The pictures to start fetching at time `t`: those that appear within `lead` seconds, or are showing. */
export function stillsDue(script: Script, t: number, lead: number): PictureId[] {
  const due: PictureId[] = script.stills.filter((s) => t >= s.from - lead && t < s.to).map((s) => s.image);
  if (script.nour && t >= script.nour.from - lead && t < script.nour.to) due.push('nour');
  return [...new Set(due)];
}

// ---- Nour's portrait (revised opening) ---------------------------------------------------------------------------

/** Share of the screen's height her portrait may fill. The owner's limit: never more than 62%. */
export const NOUR_MAX_HEIGHT = 0.62;
/** Share of the screen's width it may fill, so it stays inside the pool's side and clear of Mehdi's strip. */
export const NOUR_MAX_WIDTH = 0.36;
/** Where its centre stands, as a share of the screen's height: a little above the middle, leaving room for her name. */
const NOUR_CENTER_Y = 0.47;

/**
 * How big her portrait is drawn. The whole rectangle, in its own proportions, and never larger than its own pixels:
 * a bigger screen gets a margin, not a soft picture.
 */
export function nourLayout(v: Viewport): StillLayout {
  const scale = Math.min(
    1,
    (v.height * NOUR_MAX_HEIGHT) / NOUR_IMAGE.height,
    (v.width * NOUR_MAX_WIDTH) / NOUR_IMAGE.width,
  );
  return {
    width: NOUR_IMAGE.width * scale,
    height: NOUR_IMAGE.height * scale,
    scale,
  };
}

/** Top-left of the portrait: centred on the pool of light. */
export function nourPlacement(v: Viewport, layout: StillLayout) {
  const pool = poolBox(v);
  return {
    left: pool.cx - layout.width / 2,
    top: v.height * NOUR_CENTER_Y - layout.height / 2,
  };
}

/** Top of a card that sits under her portrait. */
export function belowCardTop(v: Viewport): number {
  const layout = nourLayout(v);
  return nourPlacement(v, layout).top + layout.height + v.height * 0.025;
}

// ---- The village's lamp, as the camera first sees it -------------------------------------------------------------

/**
 * How a new game's camera is first turned: the narration starts looking aside and slowly comes round to the village
 * (src/levels/level01/story/store.ts, newGame). tests/unit/cinematic-lamp.test.ts reads the real game state, so this
 * cannot drift from it unnoticed.
 */
export const NEW_GAME_VIEW = { yawOffset: 0.55, pitch: 0.16 } as const;

/** Metres above the ground of the first street lamp's bulb (the lamp's light source in props.ts sits there). */
export const LAMP_BULB_HEIGHT = 3.35;

export interface ScreenPoint {
  /** Fractions of the screen: 0 to 1 from the left and from the top. */
  x: number;
  y: number;
}

/**
 * Where a point of the village lands on a screen, seen from the new-game camera: the position at the spawn point, the
 * eye height, the camera's turn and tilt, and the game's field of view (vertical, over the screen's height).
 */
export function projectFromSpawn(point: { x: number; y: number; z: number }, v: Viewport): ScreenPoint | null {
  const yaw = SPAWN.yaw + NEW_GAME_VIEW.yawOffset;
  const pitch = NEW_GAME_VIEW.pitch;
  const dx = point.x - SPAWN.x;
  const dy = point.y - PLAYER.eyeHeight;
  const dz = point.z - SPAWN.z;
  // Into the camera's frame: undo the turn (about the vertical), then the tilt.
  const x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const turnedZ = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const y = dy * Math.cos(pitch) + turnedZ * Math.sin(pitch);
  const depth = -dy * Math.sin(pitch) + turnedZ * Math.cos(pitch);
  if (depth >= 0) return null; // behind the camera
  const tan = Math.tan((PLAYER.fov * Math.PI) / 360);
  const ndcX = x / -depth / (tan * (v.width / v.height));
  const ndcY = y / -depth / tan;
  return { x: (ndcX + 1) / 2, y: (1 - ndcY) / 2 };
}

/** Where the first street lamp's bulb is on the screen when the village first shows. Null if it would be off the screen. */
export function lampScreen(v: Viewport): ScreenPoint | null {
  const [x, z] = LAMPS[0];
  const p = projectFromSpawn({ x, y: LAMP_BULB_HEIGHT, z }, v);
  return p && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 ? p : null;
}

/** Where the first light is: resting among the seven, or on its way to the lamp (`travel` 0 to 1). */
export const LIGHT_Y = 0.58;
export function lightPoint(restX: number, travel: number, lamp: ScreenPoint | null): ScreenPoint {
  const to = lamp ?? { x: restX, y: LIGHT_Y };
  return {
    x: restX + (to.x - restX) * travel,
    y: LIGHT_Y + (to.y - LIGHT_Y) * travel,
  };
}

/** The review freeze-frame: `?at=42.5` shows that second and nothing moves. */
export function parseAt(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const t = Number(raw);
  return Number.isFinite(t) && t >= 0 ? t : null;
}

export const cardPlace = (card: Pick<Card, 'place'>): Place => card.place ?? 'center';

/** A one-word card is set large, like a name; a sentence is set smaller. */
export const isName = (text: string) => text.length <= 8;
