import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { palette } from './config/palette';
import { qualityLevels } from './config/quality';
import { looks } from './character/looks';
import { useSession } from './config/session';
import { useWardrobe } from './config/wardrobe';
import { adapts, found, rememberPace, useSettings } from './config/settings';
import { FramePacer, SteadyFrames } from './core/clock';
import { Bot } from './debug/bot';
import { createHud } from './debug/hud';
import { installCoopView, installTestHooks, publishFrame } from './debug/testHooks';
import { createGame } from './game';
import { clearInput, type InputState } from './input/inputState';
import { connectSession, link } from './net/multiplayer';
import { createEnvironment, createLighting, createSky, ENVIRONMENT_INTENSITY } from './render/lighting';
import { AdaptiveQuality } from './render/adaptiveQuality';
import { applyMaterialQuality, createMaterials } from './render/materials';
import { createScenery } from './world/scenery';
import { planWorld } from './world/plan';

const params = new URLSearchParams(location.search);
const steady = new SteadyFrames(), pacer = new FramePacer();
/** A tab that was in the background reports one huge frame; ignore the time that passed. */
const MAX_FRAME = 0.1;

function createStage(renderer: THREE.WebGLRenderer, scene: THREE.Scene, setDpr: (dpr: number) => void, input: InputState) {
  const materials = createMaterials();
  const lighting = createLighting(scene, qualityLevels[useSettings.getState().quality], renderer.shadowMap.type === THREE.PCFShadowMap);
  scene.matrixAutoUpdate = false; // it never moves, and as long as three thinks it might, everything in it is worked out anew for every frame
  scene.background = createSky();
  scene.environment = createEnvironment(renderer);
  scene.environmentIntensity = ENVIRONMENT_INTENSITY;
  scene.fog = new THREE.Fog(palette.skyHorizon, 26, 60);
  const plan = planWorld(), scenery = createScenery(materials, plan.scenery);
  scene.add(scenery.group);
  const view = createGame(scene, materials, input, plan.objects, plan.toys, link), endSession = connectSession(view.world);

  renderer.info.autoReset = false; // counted per frame here, shadow pass included
  const applyQuality = () => {
    const quality = qualityLevels[useSettings.getState().quality];
    applyMaterialQuality(materials, quality);
    lighting.setQuality(quality);
    scenery.setQuality(quality);
    view.setQuality(quality);
    setDpr(Math.min(window.devicePixelRatio, quality.maxDpr));
  };
  applyQuality();
  const unsubscribe = useSettings.subscribe(applyQuality);
  const forgetSession = useSession.subscribe(({ look, screen }, before) => {
    view.setLook(looks[look]);
    if (screen !== 'playing' && before.screen === 'playing') view.newRound(); // begins in a whole town
  });
  const bot = new Bot(input), settings = useSettings.getState;
  const adaptive = adapts ? new AdaptiveQuality(settings, settings().setPace, rememberPace, found?.capped) : null;
  return { lighting, view, scenery, bot, adaptive, botPlays: params.has('bot'), aspect: 0, frame: 0, drawn: '', dispose() { unsubscribe(); forgetSession(); endSession(); view.dispose(); } };
}

export function Stage({ input }: { input: InputState }) {
  const { gl, scene, camera, setDpr } = useThree();
  const stage = useMemo(() => createStage(gl, scene, setDpr, input), [gl, scene, setDpr, input]);
  useEffect(() => { installCoopView(stage.view); }, [stage]);
  useEffect(() => { if (params.has('test')) installTestHooks(stage.view, camera, stage.bot); }, [stage, camera]);
  const hud = useMemo(() => (params.has('debug') ? createHud(gl, (playing) => { stage.botPlays = playing; if (!playing) stage.bot.stop(); }) : null), [gl, stage]);
  useEffect(() => () => { stage.dispose(); hud?.dispose(); }, [stage, hud]);

  // The one and only frame callback.
  useFrame((_, refresh) => {
    // A canvas that changes size goes blank, so then there is no waiting for the next turn.
    const { width, height } = gl.domElement, isBlank = stage.drawn !== `${width}x${height}`;
    const measured = pacer.next(refresh, useSettings.getState().half && !isBlank);
    if (measured === null) return; // the last picture stays on the screen
    const delta = steady.next(measured);
    hud?.frame();
    publishFrame(gl, stage.view, input);
    gl.info.reset();
    // Two frames with everything visible, then the real start; the loading picture hides it.
    if (stage.frame === 2) { stage.view.warm(false); stage.scenery.warm(false); }
    if (stage.frame > 60 && !hud?.testing) stage.adaptive?.frame(measured * 1000);
    if (useSession.getState().screen !== 'playing' || useWardrobe.getState().open) clearInput(input); // nobody steers him from the menus
    if (stage.botPlays && stage.frame > 5 && !window.__paused) stage.bot.update(delta, stage.view.focus);
    stage.view.update(stage.frame < 3 || window.__paused ? 0 : Math.min(delta, MAX_FRAME), camera);
    if (stage.frame < 2) { stage.view.warm(true); stage.scenery.warm(true); }
    if (stage.frame === 5) document.body.classList.add('ready');
    stage.frame++;
    stage.scenery.update(window.__paused ? 0 : Math.min(delta, MAX_FRAME), camera.position);
    if (camera instanceof THREE.PerspectiveCamera && camera.aspect !== stage.aspect) {
      stage.aspect = camera.aspect;
      stage.lighting.fit(camera);
    }
    stage.lighting.follow(camera);
    hud?.played();
    gl.render(scene, camera);
    hud?.drawn();
    stage.drawn = `${gl.domElement.width}x${gl.domElement.height}`;
  }, 1); // a priority tells fiber that we draw the picture ourselves, and can leave it be
  return null;
}
