'use client';

import { Canvas } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Game, type GameKey } from '@/lib/sim/Game';
import { useHud } from '@/stores/hud';
import { BeepPlayer } from './game/beeps';
import { GameLoop } from './game/GameLoop';
import { Hud } from './ui/Hud';
import { Help, TopLinks, TouchControls } from './ui/Controls';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Keyboard → game keys. Digits use the physical key so AZERTY works too. */
function mapKey(e: KeyboardEvent): GameKey | null {
  const m = /^(?:Digit|Numpad)([1-7])$/.exec(e.code);
  if (m) return m[1] as GameKey;
  if (e.code === 'NumpadAdd') return 'plus';
  if (e.code === 'NumpadSubtract') return 'minus';
  switch (e.key) {
    case 'ArrowLeft':
    case 'z':
    case 'Z':
      return 'left';
    case 'ArrowRight':
    case 'x':
    case 'X':
      return 'right';
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case ' ':
      return 'space';
    case 'y':
    case 'Y':
      return 'y';
    case 'p':
    case 'P':
      return 'p';
    case 'q':
    case 'Q':
      return 'q';
    case '+':
    case '=':
      return 'plus';
    case '-':
    case '_':
      return 'minus';
  }
  return null;
}

function useUiScale(): number {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const update = () => setScale(Math.min(1.6, Math.max(1, Math.min(window.innerWidth, window.innerHeight) / 420)));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return scale;
}

export default function GameApp() {
  const gameRef = useRef<Game | null>(null);
  if (gameRef.current === null) gameRef.current = new Game();
  const game = gameRef.current;

  const beepsRef = useRef<BeepPlayer | null>(null);
  const help = useHud((s) => s.help);
  const scale = useUiScale();
  const [touch, setTouch] = useState(false);

  const toggleHelp = useCallback(() => useHud.setState((s) => ({ help: !s.help })), []);
  const toggleSound = useCallback(() => {
    const muted = !useHud.getState().muted;
    useHud.setState({ muted });
    if (beepsRef.current) beepsRef.current.muted = muted;
  }, []);

  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches);
    const beeps = new BeepPlayer(BASE_PATH);
    beepsRef.current = beeps;
    game.onBeep = (step) => beeps.play(step);
    useHud.setState(game.hud());

    const unlock = () => beeps.unlock();
    const down = (e: KeyboardEvent) => {
      unlock();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'h' || e.key === 'H' || e.key === '?') {
        toggleHelp();
        return;
      }
      if (e.key === 'Escape') {
        useHud.setState({ help: false });
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        toggleSound();
        return;
      }
      const k = mapKey(e);
      if (!k) return;
      e.preventDefault();
      if (!e.repeat) game.keyPressed(k);
    };
    const up = (e: KeyboardEvent) => {
      const k = mapKey(e);
      if (k) game.keyReleased(k);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('pointerdown', unlock);
    return () => {
      game.onBeep = null;
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('pointerdown', unlock);
    };
  }, [game, toggleHelp, toggleSound]);

  return (
    <div className="fc-root">
      <Canvas
        className="fc-canvas"
        linear
        flat
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 49, near: 0.02, far: 2000, position: [30, 29, 36], up: [0, 0, 1] }}
      >
        <GameLoop game={game} />
      </Canvas>
      <Hud game={game} scale={scale} />
      {touch && <TouchControls game={game} scale={scale} />}
      <TopLinks onSound={toggleSound} onHelp={toggleHelp} />
      {help && <Help onClose={toggleHelp} />}
    </div>
  );
}
