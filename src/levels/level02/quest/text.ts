/**
 * Every string the player reads in World 2, in one file, so all of it can be read and edited in one place.
 *
 * The objective lines and Nour's four messages are the user's own approved wording, word for word (21 Dec 2026): do not
 * change them. The rest comes from the design blueprint or is a plain label (a verb on a prompt, a heading). Anything
 * new needs the user's approval first.
 */
import { COMBAT } from '../../../core/combat/config';

/** The nine objectives. Number 8 belongs to the final version of World 2 and is not a step of Step A. */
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

/** Shown beside objective 8 wherever the nine are listed: it is not part of this build. */
export const FINAL_ONLY = 'Final version only';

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
  towerDoor: 'The lamp is dry. No point climbing without fuel.',
  sluiceTrapped: "The sea's inside now.",
  deepWater: 'Get to higher ground',
  wading: 'Wading',
  /** World 1's own words for the same things. */
  bandageFound: 'Found a bandage',
  bandaged: `Bandaged: +${COMBAT.healAmount} health`,
};

/** The Keeper's line (the user's wording, approved) and the second ending card, from the blueprint. */
export const ENDING_CARDS = ['The Keeper takes what people cannot bear to lose.', 'It is waiting for you to stop coming.'] as const;

/** The build note on the summary: Step A is not the whole of World 2. */
export const STEP_A = {
  tag: 'World 2 · Step A build, no enemies yet',
  heading: 'THE DROWNED LIGHTHOUSE',
  title: 'STEP A BUILD',
  note: 'The Undertow and the rest of World 2 are still to be built. World 3 is unlocked.',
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
  page: 'Read the page',
  plate: 'Read the plate',
  shelf: 'Take the bandage',
} as const;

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
