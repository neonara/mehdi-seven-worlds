/**
 * The mix for World 1: every number that decides how loud, how far and how
 * often. The files and their licences come from the generated manifest.
 */
import type { SoundDef } from '../../../core/audio/engine';
import manifest from '../../../data/audio.manifest.json';

export type SoundId = keyof typeof manifest.sounds;

/**
 * When a sound is fetched: `essential` while the level loads, `early` once play
 * starts, `demand` only when first wanted.
 */
export type Load = 'essential' | 'early' | 'demand';

export type Mix = Omit<SoundDef, 'files'> & {
  load: Load;
  /** False when nothing in the playable game can trigger it yet. */
  inGame?: false;
};

const amb = (volume: number, load: Load, extra: Partial<Mix> = {}): Mix => ({ bus: 'ambience', volume, load, ...extra });
const fx = (volume: number, load: Load, extra: Partial<Mix> = {}): Mix => ({ bus: 'effects', volume, load, ...extra });
const music = (volume: number, load: Load, extra: Partial<Mix> = {}): Mix => ({ bus: 'music', volume, load, ...extra });
const step = (volume: number): Mix => fx(volume, 'essential', { vary: 0.08, voices: 4 });
/** Needs a mechanic that does not exist yet. */
const later = (volume: number, extra: Partial<Mix> = {}): Mix => fx(volume, 'demand', { inGame: false, ...extra });
const monster = (volume: number, extra: Partial<Mix> = {}): Mix =>
  fx(volume, 'demand', { spatial: { ref: 4, rolloff: 1.1, max: 60 }, vary: 0.1, voices: 1, ...extra });
/** A fight sound the game calls. It plays only once it is in approved.ts. */
const fight = (volume: number, extra: Partial<Mix> = {}): Mix => fx(volume, 'demand', extra);
const fightMonster = (volume: number, extra: Partial<Mix> = {}): Mix =>
  fight(volume, { spatial: { ref: 4, rolloff: 1.1, max: 60 }, vary: 0.1, voices: 1, ...extra });

