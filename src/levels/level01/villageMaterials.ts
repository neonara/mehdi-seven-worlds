import { useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Color,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Material,
} from 'three';
import { TEXTURE_MAPS, TEXTURE_SETS, texturePath, type TextureSet } from '../../core/assets';
import type { Surface } from './structures';

const urls = (maps: readonly (typeof TEXTURE_MAPS)[number][]) =>
  TEXTURE_SETS.flatMap((set) => maps.map((map) => import.meta.env.BASE_URL + texturePath(set, map)));
const ALL_URLS = urls(TEXTURE_MAPS);
/** The low tier skips the detail maps altogether, so they are never downloaded. */
const ALBEDO_URLS = urls(['albedo']);

/** Per-surface look. Wet ground is smoother; tints keep the night palette cool. */
const TUNING: Record<TextureSet, { tint: string; roughness: number }> = {
  Cobble: { tint: '#b4b8c4', roughness: 0.62 },
  StoneWall: { tint: '#c4c2c0', roughness: 1 },
  StoneBlock: { tint: '#d0d0d4', roughness: 1 },
  Plaster: { tint: '#f0e6d8', roughness: 1 },
  Slate: { tint: '#a0a4b0', roughness: 0.75 },
  Planks: { tint: '#8a7460', roughness: 1 },
  Mud: { tint: '#8c8c8c', roughness: 0.8 },
  Flagstone: { tint: '#c8c4c0', roughness: 0.8 },
};

/** Suspends until every texture has loaded; a missing file reaches the error screen. */
export function useVillageMaterials(detailMaps: boolean): Record<Surface, Material> {
  const textures = useLoader(TextureLoader, detailMaps ? ALL_URLS : ALBEDO_URLS);
  const anisotropy = useThree((s) => Math.min(8, s.gl.capabilities.getMaxAnisotropy()));

  const materials = useMemo(() => {
    const entries = TEXTURE_SETS.map((set, i) => {
      const per = detailMaps ? TEXTURE_MAPS.length : 1;
      const [map, normalMap, arm] = textures.slice(i * per, (i + 1) * per);
      for (const t of textures.slice(i * per, (i + 1) * per)) {
        t.wrapS = t.wrapT = RepeatWrapping;
        t.anisotropy = anisotropy;
        t.needsUpdate = true;
      }
      map.colorSpace = SRGBColorSpace;
      if (!detailMaps) {
        return [set, new MeshLambertMaterial({ map, color: new Color(TUNING[set].tint) })] as const;
      }
      const material = new MeshStandardMaterial({
        map,
        normalMap,
        // ARM packs ambient occlusion, roughness and metalness into R, G and B.
        aoMap: arm,
        roughnessMap: arm,
        metalnessMap: arm,
        metalness: 1,
        roughness: TUNING[set].roughness,
        color: new Color(TUNING[set].tint),
      });
      return [set, material] as const;
    });
    return {
      ...(Object.fromEntries(entries) as unknown as Record<TextureSet, Material>),
      WindowLit: new MeshBasicMaterial({ color: '#c98a45' }),
      WindowDark: new MeshBasicMaterial({ color: '#111a2a' }),
      // Recoloured when the power returns.
      WindowChurch: new MeshBasicMaterial({ color: '#111a2a' }),
    };
  }, [textures, anisotropy, detailMaps]);

  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  return materials;
}
