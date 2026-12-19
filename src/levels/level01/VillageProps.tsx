import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import {
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type MeshStandardMaterial,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MODEL_IDS, modelPath, type ModelId } from '../../core/assets';
import { changedProp } from './director/changes';
import { fx, useChanges } from './director/live';
import { useBroken } from './breakables';
import { CHURCH_DOOR_PROP, EMERGENCY_POSTS, fernPositions, needsPower, propKey, PROPS } from './props';
import { LAMPS } from './level01.config';
import { useGame } from './story/store';
import { REAR_GATE } from './structures';

const URLS = MODEL_IDS.map((id) => import.meta.env.BASE_URL + modelPath(id));

interface Part {
  /** Node name in the source model. */
  name: string;
  geometry: BufferGeometry;
  material: MeshStandardMaterial | MeshLambertMaterial;
  matrix: Matrix4;
}

/** Night-time adjustments to the authored materials, on a copy so the cache stays clean. */
function adapt(source: MeshStandardMaterial, model: ModelId, detailMaps: boolean) {
  const material = source.clone();
  const name = source.name.toLowerCase();
  if (name.includes('bulb')) {
    material.emissive = new Color('#ffb869');
    material.emissiveIntensity = 3;
  } else if (name.includes('glass') && model !== 'PROP_Bottle' && model !== 'PROP_Jar') {
    material.transparent = true;
    material.opacity = model === 'PROP_Frame' ? 0.08 : 0.35;
    material.depthWrite = false;
    if (model !== 'PROP_Frame') {
      material.emissive = new Color('#ff9a3c');
      material.emissiveIntensity = 0.9;
    }
  }
  // The bench is a bright barn red; church pews are dark.
  if (model === 'PROP_Pew') material.color.multiplyScalar(0.4);
  if (detailMaps) return material;

  const flat = new MeshLambertMaterial({
    map: material.map,
    color: material.color,
    emissive: material.emissive,
    emissiveIntensity: material.emissiveIntensity,
    transparent: material.transparent,
    opacity: material.opacity,
    depthWrite: material.depthWrite,
    alphaTest: material.alphaTest,
    side: material.side,
  });
  material.dispose();
  return flat;
}

function Instances({ part, transforms }: { part: Part; transforms: Matrix4[] }) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const target = mesh.current!;
    const m = new Matrix4();
    transforms.forEach((t, i) => target.setMatrixAt(i, m.multiplyMatrices(t, part.matrix)));
    target.instanceMatrix.needsUpdate = true;
    target.computeBoundingSphere();
  }, [part, transforms]);
  return <instancedMesh ref={mesh} args={[part.geometry, part.material, transforms.length]} />;
}

const placement = (x: number, y: number, z: number, yaw: number, scale: number) =>
  new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw),
    new Vector3(scale, scale, scale),
  );

/** A lamp that has no power yet: same model, nothing glowing. */
function unlit(part: Part): Part {
  if (!part.material.emissive.getHex()) return part;
  const material = part.material.clone();
  material.emissive.set('#000000');
  return { ...part, material };
}

/** A part that turns about a vertical hinge, easing to its new angle when the story opens it. */
function Swing({ part, base, hinge, angle, knock = 0 }: { part: Part; base: Matrix4; hinge: number; angle: number; knock?: number }) {
  const mesh = useRef<Mesh>(null);
  const current = useRef(angle);
  useFrame((_, delta) => {
    current.current += (angle - current.current) * (1 - Math.exp(-3 * Math.min(delta, 0.25)));
    // `knock` is 1 or -1 for a door leaf that someone is knocking on from outside: the director's shudder rides on top.
    mesh.current!.matrix
      .copy(base)
      .multiply(new Matrix4().makeTranslation(hinge, 0, 0))
      .multiply(new Matrix4().makeRotationY(current.current + knock * fx.door))
      .multiply(new Matrix4().makeTranslation(-hinge, 0, 0))
      .multiply(part.matrix);
    mesh.current!.matrixWorldNeedsUpdate = true;
  });
  return <mesh ref={mesh} geometry={part.geometry} material={part.material} matrixAutoUpdate={false} />;
}

