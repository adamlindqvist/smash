import { Howl, Howler } from 'howler';
import type { Emitter, Vec3Like } from '../core/events';
import { clamp } from '../core/math';
import type { ObjectKind } from '../destruction/types';

const files = import.meta.glob<string>('./sounds/*.wav', { eager: true, import: 'default', query: '?url' });

/** Loudness, and the shortest time in ms between two of the same: many pieces at once must not become noise. */
const catalogue = {
  swing: { volume: 0.45, gap: 60 }, heave: { volume: 0.55, gap: 60 },
  hit: { volume: 0.95, gap: 60 }, crash: { volume: 1, gap: 150 }, boom: { volume: 1, gap: 200 },
  wood: { volume: 0.8, gap: 90 }, leaves: { volume: 0.6, gap: 120 }, clang: { volume: 0.55, gap: 120 },
  crumble: { volume: 0.95, gap: 250 }, sticks: { volume: 0.5, gap: 70 }, water: { volume: 0.45, gap: 400 },
  land: { volume: 0.7, gap: 100 }, step: { volume: 0.2, gap: 90 }, jump: { volume: 0.3, gap: 100 },
  clack: { volume: 0.28, gap: 60 }, rebuild: { volume: 0.4, gap: 300 },
  voiceHa: { volume: 0.5, gap: 900 }, voiceHuh: { volume: 0.5, gap: 900 }, voiceWoo: { volume: 0.5, gap: 1500 },
} as const;
type SoundName = keyof typeof catalogue;

/** What a blow and a collapse sound like for every kind of object. */
const material: Record<ObjectKind, { hit: SoundName; broken: SoundName; pitch?: number; leaves?: true }> = {
  car: { hit: 'hit', broken: 'crash' }, house: { hit: 'crash', broken: 'crumble' }, tree: { hit: 'wood', broken: 'wood', leaves: true },
  lamp: { hit: 'clang', broken: 'clang' }, hydrant: { hit: 'clang', broken: 'clang', pitch: 1.25 }, fence: { hit: 'sticks', broken: 'sticks' }, bricks: { hit: 'crash', broken: 'crash' },
  pine: { hit: 'wood', broken: 'wood', pitch: 0.88, leaves: true }, bush: { hit: 'leaves', broken: 'leaves', pitch: 1.15 },
  rock: { hit: 'hit', broken: 'crumble', pitch: 1.3 }, stump: { hit: 'wood', broken: 'wood', pitch: 0.75 },
  logs: { hit: 'wood', broken: 'wood', pitch: 1.15 }, mushroom: { hit: 'clack', broken: 'clack', pitch: 0.7 }, sign: { hit: 'sticks', broken: 'sticks' },
};

const HEARING = 17;

/**
 * Plays sounds for game events, each time a little different. Browsers keep the sound locked until the
 * first touch; Howler unlocks it then, so nothing needs to be pressed first.
 */
export function attachAudio(events: Emitter, listener: Vec3Like): () => void {
  const sounds = Object.fromEntries(Object.keys(catalogue).map((name) => [name, new Howl({ src: [files[`./sounds/${name}.wav`]!], pool: 4 })])) as Record<SoundName, Howl>;
  const last: Partial<Record<SoundName, number>> = {};

  const play = (name: SoundName, loudness = 1, pitch = 1) => {
    // While locked, Howler would save the sounds up and play them all at once later.
    if (Howler.ctx?.state !== 'running' || loudness < 0.04) return;
    const now = performance.now(), { volume, gap } = catalogue[name];
    if (now - (last[name] ?? -Infinity) < gap) return;
    last[name] = now;
    const sound = sounds[name], id = sound.play();
    sound.rate(pitch * (0.92 + Math.random() * 0.16), id);
    sound.volume(clamp(volume * loudness * (0.88 + Math.random() * 0.12), 0, 1), id);
  };
  /** Quieter the farther away it happens, so chain reactions at the other end of town stay in the background. */
  const near = ({ x, z }: { x: number; z: number }) => clamp(1.15 - Math.hypot(x - listener.x, z - listener.z) / HEARING, 0, 1);
  const speak = (chance: number, ...voices: SoundName[]) => { if (Math.random() < chance) play(voices[Math.floor(Math.random() * voices.length)]!, 1, 0.95 + Math.random() * 0.1); };

  events.on('swing', ({ kind }) => {
    play(kind === 'punch' ? 'swing' : 'heave', 1, kind === 'slam' ? 1.2 : 1);
    speak(kind === 'punch' ? 0.18 : 0.7, 'voiceHa', 'voiceHuh');
  });
  events.on('impact', ({ point, final, source, kind }) => {
    const loud = near(point) * (source === 'chain' ? 0.75 : 1), { hit, broken, pitch, leaves } = material[kind];
    if (source === 'fist') play('hit', 1, final ? 0.88 : 1);
    play(final ? broken : hit, loud * (final ? 1 : 0.7), pitch);
    if (leaves) play('leaves', loud);
  });
  events.on('slam', () => { play('boom'); speak(0.4, 'voiceWoo'); });
  events.on('fountain', (at) => play('water', near(at)));
  events.on('land', ({ speed }) => play('land', clamp(speed / 12, 0.3, 1)));
  events.on('step', () => play('step'));
  events.on('jump', () => play('jump'));
  events.on('clack', ({ speed }) => play('clack', clamp(speed / 7, 0.25, 1), 0.85 + Math.random() * 0.4));
  events.on('rebuild', (at) => play('rebuild', near(at) * 0.9));

  const visibility = () => Howler.mute(document.hidden);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    document.removeEventListener('visibilitychange', visibility);
    for (const sound of Object.values(sounds)) sound.unload();
  };
}
