/** World 3, The Night Ward: everything drawn, heard and stepped while it is mounted. Its own chunk (GameCanvas). */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Object3D, Vector3, type SpotLight } from 'three';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { QUALITY, type Quality } from '../../core/quality';
import { worldActions } from '../../core/worldActions';
import { body, placePlayer } from '../../player/body';
import { PlayerController } from '../../player/PlayerController';
import { useVitals } from '../../player/vitals';
import ArmsView from '../level01/ArmsView';
import type { ArmsHost } from '../level01/armsHost';
import Casings from '../level01/Casings';
import { resetGun } from '../level01/firearm';
import ImpactSparks from '../level01/ImpactSparks';
import { resetPipe } from '../level01/melee';
import { torchBeam } from '../level01/torchBeam';
import { Building, Lights, YardRain } from './Building';
import { stepFight, watchSwing } from './fight';
import { Items } from './Items';
import { live, playerColliders, shutDoors, solidWalls, stepWard } from './live';
import { Staff } from './Staff';
import { useWard } from './store';
import { Warm } from './Warm';
import { BOUNDS, ORDERLY } from './ward.config';
import { WardAudio } from './audio/WardAudio';

const still = () => useWard.getState().card !== null || useWard.getState().keypad !== null;
/** The nearest of them in front of the lens, which the beam must start short of. */
const closest = () => {
  const near = [...live.orderlies.filter((o) => o.state !== 'dead'), ...(live.matron && live.matron.state !== 'dead' ? [live.matron] : [])];
  let best: { x: number; z: number } | null = null;
  let least = 3.6;
  for (const n of near) {
    const d = Math.hypot(n.x - body.x, n.z - body.z);
    if (d < least) [best, least] = [n, d];
  }
  return best;
};
const torchPower = () => (live.flicker > 0.2 ? 0.35 + 0.65 * Math.abs(Math.sin(live.time * 21)) : 1);
const wardHost: ArmsHost = {
  hidden: () => useWard.getState().q.ended,
  hasPipe: () => useWard.getState().q.pipe,
  hasTorch: () => true,
  torchOn: () => useWard.getState().torch,
  torchPower,
  walls: solidWalls,
  close: closest,
  watch: (play) => useWard.subscribe((now, then) => {
    if (now.run !== then.run) return;
    if (now.q.pipe && !then.q.pipe) play('pipe-pickup');
    else if (now.torch !== then.torch) play('torch-click');
    else if (now.acted !== then.acted) play('interact');
  }),
};

function Torch() {
  const light = useRef<SpotLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const forward = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    const l = light.current!;
    if (torchBeam.held) {
      l.position.copy(torchBeam.origin);
      target.position.copy(torchBeam.target);
    } else {
      camera.getWorldDirection(forward);
      l.position.copy(camera.position).y -= 0.15;
      target.position.copy(camera.position).addScaledVector(forward, 6);
    }
    target.updateMatrixWorld();
    l.intensity = useWard.getState().torch ? 19 * torchPower() : 0;
  });
  return <spotLight ref={light} target={target} color="#fff0d0" angle={0.48} penumbra={0.65} distance={26} decay={1} />;
}

function WardPlayer() {
  useEffect(() => {
    Object.assign(worldActions, {
      use: () => useWard.getState().act(),
      dismiss: () => useWard.getState().dismiss(),
      heal: () => useWard.getState().heal(),
      torch: () => useWard.getState().toggleTorch(),
      key: (code: string) => useWard.getState().key(code),
    });
    const off = watchSwing();
    if (new URLSearchParams(location.search).has('debug'))
      window.__ward = { store: useWard, live, doors: shutDoors, place: (x, z, yaw) => placePlayer(x, z, yaw) };
    return () => {
      Object.assign(worldActions, { use: null, dismiss: null, heal: null, torch: null, key: null });
      off();
      resetPipe();
      resetGun();
      delete window.__ward;
    };
  }, []);
  const colliders = playerColliders();
  useFrame(({ camera }, delta) => stepFight(Math.min(delta, MAX_FRAME), camera.position.y), -1.5);
  return (
    <PlayerController
      colliders={colliders}
      bounds={BOUNDS}
      onFrame={(_, dt) => {
        stepWard(dt);
        return still() || useApp.getState().phase !== 'playing' || useVitals.getState().v.health <= 0;
      }}
      dodgeThreat={() => {
        const c = closest();
        return c && { x: c.x, z: c.z, reach: ORDERLY.reach };
      }}
    />
  );
}

export default function WardScene({ quality }: { quality: Quality }) {
  const profile = QUALITY[quality];
  return (
    <>
      <Lights count={profile.lights} />
      <Building detailMaps={profile.detailMaps} />
      <YardRain drops={Math.round(profile.rain / 6)} />
      <Items />
      <WardPlayer />
      <Staff />
      <Torch />
      <ImpactSparks />
      <Casings />
      <ArmsView host={wardHost} />
      <WardAudio />
      <Warm />
    </>
  );
}
