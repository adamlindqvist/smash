import { create } from 'zustand';
import { defaultQuality, qualityLevels, type QualityName } from './quality';

interface Settings { quality: QualityName; setQuality(quality: QualityName): void }

const requested = new URLSearchParams(globalThis.location?.search ?? '').get('quality');

export const useSettings = create<Settings>((set) => ({
  quality: requested && requested in qualityLevels ? (requested as QualityName) : defaultQuality,
  setQuality: (quality) => set({ quality }),
}));
