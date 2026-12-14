/** What the arms do when the story says the player did something. */
import type { ArmsAction } from '../../player/arms/animator';
import type { StoryAction } from './story/store';

export function armsActionFor({ events, gained }: StoryAction): ArmsAction {
  // Taking the flashlight also switches it on: the taking is what is seen.
  if (gained) return 'pickup';
  if (events.includes('torch-on') || events.includes('torch-off')) return 'torch-click';
  // Everything else used, tried or refused is a reach for it.
  return 'interact';
}
