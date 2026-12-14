import { useEffect, useRef } from 'react';
import { useApp } from '../core/appStore';
import { useQuality } from '../core/qualityStore';

/**
 * `?fps` in the address: average and lowest frame rate over the time actually
 * played, for testing on real phones and computers.
 */
export function FpsMeter() {
  const text = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frames = 0;
    let time = 0;
    let windowFrames = 0;
    let windowTime = 0;
    let lowest = Infinity;
    let settle = 3;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const delta = (now - last) / 1000;
      last = now;
      id = requestAnimationFrame(tick);
      if (useApp.getState().phase !== 'playing' || delta > 1) {
        settle = 3;
        return;
      }
      // The first seconds compile shaders and would distort the figures.
      if (settle > 0) {
        settle -= delta;
        return;
      }
      frames++;
      time += delta;
      windowFrames++;
      windowTime += delta;
      if (windowTime < 1) return;
      const current = windowFrames / windowTime;
      lowest = Math.min(lowest, current);
      windowFrames = windowTime = 0;
      const load = (useApp.getState().loadMs / 1000).toFixed(1);
      text.current!.textContent =
        `${current.toFixed(0)} fps · avg ${(frames / time).toFixed(0)} · min ${lowest.toFixed(0)}` +
        ` · ${useQuality.getState().quality} · load ${load} s`;
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return <div ref={text} className="fps">measuring…</div>;
}
