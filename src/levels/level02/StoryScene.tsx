/**
 * The things the story moves, as greybox shapes for review (no final art yet): messages, the lantern and its light, the
 * beacon, the sluice wheel and buoy, the paraffin, the tower door, the lamp room's valves, the lamp and its beam, the
 * fragment, and the water, which has a hole where the cannery's own pool is. Lit and unlit states follow the quest.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, Path, Shape, ShapeGeometry, type Group, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial, type PointLight } from 'three';
import { BEACON, BOUNDS, LEVEL, LIGHTING, POOL, TOWER } from './harbour.config';
import { livePool } from './pool';
import { DOOR, spotOf, type SpotId, type ValveId } from './quest/quest';
import { useQuest } from './quest/store';
import { harbourClock } from './store';
import { levelAt } from './water';
import { tideAt } from '../../core/tide';
import { TIDE } from './harbour.config';
import { body } from '../../player/body';

const paper = '#d9c9a0';

const ease = (t: number) => 1 - (1 - t) * (1 - t);

/**
 * 0 to 1 over `seconds` after `active` turns on (a little quicker back down), read from a ref each frame: a thing being taken
 * or lit does not pop, it comes up. Already on when it mounts (a continued run) means already at 1.
 */
function useRise(active: boolean, seconds: number) {
  const v = useRef(active ? 1 : 0);
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1) / seconds;
    v.current = active ? Math.min(1, v.current + step) : Math.max(0, v.current - step * 2);
  });
  return v;
}

/** The sea: one plane at the tide's height with a hole where the cannery pool is, and the pool as its own plane. */
export function Water() {
  const sea = useRef<Mesh>(null);
  const pool = useRef<Mesh>(null);
  const geometry = useMemo(() => {
    const pad = 200;
    const shape = new Shape();
    shape.moveTo(BOUNDS.minX - pad, -(BOUNDS.minZ - pad));
    shape.lineTo(BOUNDS.maxX + pad, -(BOUNDS.minZ - pad));
    shape.lineTo(BOUNDS.maxX + pad, -(BOUNDS.maxZ + pad));
    shape.lineTo(BOUNDS.minX - pad, -(BOUNDS.maxZ + pad));
    shape.closePath();
    // Rotated flat, the shape's y is -z.
    const hole = new Path();
    hole.moveTo(POOL.x0, -POOL.z0);
    hole.lineTo(POOL.x0, -POOL.z1);
    hole.lineTo(POOL.x1, -POOL.z1);
    hole.lineTo(POOL.x1, -POOL.z0);
    hole.closePath();
    shape.holes.push(hole);
    return new ShapeGeometry(shape);
  }, []);
  useFrame(() => {
    if (sea.current) sea.current.position.y = levelAt(harbourClock.played);
    if (pool.current) pool.current.position.y = livePool.p.level;
  });
  return (
    <>
      <mesh ref={sea} geometry={geometry} rotation-x={-Math.PI / 2} name="water">
        <meshStandardMaterial color="#173843" roughness={0.18} metalness={0.2} transparent opacity={0.82} depthWrite={false} side={DoubleSide} />
      </mesh>
      <mesh ref={pool} rotation-x={-Math.PI / 2} position={[(POOL.x0 + POOL.x1) / 2, LEVEL.pool, (POOL.z0 + POOL.z1) / 2]} name="pool">
        <planeGeometry args={[POOL.x1 - POOL.x0, POOL.z1 - POOL.z0]} />
        <meshStandardMaterial color="#14312b" roughness={0.2} metalness={0.2} transparent opacity={0.88} depthWrite={false} />
      </mesh>
    </>
  );
}

const at = (id: SpotId, y: number): [number, number, number] => {
  const s = spotOf(id);
  return [s.x, s.level + y, s.z];
};

/** A rolled message lying on the ground, until it is read. */
function Bottle({ id, shown }: { id: SpotId; shown: boolean }) {
  if (!shown) return null;
  return (
    <mesh position={at(id, 0.12)} rotation={[0, 0.6, Math.PI / 2]} name={`message-${id}`}>
      <cylinderGeometry args={[0.07, 0.07, 0.34, 10]} />
      <meshStandardMaterial color={paper} emissive={paper} emissiveIntensity={0.55} />
    </mesh>
  );
}

