/**
 * The rules of a gun in the hand: pulling the trigger, the magazine, reloading. Pure: nothing here draws, plays a
 * sound or looks at the world. The caller says what the player is doing and what the hand can do right now, and
 * reads back what happened.
 */
import type { FIREARMS } from './config';
import type { Kit } from './arsenal';

type Spec = (typeof FIREARMS)[keyof typeof FIREARMS];

export interface Gun {
  /** Seconds until the next shot is allowed. */
  cool: number;
  /** Seconds left in a reload, or 0 when not reloading. */
  reload: number;
  /** The trigger was down on the last step, so a semi-automatic needs it to be let go before firing again. */
  held: boolean;
  /** How far shots stray now: grows with a burst, settles when it stops. Radians, on top of the gun's own spread. */
  bloom: number;
}

export const newGun = (): Gun => ({ cool: 0, reload: 0, held: false, bloom: 0 });

export interface Ask {
  /** The trigger is down. */
  pull: boolean;
  /** The reload button was pressed this step. */
  reload: boolean;
}

export type GunEvent = 'shot' | 'dry' | 'reloadStart' | 'reloadEnd' | 'reloadCancel';

export interface GunStep {
  gun: Gun;
  kit: Kit;
  events: GunEvent[];
}

/** Whether a reload would do anything: the magazine is not full and there is something to put in it. */
export const canReload = (kit: Kit, spec: Pick<Spec, 'magazine'>) => kit.mag < spec.magazine && kit.reserve > 0;

/** Rounds a reload would move. */
export const toLoad = (kit: Kit, spec: Pick<Spec, 'magazine'>) => Math.min(spec.magazine - kit.mag, kit.reserve);

/**
 * One step. `usable` is false while the weapon is being drawn or put away, or while the hand is not holding it
 * at all: no shot, no reload, and a reload under way is dropped with nothing lost.
 */
export function stepGun(gun: Gun, kit: Kit, spec: Spec, ask: Ask, dt: number, usable: boolean): GunStep {
  const events: GunEvent[] = [];
  let { cool, reload, held, bloom } = gun;
  let { mag, reserve } = kit;
  cool = Math.max(0, cool - dt);
  bloom = Math.max(0, bloom - spec.settle * spec.bloom * dt);
  const edge = ask.pull && !held;
  held = ask.pull;

  if (!usable) {
    if (reload > 0) events.push('reloadCancel');
    return { gun: { cool, reload: 0, held, bloom }, kit, events };
  }

  if (reload > 0) {
    reload = Math.max(0, reload - dt);
    if (reload === 0) {
      const n = Math.min(spec.magazine - mag, reserve);
      mag += n;
      reserve -= n;
      events.push('reloadEnd');
    }
    return { gun: { cool, reload, held, bloom }, kit: { ...kit, mag, reserve }, events };
  }

  const startReload = () => {
    reload = spec.reload;
    events.push('reloadStart');
  };

  if (ask.reload && canReload({ ...kit, mag, reserve }, spec)) {
    startReload();
  } else if (ask.pull && cool === 0 && (spec.auto || edge)) {
    if (mag > 0) {
      mag -= 1;
      cool = spec.interval;
      bloom += spec.bloom;
      events.push('shot');
    } else if (reserve > 0) {
      // Pulling on an empty magazine loads the next one, as a person would.
      startReload();
    } else if (edge) {
      cool = spec.dry;
      events.push('dry');
    }
  }
  return { gun: { cool, reload, held, bloom }, kit: { ...kit, mag, reserve }, events };
}

/** Picks up ammunition for a gun, up to what can be carried. Returns the new kit and how many rounds were taken. */
export function addRounds(kit: Kit, spec: Pick<Spec, 'carry' | 'magazine'>, n: number): { kit: Kit; taken: number } {
  if (!kit.owned) return { kit, taken: 0 };
  // The magazine in the gun counts towards what is carried.
  const room = Math.max(0, spec.carry - kit.mag - kit.reserve);
  const taken = Math.min(room, Math.max(0, Math.floor(n)));
  return { kit: { ...kit, reserve: kit.reserve + taken }, taken };
}