/** One instanced draw per mesh of each model, however many copies stand in the village. */
export function VillageProps({ detailMaps, ferns }: { detailMaps: boolean; ferns: number }) {
  const gltfs = useLoader(GLTFLoader, URLS, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const power = useGame((s) => s.story.generatorOn);
  const churchOpen = useGame((s) => s.story.churchOpen);
  const changes = useChanges((s) => s.changes);
  const broken = useBroken((s) => s.keys);

  const parts = useMemo(
    () =>
      new Map(
        MODEL_IDS.map((id, i) => {
          const list: Part[] = [];
          gltfs[i].scene.updateMatrixWorld(true);
          gltfs[i].scene.traverse((o) => {
            if (!(o instanceof Mesh)) return;
            list.push({
              name: o.name,
              geometry: o.geometry,
              material: adapt(o.material as MeshStandardMaterial, id, detailMaps),
              matrix: o.matrixWorld.clone(),
            });
          });
          return [id, list] as const;
        }),
      ),
    [gltfs, detailMaps],
  );
  useEffect(() => () => parts.forEach((list) => list.forEach((p) => p.material.dispose())), [parts]);

  /** The glowing parts of the lamp posts the director may dim, with how bright each is when steady. */
  const lamps = useRef<{ id: number; material: Part['material']; base: number }[]>([]);
  const groups = useMemo(() => {
    const out: { key: string; part: Part; transforms: Matrix4[] }[] = [];
    const bulbs: typeof lamps.current = [];
    lamps.current = bulbs;
    for (const [model, list] of parts) {
      if (model === 'ENV_Fern' || model === 'PROP_DoorChurch' || model === 'PROP_GateRear') continue;
      const placed = PROPS.filter((p) => p.model === model && !broken.has(propKey(p))).map((p) => changedProp(p, changes));
      const isLamp = model.startsWith('PROP_StreetLamp');
      const sets = [
        { tag: 'on', props: placed.filter((p) => power || !isLamp || !needsPower(p.x, p.z)), dark: false },
        { tag: 'off', props: placed.filter((p) => !power && isLamp && needsPower(p.x, p.z)), dark: true },
      ];
      for (const { tag, props, dark } of sets) {
        if (!props.length) continue;
        // The lamps the director may make stutter each get their own material, so a dip can dim the bulb too.
        if (model === 'PROP_StreetLampPost' && !dark) {
          const stuttering = props.filter((p) => EMERGENCY_POSTS.includes(LAMPS.findIndex(([x, z]) => x === p.x && z === p.z)));
          for (const p of stuttering) {
            const id = LAMPS.findIndex(([x, z]) => x === p.x && z === p.z);
            list.forEach((part, i) => {
              const own = { ...part, material: part.material.clone() };
              if (own.material.emissive.getHex()) bulbs.push({ id, material: own.material, base: own.material.emissiveIntensity });
              out.push({ key: `${model}-${i}-lamp${id}`, part: own, transforms: [placement(p.x, p.y, p.z, p.yaw, p.scale)] });
            });
          }
          props.splice(0, props.length, ...props.filter((p) => !stuttering.includes(p)));
          if (!props.length) continue;
        }
        const transforms = props.map((p) => placement(p.x, p.y, p.z, p.yaw, p.scale));
        list.forEach((part, i) => out.push({ key: `${model}-${i}-${tag}`, part: dark ? unlit(part) : part, transforms }));
      }
    }

    // The fern file holds four plants side by side; each is scattered on its own.
    const scatter = fernPositions(ferns);
    parts.get('ENV_Fern')!.forEach((part, variant) => {
      // Keep the plant's own shape and size but drop its offset within the set.
      part.geometry.computeBoundingBox();
      const centre = part.geometry.boundingBox!.clone().applyMatrix4(part.matrix).getCenter(new Vector3());
      const recentre = new Matrix4().makeTranslation(-centre.x, 0, -centre.z);
      const transforms = scatter
        .filter((f) => f.variant === variant)
        .map((f) => placement(f.x, 0, f.z, f.yaw, f.scale).multiply(recentre));
      if (transforms.length) out.push({ key: `fern-${variant}`, part, transforms });
    });
    return out;
  }, [parts, ferns, power, changes, broken]);

  const dimmed = useRef(false);
  useFrame(() => {
    // A stuttering lamp's bulb goes down with its light and halo (see director/effects).
    const active = fx.lamps.size > 0;
    if (!active && !dimmed.current) return;
    dimmed.current = active;
    for (const b of lamps.current) b.material.emissiveIntensity = b.base * (fx.lamps.get(b.id) ?? 1);
  });

  const door = CHURCH_DOOR_PROP;
  const doorBase = useMemo(() => placement(door.x, 0, door.z, door.yaw, door.scale), [door]);
  const gate = PROPS.find((p) => p.model === 'PROP_GateRear')!;
  const gateBase = useMemo(() => placement(gate.x, gate.y, gate.z, gate.yaw, gate.scale), [gate]);

  return (
    <>
      {groups.map(({ key, part, transforms }) => (
        <Instances key={`${key}-${transforms.length}-${detailMaps}`} part={part} transforms={transforms} />
      ))}
      {parts.get('PROP_DoorChurch')!.map((part, i) => {
        const leaf = door.leaves.find((l) => l.node === part.name);
        return (
          <Swing
            key={`door-${i}-${detailMaps}`}
            part={part}
            base={doorBase}
            hinge={leaf?.hinge ?? 0}
            angle={leaf && churchOpen ? leaf.angle : 0}
            knock={leaf && !churchOpen ? Math.sign(leaf.angle) : 0}
          />
        );
      })}
      {parts.get('PROP_GateRear')!.map((part, i) => (
        <Swing
          key={`gate-${i}-${detailMaps}`}
          part={part}
          base={gateBase}
          hinge={-REAR_GATE.width / 2}
          angle={0}
        />
      ))}
    </>
  );
}
