import { PCFShadowMap, type Camera, type WebGLRenderer } from 'three';
import type { SeekView } from '../config/seek';
import type { Game, GameStats } from '../game';
import type { Bot } from './bot';
import type { InputState } from '../input/inputState';

/** Read-only numbers for the browser tests and the console. */
interface FrameInfo {
  frames: number;
  drawCalls: number;
  triangles: number;
  focus: { x: number; y: number; z: number };
  input: InputState | null;
  softShadows: boolean;
  stats: GameStats | null;
  geometries: number;
  /** Shaders prepared so far. One more in the middle of the game means that the picture froze for a moment. */
  programs: number;
  textures: number;
}

declare global {
  interface Window {
    __smash?: FrameInfo;
    /** Only with ?test: plays `seconds` of game time at once, drawing the last frame. */
    __fastForward?: (seconds: number, withBot?: boolean) => void;
    /** Only with ?test: puts Buster somewhere else. */
    __place?: (x: number, z: number) => void;
    /** Where the others are and how everything stands, for comparing iPads. */
    __coop?: () => { friends: { x: number; y: number; z: number }[]; condition: string; coins: { x: number; z: number }[]; seek: SeekView; piggy: ReturnType<Game['piggy']>; belongings: ReturnType<Game['belongings']> };
    /** Only with ?test: stands still between calls to `__fastForward`. */
    __paused?: boolean;
  }
}

const info: FrameInfo = { frames: 0, drawCalls: 0, triangles: 0, focus: { x: 0, y: 0, z: 0 }, input: null, softShadows: false, stats: null, geometries: 0, programs: 0, textures: 0 };

export function publishFrame(renderer: WebGLRenderer, view: Game, input: InputState): void {
  info.frames++;
  info.drawCalls = renderer.info.render.calls;
  info.triangles = renderer.info.render.triangles;
  info.geometries = renderer.info.memory.geometries;
  info.textures = renderer.info.memory.textures;
  info.programs = renderer.info.programs?.length ?? 0;
  info.focus.x = view.focus.x;
  info.focus.y = view.focus.y;
  info.focus.z = view.focus.z;
  info.input = input;
  info.softShadows = renderer.shadowMap.type === PCFShadowMap;
  window.__smash = info;
  if (installed) info.stats = view.stats();
}

/** Nothing secret and nothing that changes the game, so it is always there. */
export function installCoopView(view: Game): void {
  window.__coop = () => { return { friends: view.friends().map((at) => ({ ...at })), condition: view.condition(), coins: view.coins(), seek: view.seek(), piggy: view.piggy(), belongings: view.belongings() }; };
}

let installed = false;
export function installTestHooks(view: Game, camera: Camera, bot: Bot): void {
  installed = true;
  window.__place = (x, z) => view.place(x, z);
  window.__fastForward = (seconds, withBot = false) => {
    for (let i = Math.round(seconds * 60); i > 0; i--) {
      if (withBot) bot.update(1 / 60, view.focus);
      view.update(1 / 60, camera);
    }
    if (withBot) bot.stop();
    info.stats = view.stats();
  };
}
