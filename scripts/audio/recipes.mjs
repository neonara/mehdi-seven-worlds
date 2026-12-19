/**
 * How each sound is cut from its source. One entry per sound id; several parts
 * make variants, so repeats do not sound identical.
 *
 * part: { from: source key, file, start?, length?, filter? (ffmpeg -af) }
 * peak / rms: target level in dBFS. loop: crossfade in seconds (0 = already loops).
 */
const range = (from, files, extra = {}) => files.map((file) => ({ from, file, ...extra }));
const one = (from, file, extra = {}) => [{ from, file, ...extra }];
const cut = (from, file, spans, extra = {}) => spans.map(([start, end]) => ({ from, file, start, length: end - start, ...extra }));

const KENNEY = '50-rpg-sound-effects';
const SFX2 = '100-cc0-sfx-2';
const METAL = '100-cc0-metal-and-wood-sfx';
const CREATURE = '80-cc0-creature-sfx';
const CREATURE2 = '80-cc0-creture-sfx-2';
const SNARL = 'monster-snarl-attack.ogg';
const GRUNT = 'death_pain_grunts.wav';

const effect = (title, parts, extra = {}) => ({ title, parts, channels: 1, peak: -4, fadeOut: 0.03, ...extra });
const bed = (title, parts, extra = {}) => ({ title, parts, channels: 2, rms: -24, loop: 1, ...extra });
const music = (title, parts, extra = {}) => ({ title, parts, channels: 2, rms: -22, bitrate: '96k', ...extra });

