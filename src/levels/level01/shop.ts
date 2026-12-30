/** What the score can buy: the bazooka, once a run. The points are spent. World 1 only. */
import { useApp } from '../../core/appStore';
import { WEAPON_ORDER } from '../../core/combat/arsenal';
import { BAZOOKA } from '../../core/combat/config';
import { useArsenal } from './arsenal';
import { useLoadout } from './loadout';
import { useScore } from './score';
import { inIntro, useGame } from './story/store';

export const canBuy = (points: number, owned: boolean) => !owned && points >= BAZOOKA.price;

/** Buys it if it can be bought, and brings it up. Returns whether it was. */
export function buyBazooka(): boolean {
  const game = useGame.getState();
  if (useApp.getState().phase !== 'playing' || inIntro(game.dialogue) || game.story.complete) return false;
  if (useArsenal.getState().a.bazooka.owned) return false;
  if (!canBuy(useScore.getState().score.total, false)) {
    game.tell(`The bazooka costs ${BAZOOKA.price} points`);
    return false;
  }
  useScore.getState().spend(BAZOOKA.price);
  useArsenal.getState().collect('bazooka');
  useLoadout.getState().choose(WEAPON_ORDER.indexOf('bazooka'));
  game.tell('Bazooka bought: 4 rockets');
  game.armed();
  game.checkpoint();
  return true;
}
