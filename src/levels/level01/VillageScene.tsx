import { PlayerController } from '../../player/PlayerController';
import { BOUNDS, COLLIDERS, LAMPS, SPAWN } from './level01.config';
import { VillageBlockout } from './VillageBlockout';
import { VillageForest } from './VillageForest';
import { VillageGround } from './VillageGround';
import { VillageLighting } from './VillageLighting';

export function VillageScene({ lowQuality }: { lowQuality: boolean }) {
  return (
    <>
      <VillageLighting lampLights={lowQuality ? 4 : LAMPS.length} />
      <VillageGround />
      <VillageBlockout />
      <VillageForest />
      <PlayerController spawn={SPAWN} colliders={COLLIDERS} bounds={BOUNDS} />
    </>
  );
}
