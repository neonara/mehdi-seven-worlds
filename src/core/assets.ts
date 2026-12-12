/** Asset registry. Runtime files live under public/assets and are addressed by ID. */
export const ASSETS = {
  UI_BACKDROP: 'assets/ui/village-gate.webp',
} as const;

export type AssetId = keyof typeof ASSETS;

export const assetUrl = (id: AssetId) => import.meta.env.BASE_URL + ASSETS[id];

export function loadImage(id: AssetId): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`Missing asset ${id}: ${ASSETS[id]}`));
    image.src = assetUrl(id);
  });
}
