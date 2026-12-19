/**
 * Every third-party recording used. Licences were read from each source page on
 * 12 December 2026. Only CC0 is allowed. `sha256` pins the exact file checked.
 * None of these recordings is approved yet: see docs/audio.md.
 */
const OGA = 'https://opengameart.org';
const file = (name) => `${OGA}/sites/default/files/${name}`;
const oga = (slug, title, author, name, sha256, licence = 'CC0') => ({
  title,
  author,
  licence,
  page: `${OGA}/content/${slug}`,
  url: file(name),
  sha256,
});
const commons = (page, title, author, licence, sha256) => ({
  title,
  author,
  licence,
  page: `https://commons.wikimedia.org/wiki/File:${page}`,
  url: `https://commons.wikimedia.org/wiki/Special:FilePath/${page}`,
  sha256,
});

/** Keys are the folder names under game_media/downloads/audio. */
export const SOURCES = {
  'amb-rain-loop-1': oga('amb-rain-loop-1', 'AMB Rain Loop 1', 'Kresiek The Furry', 'amb_rain_loop_1_0.mp3', '5c812131998517a979b89d6c62d5394c230d6723375d2b1788211cb4e06e9f73'),
  wind1: oga('wind1', 'wind1', 'Luke.RUSTLTD', 'wind1.wav', 'a2856f794fbf77e05f8241dc4adeade7f62fa21c3c9dc49f7725b6c6218060c3'),
  'dripping-water-loop': oga('dripping-water-loop', 'Dripping water loop', 'qubodup', 'atmosbasement.mp3_.flac', '247c0ef181c8ba8d190a6194f6ea02d9defb23b70194c52c7f9187b5b7b1cc61'),
  'tree-creaking': oga('tree-creaking', 'Tree Creaking', 'AntumDeluge (from Department64)', 'tree_creak.flac', '9bab7c7f68850136c43fb91216c7c1760ac2bda22b2a31659905c559a464d422'),
  'bell-batignolles': commons("Cloche_de_l%27Eglise_de_Sainte-Marie-des-Batignolles.ogg", "Bells of Sainte-Marie-des-Batignolles", 'milo', 'CC0', '5de257d4c29f5f8d54a7bb239088e09acb64fb6ca72fbddc0c320adbbd46cdb0'),
  '50-rpg-sound-effects': oga('50-rpg-sound-effects', '50 RPG sound effects', 'Kenney', 'RPGsounds_Kenney.zip', '3ae398ad63e293f9c450bda22d5d81c3af69c74df66fc1400f33c012c0bbc231'),
  '100-cc0-sfx-2': oga('100-cc0-sfx-2', '100 CC0 SFX #2', 'rubberduck', 'sfx_100_v2.zip', '0fc61b4494e2e893c0c015ced4877b3f689c7d84a48cb61daecd7ddb52db797b'),
  '100-cc0-metal-and-wood-sfx': oga('100-cc0-metal-and-wood-sfx', '100 CC0 metal and wood SFX', 'rubberduck', '100-CC0-wood-metal-SFX.zip', 'be6eba63b03409ac0c77787a956b1503a7c186403d04aef9725c52644a4b7878'),
  'interface-sounds': oga('interface-sounds', 'Interface Sounds', 'Kenney', 'kenney_interfaceSounds.zip', 'f2193d072726d6758a5f7871b2dcc54dcce0d5c35c6f0a62f92549b327c81232'),
  'different-steps': oga('different-steps-on-wood-stone-leaves-gravel-and-mud', 'Different steps', 'TinyWorlds', '%5Bkdd%5DDifferentSteps_0.zip', '987d072b7deaa65177e005ddd8185f2351be7c9a76cd7575dea560549c39b33b'),
  'jump-landing-sound': oga('jump-landing-sound', 'Jump Landing Sound', 'qubodup (from MentalSanityOff)', 'jumpland.wav', 'b4d262eb5c048167cceca9f5d790f6ad9310c14588ce87f5466c0a978228a4ca'),
  'light-switch': oga('light-switch-turn-on-and-off-sfx-0', 'Light switch on and off', 'FunnyDude', 'lightswitch_1.zip', '2fccfdf18abab82af7ac2cd0e8bf3406f39eab290a442882d42232543ebbee2e'),
  'breathing-tired': oga('breathing-tired', 'Breathing Tired', 'mikeask', 'breathing%20tired.wav', '08d9c9e15426f0cd889b63867a3bc68bafd985e8d39fd57f805d4372b23aeeca'),
  'heartbeat-sounds': oga('heartbeat-sounds', 'Heartbeat sounds', 'bart', 'heartbeat_slow_0.wav', 'ce5d2bbe4c9e2a8843fc76419070b9e88f71b2aa4ba7226a5f50a6b45d13be60'),
  'grunts-male-death-and-pain': oga('grunts-male-death-and-pain', 'Grunts of male death and pain', 'thebardofblasphemy', 'death%20pain%20grunts.wav', '3f00fba827f20ff9ccea1bc07d2c21ab8d3a36e81b48a6005cf8459f02779586'),
  'swishes-sound-pack': oga('swishes-sound-pack', 'Swishes Sound Pack', 'artisticdude', 'swishes.zip', '7980215241b739a787dcf26f660ce510bb237900968789395a86911619795693'),
  'horror-breathing': oga('horror-breathing', 'Horror breathing', 'primbal', 'horrorbreathing.zip', '5984aa9d197885ab110c31ea0ba382d3f47d12b93449f8942e1cf96b0449462c'),
  'silent-beast-growls4': oga('silent-beast-growls4', 'Silent beast growls', 'pauliuw', 'silent_beast_growl.mp3', '1bc5f5bb6e2b6d9db2a18eeb7d1d794a9445151be0d43b0aa09d900a3fd955e2'),
  'monster-snarls': oga('monster-snarls', 'Monster snarls', 'Darsycho', 'monster-snarl-attack.ogg', '34bf1ceef265725abf00ab3263bbbb492792e126bb1619addd4a5d3ad123347f'),
  '80-cc0-creature-sfx': oga('80-cc0-creature-sfx', '80 CC0 creature SFX', 'rubberduck', '80-CC0-creature-SFX_0.zip', '5d4002eea42f278e76543bb36e8ddd2cb978588a13271984191d8228f5d26768'),
  '80-cc0-creture-sfx-2': oga('80-cc0-creture-sfx-2', '80 CC0 creature SFX 2', 'rubberduck', '80-CC0-creature-sfx-2.zip', '6d251aeaaaa9c2fffed8fc2f64bab3104725ceabf9259a8441994e7a20cfe22f'),
  static: oga('static', 'Static', 'xhunterko', 'ScatterNoise1.mp3', '712bc6b549d189e112433f609dc0d3a6f07f2d7458f73a08a915c50a1903f124'),
  'generator-loop': oga('generator-loop', 'Generator (loop)', 'YCbCr', 'loop_generator_1.mp3', 'c5989e33550cefb84e7e224c531662d02530e0484caa814a7fa7e7bed39f2062'),
  'electricity-sound-effects': oga('electricity-sound-effects-0', 'Electricity Sound Effects', 'BMacZero', 'spark.wav', '9a3d987bdf7f405570aa015f6da42596ce84c5073c18c0561be7cd3ae401bc97'),
  'unsolved-investigation': oga('unsolved-investigation', 'Unsolved Investigation', 'isaiah658', 'Unsolved-Investigation-isaiah658_0.ogg', '2877e423ff90cb99b3082840e66cf79d69a809708466c6f27c750c0e1ce2a912'),
  'horror-atmosphere': oga('horror-atmosphere', 'Post Apocalyptic Wastelands', 'Juhani Junkala (SubspaceAudio)', 'Juhani%20Junkala%20-%20Post%20Apocalyptic%20Wastelands%20%5BLoop%20Ready%5D.ogg', '4145080f1a0ba45c3d1b6988c1d26ec3529ee8d8196eb3fa0045b49c86dd20ad'),
  'chase-wolfgang': oga('chase', 'Chase!', 'Wolfgang_', 'Chase.ogg', '4e52018a6294a0d62a7f1ad68d8b36a85736d1cdc04b82fa694218b4baa98dcf'),
  'what-is-left': oga('sad-scene-music-what-is-left', 'What is Left', 'SeKa', 'WhatIsLeft_0.mp3', '9d6c50267d3bded1f0c8c713ba955b32350c60ba7cce589ee67423e52ef4d953'),
  // Added 16 December 2026 for the combat expansion. Picked from the listening sheet without being heard.
  gunshots: oga('gunshots', 'Gunshots', 'kurt', '22%20Magnum.wav', '132a491a1e52c30042cac867ff461fc895c1a31b5420dfff24f5af0f2185d5cc'),
  'handgun-reload-sound-effect': oga('handgun-reload-sound-effect', 'Handgun Reload Sound Effect', 'zer0_sol', 'reload.wav', '091399145b174ac3b2e0df245b4712a13ce85df072e37256b0fc32658718be53'),
  'gun-reload-sounds': oga('gun-reload-sounds', 'Gun reload sounds', 'SpringySpringo', 'assaultriflereload1_0.wav', 'efb2d724d634eabe6ba8d3065686abca848bb7497d4d43a5e4aed5e5ea23016f'),
  'equipment-clicks-iii': oga('equipment-clicks-iii', 'equipment clicks III', 'LFA', 'equipment_clicks3.wav', '1cd2612f226886a7c0badbe26e9732e097a448e97cbea72a3e3cd2c8aa91ace8'),
  'glass-break': oga('glass-break', 'Glass Break', 'Till Behrend', 'glass_breaking.wav', '37d29069c885afe3f7ca639293fa679fb6511a6a1e54316f0e403e4493f502b3'),
  'the-free-firearm-sound-library': oga('the-free-firearm-sound-library', 'The Free Firearm Sound Library', 'Ben Jaszczak et al.', 'ak47.ogg', '5914c1b1367d0f0e811fe2e01c2af468ba4a23994bba1dbed4bf77adf4cd6beb'),
};

for (const key of ['gunshots', 'handgun-reload-sound-effect', 'gun-reload-sounds', 'equipment-clicks-iii', 'glass-break', 'the-free-firearm-sound-library']) {
  SOURCES[key].downloaded = '2026-12-16';
}
