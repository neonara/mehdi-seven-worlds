import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '../core/appStore';
import { useWorld } from '../core/activeWorld';
import { worldActions } from '../core/worldActions';
import { bandages as harbourBandages } from '../levels/level02/quest/quest';
import { useQuest } from '../levels/level02/quest/store';
import { bandages as wardBandages } from '../levels/level03/quest/quest';
import { useWard } from '../levels/level03/store';
import { addLook, input, resetInput } from '../core/input';
import { useCanSwitch, useLoadout } from '../levels/level01/loadout';
import { takeFind, useFindOffer } from '../levels/level01/finds';
import { takePipe, usePipeItem } from '../levels/level01/melee';
import { useArsenal } from '../levels/level01/arsenal';
import { PIPE_ENABLED, SLOTS_ENABLED } from '../player/arms/preview';
import { inIntro, useGame } from '../levels/level01/story/store';
import { COMBAT } from '../core/combat/config';
import { bandages } from '../levels/level01/story/story';
import { PLAYER } from '../player/player.config';
import { openJournal, pause } from '../player/session';
import { pipeHeld } from '../levels/level02/choir/streetLive';
import { useScope } from '../player/scope';
import { useVitals } from '../player/vitals';
import { useMap } from './mapStore';
import { WEAPON_ORDER } from '../core/combat/arsenal';
import { buyBazooka, canBuy } from '../levels/level01/shop';
import { useFreeze } from '../levels/level01/freeze';
import { hasPower, WATCHER_FOE } from '../levels/level01/watcher/power';
import { useScore } from '../levels/level01/score';
import { useMediaQuery } from './useMediaQuery';

