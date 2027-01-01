import { Canvas } from '@react-three/fiber';
import { useMemo } from 'react';
import { NeutralToneMapping } from 'three';
import { tuning } from './config/tuning';
import { useSession } from './config/session';
import { useWardrobe } from './config/wardrobe';
import { createInputState } from './input/inputState';
import { pickShadowType } from './render/shadowSupport';
import { Stage } from './Stage';
import { Company } from './ui/Company';
import { HomeButton } from './ui/HomeButton';
import { Menu } from './ui/Menu';
import { Purse } from './ui/Purse';
import { ReloadButton } from './ui/ReloadButton';
import { Seek } from './ui/Seek';
import { Wardrobe } from './ui/Wardrobe';
import { RotateHint } from './ui/RotateHint';
import { HideButton, TouchOverlay } from './ui/TouchOverlay';

const { fov, near, far } = tuning.camera;
const params = new URLSearchParams(location.search);
/** ?touch shows the controls on a computer, where the mouse then acts as one finger. */
const hasTouch = params.has('touch') || matchMedia('(any-pointer: coarse)').matches;

export function App() {
  const input = useMemo(createInputState, []), playing = useSession((s) => s.screen === 'playing'), dressing = useWardrobe((s) => s.open);
  const shadows = useMemo(() => ({ type: pickShadowType() }), []);
  return (
    <>
      <Canvas
        shadows={shadows}
        camera={{ fov, near, far }}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
      >
        <Stage input={input} />
      </Canvas>
      {hasTouch && playing && !dressing && <TouchOverlay input={input} />}
      {!hasTouch && playing && <HideButton input={input} />}
      <Seek input={input} />
      <HomeButton />
      <Company />
      <Purse />
      <Wardrobe />
      <Menu />
      <ReloadButton />
      {hasTouch && <RotateHint />}
    </>
  );
}
