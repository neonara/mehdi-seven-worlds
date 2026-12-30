/** The things the story moves, all as final models. Lit and unlit states follow the quest. */
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { LANTERN_HOLD, stormLantern } from './look/stormLantern';
import { Mesh, type Group, type Material, type PointLight } from 'three';
import { heldBack } from './look/nearLight';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ShelfBandages, useShelfModel } from '../ShelfBandages';
import { BEACON, LEVEL, LIGHTING, OFFICE_DESK, PARAFFIN_DRUM, SHELVES, TOWER } from './harbour.config';
import { livePool } from './pool';
import { beaconFire } from './look/beaconFire';
import { greenBuoy } from './look/greenBuoy';
import { lampValve, valvePlate } from './look/lampValves';
import { logDesk } from './look/logDesk';
import { greatLamp, LAMP_FLAME } from './look/greatLamp';
import { lampRoom } from './look/lampRoom';
import { messageBottle } from './look/messageBottle';
import { CAN_AT, paraffinCan, paraffinDrum } from './look/paraffin';
import { FRAGMENT_URL, keyFragment } from './look/keyFragment';
import { sluiceGear } from './look/sluiceGear';
import { DOOR_SIZE, FLAT, towerDoor } from './look/towerDoor';
import { COTTAGE_DOOR, faced, spotOf, type SpotId, type ValveId } from './quest/quest';
import { useQuest } from './quest/store';
import { PLATE, READINGS } from './quest/text';
import { partOf } from './undertow/brain';
import { liveUndertow, useUndertow } from './undertow/state';
import { harbourClock } from './store';
import { levelAt } from './water';
import { tideAt } from '../../core/tide';
import { TIDE } from './harbour.config';
import { body } from '../../player/body';
import { burning } from './choir/flame';
import { liveChoir } from './choir/live';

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

const at = (id: SpotId, y: number): [number, number, number] => {
  const s = spotOf(id);
  return [s.x, s.level + y, s.z];
};

/** How each bottle has come to lie, and its glass. */
const LYING = { b1: { yaw: 0.6, glass: 'green' }, b2: { yaw: -0.5, glass: 'brown' }, b3: { yaw: 2.4, glass: 'blue' }, b4: { yaw: 1.1, glass: 'green' } } as const;

/** A message in a bottle lying on the ground, until it is read. A little over life size, to be found in the dark. */
function Bottle({ id, shown }: { id: keyof typeof LYING; shown: boolean }) {
  const { yaw, glass } = LYING[id];
  const model = useMemo(() => messageBottle(glass), [glass]);
  useEffect(() => () => model.dispose(), [model]);
  return shown ? <primitive object={model.group} position={at(id, 0.01)} rotation-y={yaw} scale={1.25} name={`message-${id}`} /> : null;
}

/** The storm lantern, burning. The light it throws is a separate one, placed for the room. */
function LanternModel({ position, yaw }: { position: [number, number, number]; yaw: number }) {
  const model = useMemo(stormLantern, []);
  useEffect(() => () => model.dispose(), [model]);
  useFrame(({ clock }) => model.burn(clock.elapsedTime, 1));
  return <primitive object={model.group} position={position} rotation-y={yaw} />;
}

/** The boathouse's tie beam and the rope the lantern hangs from; both stay when it is taken. */
function LanternRope() {
  const [x, y, z] = at('lantern', 1.5 - 0.2 + LANTERN_HOLD);
  const beam = LEVEL.harbour + 4.7;
  return (
    <>
      <mesh position={[31, beam, z]}>
        <boxGeometry args={[9.8, 0.24, 0.2]} />
        <meshStandardMaterial color="#3d2a1e" roughness={0.9} />
      </mesh>
      <mesh position={[x, (y + beam) / 2, z]}>
        <cylinderGeometry args={[0.011, 0.011, beam - y, 7]} />
        <meshStandardMaterial color="#8f7a54" roughness={1} />
      </mesh>
    </>
  );
}

/** The second key fragment, over the lamp. Taken, it is in Mehdi's hand (HarbourArms). */
function Fragment() {
  const gltf = useLoader(GLTFLoader, FRAGMENT_URL);
  const piece = useMemo(() => keyFragment(gltf.scene), [gltf]);
  useEffect(() => () => piece.dispose(), [piece]);
  return <primitive object={piece.model} />;
}

/** How high over the lamp room's floor the fragment hangs: just over the lamp's cowl. Inside the lens the glass hides it. */
const OVER_THE_LAMP = 1.98;

