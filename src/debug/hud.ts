import type * as THREE from 'three';
import './hud.css';
import { qualityLevels, type Pace, type QualityName } from '../config/quality';
import { useSettings } from '../config/settings';
import { looksCapped, SLOW_FRAME_MS, SLOW_HALF_MS, summarize, type FrameSummary } from './frameStats';

const LABEL: Record<QualityName, string> = { minimal: 'Minst', lower: 'Lägre', low: 'Låg', medium: 'Mellan', high: 'Hög' };
/** Every level at full speed, and last what slow devices end up with. */
const PACES: Pace[] = [...(Object.keys(qualityLevels) as QualityName[]).map((quality) => ({ quality, half: false })), { quality: 'minimal', half: true }];
const name = ({ quality, half }: Pace) => LABEL[quality] + (half ? ', 30 FPS' : '');
/** How many ms of a frame go to the game itself, and to telling the graphics chip what to draw. The rest is its own work, and waiting for the screen. */
type Result = [pace: Pace, frames: FrameSummary, playMs: number, drawMs: number];
const SETTLE_MS = 1500, MEASURE_MS = 9000;

/** On-device performance readout with a self-running test of every quality level (?debug). */
export function createHud(renderer: THREE.WebGLRenderer, letBotPlay: (playing: boolean) => void) {
  const root = document.createElement('div');
  root.className = 'hud';
  root.innerHTML = `<div><b data-fps>–</b> FPS</div><div data-info></div><table data-results hidden></table>
    <div class="buttons"><button data-test>Starta test</button><button class="secondary" data-quality></button></div>`;
  document.body.append(root);
  const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const fps = find('fps'), info = find('info'), results = find<HTMLTableElement>('results');
  const testButton = find<HTMLButtonElement>('test'), qualityButton = find<HTMLButtonElement>('quality');

  let last = performance.now(), shownAt = last;
  let recent: number[] = [], playedAt = last;
  let test: { index: number; startedAt: number; times: number[]; play: number; draw: number; done: Result[]; before: Pace } | null = null;

  const showQuality = () => { qualityButton.textContent = `Kvalitet: ${name(useSettings.getState())}`; };
  showQuality();
  const unsubscribe = useSettings.subscribe(showQuality);
  qualityButton.onclick = () => {
    const { quality, half, setPace } = useSettings.getState();
    setPace(PACES[(PACES.findIndex((p) => p.quality === quality && p.half === half) + 1) % PACES.length]!);
  };
  testButton.onclick = () => {
    test = { index: 0, startedAt: performance.now(), times: [], play: 0, draw: 0, done: [], before: useSettings.getState() };
    useSettings.getState().setPace(PACES[0]!);
    testButton.disabled = qualityButton.disabled = true;
    results.hidden = true;
    letBotPlay(true); // the same wild play on every level
  };

  function finish(done: Result[], before: Pace): void {
    results.hidden = false;
    results.innerHTML = '<tr><th>Nivå</th><th>FPS</th><th>Sämst</th><th>Sena</th><th>Spel</th><th>Rita</th></tr>' + done.map(([pace, s, playMs, drawMs]) =>
      `<tr><td>${name(pace)}</td><td>${s.fps.toFixed(1)}</td><td>${s.worstMs.toFixed(0)} ms</td><td>${s.slowPercent.toFixed(0)} %</td><td>${playMs.toFixed(1)}</td><td>${drawMs.toFixed(1)}</td></tr>`).join('');
    if (looksCapped(done.filter(([pace]) => !pace.half).map(([, s]) => s))) results.innerHTML += '<tr><td colspan="6">⚠️ Låst till 30 FPS. Stäng av lågeffektläget och testa igen.</td></tr>';
    testButton.disabled = qualityButton.disabled = false;
    testButton.textContent = 'Testa igen';
    useSettings.getState().setPace(before);
    letBotPlay(false);
    test = null;
  }

  function advanceTest(now: number, ms: number): void {
    if (!test) return;
    const elapsed = now - test.startedAt;
    if (elapsed > SETTLE_MS) test.times.push(ms); // skips the hitch from switching level
    testButton.textContent = `Testar ${test.index + 1}/${PACES.length} …`;
    if (elapsed < SETTLE_MS + MEASURE_MS) return;
    const pace = PACES[test.index]!;
    test.done.push([pace, summarize(test.times, pace.half ? SLOW_HALF_MS : SLOW_FRAME_MS), test.play / test.times.length, test.draw / test.times.length]);
    if (++test.index === PACES.length) return finish(test.done, test.before);
    test.startedAt = now;
    test.times = [];
    test.play = test.draw = 0;
    useSettings.getState().setPace(PACES[test.index]!);
  }

  return {
    get testing() { return test !== null; },
    /** Call first in every frame that is drawn: reads the counters of the frame that was just drawn. */
    frame() {
      const now = performance.now(), ms = now - last;
      last = now;
      recent.push(ms);
      advanceTest(now, ms);
      if (now - shownAt < 500) return;
      const { calls, triangles } = renderer.info.render, { width, height } = renderer.domElement;
      fps.textContent = summarize(recent).fps.toFixed(0);
      info.textContent = `${calls} ritanrop · ${Math.round(triangles / 1000)}k trianglar · ${width}×${height}`;
      recent = [];
      shownAt = now;
    },
    /** Call when the game has moved on, and again when everything has been handed over to be drawn. */
    played() { playedAt = performance.now(); },
    drawn() { if (test && test.times.length > 0) { test.play += playedAt - last; test.draw += performance.now() - playedAt; } },
    dispose() { unsubscribe(); root.remove(); },
  };
}
