/**
 * Every string the player reads in World 2, in one file, so all of it can be read and edited in one place.
 *
 * The objective lines and Nour's four messages are the user's own approved wording, word for word (21 Dec 2026): do not
 * change them. The rest comes from the design blueprint or is a plain label (a verb on a prompt, a heading). Anything
 * new needs the user's approval first.
 */
import type { Hint } from '../undertow/brain';
import type { WheelHint } from '../pool';
import { BOAT } from '../boat/boat.config';
import { COMBAT } from '../../../core/combat/config';

/** The nine objectives. */
export const OBJECTIVES = [
  'Follow the cliff road to the harbour.',
  'Find the storm lantern in the boathouse.',
  "Reach the harbourmaster's office and secure a safe place.",
  'Restore the quay beacon.',
  'Drain the cannery and recover the paraffin.',
  'Cross the causeway before the tide returns.',
  'Climb the lighthouse and restore its light.',
  'Face the Undertow and protect the light.',
  'Recover the second key fragment.',
] as const;

export type BottleId = 'b1' | 'b2' | 'b3' | 'b4';
/** Anything read as a card: the four messages, the harbourmaster's log and the valve plate. */
export type CardId = BottleId | 'page' | 'plate';

/** Nour's messages in bottles. `required` ones stop the chain until read. */
export const BOTTLES: Record<BottleId, { where: string; required: boolean; text: string }> = {
  b1: {
    where: 'Cliff road',
    required: true,
    text: `Mehdi,

If you've found this, you followed the road. Take the lantern. The sea hides things in the dark, and some of them know you're coming.

Don't follow the voices. Follow the light.

— Nour`,
  },
  b2: {
    where: 'Boathouse',
    required: false,
    text: `This place wasn't always empty. People waited here for someone to return. Some are still waiting.

If you hear them singing, remember: they're not calling you to hurt you.

— Nour`,
  },
  b3: {
    where: 'Lighthouse',
    required: false,
    text: `The light was their way home. Someone made sure it would never shine again.

Whatever is waiting inside that tower, don't let it keep the light.

— Nour`,
  },
  b4: {
    where: 'Lamp room',
    required: true,
    text: `Mehdi,

If you've reached the lighthouse, you've come further than I hoped. But this is not the end of the road.

The next fragment is waiting beyond another sealed world.

Please don't stop looking.

— Nour`,
  },
};

/** From the blueprint. */
export const LINES = {
  /** Log 1 in the office (blueprint P1): the clue to the sluice. */
  sluiceClue: 'Shut the sluice when the green buoy shows its chain, or you are only shutting the sea in.',
  /** The user's approval, 30 December 2026: it was "No point climbing without fuel". */
  towerDoor: 'The lamp is dry. The paraffin is in the cannery, back at the harbour.',
  sluiceTrapped: "The sea's inside now.",
  /** The user's approval, 29 December 2026: it was "Get to higher ground". */
  deepWater: "Mehdi can't swim. Let the current carry you.",
  wading: 'Wading',
  /** World 1's own words for the same things. */
  bandageFound: 'Found a bandage',
  bandaged: `Bandaged: +${COMBAT.healAmount} health`,
};

/** The Keeper's line (the user's wording, approved) and the second ending card, from the blueprint. */
export const ENDING_CARDS = ['The Keeper takes what people cannot bear to lose.', 'It is waiting for you to stop coming.'] as const;

/** The summary at the end (approved 29 December 2026). */
export const DONE = {
  heading: 'THE DROWNED LIGHTHOUSE',
  title: 'WORLD 2 COMPLETE',
  note: 'World 3 is unlocked.',
};

export const OVER = { heading: 'THE DROWNED LIGHTHOUSE', title: 'YOU DROWNED' };

/** Plain verbs on the E / Use prompt, one per thing that can be used. */
export const PROMPTS = {
  bottle: 'Read the message',
  lantern: 'Take the lantern',
  beacon: 'Light the beacon',
  wheel: 'Turn the wheel',
  paraffin: 'Take the paraffin',
  air: 'Open the valve: air',
  feed: 'Open the valve: paraffin feed',
  vaporiser: 'Open the valve: vaporiser',
  match: 'Strike the match',
  fragment: 'Take the fragment',
  /** The Undertow's cage, and the yard's bronze posts (approved 29 December 2026). */
  take: 'Take the lamp',
  set: 'Set the lamp',
  page: 'Read the page',
  plate: 'Read the plate',
  shelf: 'Take the bandage',
  /** Approved 1 January 2027, after the owner's trial. */
  boat: `Buy the boat: ${BOAT.price} points`,
  sail: 'Take the boat to the lighthouse',
} as const;