function Lantern() {
  const taken = useQuest((s) => s.q.lantern);
  const lanternUp = useRise(taken, 0.8);
  const light = useRef<PointLight>(null);
  const camera = useThree((s) => s.camera);
  // Carried: a warm light that goes where the player goes, coming up with a brief flare as the lantern is taken. The
  // lantern itself is in Mehdi's hand (HarbourArms).
  const flame = useRef(1);
  useFrame(({ clock }, dt) => {
    const eye = camera.position;
    const t = clock.elapsedTime;
    const up = ease(lanternUp.current);
    flame.current += (burning(liveChoir.flame) - flame.current) * Math.min(1, Math.min(dt, 0.1) * 5);
    if (light.current) {
      light.current.position.set(body.x, eye.y + 0.3, body.z);
      // A flame never burns quite steadily.
      const flicker = 1 + LIGHTING.lantern.flicker * (Math.sin(t * 9.1) * 0.6 + Math.sin(t * 15.7) * 0.4);
      light.current.intensity = LIGHTING.lantern.intensity * flicker * up * flame.current * (1 + 0.3 * (1 - lanternUp.current));
    }
  });
  return (
    <>
      {!taken && (
        <group position={at('lantern', 1.5)} name="storm-lantern">
          <LanternModel position={[0, -0.2, 0]} yaw={0.7} />
          <pointLight color="#ffa850" intensity={8} distance={7} decay={1.6} />
        </group>
      )}
      {taken && <pointLight ref={light} color={LIGHTING.lantern.color} intensity={0} distance={LIGHTING.lantern.distance} decay={LIGHTING.lantern.decay} />}
    </>
  );
}

function Beacon() {
  const lit = useQuest((s) => s.q.beacon);
  const up = useRise(lit, 1.6);
  const light = useRef<PointLight>(null);
  const fire = useMemo(beaconFire, []);
  useEffect(() => () => fire.dispose(), [fire]);
  // The fire catches over a second or so. Its glow and its smoke are what is seen of it from across the harbour.
  useFrame(({ clock }) => {
    // The young fire, as it is being lit.
    const k = Math.max(ease(up.current), useQuest.getState().kindled * 0.55);
    const t = clock.elapsedTime;
    if (light.current) light.current.intensity = k * (70 + Math.sin(t * 11) * 8 + Math.sin(t * 7.3) * 5);
    fire.burn(k, t);
  });
  return (
    <group position={[BEACON.x, LEVEL.harbour, BEACON.z]} name="beacon-fire">
      <primitive object={fire.group} />
      <pointLight ref={light} position={[0, 2.7, 0]} color="#ff9a40" intensity={0} distance={34} decay={1.4} />
    </group>
  );
}

/** The sluice's winding gear, against the quay wall, and the green buoy that shows the tide. */
function Sluice() {
  const spot = spotOf('wheel');
  const gear = useMemo(sluiceGear, []);
  useEffect(() => () => gear.dispose(), [gear]);
  // Follows the hold: winding down while it is being shut, back up while it is opened or if the hold is let go.
  const wound = useRef(livePool.p.shut ? 1 : 0);
  useFrame((_, dt) => {
    const hold = useQuest.getState().hold;
    const to = livePool.p.shut ? 1 - hold : hold;
    wound.current += (to - wound.current) * Math.min(1, dt * 8);
    gear.set(wound.current);
  });
  return (
    <>
      <primitive object={gear.group} position={[spot.x, spot.level, spot.z - 0.93]} name="sluice-wheel" />
      <GreenBuoy />
    </>
  );
}

/** Where it is seen from the sluice wheel, clear of the cannery's corner. */
const BUOY = { x: -21.5, z: -22 };

/** The green buoy: aground with its chain bare for exactly as long as the sluice can be shut to any purpose. */
function GreenBuoy() {
  const isLow = () => tideAt(TIDE, harbourClock.played).phase === 'low';
  const buoy = useMemo(() => {
    const wheel = spotOf('wheel');
    return greenBuoy(Math.atan2(wheel.x - BUOY.x, wheel.z - BUOY.z), LEVEL.sand);
  }, []);
  useEffect(() => () => buoy.dispose(), [buoy]);
  const aground = useRef(isLow() ? 1 : 0);
  useFrame(({ clock }, dt) => {
    const to = isLow() ? 1 : 0;
    aground.current += Math.sign(to - aground.current) * Math.min(Math.abs(to - aground.current), dt / 1.5);
    const t = aground.current;
    buoy.set(levelAt(harbourClock.played), t * t * (3 - 2 * t), clock.elapsedTime);
  });
  return <primitive object={buoy.group} position={[BUOY.x, 0, BUOY.z]} name="green-buoy" />;
}

