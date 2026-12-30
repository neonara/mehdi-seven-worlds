import { WEAPON_ORDER, type Firearm } from '../core/combat/arsenal';
import { FIREARMS } from '../core/combat/config';
import { useArsenal } from '../levels/level01/arsenal';
import { useGunHud } from '../levels/level01/firearm';
import { useLoadout } from '../levels/level01/loadout';

/**
 * The firearm in hand: its name, rounds in the magazine and rounds carried, a reload bar while it reloads, and what
 * to do when it is empty. Shows only while a firearm is in hand (or being drawn).
 */
export function Ammo({ isTouch }: { isTouch: boolean }) {
  const slot = useLoadout((s) => s.l.to ?? s.l.active);
  const id = slot > 0 ? (WEAPON_ORDER[slot] as Firearm) : null;
  const kit = useArsenal((s) => (id ? s.a[id] : null));
  const reload = useGunHud((s) => s.reload);
  const empty = useGunHud((s) => s.empty);
  if (!id || !kit?.owned) return null;
  const spec = FIREARMS[id];
  const reloading = reload > 0;
  const hint = reloading
    ? 'Reloading'
    : kit.mag === 0 && kit.reserve === 0
      ? 'Out of ammunition'
      : kit.mag === 0
        ? isTouch
          ? 'Empty: tap Reload'
          : 'Empty: press R'
        : spec.magazine > 1 && kit.mag <= Math.ceil(spec.magazine / 4) && kit.reserve > 0
          ? isTouch
            ? 'Low'
            : 'Low: R reloads'
          : id === 'bazooka' && !isTouch
            ? 'Hold right click: scope'
            : '';
  return (
    <div
      className={`ammo${kit.mag === 0 ? ' dry' : ''}${reloading ? ' reloading' : ''}`}
      data-testid="ammo"
      data-gun={id}
      aria-label={`${spec.name}: ${kit.mag} in the magazine, ${kit.reserve} spare`}
    >
      <span className="gun">{spec.name}</span>
      {/* The key restarts the flash each time the trigger is pulled on an empty gun. */}
      <b key={empty} className={`mag${empty ? ' click' : ''}`}>
        {kit.mag}
      </b>
      <span className="reserve">/ {kit.reserve}</span>
      {reloading && <i className="bar"><b style={{ width: `${Math.round(reload * 100)}%` }} /></i>}
      {hint && <em>{hint}</em>}
    </div>
  );
}
