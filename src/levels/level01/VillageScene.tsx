import { lazy, Suspense } from 'react';
import { QUALITY, type Quality } from '../../core/quality';
import { ARMS_ENABLED } from '../../player/arms/preview';
import { GameAudio } from './audio/GameAudio';
import { StoryLights } from './StoryLights';
import { VillageBlockout } from './VillageBlockout';
import { VillageForest } from './VillageForest';
import { VillageItems } from './VillageItems';
import { VillageLighting } from './VillageLighting';
import { VillageProps } from './VillageProps';
import { StoryPlayer } from './StoryPlayer';
import { VillageStructures } from './VillageStructures';
import { VillageWeather } from './VillageWeather';

/** Dev server only, until the model is approved; absent from builds. */
const WatcherTrial =
  import.meta.env.DEV && new URLSearchParams(location.search).get('trial') === 'watcher'
    ? lazy(() => import('./WatcherTrial'))
    : null;
/** On by default; `?noarms` leaves them out (player/arms/preview). */
const ArmsView = ARMS_ENABLED ? lazy(() => import('./ArmsView')) : null;
const MehdiTrial =
  import.meta.env.DEV && new URLSearchParams(location.search).get('trial') === 'mehdi'
    ? lazy(() => import('./MehdiTrial'))
    : null;

export function VillageScene({ quality }: { quality: Quality }) {
  const profile = QUALITY[quality];
  return (
    <>
      <VillageLighting lights={profile.lights} />
      <VillageStructures detailMaps={profile.detailMaps} />
      <VillageProps detailMaps={profile.detailMaps} ferns={profile.ferns} />
      <VillageBlockout />
      <VillageItems />
      <StoryLights />
      <VillageForest trees={profile.trees} />
      <VillageWeather rain={profile.rain} splashes={profile.splashes} mist={profile.mist} />
      <StoryPlayer />
      {ArmsView && (
        <Suspense fallback={null}>
          <ArmsView />
        </Suspense>
      )}
      {/* After the player, so it hears where they are this frame. */}
      <GameAudio />
      {WatcherTrial && <WatcherTrial />}
      {MehdiTrial && <MehdiTrial />}
    </>
  );
}
