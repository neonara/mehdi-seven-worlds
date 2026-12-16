/**
 * The sounds the owner has turned on. The game loads and plays nothing else.
 * Add an id (as shown on tools/audio.html) only once the owner has asked for it.
 */
export const APPROVED_SOUNDS: ReadonlySet<string> = new Set<string>([
  // Mehdi's own movement, turned on at the owner's request on 14 December,
  // before they had judged the recordings by ear.
  'step.cobble',
  'step.stone',
  'step.wood',
  'step.mud',
  'player.land',
  'player.cloth',
  'player.breath',
  // The Watcher and the fight, turned on at the owner's request on 16 December (chosen from the listening
  // sheet's list: "Watcher + fight sounds"), before they had judged them in play.
  'watcher.growl',
  'watcher.step',
  'watcher.breath',
  'watcher.investigate',
  'watcher.chase',
  'watcher.attack',
  'watcher.stunned',
  'watcher.hit',
  'watcher.retreat',
  'action.swing',
  'action.impact',
  'player.hurt',
  'player.death',
]);
