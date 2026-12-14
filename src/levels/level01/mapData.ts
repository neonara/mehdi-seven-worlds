/**
 * What the village map shows. Every position comes from the same data the world
 * is built from (`BUILDINGS`, `SPOTS`, `PIPE_SPOT`), so the map cannot disagree
 * with the game, and objects appear only once the player has a reason to know:
 * a clue, or having been inside the building. No three.js or React.
 */
import { BOUNDS, BUILDINGS, CAR, FOUNTAIN, GATE } from './level01.config';
import { SPOTS } from './interactables';
import { PIPE_SPOT } from './pipeSpot';
import { COMPONENTS, componentsFound, COMPONENT_NAMES, prompt, type StoryState, type Target } from './story/story';

export { BOUNDS };

export interface MapMarker {
  id: string;
  label: string;
  x: number;
  z: number;
  /** `open`: still to do. `done`: finished, kept so the player can see what is left. */
  state: 'open' | 'done';
}

/** Names of the buildings the player can enter. The others are shut shells and stay unnamed. */
export const BUILDING_NAMES: Record<string, string> = {
  garage: 'Garage',
  'house-a': 'House A',
  'house-b': 'House B',
  church: 'Church',
};

export const LANDMARKS = {
  fountain: { ...FOUNTAIN, label: 'Fountain' },
  car: { ...CAR, label: 'Car' },
  gate: { x: GATE.x, z: (GATE.pillars[0].z + GATE.pillars[1].z) / 2, label: 'West gate' },
} as const;

const NAMES: Partial<Record<Target, string>> = {
  flashlight: 'Flashlight',
  radio: 'Radio',
  generator: 'Generator',
  key: 'Church key',
  'church-door': 'Church door',
  note: 'Old note',
  bell: 'Bell rope',
  fragment: 'Key fragment',
  'supplies-house-a': 'Bandages',
  'supplies-house-b': 'Bandages',
  'supplies-garage': 'Bandages',
  ...Object.fromEntries(Object.entries(COMPONENT_NAMES).map(([id, name]) => [id, name[0].toUpperCase() + name.slice(1)])),
};

/** Where each object lies, by the building it is in. */
const INSIDE: Partial<Record<string, string>> = {
  fuse: 'house-a',
  canister: 'garage',
  gear: 'house-b',
  'supplies-house-a': 'house-a',
  'supplies-house-b': 'house-b',
  'supplies-garage': 'garage',
  pipe: 'garage',
};

const has = (s: StoryState, item: string) => (s.items as readonly string[]).includes(item);

/** Whether each object's job is finished. */
function done(s: StoryState, id: string): boolean {
  if ((COMPONENTS as readonly string[]).includes(id)) return has(s, id);
  if (id.startsWith('supplies-')) return s.supplies.includes(id as never);
  switch (id) {
    case 'flashlight':
      return has(s, 'flashlight');
    case 'radio':
      return s.radioHeard;
    case 'generator':
      return s.generatorOn;
    case 'key':
      return has(s, 'key');
    case 'church-door':
      return s.churchOpen;
    case 'note':
      return s.noteRead;
    case 'bell':
      return s.bellRung;
    case 'fragment':
      return has(s, 'fragment');
    case 'pipe':
      return s.weapon;
    default:
      return false;
  }
}

/** Whether the player knows of it yet. Finished things always stay on the map. */
function known(s: StoryState, id: string): boolean {
  if (done(s, id)) return true;
  const building = INSIDE[id];
  if (building) return s.explored.includes(building);
  switch (id) {
    case 'flashlight':
      return true;
    case 'radio':
      return has(s, 'flashlight');
    // The radio says the church generator needs power; carrying a part says the same.
    case 'generator':
      return s.radioHeard || componentsFound(s) > 0;
    case 'key':
      return s.generatorOn;
    case 'church-door':
      return has(s, 'key');
    case 'note':
      return s.churchOpen;
    case 'bell':
      return s.churchOpen && s.generatorOn;
    // Once it can be taken: the bell has rung (and, later, the monster is down).
    case 'fragment':
      return prompt(s, 'fragment') !== null;
    default:
      return false;
  }
}

/**
 * The markers to draw. `pipe` is whether this build lets the player take the
 * steel pipe at all (it does not on a touch screen without `?touchattack`).
 */
export function markers(s: StoryState, { pipe }: { pipe: boolean }): MapMarker[] {
  const out: MapMarker[] = SPOTS.filter((spot) => known(s, spot.id)).map((spot) => ({
    id: spot.id,
    label: NAMES[spot.id] ?? spot.id,
    x: spot.x,
    z: spot.z,
    state: done(s, spot.id) ? ('done' as const) : ('open' as const),
  }));
  if (pipe && known(s, 'pipe')) {
    out.push({ id: 'pipe', label: 'Steel pipe', x: PIPE_SPOT.x, z: PIPE_SPOT.z, state: done(s, 'pipe') ? 'done' : 'open' });
  }
  return out;
}

/** Buildings to draw, with a name where the player can enter. */
export const mapBuildings = () => BUILDINGS.map((b) => ({ ...b, name: BUILDING_NAMES[b.id] ?? null }));