function Lantern() {
  const taken = useQuest((s) => s.q.lantern);
  const hasCan = useQuest((s) => s.q.paraffin && !s.q.valves.includes('feed') && !s.q.lamp);
  const hasFragment = useQuest((s) => s.q.fragment && !s.q.ended);
  const lanternUp = useRise(taken, 0.8);
  const canUp = useRise(hasCan, 0.7);
  const fragmentUp = useRise(hasFragment, 0.9);
  const light = useRef<PointLight>(null);
  const hand = useRef<Group>(null);
  const lanternMesh = useRef<Group>(null);
  const canMesh = useRef<Group>(null);
  const fragMesh = useRef<Mesh>(null);
  const camera = useThree((s) => s.camera);
  // Carried: a warm light that goes where the player goes, and what is in the hands, held low in front of the view. Each
  // item rises into place when it is taken, and the lantern's light comes up with it, with a brief flare as it is lit.
  useFrame(({ clock }) => {
    const eye = camera.position;
    const t = clock.elapsedTime;
    const up = ease(lanternUp.current);
    if (light.current) {
      light.current.position.set(body.x, eye.y + 0.3, body.z);
      // A flame never burns quite steadily.
      const flicker = 1 + LIGHTING.lantern.flicker * (Math.sin(t * 9.1) * 0.6 + Math.sin(t * 15.7) * 0.4);
      light.current.intensity = LIGHTING.lantern.intensity * flicker * up * (1 + 0.3 * (1 - lanternUp.current));
    }
    if (hand.current) {
      hand.current.position.copy(eye);
      hand.current.quaternion.copy(camera.quaternion);
    }
    if (lanternMesh.current) {
      lanternMesh.current.visible = lanternUp.current > 0;
      lanternMesh.current.position.set(0.34, -0.3 - (1 - up) * 0.6, -0.55);
      // A slight sway, as if it hangs.
      lanternMesh.current.rotation.z = Math.sin(t * 1.7) * 0.03;
    }
    const can = ease(canUp.current);
    if (canMesh.current) {
      canMesh.current.visible = canUp.current > 0;
      canMesh.current.position.set(-0.36, -0.34 - (1 - can) * 0.6, -0.55);
    }
    const frag = ease(fragmentUp.current);
    if (fragMesh.current) {
      fragMesh.current.visible = fragmentUp.current > 0;
      fragMesh.current.position.set(0, -0.14 - (1 - frag) * 0.5, -0.6);
      fragMesh.current.rotation.y = t * 1.2;
      fragMesh.current.scale.setScalar(0.5 + 0.5 * frag);
    }
  });
  return (
    <>
      {!taken && (
        <group position={at('lantern', 1.5)} name="storm-lantern">
          <mesh>
            <boxGeometry args={[0.22, 0.34, 0.22]} />
            <meshStandardMaterial color="#8a5a24" emissive="#ff9a3c" emissiveIntensity={0.9} />
          </mesh>
          <pointLight color="#ffa850" intensity={8} distance={7} decay={1.6} />
        </group>
      )}
      {taken && <pointLight ref={light} color={LIGHTING.lantern.color} intensity={0} distance={LIGHTING.lantern.distance} decay={LIGHTING.lantern.decay} />}
      <group ref={hand}>
        <group ref={lanternMesh} visible={false}>
          <mesh>
            <boxGeometry args={[0.1, 0.16, 0.1]} />
            <meshStandardMaterial color="#8a5a24" emissive="#ffb050" emissiveIntensity={0.7} />
          </mesh>
        </group>
        <group ref={canMesh} visible={false}>
          <mesh>
            <cylinderGeometry args={[0.06, 0.06, 0.16, 10]} />
            <meshStandardMaterial color="#9a5a22" emissive="#7a3a12" emissiveIntensity={0.4} />
          </mesh>
        </group>
        <mesh ref={fragMesh} visible={false} name="held-fragment">
          <octahedronGeometry args={[0.07]} />
          <meshStandardMaterial color="#8fe8ff" emissive="#5fd0ff" emissiveIntensity={1.8} />
        </mesh>
      </group>
    </>
  );
}

