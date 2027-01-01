import { lazy, Suspense } from 'react';
import { QUALITY, type Quality } from '../../core/quality';
import { ARMS_ENABLED, PIPE_ENABLED } from '../../player/arms/preview';
import { GameAudio } from './audio/GameAudio';
import { WATCHER_ENABLED } from './watcher/preview';
import { DirectorView } from './director/DirectorView';
import { StoryLights } from './StoryLights';
import { VillageBlockout } from './VillageBlockout';
import { VillageDressing } from './VillageDressing';
import { VillageForest } from './VillageForest';
import { VillageItems } from './VillageItems';
import { VillageLighting } from './VillageLighting';
import { VillageProps } from './VillageProps';
import { PickupGlow } from './PickupGlow';
import { StoryPlayer } from './StoryPlayer';
import { VillageStructures } from './VillageStructures';
import { VillageWeather } from './VillageWeather';

/** Behind `?watcher` until its look is approved (watcher/preview). */
const WatcherView = WATCHER_ENABLED ? lazy(() => import('./WatcherView')) : null;
/** Dev server only: the model standing still, to judge its look. */
const WatcherTrial =
  import.meta.env.DEV && new URLSearchParams(location.search).get('trial') === 'watcher'
    ? lazy(() => import('./WatcherTrial'))
    : null;
/** On by default; `?noarms` leaves them out (player/arms/preview). */
const ArmsView = ARMS_ENABLED ? lazy(() => import('./ArmsView')) : null;
/** The sparks a blow throws: drawn only where a blow can land. */
const ImpactSparks = WATCHER_ENABLED && PIPE_ENABLED ? lazy(() => import('./ImpactSparks')) : null;
/** A prototype awaiting approval, only with `?pipe`. */
const PipeControl = PIPE_ENABLED ? lazy(() => import('./PipeControl')) : null;
const BreakableControl = PIPE_ENABLED ? lazy(() => import('./BreakableControl')) : null;
const BugsView = PIPE_ENABLED ? lazy(() => import('./BugsView')) : null;
const Debris = PIPE_ENABLED ? lazy(() => import('./Debris')) : null;
const FirearmControl = PIPE_ENABLED ? lazy(() => import('./FirearmControl')) : null;
const Casings = PIPE_ENABLED ? lazy(() => import('./Casings')) : null;
const RocketsView = PIPE_ENABLED ? lazy(() => import('./RocketsView')) : null;
const FindsView = PIPE_ENABLED ? lazy(() => import('./FindsView')) : null;
/** Nour's photograph at the entrance (photograph.ts). */
const NourPhotograph = lazy(() => import('./NourPhotograph'));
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
      <VillageDressing quality={quality} detailMaps={profile.detailMaps} />
      <VillageBlockout />
      <VillageItems />
      <Suspense fallback={null}>
        <NourPhotograph />
      </Suspense>
      <StoryLights />
      <DirectorView />
      <VillageForest trees={profile.trees} />
      <VillageWeather rain={profile.rain} splashes={profile.splashes} mist={profile.mist} />
      <StoryPlayer />
      <PickupGlow />
      {WatcherView && <WatcherView />}
      {PipeControl && (
        <Suspense fallback={null}>
          <PipeControl />
        </Suspense>
      )}
      {BreakableControl && (
        <Suspense fallback={null}>
          <BreakableControl />
        </Suspense>
      )}
      {BugsView && (
        <Suspense fallback={null}>
          <BugsView />
        </Suspense>
      )}
      {Debris && (
        <Suspense fallback={null}>
          <Debris />
        </Suspense>
      )}
      {Casings && (
        <Suspense fallback={null}>
          <Casings />
        </Suspense>
      )}
      {RocketsView && (
        <Suspense fallback={null}>
          <RocketsView />
        </Suspense>
      )}
      {FindsView && (
        <Suspense fallback={null}>
          <FindsView />
        </Suspense>
      )}
      {FirearmControl && (
        <Suspense fallback={null}>
          <FirearmControl />
        </Suspense>
      )}
      {ImpactSparks && (
        <Suspense fallback={null}>
          <ImpactSparks />
        </Suspense>
      )}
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
