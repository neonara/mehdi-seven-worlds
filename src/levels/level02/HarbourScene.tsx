/**
 * World 2: the harbour at night. Its look is in look/, the story's props are in StoryScene, and the layout, heights, tide and
 * light are in harbour.config.ts: dim moon, so the lantern (and later the beacon and the lamp) are the light.
 */
import type { Quality } from '../../core/quality';
import { Choir } from './choir/Choir';
import { HarbourAudio } from './audio/HarbourAudio';
import { HarbourPlayer } from './HarbourPlayer';
import { Harbour } from './look/Harbour';
import { StoryProps } from './StoryScene';

export default function HarbourScene({ quality }: { quality: Quality }) {
  return (
    <>
      <Harbour quality={quality} />
      <StoryProps />
      <Choir quality={quality} />
      <HarbourPlayer />
      <HarbourAudio />
    </>
  );
}
