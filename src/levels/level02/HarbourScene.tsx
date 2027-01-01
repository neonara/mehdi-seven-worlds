/**
 * World 2: the harbour at night. Its look is in look/, the story's props are in StoryScene, and the layout, heights, tide and
 * light are in harbour.config.ts: dim moon, so the lantern (and later the beacon and the lamp) are the light.
 */
import type { Quality } from '../../core/quality';
import { Choir } from './choir/Choir';
import { StreetChoir } from './choir/StreetChoir';
import { WaitingChoir } from './choir/WaitingChoir';
import { HarbourAudio } from './audio/HarbourAudio';
import { HarbourArms } from './HarbourArms';
import { HarbourPlayer } from './HarbourPlayer';
import { Harbour } from './look/Harbour';
import { StoryProps } from './StoryScene';
import { ClosingChoir } from './undertow/ClosingChoir';
import { Undertow } from './undertow/Undertow';

export default function HarbourScene({ quality }: { quality: Quality }) {
  return (
    <>
      <Harbour quality={quality} />
      <StoryProps />
      <Choir quality={quality} />
      <StreetChoir quality={quality} />
      <WaitingChoir quality={quality} />
      <Undertow quality={quality} />
      <ClosingChoir quality={quality} />
      <HarbourPlayer />
      <HarbourArms />
      <HarbourAudio />
    </>
  );
}
