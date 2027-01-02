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
  sand: { volume: 0.8, gap: 90 }, splash: { volume: 0.5, gap: 110 }, boing: { volume: 0.7, gap: 90 }, ball: { volume: 0.6, gap: 90 },
  clack: { volume: 0.28, gap: 60 }, rebuild: { volume: 0.4, gap: 300 },
  coin: { volume: 0.42, gap: 70 },
  giggle: { volume: 0.6, gap: 250 }, oink: { volume: 0.5, gap: 200 }, fanfare: { volume: 0.6, gap: 500 },
  chirp: { volume: 0.45, gap: 220 }, bellow: { volume: 0.6, gap: 600 }, rumble: { volume: 0.7, gap: 500 },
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
  lighthouse: { hit: 'crash', broken: 'crumble', pitch: 0.9 }, kiosk: { hit: 'crash', broken: 'crumble', pitch: 1.15 }, palm: { hit: 'wood', broken: 'wood', pitch: 1.1, leaves: true },
  parasol: { hit: 'sticks', broken: 'sticks', pitch: 0.85 }, chair: { hit: 'sticks', broken: 'sticks', pitch: 1.1 }, castle: { hit: 'sand', broken: 'sand' }, bucket: { hit: 'clack', broken: 'clack', pitch: 0.75 },
  boat: { hit: 'wood', broken: 'crash', pitch: 1.05 }, tower: { hit: 'crumble', broken: 'crumble', pitch: 0.85 },
  shop: { hit: 'crash', broken: 'crumble', pitch: 1.05 }, bus: { hit: 'hit', broken: 'crash', pitch: 0.85 }, signal: { hit: 'clang', broken: 'clang', pitch: 1.1 }, bin: { hit: 'clang', broken: 'clang', pitch: 1.35 },
  crane: { hit: 'clang', broken: 'crash', pitch: 0.8 }, frame: { hit: 'crumble', broken: 'crumble', pitch: 0.95 }, pipes: { hit: 'hit', broken: 'crumble', pitch: 1.2 },
  volcano: { hit: 'crumble', broken: 'crumble', pitch: 0.8 }, skeleton: { hit: 'clack', broken: 'sticks', pitch: 0.8 }, skull: { hit: 'clack', broken: 'crash', pitch: 1.1 },
  egg: { hit: 'clack', broken: 'crash', pitch: 1.35 }, nest: { hit: 'sticks', broken: 'sticks', pitch: 1.15 }, pillar: { hit: 'hit', broken: 'crumble', pitch: 1.25 }, gate: { hit: 'crash', broken: 'crumble', pitch: 1.1 },
  cave: { hit: 'hit', broken: 'crumble', pitch: 0.95 }, hollow: { hit: 'wood', broken: 'wood', pitch: 0.7 }, jungle: { hit: 'wood', broken: 'wood', pitch: 0.9, leaves: true }, fern: { hit: 'leaves', broken: 'leaves', pitch: 1.1 },
  cone: { hit: 'clack', broken: 'clack', pitch: 0.9 }, barrier: { hit: 'sticks', broken: 'sticks', pitch: 0.95 },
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
  const speak = (chance: number, loud: number, ...voices: SoundName[]) => { if (Math.random() < chance) play(voices[Math.floor(Math.random() * voices.length)]!, loud, 0.95 + Math.random() * 0.1); };

  /** What this player does is always heard in full, what the friend does only from close by. */
  const own = (e: Vec3Like & { remote?: boolean }) => (e.remote ? near(e) * 0.8 : 1);

  events.on('swing', ({ kind, ...at }) => {
    const loud = own(at);
    play(kind === 'punch' ? 'swing' : 'heave', loud, kind === 'slam' ? 1.2 : 1);
    speak(kind === 'punch' ? 0.18 : 0.7, loud, 'voiceHa', 'voiceHuh');
  });
  events.on('impact', ({ point, final, source, kind, remote }) => {
    const loud = near(point) * (source === 'chain' ? 0.75 : 1), { hit, broken, pitch, leaves } = material[kind];
    if (source === 'fist') play('hit', own({ ...point, remote }), final ? 0.88 : 1);
    play(final ? broken : hit, loud * (final ? 1 : 0.7), pitch);
    if (leaves) play('leaves', loud);
  });
  events.on('coin', (at) => play('coin', own(at)));
  events.on('pig', ({ what, ...at }) => {
    if (what === 'hop') { play('oink', near(at) * 0.6); return; }
    const loud = own(at);
    play(what === 'land' ? 'land' : 'hit', loud, what === 'open' ? 0.88 : 1.1);
    if (what !== 'open') { play('oink', loud, what === 'hit' ? 1.25 : 1); return; }
    play('crash', loud * 0.9, 1.25);
  });
  events.on('hat', ({ what, ...at }) => {
    const loud = own(at);
    if (what === 'rise') play('fanfare', loud);
    else if (what === 'land') { play('boing', loud * 0.8, 1.2); speak(1, loud, 'voiceWoo'); }
    else if (what === 'swap') play('boing', loud * 0.5, 1.4);
    else if (what === 'off') play('jump', loud, 0.8);
  });
  // The giggle is how he is found, so it carries farther than anything else he does.
  events.on('rustle', ({ giggle, ...at }) => { const loud = at.remote ? near(at) : 1; if (giggle) play('giggle', loud); play('leaves', loud * (giggle ? 0.5 : 0.8), 1.2); });
  events.on('found', (at) => { const loud = at.remote ? Math.max(0.5, near(at)) : 1; play('boing', loud * 0.8, 1.25); play('giggle', loud, 1.1); });
  events.on('round', ({ over }) => { play(over ? 'rebuild' : 'boing', 0.9); speak(1, 1, 'voiceWoo'); });
  events.on('slam', (at) => { play('boom', own(at)); speak(0.4, own(at), 'voiceWoo'); });
  events.on('fountain', ({ lava, seconds, ...at }) => {
    if (lava) play('rumble', near(at) * Math.min(1, 0.4 + seconds * 0.4));
    else if (seconds > 2) play('water', near(at));
    else play('splash', near(at) * (seconds > 0.5 ? 1 : 0.4), 0.8); // a hot spring
  });
  events.on('call', ({ big, ...at }) => play(big ? 'bellow' : 'chirp', near(at), big ? 1 : 0.9 + Math.random() * 0.35));
  events.on('land', ({ speed, ...at }) => play('land', own(at) * clamp(speed / 12, 0.3, 1)));
  events.on('step', (at) => play('step', own(at)));
  events.on('lift', (at) => { play('heave', own(at)); speak(0.8, own(at), 'voiceWoo', 'voiceHa'); });
  events.on('hopOff', () => play('boing', 0.6, 1.25));
  events.on('jump', (at) => play('jump', own(at)));
  events.on('clack', ({ speed }) => play('clack', clamp(speed / 7, 0.25, 1), 0.85 + Math.random() * 0.4));
  events.on('bounce', ({ strength, ...at }) => { play('boing', own(at) * (0.6 + 0.4 * strength), 0.85 + 0.25 * strength); if (strength > 0.6) speak(0.5, own(at), 'voiceWoo'); });
  events.on('ball', ({ strength, ...at }) => play('ball', near(at) * (0.35 + 0.65 * strength), 1.12 - 0.2 * strength));
  events.on('splash', ({ size, ...at }) => play('splash', near(at) * (0.35 + 0.65 * size), 1.25 - 0.35 * size));
  events.on('settle', (at) => play('boom', own(at) * near(at) * 0.6, 0.85));
  events.on('rebuild', (at) => play('rebuild', near(at) * 0.9));

  const visibility = () => Howler.mute(document.hidden);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    document.removeEventListener('visibilitychange', visibility);
    for (const sound of Object.values(sounds)) sound.unload();
  };
}