function Paraffin() {
  const taken = useQuest((s) => s.q.paraffin);
  const drum = useMemo(paraffinDrum, []);
  const can = useMemo(() => paraffinCan(), []);
  useEffect(() => () => [drum, can].forEach((m) => m.dispose()), [drum, can]);
  return (
    <group position={[PARAFFIN_DRUM.x, LEVEL.pool, PARAFFIN_DRUM.z]}>
      <primitive object={drum.group} name="paraffin-drum" />
      {!taken && <primitive object={can.group} position={[CAN_AT, 0, 0]} rotation-y={-0.9} name="paraffin-can" />}
    </group>
  );
}

function Door() {
  const barred = useUndertow((s) => s.on);
  const open = useQuest((s) => s.q.paraffin) && !barred;
  const door = useMemo(towerDoor, []);
  useEffect(() => () => door.dispose(), [door]);
  const swung = useRise(open, 3);
  useFrame(() => door.swing(ease(swung.current)));
  return <primitive object={door.group} position={[TOWER.x, LEVEL.island, TOWER.z + TOWER.radius - 0.06]} name="tower-door" />;
}

/** The keeper's cottage's, of the same make: folded back against the wall but for as long as the Undertow is in the yard. */
function CottageDoor() {
  const barred = useUndertow((s) => s.on);
  const door = useMemo(towerDoor, []);
  useEffect(() => () => door.dispose(), [door]);
  const swung = useRise(!barred, 3);
  useFrame(() => door.swing(ease(swung.current) * FLAT));
  return <primitive object={door.group} position={[COTTAGE_DOOR.x - 0.12, LEVEL.island, COTTAGE_DOOR.z]} rotation-y={-Math.PI / 2} scale={COTTAGE_DOOR.width / DOOR_SIZE.width} name="cottage-door" />;
}

/** Turned to face whoever stands at the lamp. */
const facingLamp = (id: SpotId) => Math.atan2(TOWER.x - spotOf(id).x, TOWER.z - spotOf(id).z);

function Valve({ id }: { id: ValveId }) {
  const open = useQuest((s) => s.q.valves.includes(id));
  const valve = useMemo(() => lampValve(id), [id]);
  useEffect(() => () => valve.dispose(), [valve]);
  // The wheel turns when the valve is opened, and back when the lamp flares and everything starts again.
  const turned = useRef(open ? 1 : 0);
  useFrame((_, dt) => {
    turned.current += ((open ? 1 : 0) - turned.current) * Math.min(1, dt * 6);
    valve.set(turned.current);
  });
  return <primitive object={valve.group} position={at(id, 0)} rotation-y={facingLamp(id)} name={`valve-${id}`} />;
}

/** The numbered plate, with what can still be read of it. */
function ValvePlate() {
  const plate = useMemo(() => {
    const [first, last] = PLATE.split(' … ');
    return valvePlate(first, last);
  }, []);
  useEffect(() => () => plate.dispose(), [plate]);
  return <primitive object={plate.group} position={at('plate', 0)} rotation-y={facingLamp('plate')} name="valve-plate" />;
}

/** The lens's angle with a beam over the strip that points `beam`-ward: at 0 one looks along -z. */
const lensOver = (beam: number) => Math.atan2(-Math.cos(beam), -Math.sin(beam));