export const MIX: Record<SoundId, Mix> = {
  'amb.rain': amb(0.55, 'essential'),
  'amb.wind': amb(0.3, 'essential'),
  'amb.fountain': amb(0.55, 'early', { spatial: { ref: 3, rolloff: 1.6, max: 30 } }),
  'amb.drip': amb(0.7, 'early', { spatial: { ref: 1.5, rolloff: 1.5, max: 20 } }),
  'amb.creak': amb(0.45, 'early', { spatial: { ref: 4, rolloff: 1, max: 40 }, voices: 1, vary: 0.15 }),

  'step.cobble': step(0.32),
  'step.stone': step(0.32),
  'step.wood': step(0.42),
  'step.mud': step(0.4),
  'player.cloth': fx(0.3, 'essential', { vary: 0.08 }),
  'player.land': fx(0.6, 'essential'),
  'player.breath': fx(0.4, 'early'),
  'player.heartbeat': later(0.6),
  'player.hurt': fight(0.8, { voices: 1, vary: 0.05 }),
  'player.death': fight(0.85, { voices: 1 }),

  'torch.on': fx(0.6, 'essential'),
  'torch.off': fx(0.6, 'essential'),
  'item.pickup': fx(0.7, 'essential', { vary: 0.05 }),
  'item.key': fx(0.6, 'early'),
  'journal.open': fx(0.6, 'essential'),
  'journal.close': fx(0.6, 'essential'),
  'door.open': fx(0.85, 'early', { spatial: { ref: 3, rolloff: 1, max: 40 } }),
  'door.close': later(0.7, { spatial: { ref: 3, rolloff: 1, max: 40 } }),
  'door.locked': fx(0.7, 'early', { spatial: { ref: 2, rolloff: 1, max: 20 } }),
  // No gate opens any more: the way on is the key fragment. Kept for a later world.
  'gate.open': later(0.85, { spatial: { ref: 4, rolloff: 1, max: 40 } }),
  'part.install': fx(0.75, 'early', { spatial: { ref: 2, rolloff: 1, max: 30 } }),
  'action.swing': fight(0.6, { vary: 0.08 }),
  'action.impact': fight(0.75, { vary: 0.08 }),
  'action.push': later(0.7, { vary: 0.08 }),

  // Guns (the player's own, so not spatial), and what bullets meet. Combat expansion, 16 December 2026.
  'gun.handgun.shot': fight(0.9, { voices: 3, vary: 0.04 }),
  'gun.rifle.shot': fight(0.75, { voices: 6, vary: 0.05 }),
  'gun.dry': fight(0.55, { voices: 1 }),
  'gun.handgun.reload': fight(0.7, { voices: 1 }),
  'gun.rifle.reload': fight(0.7, { voices: 1 }),
  'bullet.impact': fight(0.6, { voices: 4, vary: 0.1, spatial: { ref: 4, rolloff: 1, max: 60 } }),
  'prop.crate.break': fight(0.9, { voices: 2, vary: 0.08, spatial: { ref: 4, rolloff: 1, max: 60 } }),
  'prop.glass.break': fight(0.8, { voices: 2, vary: 0.08, spatial: { ref: 4, rolloff: 1, max: 60 } }),
  'prop.metal.hit': fight(0.7, { voices: 3, vary: 0.1, spatial: { ref: 4, rolloff: 1, max: 60 } }),
  'bug.skitter': fight(0.5, { voices: 3, vary: 0.12, spatial: { ref: 3, rolloff: 1.2, max: 40 } }),
  'bug.attack': fight(0.8, { voices: 3, vary: 0.1, spatial: { ref: 3, rolloff: 1.2, max: 40 } }),
  'bug.hurt': fight(0.8, { voices: 3, vary: 0.1, spatial: { ref: 3, rolloff: 1.2, max: 40 } }),
  'bug.death': fight(0.85, { voices: 3, vary: 0.1, spatial: { ref: 3, rolloff: 1.2, max: 40 } }),
  'bug.large.step': fightMonster(0.8, { voices: 2 }),
  'bug.large.windup': fightMonster(0.9),
  'bug.large.strike': fightMonster(0.95),
  'bug.large.hurt': fightMonster(0.85, { voices: 2 }),
  'bug.large.death': fightMonster(0.95),

  'watcher.growl': monster(0.75),
  'watcher.step': monster(0.6, { voices: 3 }),
  'watcher.breath': monster(0.6),
  'watcher.investigate': monster(0.65),
  'watcher.chase': monster(0.85),
  'watcher.attack': fightMonster(0.9),
  'watcher.stunned': fightMonster(0.8),
  'watcher.hit': fightMonster(0.8),
  'watcher.retreat': fightMonster(0.85),

  'radio.static': fx(0.28, 'early', { spatial: { ref: 3, rolloff: 0.7, max: 40 } }),
  'radio.burst': fx(0.55, 'early', { spatial: { ref: 3, rolloff: 0.7, max: 40 } }),
  'generator.run': amb(0.55, 'early', { spatial: { ref: 3, rolloff: 1.1, max: 45 } }),
  'generator.spark': fx(0.7, 'early', { spatial: { ref: 3, rolloff: 1, max: 30 }, voices: 4, vary: 0.2 }),
  'church.bell': fx(0.9, 'early', { spatial: { ref: 25, rolloff: 0.6, max: 200 }, voices: 1 }),

  'music.opening': music(0.75, 'essential'),
  'music.suspense': music(0.45, 'demand'),
  'music.chase': music(0.75, 'demand', { inGame: false }),
  'music.ending': music(0.75, 'demand'),
};

export const soundUrl = (path: string) => import.meta.env.BASE_URL + path;

export const SOUNDS: Record<string, SoundDef> = Object.fromEntries(
  (Object.keys(MIX) as SoundId[]).map((id) => {
    const files = manifest.sounds[id].files.map((f) => ({ ...f, url: soundUrl(f.url) }));
    return [id, { ...MIX[id], files }];
  }),
);

/**
 * Footfalls that are not Mehdi's: the same four approved step recordings, played from a place in
 * the world instead of from the player (the director's "Footsteps Behind You"). They are separate
 * ids only because a spatial sound needs a position; `behindOf` says which approved sound each
 * one is, and the game plays one only while that sound is approved.
 */
export const BEHIND = { ref: 2, rolloff: 1.2, max: 30 };
export const behindOf = (id: string) => (id.startsWith('behind.') ? `step.${id.slice(7)}` : null);
for (const surface of ['cobble', 'stone', 'wood', 'mud']) {
  SOUNDS[`behind.${surface}`] = { ...SOUNDS[`step.${surface}`], spatial: BEHIND, voices: 2 };
}

export interface VoiceLine {
  url: string;
  duration: number;
}

/** Recorded dialogue, by line id. Empty until recordings are put in game_media/voice. */
export const VOICE_LINES = manifest.voices as Record<string, VoiceLine>;

for (const [line, voice] of Object.entries(VOICE_LINES)) {
  SOUNDS[`voice.${line}`] = {
    bus: 'voice',
    volume: 1,
    voices: 1,
    files: [{ url: soundUrl(voice.url), duration: voice.duration }],
  };
}

export const loadedAt = (load: Load) => (Object.keys(MIX) as SoundId[]).filter((id) => MIX[id].load === load && MIX[id].inGame !== false);
