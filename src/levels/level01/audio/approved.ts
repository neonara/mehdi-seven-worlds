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
  // Guns, bugs and breakables for the combat expansion, turned on on 16 December 2026 when the owner delegated the
  // decision ("take the best decision"). Chosen by metadata and a decode check, not by ear: not yet heard in play.
  'gun.handgun.shot',
  'gun.rifle.shot',
  'gun.dry',
  'gun.handgun.reload',
  'gun.rifle.reload',
  'bullet.impact',
  'prop.crate.break',
  'prop.glass.break',
  'prop.metal.hit',
  'bug.skitter',
  'bug.attack',
  'bug.hurt',
  'bug.death',
  'bug.large.step',
  'bug.large.windup',
  'bug.large.strike',
  'bug.large.hurt',
  'bug.large.death',
  // The rain, turned on at the owner's request on 17 December ("turn on amb.rain only"), after they found the
  // village silent. Not yet heard by the developer; wind and the other ambience stay muted.
  'amb.rain',
]);
