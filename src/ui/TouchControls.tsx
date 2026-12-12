import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '../core/appStore';
import { addLook, input, resetInput } from '../core/input';
import { PLAYER } from '../player/player.config';
import { useMediaQuery } from './useMediaQuery';

export function TouchControls() {
  const move = useRef<{ id: number; x: number; y: number } | null>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [sprint, setSprint] = useState(input.touchSprint);

  useEffect(() => resetInput, []);

  const down = (ref: typeof move) => (e: PointerEvent<HTMLDivElement>) => {
    if (ref.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    ref.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (ref === move) setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  };

  const onMove = (e: PointerEvent) => {
    const origin = move.current;
    if (origin?.id !== e.pointerId) return;
    let dx = (e.clientX - origin.x) / PLAYER.stickRadiusPx;
    let dy = (e.clientY - origin.y) / PLAYER.stickRadiusPx;
    const length = Math.hypot(dx, dy);
    if (length > 1) {
      dx /= length;
      dy /= length;
    }
    input.stickX = dx;
    input.stickY = -dy;
    setStick({ x: origin.x, y: origin.y, dx, dy });
  };

  const onLook = (e: PointerEvent) => {
    const last = look.current;
    if (last?.id !== e.pointerId) return;
    addLook(e.clientX - last.x, e.clientY - last.y, PLAYER.touchSensitivity);
    look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const moveEnd = (e: PointerEvent) => {
    if (move.current?.id !== e.pointerId) return;
    move.current = null;
    input.stickX = input.stickY = 0;
    setStick(null);
  };
  const lookEnd = (e: PointerEvent) => {
    if (look.current?.id === e.pointerId) look.current = null;
  };

  return (
    <div className="touch">
      <div className="touch-zone left" data-testid="move-zone" onPointerDown={down(move)}
        onPointerMove={onMove} onPointerUp={moveEnd} onPointerCancel={moveEnd} />
      <div className="touch-zone right" data-testid="look-zone" onPointerDown={down(look)}
        onPointerMove={onLook} onPointerUp={lookEnd} onPointerCancel={lookEnd} />
      {stick && (
        <div className="stick" style={{ left: stick.x, top: stick.y }}>
          <div style={{ transform: `translate(${stick.dx * PLAYER.stickRadiusPx}px, ${stick.dy * PLAYER.stickRadiusPx}px)` }} />
        </div>
      )}
      <button className="touch-button sprint" aria-pressed={sprint}
        onClick={() => setSprint((input.touchSprint = !sprint))}>
        Run
      </button>
      <button className="touch-button pause" onClick={() => useApp.getState().setPhase('paused')}>
        Pause
      </button>
    </div>
  );
}

/** Touch devices play in landscape: block portrait and pause while it is up. */
export function RotatePrompt() {
  const portrait = useMediaQuery('(pointer: coarse) and (orientation: portrait)');

  useEffect(() => {
    if (portrait && useApp.getState().phase === 'playing') useApp.getState().setPhase('paused');
  }, [portrait]);

  return portrait ? (
    <section className="screen solid rotate">
      <h2>Turn your phone</h2>
      <p>The village is best explored in landscape.</p>
    </section>
  ) : null;
}
