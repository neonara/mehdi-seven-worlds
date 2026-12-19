/** Makes the breakable things hittable by bullets, and starts each run with them whole. Draws nothing. */
import { useEffect } from 'react';
import { useGame } from './story/store';
import { BREAKABLES } from './breakables';
import { damage, isBroken, resetBreakables } from './breakableLive';
import { register } from './targets';

export default function BreakableControl() {
  const run = useGame((s) => s.run);
  useEffect(() => {
    resetBreakables();
    const off = BREAKABLES.map((b) =>
      register(b.key, {
        kind: 'prop',
        target: () => (isBroken(b.key) ? null : b.target),
        hit: ({ damage: amount, point }) => void damage(b, amount, point),
      }),
    );
    // For tests (?debug): what there is to break, and what has been.
    const debug = new URLSearchParams(location.search).has('debug');
    if (debug) window.__breakables = { list: () => BREAKABLES.map((b) => ({ key: b.key, kind: b.kind, x: b.target.x, y: b.y, z: b.target.z, top: b.target.y1, broken: isBroken(b.key) })) };
    return () => {
      off.forEach((f) => f());
      if (debug) delete window.__breakables;
    };
  }, [run]);
  return null;
}