export const RECIPES = {
  // environment
  'amb.rain': bed('Rain', one('amb-rain-loop-1', 'amb_rain_loop_1_0.mp3', { start: 10, length: 34 }), { loop: 2, rms: -22 }),
  'amb.wind': bed('Wind', one('wind1', 'wind1.wav', { start: 5, length: 32 }), { loop: 3, channels: 1, bitrate: '80k' }),
  'amb.fountain': bed('Fountain water', one(SFX2, 'sfx100v2_loop_water_03.ogg'), { loop: 0.8, channels: 1 }),
  'amb.drip': bed('Water dripping', one('dripping-water-loop', 'atmosbasement.mp3_.flac'), { channels: 1, rms: -30 }),
  'amb.creak': effect('Wood creaking', [...one('tree-creaking', 'tree_creak.flac'), ...range(KENNEY, ['creak1.ogg', 'creak2.ogg', 'creak3.ogg'])], { peak: -8, fadeOut: 0.1 }),

  // player
  'step.cobble': effect('Footsteps on cobbles', range(KENNEY, ['footstep00.ogg', 'footstep02.ogg', 'footstep04.ogg', 'footstep06.ogg', 'footstep09.ogg'])),
  'step.stone': effect('Footsteps on stone floors', [...one('different-steps', 'stone01.ogg'), ...range(SFX2, ['sfx100v2_footstep_01.ogg', 'sfx100v2_footstep_02.ogg'])]),
  'step.wood': effect('Footsteps on floorboards', range(SFX2, [1, 2, 3, 4].map((n) => `sfx100v2_footstep_wood_0${n}.ogg`))),
  'step.mud': effect('Footsteps in wet mud', range(SFX2, [1, 2, 3].map((n) => `sfx100v2_footstep_wet_0${n}.ogg`))),
  'player.cloth': effect('Clothing movement (crouching)', range(KENNEY, ['cloth1.ogg', 'cloth2.ogg', 'cloth3.ogg']), { peak: -9 }),
  'player.land': effect('Landing from a jump', one('jump-landing-sound', 'jumpland.wav')),
  'player.breath': bed('Heavy breathing after running', one('breathing-tired', 'breathing_tired.wav'), { loop: 0.25, channels: 1 }),
  'player.heartbeat': bed('Heartbeat', one('heartbeat-sounds', 'heartbeat_slow_0.wav'), { loop: 0, channels: 1 }),
  'player.hurt': effect('Taking damage', cut('grunts-male-death-and-pain', GRUNT, [[6.9, 7.4], [8.33, 9.18], [29.83, 30.34]])),
  'player.death': effect('Death', cut('grunts-male-death-and-pain', GRUNT, [[3.94, 6.11], [9.98, 12.47]]), { fadeOut: 0.2 }),

  // interaction
  'torch.on': effect('Flashlight on', one('light-switch', 'light_switch_turn_on.mp3'), { peak: -8 }),
  'torch.off': effect('Flashlight off', one('light-switch', 'light_switch_turn_off.mp3'), { peak: -8 }),
  'item.pickup': effect('Picking something up', [...one(KENNEY, 'handleSmallLeather.ogg'), ...one(KENNEY, 'handleSmallLeather2.ogg')]),
  'item.key': effect('Keys', range(METAL, ['keys_01.ogg', 'keys_03.ogg'])),
  'journal.open': effect('Journal opening', one(KENNEY, 'bookOpen.ogg'), { peak: -8 }),
  'journal.close': effect('Journal closing', one(KENNEY, 'bookClose.ogg'), { peak: -10 }),
  'door.open': effect('Church door opening', one(KENNEY, 'doorOpen_2.ogg'), { fadeOut: 0.1 }),
  'door.close': effect('Door closing', one(KENNEY, 'doorClose_1.ogg')),
  'door.locked': effect('Locked door rattling', range(KENNEY, ['metalLatch.ogg', 'metalClick.ogg'])),
  'gate.open': effect('Rear gate opening', one(METAL, 'metal_open_01.ogg'), { fadeOut: 0.1 }),
  'part.install': effect('Fitting a generator part', [...one(METAL, 'metal_hit_01.ogg'), ...one(METAL, 'lock_open_01.ogg')]),
  'action.swing': effect('Swing or throw', range('swishes-sound-pack', ['swish-1.wav', 'swish-4.wav', 'swish-7.wav'])),
  'action.impact': effect('Melee impact', range(SFX2, ['sfx100v2_hit_01.ogg', 'sfx100v2_hit_02.ogg', 'sfx100v2_hit_03.ogg'])),
  'action.push': effect('Defensive push', [...one(KENNEY, 'dropLeather.ogg'), ...one(KENNEY, 'beltHandle1.ogg')]),

  // Watcher
  'watcher.growl': effect('Watcher: distant growl', range('silent-beast-growls4', ['silent_beast_growl.mp3'], {}).concat(cut('monster-snarls', SNARL, [[0, 1.3], [5.15, 6.1]])), { peak: -5, fadeOut: 0.15 }),
  'watcher.step': effect('Watcher: footsteps', [...one(CREATURE2, 'stomp_01.ogg', { filter: 'asetrate=44100*0.8,aresample=44100,lowpass=f=1800' }), ...one(SFX2, 'sfx100v2_footstep_wet_03.ogg', { filter: 'asetrate=44100*0.7,aresample=44100' })]),
  'watcher.breath': bed('Watcher: breathing', one('horror-breathing', 'horrorbreathing.wav'), { loop: 0.4, channels: 1, rms: -26 }),
  'watcher.investigate': effect('Watcher: investigating', range(CREATURE, ['grunt_01.ogg', 'grunt_03.ogg', 'grunt_05.ogg']), { peak: -6 }),
  'watcher.chase': effect('Watcher: chasing', [...range(CREATURE, ['roar_02.ogg']), ...cut('monster-snarls', SNARL, [[1.58, 2.95], [6.7, 7.9]])]),
  'watcher.attack': effect('Watcher: attack', [...range(CREATURE2, ['attack_03.ogg', 'attack_04.ogg']), ...cut('monster-snarls', SNARL, [[8.75, 9.85]])], { peak: -3 }),
  'watcher.stunned': effect('Watcher: stunned', range(CREATURE, ['hurt_01.ogg', 'hurt_02.ogg']).concat(range(CREATURE, ['howl.ogg']))),
  'watcher.hit': effect('Watcher: being hit', range(CREATURE, ['hurt_03.ogg', 'hurt_04.ogg', 'hurt_05.ogg'])),
  'watcher.retreat': effect('Watcher: fleeing the bell', range(CREATURE, ['howl.ogg']).concat(range(CREATURE, ['scream_01.ogg'])), { filter: undefined }),

  // Guns, bugs and breakables (combat expansion, 16 December 2026)
  'gun.handgun.shot': effect('Handgun shot', cut('gunshots', '22_Magnum.wav', [[0.19, 0.75], [0.89, 1.5], [1.64, 2.16]]), { peak: -2, fadeOut: 0.12 }),
  'gun.rifle.shot': effect('Assault rifle shot', cut('the-free-firearm-sound-library', 'ak47.ogg', [[0.235, 0.36], [0.335, 0.46]]), { peak: -2, fadeOut: 0.04 }),
  'gun.dry': effect('Empty click', cut('equipment-clicks-iii', 'equipment_clicks3.wav', [[0.19, 0.3], [0.87, 0.98]]), { peak: -8, fadeOut: 0.02 }),
  'gun.handgun.reload': effect('Handgun reload', one('handgun-reload-sound-effect', 'reload.wav'), { peak: -6, fadeOut: 0.08 }),
  'gun.rifle.reload': effect('Assault rifle reload', one('gun-reload-sounds', 'assaultriflereload1_0.wav'), { peak: -6, fadeOut: 0.08 }),
  'bullet.impact': effect('Bullet on a wall', range(METAL, ['wood_hit_01.ogg', 'wood_hit_02.ogg', 'wood_hit_03.ogg']), { peak: -8, fadeOut: 0.05 }),
  'bug.skitter': effect('Crawler skittering', range(CREATURE, ['bug_01.ogg', 'bug_02.ogg', 'bug_03.ogg', 'bug_04.ogg']), { peak: -9 }),
  'bug.attack': effect('Crawler lunging', range(CREATURE2, ['bug_05.ogg', 'bug_06.ogg', 'bug_07.ogg']), { peak: -5 }),
  'bug.hurt': effect('Crawler hit', range(CREATURE2, ['bug_09.ogg', 'bug_10.ogg', 'bug_11.ogg']), { peak: -6 }),
  'bug.death': effect('Crawler dying', [...range(CREATURE2, ['bug_12.ogg', 'bug_13.ogg']), ...one(CREATURE2, 'die_01.ogg', { filter: 'asetrate=44100*1.25,aresample=44100' })], { peak: -5, fadeOut: 0.1 }),
  'bug.large.step': effect('Shellback footfalls', [...one(METAL, 'wood_slam_01.ogg', { filter: 'asetrate=44100*0.75,aresample=44100,lowpass=f=1500' }), ...one(CREATURE2, 'stomp_01.ogg', { filter: 'asetrate=44100*0.7,aresample=44100,lowpass=f=1400' })], { peak: -6 }),
  'bug.large.windup': effect('Shellback rearing', [...one(CREATURE2, 'attack_02.ogg', { filter: 'asetrate=44100*0.8,aresample=44100' }), ...one(CREATURE2, 'attack_04.ogg', { filter: 'asetrate=44100*0.85,aresample=44100' })], { peak: -3, fadeOut: 0.1 }),
  'bug.large.strike': effect('Shellback rake', [...one(METAL, 'wood_slam_02.ogg', { filter: 'asetrate=44100*0.85,aresample=44100' }), ...one(CREATURE2, 'attack_01.ogg', { filter: 'asetrate=44100*0.8,aresample=44100' })], { peak: -3 }),
  'bug.large.hurt': effect('Shellback armour hit', range(METAL, ['metal_hit_02.ogg', 'metal_hit_03.ogg', 'metal_hit_04.ogg'], { filter: 'asetrate=44100*0.85,aresample=44100' }), { peak: -5 }),
  'bug.large.death': effect('Shellback dying', [...one(CREATURE2, 'roar_04.ogg', { filter: 'asetrate=44100*0.8,aresample=44100,lowpass=f=2500' }), ...one(CREATURE2, 'die_04.ogg', { filter: 'asetrate=44100*0.7,aresample=44100' })], { peak: -3, fadeOut: 0.3 }),
  'prop.crate.break': effect('A crate breaking', range(METAL, ['wood_breaking_01.ogg', 'wood_breaking_02.ogg', 'wood_cracking_03.ogg']), { peak: -4, fadeOut: 0.1 }),
  'prop.glass.break': effect('Glass breaking', one('glass-break', 'glass_breaking.wav'), { peak: -4, fadeOut: 0.15 }),
  'prop.metal.hit': effect('A bullet on metal', range(METAL, ['metal_hit_01.ogg', 'metal_hit_03.ogg', 'metal_hit_05.ogg']), { peak: -5 }),

  // story
  'radio.static': bed('Radio static', one('static', 'ScatterNoise1.mp3', { start: 3, length: 9, filter: 'highpass=f=400,lowpass=f=3500' }), { loop: 0.5, channels: 1, rms: -24 }),
  'radio.burst': effect('Radio switching on', one('static', 'ScatterNoise1.mp3', { start: 14, length: 0.7, filter: 'highpass=f=400,lowpass=f=4000' }), { peak: -8, fadeIn: 0.02, fadeOut: 0.25 }),
  'generator.run': bed('Generator running', one('generator-loop', 'loop_generator_1.mp3'), { loop: 0.3, channels: 1 }),
  'generator.spark': effect('Electrical sparks', one('electricity-sound-effects', 'spark.wav')),
  'church.bell': effect('Church bell', one('bell-batignolles', "Cloche_de_l'Eglise_de_Sainte-Marie-des-Batignolles.ogg", { start: 72, length: 22 }), { channels: 2, peak: -3, fadeIn: 0.05, fadeOut: 5, bitrate: '96k' }),

  // music
  'music.opening': music('Opening', one('unsolved-investigation', 'Unsolved-Investigation-isaiah658_0.ogg'), { fadeIn: 1, fadeOut: 3 }),
  'music.suspense': music('Suspense', one('horror-atmosphere', 'Juhani_Junkala_-_Post_Apocalyptic_Wastelands_[Loop_Ready].ogg', { start: 98, length: 42 }), { loop: 4, rms: -24 }),
  'music.chase': music('Chase', one('chase-wolfgang', 'Chase.ogg', { start: 0, length: 38.4 }), { loop: 0.05, rms: -20 }),
  'music.ending': music('Ending', one('what-is-left', 'WhatIsLeft_0.mp3', { length: 62 }), { fadeIn: 0.5, fadeOut: 5 }),
};
