import { create } from 'zustand';
import { qualityLevels, startQuality, type QualityName } from './quality';

interface Settings { quality: QualityName; setQuality(quality: QualityName): void }

const requested = new URLSearchParams(globalThis.location?.search ?? '').get('quality');
const initial = 'matchMedia' in globalThis ? startQuality(screen, matchMedia('(any-pointer: coarse)').matches) : 'medium';

export const useSettings = create<Settings>((set) => ({
  quality: requested && requested in qualityLevels ? (requested as QualityName) : initial,
  setQuality: (quality) => set({ quality }),
}));
