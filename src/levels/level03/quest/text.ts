/**
 * Every string the player reads in World 3, in one file. Approved by the user on
 * 30 December 2026: do not reword it without asking. Names and facts come from design/story-bible-proposal.md.
 */
export const OBJECTIVES = [
  'Go into the hospital.',
  'Read the admissions register.',
  "Find the night porter's keys.",
  'Read the three charts in Ward Three.',
  'Open the dispensary cabinet and take the fuse.',
  'Bring the power back in the plant room.',
  'Find Room 7.',
  'Reach the operating theatre.',
  'Face the Matron.',
  'Take the third key fragment.',
] as const;

export const HINTS: Record<number, string> = {
  2: 'The porter kept a lodge off the entrance hall, to the west.',
  3: 'Ward Three is west of the long corridor. Something is under the beds.',
  4: 'The cabinet wants three numbers, in the order the doses were given.',
  5: 'The plant room is east of the corridor. The generator will be heard everywhere.',
  6: 'The shutter at the north end of the corridor has lifted.',
  8: 'Set a tray falling under a lamp. Be at the switch when she comes to it.',
};

export type CardId = 'arrival' | 'register' | 'chart1' | 'chart2' | 'chart3' | 'room7' | 'dayroom' | 'porter' | 'ending';
export const CARDS: Record<CardId, { title: string; text: string }> = {
  arrival: { title: 'The Night Ward', text: `The lighthouse beam reached this door and stopped.\n\nEvery clock on the wall says one minute to six. The rain does not sound like morning.` },
  register: { title: 'Admissions register', text: `Hundreds of names, all in the same careful hand. Under "Discharged" there is nothing on any page.\n\nThe last line is still wet:\n\nNOUR. Ward Three, then Room 7. Unhurt. Admitted for forgetting.\n\nBeneath it, a rule, underlined twice: THE MATRON CANNOT SEE YOU. DO NOT LET HER HEAR YOU.` },
  porter: { title: "The porter's note", text: `She goes to the sound, not to you. I set a tray to fall at one end of the corridor and walked out of the other.\n\nShe has never once come in here. She doesn't know there is a here.` },
  chart1: { title: 'Chart, bed 2', text: `Admitted from the first world, a village.\n\nHe no longer asks about the bell.\n\nDose given at three o'clock: 1.` },
  chart2: { title: 'Chart, bed 5', text: `Admitted from the second world, a harbour.\n\nShe no longer listens for the boats.\n\nDose given at one o'clock: 4.` },
  chart3: { title: 'Chart, bed 7', text: `NOUR. The date at the top is tomorrow's.\n\nUnhurt. Resists. She says one name aloud every hour so that she will still have it.\n\nDose given at five o'clock: 7.\n\nSomewhere in the corridor, a door has opened.` },
  dayroom: { title: 'Seven chairs', text: `Seven chairs, each facing a painted window. A village. A harbour. A hospital. The other four have been turned to the wall.\n\nUnder the hospital someone has written: each one keeps a different part of them.` },
  room7: { title: 'Room 7', text: `The bed is made. Nobody is in it.\n\nThe wall beside it is covered in one word, written small, then smaller, hundreds of times, so as not to lose it.\n\nMehdi. Mehdi. Mehdi.\n\nThe last line is different:\n\n"They take a little each night and carry it on to the next place. If I don't know you when you find me, tell me about the village. I'll believe you. — Nour"` },
  ending: { title: 'Six o’clock', text: `The clocks move.\n\nUnder the fragment is a delivery note. One patient, moved on before dawn. One crate of glass jars, labelled in her hand: the first day. The sea. His voice.\n\nShe is alive, and she is not hurt. But what she remembers has been sent on without her, to be shelved.\n\nWherever it is kept, that is where the next door goes.` },
};

export const LINES = {
  start: 'Something in there is listening.',
  wardLocked: 'Locked. The night porter would have had the keys.',
  keys: "The porter's keys. The long corridor is open.",
  pipe: 'A length of steel pipe.',
  saved: 'Safe here. Progress saved.',
  sealed: 'No power. The shutter will not move.',
  theatreShut: 'Room 7 first. I have to know.',
  cabinetEarly: "Three numbers. I don't know them yet.",
  cabinetWrong: 'The cabinet rattles. That was loud.',
  fuse: 'The fuse. The plant room is across the corridor.',
  noFuse: 'The generator has no fuse.',
  power: 'The lights come back. So does every sound in the building.',
  tray: 'Set to fall. Move.',
  lampCold: 'The lamp is still warming.',
  lampDead: 'She has torn the lamps down.',
  linen: 'Boarded up. It might break.',
  bandage: 'A clean bandage.',
  bandaged: 'Bandaged.',
  handgun: 'A handgun, wrapped in a pillowcase.',
  ammo: 'Handgun ammunition.',
  noGun: 'Ammunition, and nothing to fire it.',
  full: "I can't carry more of that.",
  band: 'A patient’s wristband.',
  allBands: 'Five names. Someone should remember them.',
  // Approved by the user on 2 January 2027.
  remembered: 'Five names. They remembered me back.',
  phase2: 'She is calling the others.',
  phase3: 'She cannot hear any more. Make her run at the walls.',
  bossDead: 'The uniform falls. There was nobody in it.',
} as const;

export const BANDS: Record<string, string> = {
  'band-1': 'Ilyes, bed 1. Kept: the way home.',
  'band-2': 'Salma, bed 4. Kept: her sister’s laugh.',
  'band-3': 'Idris, bed 6. Kept: how to swim.',
  'band-4': 'Hana, Room 5. Kept: the word for morning.',
  'band-5': 'Youssef, Room 6. Kept: who he was waiting for.',
};