function Beacon() {
  const lit = useQuest((s) => s.q.beacon);
  const up = useRise(lit, 1.6);
  const flame = useRef<PointLight>(null);
  const fire = useRef<Group>(null);
  const sweep = useRef<Group>(null);
  const sweepMat = useRef<MeshBasicMaterial>(null);
  // The fire catches over a second or so, then its beam sweeps the harbour so the beacon can be seen from across it.
  useFrame(({ clock }, dt) => {
    const k = ease(up.current);
    if (flame.current) flame.current.intensity = k * (70 + Math.sin(clock.elapsedTime * 11) * 8 + Math.sin(clock.elapsedTime * 7.3) * 5);
    if (fire.current) {
      fire.current.visible = up.current > 0;
      fire.current.scale.set(0.4 + 0.6 * k, 0.2 + 0.8 * k, 0.4 + 0.6 * k);
    }
    if (sweep.current) {
      sweep.current.visible = up.current > 0;
      sweep.current.rotation.y -= dt * 0.45;
    }
    if (sweepMat.current) sweepMat.current.opacity = 0.03 * k;
  });
  return (
    <group position={[BEACON.x, LEVEL.harbour + 2.7, BEACON.z]} name="beacon-fire">
      <group ref={fire} visible={false}>
        <mesh>
          <coneGeometry args={[0.55, 1.2, 8]} />
          <meshStandardMaterial color="#ff8a2a" emissive="#ff8a2a" emissiveIntensity={2} />
        </mesh>
      </group>
      <pointLight ref={flame} color="#ff9a40" intensity={0} distance={34} decay={1.4} />
      <group ref={sweep} visible={false}>
        <mesh position={[0, 0, -11]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[1.3, 22, 14, 1, true]} />
          <meshBasicMaterial ref={sweepMat} color="#ffb060" transparent opacity={0} depthWrite={false} side={DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/** The sluice: a wheel on the quay wall that turns while it is held, and the green buoy that shows the tide. */
function Sluice() {
  const wheel = useRef<Mesh>(null);
  const chain = useRef<Mesh>(null);
  const spot = spotOf('wheel');
  useFrame(() => {
    if (wheel.current) wheel.current.rotation.z = useQuest.getState().hold * Math.PI * 2 + (livePool.p.shut ? Math.PI / 4 : 0);
    // The buoy's chain shows above the water only at low tide.
    if (chain.current) chain.current.visible = tideAt(TIDE, harbourClock.played).phase === 'low';
  });
  return (
    <>
      <mesh ref={wheel} position={[spot.x, spot.level + 1.3, spot.z - 0.8]} name="sluice-wheel">
        <torusGeometry args={[0.45, 0.06, 8, 20]} />
        <meshStandardMaterial color="#6b6f4a" />
      </mesh>
      <BuoyAt chain={chain} />
    </>
  );
}

function BuoyAt({ chain }: { chain: React.RefObject<Mesh | null> }) {
  const buoy = useRef<Group>(null);
  useFrame(() => {
    if (buoy.current) buoy.current.position.y = levelAt(harbourClock.played) + 0.15;
  });
  return (
    <group ref={buoy} position={[-20, 0, -22]} name="green-buoy">
      <mesh>
        <sphereGeometry args={[0.45, 14, 10]} />
        <meshStandardMaterial color="#2c9c4a" emissive="#1c7a34" emissiveIntensity={0.8} />
      </mesh>
      <mesh ref={chain} position={[0, 0.75, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 1, 6]} />
        <meshStandardMaterial color="#b8c4b0" emissive="#b8c4b0" emissiveIntensity={0.7} />
      </mesh>
    </group>
  );
}

function Paraffin() {
  const taken = useQuest((s) => s.q.paraffin);
  if (taken) return null;
  return (
    <mesh position={at('paraffin', 0.45)} name="paraffin-drum">
      <cylinderGeometry args={[0.32, 0.32, 0.9, 12]} />
      <meshStandardMaterial color="#9a5a22" emissive="#7a3a12" emissiveIntensity={0.4} />
    </mesh>
  );
}

function Door() {
  const open = useQuest((s) => s.q.paraffin);
  if (open) return null;
  return (
    <mesh position={[DOOR.x, LEVEL.island + 1.2, DOOR.z]} name="tower-door">
      <boxGeometry args={[DOOR.width - 0.1, 2.4, 0.3]} />
      <meshStandardMaterial color="#4a3a2a" />
    </mesh>
  );
}

const VALVE_COLOUR: Record<ValveId, string> = { air: '#4a7fb5', feed: '#b8862e', vaporiser: '#a04a3a' };

function Valve({ id }: { id: ValveId }) {
  const open = useQuest((s) => s.q.valves.includes(id));
  const handle = useRef<Group>(null);
  // The handle turns a quarter when the valve is opened, and back when the lamp flares and everything starts again.
  useFrame((_, dt) => {
    if (!handle.current) return;
    const target = open ? Math.PI / 2 : 0;
    handle.current.rotation.y += (target - handle.current.rotation.y) * Math.min(1, dt * 8);
  });
  return (
    <group position={at(id, 0.55)} name={`valve-${id}`}>
      <mesh>
        <cylinderGeometry args={[0.16, 0.16, 0.5, 10]} />
        <meshStandardMaterial color={VALVE_COLOUR[id]} emissive={open ? '#6cff8a' : VALVE_COLOUR[id]} emissiveIntensity={open ? 1.1 : 0.25} />
      </mesh>
      <group ref={handle} position={[0, 0.3, 0]}>
        <mesh>
          <boxGeometry args={[0.34, 0.05, 0.07]} />
          <meshStandardMaterial color="#c9b79a" />
        </mesh>
      </group>
    </group>
  );
}

/** The lamp room: valves, the plate, the lamp, its flare and beam, the lens and the fragment resting in it. */
function LampRoom() {
  const lamp = useQuest((s) => s.q.lamp);
  const fragment = useQuest((s) => s.q.fragment);
  const up = useRise(lamp, 2.5);
  const beam = useRef<Group>(null);
  const glow = useRef<Group>(null);
  const glowMat = useRef<MeshStandardMaterial>(null);
  const beamMat = useRef<MeshBasicMaterial>(null);
  const lampLight = useRef<PointLight>(null);
  const spin = useRef<Mesh>(null);
  const flash = useRef<PointLight>(null);
  const top = TOWER.lampRoom;
  // The lamp catches and brightens over a couple of seconds, then the beam turns. The lights stay mounted (at no strength
  // until lit) so that lighting the lamp never makes the scene rebuild its shaders.
  useFrame(({ clock }, dt) => {
    const k = ease(up.current);
    if (beam.current) {
      beam.current.visible = up.current > 0;
      beam.current.rotation.y += dt * 0.6;
    }
    if (glow.current) glow.current.visible = up.current > 0;
    if (glowMat.current) glowMat.current.emissiveIntensity = LIGHTING.lamp.glow * k;
    if (beamMat.current) beamMat.current.opacity = 0.14 * k;
    if (lampLight.current) lampLight.current.intensity = LIGHTING.lamp.intensity * k;
    if (spin.current) spin.current.rotation.y += dt * 1.4;
    if (flash.current) flash.current.intensity = useQuest.getState().flare ? 40 + Math.sin(clock.elapsedTime * 40) * 15 : 0;
  });
  return (
    <>
      <Valve id="air" />
      <Valve id="feed" />
      <Valve id="vaporiser" />
      <mesh position={at('plate', 0.9)} name="valve-plate">
        <boxGeometry args={[0.5, 0.3, 0.05]} />
        <meshStandardMaterial color="#8a7a58" />
      </mesh>
      {/* The lamp itself is drawn with the other markers; lit, it glows and the beam turns. */}
      <group position={[TOWER.x, top + 1.1, TOWER.z]}>
        <pointLight ref={flash} color="#ff9040" intensity={0} distance={10} decay={1.5} />
        <pointLight ref={lampLight} color="#ffe6a8" intensity={0} distance={LIGHTING.lamp.distance} decay={LIGHTING.lamp.decay} />
        <group ref={glow} visible={false}>
          <mesh>
            <sphereGeometry args={[0.7, 16, 12]} />
            <meshStandardMaterial ref={glowMat} color="#ffd890" emissive="#ffc866" emissiveIntensity={0} />
          </mesh>
        </group>
        <group ref={beam} visible={false}>
          <mesh position={[0, 0, -14]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[2.6, 28, 16, 1, true]} />
            <meshBasicMaterial ref={beamMat} color="#fff0c0" transparent opacity={0} depthWrite={false} side={DoubleSide} />
          </mesh>
        </group>
      </group>
      {lamp && !fragment && (
        <mesh ref={spin} position={[TOWER.x, top + 2.0, TOWER.z]} name="key-fragment">
          <octahedronGeometry args={[0.28]} />
          <meshStandardMaterial color="#8fe8ff" emissive="#5fd0ff" emissiveIntensity={1.8} />
        </mesh>
      )}
    </>
  );
}

/** Everything the story places in the world. */
export function StoryProps() {
  const bottles = useQuest((s) => s.q.bottles);
  const fragment = useQuest((s) => s.q.fragment);
  return (
    <>
      <Bottle id="b1" shown={!bottles.includes('b1')} />
      <Bottle id="b2" shown={!bottles.includes('b2')} />
      <Bottle id="b3" shown={!bottles.includes('b3')} />
      <Bottle id="b4" shown={fragment && !bottles.includes('b4')} />
      <mesh position={at('page', 0.9)} rotation={[-Math.PI / 2, 0, 0.4]} name="log-page">
        <planeGeometry args={[0.3, 0.4]} />
        <meshStandardMaterial color={paper} emissive={paper} emissiveIntensity={0.35} side={DoubleSide} />
      </mesh>
      <Lantern />
      <Beacon />
      <Sluice />
      <Paraffin />
      <Door />
      <LampRoom />
    </>
  );
}