export function TouchControls() {
  // Worlds other than the first have no story actions yet: moving, looking, the map and pause only.
  const basic = useWorld((s) => s.number !== 1);
  // World 2 has one story action: Use (a press, or a hold at the sluice wheel).
  const harbour = useWorld((s) => s.number === 2);
  // World 3 has all of World 1's fighting, and its own Use, Heal and Light.
  const ward = useWorld((s) => s.number === 3);
  const wardTarget = useWard((s) => s.target !== null);
  const wardKits = useWard((s) => wardBandages(s.q));
  const wardTorch = useWard((s) => s.torch);
  const wardPipe = useWard((s) => s.q.pipe);
  const harbourPipe = useQuest((s) => pipeHeld(s.q));
  const harbourTarget = useQuest((s) => s.target !== null);
  const harbourKits = useQuest((s) => harbourBandages(s.q));
  const locked = useGame((s) => !basic && (inIntro(s.dialogue) || s.story.complete));
  const target = useGame((s) => s.target !== null);
  const pipeHere = usePipeItem((s) => s.offered);
  const findHere = useFindOffer((s) => s.offered !== null);
  const canUse = target || pipeHere || findHere;
  const torch = useGame((s) => (s.story.items.includes('flashlight') ? s.story.flashlightOn : null));
  const kits = useGame((s) => bandages(s.story));
  const armed = useGame((s) => PIPE_ENABLED && s.story.weapon);
  // The pipe's buttons are for the pipe: a firearm in hand has its own controls.
  const pipeInHand = useLoadout((s) => (s.l.to ?? s.l.active) === 0);
  const canSwitch = useCanSwitch();
  // A firearm is in the hand (or being drawn): the pipe's buttons give way to Fire and Reload.
  const gunInHand = useLoadout((s) => {
    const id = WEAPON_ORDER[s.l.to ?? s.l.active];
    return id !== 'pipe' && useArsenal.getState().a[id].owned;
  });
  const bazookaInHand = useLoadout((s) => WEAPON_ORDER[s.l.to ?? s.l.active] === 'bazooka');
  const scopeUp = useScope((s) => s.on);
  const forSale = useScore((s) => s.score.total);
  const hasBazooka = useArsenal((s) => s.a.bazooka.owned);
  const canFreeze = useScore((s) => hasPower(s.score.given));
  const watcherDead = useGame((s) => s.story.foesDown.includes(WATCHER_FOE));
  const freezeWait = useFreeze((s) => s.wait);
  const mapOpen = useMap((s) => s.open);
  const hurt = useVitals((s) => s.v.health < COMBAT.maxHealth);
  const move = useRef<{ id: number; x: number; y: number } | null>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [sprint, setSprint] = useState(input.touchSprint);
  const [crouch, setCrouch] = useState(input.touchCrouch);

  useEffect(() => resetInput, []);
  // A button that vanishes under a finger never hears it lift.
  useEffect(() => {
    if (!canUse && !(harbour && harbourTarget) && !(ward && wardTarget)) input.use = false;
  }, [canUse, harbour, harbourTarget, ward, wardTarget]);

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

  // Buttons act on press: a second finger never produces a click while the other steers.
  const pauseButton = (
    <button className="touch-button pause" onPointerDown={pause}>
      Pause
    </button>
  );
  if (locked) return pauseButton;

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
        onPointerDown={() => setSprint((input.touchSprint = !input.touchSprint))}>
        Run
      </button>
      <button className="touch-button jump" onPointerDown={() => (input.jump = true)}>
        Jump
      </button>
      <button className="touch-button dodge" onPointerDown={() => (input.dodge = true)}>
        Dodge
      </button>
      <button className="touch-button crouch" aria-pressed={crouch}
        onPointerDown={() => setCrouch((input.touchCrouch = !input.touchCrouch))}>
        Crouch
      </button>
      {(ward ? PIPE_ENABLED && wardPipe : harbour ? harbourPipe : !basic && armed) && (harbour || pipeInHand) && (
        <>
          <button className="touch-button strike" onPointerDown={() => (input.attack = 'light')}>
            Strike
          </button>
          <button className="touch-button heavy" onPointerDown={() => (input.attack = 'heavy')}>
            Heavy
          </button>
        </>
      )}
      {/* A firearm in hand: Fire is held (a rifle keeps firing), Reload is a tap. They sit where Strike and Heavy do. */}
      {(ward || !basic) && SLOTS_ENABLED && gunInHand && (
        <>
          <button
            className="touch-button strike fire"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              input.fire = input.pulled = true;
            }}
            onPointerUp={() => (input.fire = false)}
            onPointerCancel={() => (input.fire = false)}
            onLostPointerCapture={() => (input.fire = false)}
          >
            Fire
          </button>
          <button className="touch-button heavy reload" onPointerDown={() => (input.reload = true)}>
            Reload
          </button>
        </>
      )}
      {(ward || !basic) && SLOTS_ENABLED && canSwitch && (
        <button className="touch-button switch" onPointerDown={() => useLoadout.getState().cycle()}>
          Switch
        </button>
      )}
      {!basic && SLOTS_ENABLED && gunInHand && bazookaInHand && (
        <button className="touch-button scope-button" aria-pressed={scopeUp} onPointerDown={() => (input.touchScope = !input.touchScope)}>
          Scope
        </button>
      )}
      {!basic && SLOTS_ENABLED && canBuy(forSale, hasBazooka) && (
        <button className="touch-button buy" onPointerDown={buyBazooka}>
          Buy
        </button>
      )}
      {!basic && canFreeze && !watcherDead && (
        <button className="touch-button freeze" disabled={freezeWait > 0} onPointerDown={() => (input.freeze = true)}>
          {freezeWait > 0 ? `${freezeWait}s` : 'Freeze'}
        </button>
      )}
      {!basic && kits > 0 && hurt && (
        <button className="touch-button heal" onPointerDown={() => useGame.getState().heal()}>
          Heal {kits}
        </button>
      )}
      {((harbour && harbourKits > 0) || (ward && wardKits > 0)) && hurt && (
        <button className="touch-button heal" onPointerDown={() => worldActions.heal?.()}>
          Heal {ward ? wardKits : harbourKits}
        </button>
      )}
      {!basic && canUse && (
        <button
          className="touch-button use"
          onPointerDown={() => {
            input.use = true;
            void (takePipe() || takeFind() || useGame.getState().act());
          }}
          onPointerUp={() => (input.use = false)}
          onPointerCancel={() => (input.use = false)}
          onPointerLeave={() => (input.use = false)}
        >
          Use
        </button>
      )}
      {((harbour && harbourTarget) || (ward && wardTarget)) && (
        <button
          className="touch-button use"
          onPointerDown={() => {
            input.use = true;
            worldActions.use?.();
          }}
          onPointerUp={() => (input.use = false)}
          onPointerCancel={() => (input.use = false)}
          onPointerLeave={() => (input.use = false)}
        >
          Use
        </button>
      )}
      {ward && (
        <button className="touch-button light" aria-pressed={wardTorch} onPointerDown={() => worldActions.torch?.()}>
          Light
        </button>
      )}
      {!basic && torch !== null && (
        <button className="touch-button light" aria-pressed={torch} onPointerDown={() => useGame.getState().torch()}>
          Light
        </button>
      )}
      <button className="touch-button map-button" aria-pressed={mapOpen} onPointerDown={() => useMap.getState().toggle()}>
        Map
      </button>
      {!basic && (
        <button className="touch-button journal-button" onPointerDown={openJournal}>
          Journal
        </button>
      )}
      {pauseButton}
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
