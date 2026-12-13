'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type * as THREE from 'three';
import type { PlayableGame } from '@/lib/sim/playable';
import { useHud } from '@/stores/hud';
import { SceneRenderer } from './SceneRenderer';

const HUD_INTERVAL = 0.1; // seconds between HUD refreshes

/**
 * Drives the game from R3F's render loop: one Game.update per frame, then the
 * renderer rebuilds its buffers. Also turns mouse/touch drags on the canvas
 * into the original 'joystick' camera rotation, and the wheel into zoom.
 */
export function GameLoop({ game }: { game: PlayableGame }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const rendererRef = useRef<SceneRenderer | null>(null);
  const hudT = useRef(0);

  useEffect(() => {
    const r = new SceneRenderer(scene, game.style);
    rendererRef.current = r;
    return () => {
      r.dispose();
      rendererRef.current = null;
    };
  }, [scene, game]);

  useEffect(() => {
    const el = gl.domElement;
    let pointerId: number | null = null;
    let wheelAcc = 0;

    const down = (e: PointerEvent) => {
      if (pointerId !== null) return;
      pointerId = e.pointerId;
      el.setPointerCapture(e.pointerId);
      game.pointerDown(e.clientX, e.clientY);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId === pointerId) game.pointerMove(e.clientX, e.clientY);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      game.pointerUp();
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      wheelAcc += e.deltaY;
      while (wheelAcc > 100) {
        game.keyPressed('minus');
        wheelAcc -= 100;
      }
      while (wheelAcc < -100) {
        game.keyPressed('plus');
        wheelAcc += 100;
      }
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl, game]);

  useFrame((state, delta) => {
    game.update(delta);
    rendererRef.current?.sync(game, state.camera as THREE.PerspectiveCamera, state.size.width, state.size.height);

    hudT.current += delta;
    if (hudT.current >= HUD_INTERVAL) {
      hudT.current = 0;
      useHud.setState(game.hud());
    }
  });

  return null;
}
