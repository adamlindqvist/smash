import { Canvas } from '@react-three/fiber';
import { useMemo } from 'react';
import { NeutralToneMapping } from 'three';
import { tuning } from './config/tuning';
import { createInputState } from './input/inputState';
import { pickShadowType } from './render/shadowSupport';
import { Stage } from './Stage';
import { RotateHint } from './ui/RotateHint';
import { TouchOverlay } from './ui/TouchOverlay';

const { fov, near, far } = tuning.camera;
const params = new URLSearchParams(location.search);
/** ?touch shows the controls on a computer, where the mouse then acts as one finger. */
const hasTouch = params.has('touch') || matchMedia('(any-pointer: coarse)').matches;

export function App() {
  const input = useMemo(createInputState, []);
  const shadows = useMemo(() => ({ type: pickShadowType() }), []);
  return (
    <>
      <Canvas
        shadows={shadows}
        camera={{ fov, near, far }}
        gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
      >
        <Stage input={input} />
      </Canvas>
      {hasTouch && <TouchOverlay input={input} />}
      {hasTouch && <RotateHint />}
    </>
  );
}