/** How the Undertow is beaten, a line at a time as the fight goes (approved 29 December 2026). */
export const HINTS: Record<Hint, string> = {
  strip: 'Put the strip of light between you and it.',
  beam: 'Stay near it, and wait for the beam.',
  set: 'Stand still at a bronze post to set a lamp.',
  post: 'Put the lit post between you and it.',
  held: 'It is held. Go to it and take a lamp.',
};

/** The first time figures come for him, on the quay. */
export const CHOIR_HINT = 'Keep the lantern on them. Up close, the light drives them under.';

/** On the lighthouse stair, while one of the Choir stands above. */
export const STAIR_HINT = 'Light holds them still. Keep the lantern on the one above as you climb past.';

/** At the sluice wheel, until the paraffin has been taken (approved 30 December 2026). */
export const WHEEL_HINTS: Record<WheelHint, string> = {
  wait: 'Wait for low tide. Then close the sluice to drain the cannery.',
  now: 'Low tide. Close the sluice now to drain the cannery.',
  trapped: 'The sea is shut inside. Open the sluice, then close it again at low tide.',
  draining: 'The cannery is draining. Go in from the street side.',
  dry: 'The cannery is dry. Leave the wheel, and go in from the street side.',
};

/** Names on the map, for what the player has found or can find. */
export const PINS = { bottle: 'Message in a bottle', lantern: 'Storm lantern', wheel: 'Sluice wheel', paraffin: 'Paraffin', lamp: 'Lamp', fragment: 'Key fragment' };

/** The valve plate in the lamp room (blueprint P3): the middle number is worn away. */
export const PLATE = '1 — AIR … 3 — FLAME';

/** The two things read in the world besides the messages: the log in the office (blueprint P1) and the plate in the lamp room (P3). */
export const READINGS = {
  page: { where: "Harbourmaster's log", text: LINES.sluiceClue },
  plate: { where: 'Valve plate', text: PLATE },
} as const;

/** What a card shows: the heading (where it was found) and the words. */
export const cardOf = (id: CardId): { where: string; text: string } => (id === 'page' || id === 'plate' ? READINGS[id] : BOTTLES[id]);

/** The street fight's help lines, approved with it on 31 December 2026. */
const same = (line: string) => ({ keys: line, touch: line });
export const FIGHT_HINTS = {
  pipe: { keys: 'Hit them with the pipe: left click. Right click hits harder.', touch: 'Hit them with the pipe: Strike. Heavy hits harder.' },
  kneels: same('On their knees. Hold the lantern light on them to free them.'),
  freed: same('Free. +100 points'),
  /** Approved 1 January 2027, after the owner's trial. */
  more: { keys: 'All free here. The map (M) shows where the others are.', touch: 'All free here. The map shows where the others are.' },
  ten: same('All ten are free.'),
} as const;

/** The boat's lines (approved 1 January 2027). */
export const BOAT_LINES = {
  short: (have: number) => `The boat costs ${BOAT.price} points. You have ${have}. The map shows who is left to free.`,
  never: (have: number) => `The boat costs ${BOAT.price} points. You have ${have}. Cross by the causeway at low tide.`,
  enough: `You have ${BOAT.price} points: enough for the boat. It is at the quay behind the chapel.`,
  bought: 'The boat is yours. Take the paraffin from the cannery, then come back here.',
  ready: 'The boat is yours.',
  fuel: 'First take the paraffin from the cannery. Then the boat takes you to the lighthouse.',
  waits: 'Go to your boat, at the quay behind the chapel.',
};
/** On the map, and in the corner of the screen. */
export const PEOPLE_PIN = (n: number) => (n === 1 ? '1 person' : `${n} people`);
export const BOAT_PIN = { sale: `Boat: ${BOAT.price} points`, own: 'Your boat' };
