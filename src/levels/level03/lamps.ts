/** Where light comes from in the ward, as data: which of them is on depends on the power. */
import type { LightSource } from '../level01/props';

export interface WardLamp extends LightSource { name: string; /** Burns without the power. */ emergency: boolean; warm?: boolean; shaky?: boolean }
let next = 0;
const l = (name: string, x: number, z: number, o: Partial<WardLamp> = {}): WardLamp => ({ id: next++, name, x, z, y: 3.1, intensity: 22, needsPower: false, emergency: false, ...o });
export const WARD_LAMPS: readonly WardLamp[] = [
  l('porch', 0, 31.4, { emergency: true, warm: true, intensity: 33, y: 3.4 }), l('gate', -9, 44, { emergency: true, warm: true, intensity: 21 }),
  l('lobby', 0, 25, { emergency: true, intensity: 20 }), l('lobby-e', 7, 21),
  l('lodge', -15, 25, { emergency: true, warm: true, intensity: 33, y: 2.4 }),
  l('day', 16, 24, { emergency: true, shaky: true, intensity: 14 }),
  l('corr-1', 0, 14), l('corr-2', 0, 6, { emergency: true, shaky: true, intensity: 14 }), l('corr-3', 0, -3), l('corr-4', 0, -12, { shaky: true }), l('corr-5', 0, -20), l('corr-6', 0, -25, { emergency: true, intensity: 14 }),
  l('ward-1', -18, 9, { shaky: true }), l('ward-2', -11, 9, { emergency: true, intensity: 12 }), l('ward-3', -5, 9),
  l('disp', 9, 12, { emergency: true, intensity: 14 }), l('plant', 11, 0, { emergency: true, warm: true, intensity: 20 }), l('linen', -18, -1.5, { emergency: true, intensity: 8 }),
  l('r5', -6, -11), l('r6', -6, -17, { shaky: true }), l('r7', -6, -23, { warm: true, intensity: 18 }),
  l('scrub', 6, -22, { emergency: true, warm: true, intensity: 30, y: 2.6 }),
  l('th-s', 0, -30, { y: 5, intensity: 42 }), l('th-table', 0, -40, { y: 5.5, intensity: 60 }), l('th-n', 0, -50, { y: 5, intensity: 42 }),
];
