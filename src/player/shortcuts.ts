/**
 * Keys that are named by their letter, not by where they sit. Movement keys are matched by
 * position (`e.code`), so ZQSD on an AZERTY keyboard works like WASD. The map is matched by
 * both: its letter M, wherever that is (AZERTY has it beside L, where QWERTY has `;`), and the
 * position of M on a QWERTY keyboard, which is what the game has always listened for.
 */
export const isMapKey = (e: { key: string; code: string }) => e.code === 'KeyM' || e.key.toLowerCase() === 'm';
