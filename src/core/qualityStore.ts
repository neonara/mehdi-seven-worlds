import { create } from 'zustand';
import { probeGpu } from './gpu';
import { detectQuality, isSetting, lowerQuality, type Quality, type QualitySetting } from './quality';

const KEY = 'mehdi.graphics';

const detected = () =>
  detectQuality({
    gpu: probeGpu() ?? '',
    touch: window.matchMedia('(pointer: coarse)').matches,
    memory: (navigator as { deviceMemory?: number }).deviceMemory,
  });

/** `?quality=low` wins over the saved choice; used by tests and for trying tiers. */
function initialSetting(): QualitySetting {
  const fromUrl = new URLSearchParams(location.search).get('quality');
  const saved = fromUrl ?? localStorage.getItem(KEY);
  return isSetting(saved) ? saved : 'auto';
}

interface QualityState {
  setting: QualitySetting;
  quality: Quality;
  choose: (setting: QualitySetting) => void;
  stepDown: () => void;
}

export const useQuality = create<QualityState>((set) => {
  const setting = initialSetting();
  return {
    setting,
    quality: setting === 'auto' ? detected() : setting,
    choose: (next) => {
      localStorage.setItem(KEY, next);
      set({ setting: next, quality: next === 'auto' ? detected() : next });
    },
    stepDown: () => set((s) => (s.setting === 'auto' ? { quality: lowerQuality(s.quality) } : s)),
  };
});
