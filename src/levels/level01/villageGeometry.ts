/**
 * Merges every structure into one geometry per surface, so the whole village
 * costs one draw call per material. UVs are in metres divided by the tile size,
 * which keeps texel density the same on every wall.
 */
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { toWorld, type Box, type Point, type Structure, type Surface } from './structures';

/** Size in metres covered by one texture repeat. */
export const TILE_METRES: Record<Surface, number> = {
  Cobble: 4,
  StoneWall: 3,
  StoneBlock: 3,
  Plaster: 3,
  Slate: 3,
  Planks: 2,
  Mud: 4,
  Flagstone: 3,
  WindowLit: 1,
  WindowDark: 1,
  WindowChurch: 1,
};

export function boxFaces(b: Box): Point[][] {
  const [x0, x1] = [b.x - b.w / 2, b.x + b.w / 2];
  const [y0, y1] = [b.y, b.y + b.h];
  const [z0, z1] = [b.z - b.d / 2, b.z + b.d / 2];
  const faces: Point[][] = [
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
    [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
    [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
  ];
  // Undersides are only visible when the box is off the ground.
  if (b.y > 0) faces.push([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
  return faces;
}

const UP = new Vector3(0, 1, 0);

export function buildVillageGeometry(structures: readonly Structure[]) {
  const data = new Map<Surface, { position: number[]; normal: number[]; uv: number[] }>();

  for (const s of structures) {
    const polygons = [
      ...s.boxes.flatMap((b) => boxFaces(b).map((points) => ({ surface: b.surface, points }))),
      ...s.faces,
    ];
    for (const { surface, points } of polygons) {
      let target = data.get(surface);
      if (!target) data.set(surface, (target = { position: [], normal: [], uv: [] }));

      const world = points.map(([x, y, z]) => {
        const p = toWorld(s, x, z);
        return new Vector3(p.x, y, p.z);
      });
      const normal = world[1].clone().sub(world[0]).cross(world[2].clone().sub(world[0])).normalize();
      // A right-handed tangent frame, so normal maps are never mirrored.
      const flat = Math.abs(normal.y) > 0.99;
      const tangent = flat ? new Vector3(1, 0, 0) : UP.clone().cross(normal).normalize();
      const bitangent = normal.clone().cross(tangent);
      const tile = TILE_METRES[surface];

      for (let i = 1; i < world.length - 1; i++) {
        for (const v of [world[0], world[i], world[i + 1]]) {
          target.position.push(v.x, v.y, v.z);
          target.normal.push(normal.x, normal.y, normal.z);
          target.uv.push(v.dot(tangent) / tile, v.dot(bitangent) / tile);
        }
      }
    }
  }

  return new Map(
    [...data].map(([surface, d]) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(d.position, 3));
      geometry.setAttribute('normal', new Float32BufferAttribute(d.normal, 3));
      geometry.setAttribute('uv', new Float32BufferAttribute(d.uv, 2));
      geometry.computeBoundingSphere();
      return [surface, geometry] as const;
    }),
  );
}