/** The lamp room: valves, the plate, the lamp, its flare and beam, the lens and the fragment resting in it. */
function LampRoom() {
  const lamp = useQuest((s) => s.q.lamp);
  const fragment = useQuest((s) => s.q.fragment);
  const scene = useUndertow((s) => s.scene);
  const beaten = useQuest((s) => faced(s.q)) && !scene;
  // The Undertow drowns the lamp for the last part of the fight; it burns again in the closing scene.
  const dark = useUndertow((s) => s.dark);
  const drowned = useQuest((s) => !faced(s.q) && partOf(s.q.taken) === 2) || dark;
  const up = useRise(lamp && !drowned, 2.5);
  const room = useMemo(() => lampRoom(), []);
  useEffect(() => () => room.dispose(), [room]);
  const angle = useRef(0);
  const model = useMemo(() => greatLamp(), []);
  useEffect(() => () => model.dispose(), [model]);
  const lampLight = useRef<PointLight>(null);
  const spin = useRef<Group>(null);
  const flash = useRef<PointLight>(null);
  const top = TOWER.lampRoom;
  // The lamp catches and brightens over a couple of seconds, then the beam turns. The lights stay mounted (at no strength
  // until lit) so that lighting the lamp never makes the scene rebuild its shaders.
  useFrame(({ clock }, dt) => {
    const k = ease(up.current);
    // While the Undertow is there, one of its beams stands over the strip the fight goes by (undertow/light.ts).
    if (lamp && !beaten) angle.current = lensOver(liveUndertow.f.beam);
    else if (up.current > 0) angle.current -= dt * 0.35 * k;
    model.turn(angle.current);
    room.shine(lamp && !beaten ? k * 0.45 : k, angle.current, clock.elapsedTime);
    model.burn(useQuest.getState().flare ? 0.5 + 0.2 * Math.sin(clock.elapsedTime * 40) : LIGHTING.lamp.glow * k);
    if (lampLight.current) lampLight.current.intensity = LIGHTING.lamp.intensity * k;
    if (spin.current) {
      spin.current.rotation.y += dt * 0.7;
      spin.current.position.y = top + OVER_THE_LAMP + Math.sin(clock.elapsedTime * 1.3) * 0.04;
    }
    if (flash.current) flash.current.intensity = useQuest.getState().flare ? 40 + Math.sin(clock.elapsedTime * 40) * 15 : 0;
  });
  return (
    <>
      <Valve id="air" />
      <Valve id="feed" />
      <Valve id="vaporiser" />
      <ValvePlate />
      <primitive object={model.group} position={[TOWER.x, top, TOWER.z]} name="great-lamp" />
      <primitive object={room.group} position={[TOWER.x, top, TOWER.z]} name="lamp-room" />
      <group position={[TOWER.x, top + LAMP_FLAME, TOWER.z]}>
        <pointLight ref={flash} color="#ff9040" intensity={0} distance={10} decay={1.5} />
        <pointLight ref={lampLight} color="#ffe6a8" intensity={0} distance={LIGHTING.lamp.distance} decay={LIGHTING.lamp.decay} />
      </group>
      {lamp && beaten && !fragment && (
        <group ref={spin} position={[TOWER.x, top + OVER_THE_LAMP, TOWER.z]} scale={1.5} name="key-fragment">
          <Fragment />
        </group>
      )}
    </>
  );
}

const ON_SHELVES = SHELVES.map((s) => ({ id: s.id, x: s.x, y: s.level, z: s.z, yaw: s.yaw }));

/** The shelves the bandages are on: World 1's model. */
function Shelves() {
  const taken = useQuest((s) => s.q.shelves);
  const shelf = useShelfModel();
  // Their own materials: World 1 and World 3 use the same model, under other lights.
  const { copies, made } = useMemo(() => {
    const made = new Map<Material, Material>();
    const own = (m: Material) => made.get(m) ?? made.set(m, heldBack(m)).get(m)!;
    const copies = SHELVES.map(() => {
      const copy = shelf.clone();
      copy.traverse((o) => {
        if (o instanceof Mesh) o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
      });
      return copy;
    });
    return { copies, made };
  }, [shelf]);
  useEffect(() => () => made.forEach((m) => m.dispose()), [made]);
  return (
    <>
      {SHELVES.map((s, i) => (
        <primitive key={s.id} object={copies[i]} position={[s.x, s.level, s.z]} rotation={[0, s.yaw, 0]} name={s.id} />
      ))}
      <ShelfBandages shelves={ON_SHELVES.filter((s) => !taken.includes(s.id))} />
    </>
  );
}

/** The harbourmaster's log, open on the desk. */
function LogDesk() {
  const desk = useMemo(() => logDesk(READINGS.page.where, READINGS.page.text), []);
  useEffect(() => () => desk.dispose(), [desk]);
  return <primitive object={desk.group} position={[OFFICE_DESK.x, LEVEL.harbour + 0.012, OFFICE_DESK.z]} rotation-y={Math.PI / 2} name="log-page" />;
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
      <LogDesk />
      <Lantern />
      <LanternRope />
      <Beacon />
      <Sluice />
      <Paraffin />
      <Shelves />
      <Door />
      <CottageDoor />
      <LampRoom />
    </>
  );
}
