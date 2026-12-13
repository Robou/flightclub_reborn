'use client';

import { Canvas } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Game } from '@/lib/sim/Game';
import type { GameKey, GameVersion, PlayableGame } from '@/lib/sim/playable';
import { Game301 } from '@/lib/sim301/Game301';
import { useHud } from '@/stores/hud';
import { BeepPlayer } from './game/beeps';
import { GameLoop } from './game/GameLoop';
import { Hud } from './ui/Hud';
import { Help, TopLinks, TouchControls, VersionSwitch } from './ui/Controls';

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
    case 'a':
    case 'A':
      return 'a';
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

/** ?v=3.01 selects the 2002 game; the default is 3.02. */
function readVersion(): GameVersion {
  if (typeof window === 'undefined') return '3.02';
  const v = new URLSearchParams(window.location.search).get('v');
  return v === '3.01' || v === '301' ? '3.01' : '3.02';
}

function seenHelp(version: GameVersion): boolean {
  try {
    const key = `fc-help-${version}`;
    const seen = sessionStorage.getItem(key) === '1';
    sessionStorage.setItem(key, '1');
    return seen;
  } catch {
    return true;
  }
}

export default function GameApp() {
  const [version, setVersion] = useState<GameVersion>(readVersion);
  const game: PlayableGame = useMemo(() => (version === '3.01' ? new Game301() : new Game()), [version]);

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

  const changeVersion = useCallback((v: GameVersion) => {
    const url = new URL(window.location.href);
    if (v === '3.02') url.searchParams.delete('v');
    else url.searchParams.set('v', v);
    window.history.replaceState(null, '', url);
    setVersion(v);
  }, []);

  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches);
    const beeps = new BeepPlayer(BASE_PATH);
    beeps.muted = useHud.getState().muted;
    beepsRef.current = beeps;
    return () => {
      beepsRef.current = null;
    };
  }, []);

  useEffect(() => {
    // the 2002 applet came with a popup of instructions
    useHud.setState({ ...game.hud(), help: game.version === '3.01' && !seenHelp('3.01') });
    game.onBeep = (step) => beepsRef.current?.play(step);

    const unlock = () => beepsRef.current?.unlock();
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
      <VersionSwitch version={version} onChange={changeVersion} />
      <TopLinks onSound={toggleSound} onHelp={toggleHelp} />
      {help && <Help version={version} onClose={toggleHelp} />}
    </div>
  );
}
