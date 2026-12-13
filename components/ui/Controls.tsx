'use client';

import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { Game, GameKey } from '@/lib/sim/Game';
import { useHud } from '@/stores/hud';

/** A button that behaves like a key: pressed while the finger is down. */
function KeyButton({
  game,
  k,
  children,
  className = '',
  label,
}: {
  game: Game;
  k: GameKey;
  children: ReactNode;
  className?: string;
  label: string;
}) {
  const press = (e: ReactPointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    game.keyPressed(k);
  };
  const release = (e: ReactPointerEvent) => {
    e.preventDefault();
    game.keyReleased(k);
  };
  return (
    <button
      className={`fc-btn ${className}`}
      aria-label={label}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/** On-screen keys for touch screens; the keyboard does the same on a desktop. */
export function TouchControls({ game, scale }: { game: Game; scale: number }) {
  const prompting = useHud((s) => s.prompting);
  const cameraMode = useHud((s) => s.cameraMode);
  const paused = useHud((s) => s.paused);
  const speedy = useHud((s) => s.speedy);

  return (
    <div className="fc-touch" style={{ fontSize: 13 * Math.min(scale, 1.3) }}>
      <div className="fc-touch-top">
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <KeyButton
            key={n}
            game={game}
            k={String(n) as GameKey}
            label={`Camera ${n}`}
            className={`fc-small ${cameraMode === n - 1 ? 'fc-on' : ''}`}
          >
            {n}
          </KeyButton>
        ))}
        <span className="fc-gap" />
        <KeyButton game={game} k="minus" label="Zoom out" className="fc-small">
          −
        </KeyButton>
        <KeyButton game={game} k="plus" label="Zoom in" className="fc-small">
          +
        </KeyButton>
        <span className="fc-gap" />
        <KeyButton game={game} k="p" label="Pause" className={`fc-small ${paused ? 'fc-on' : ''}`}>
          p
        </KeyButton>
        <KeyButton game={game} k="q" label="Fast forward" className={`fc-small ${speedy ? 'fc-on' : ''}`}>
          q
        </KeyButton>
      </div>

      <div className="fc-touch-left">
        <KeyButton game={game} k="left" label="Turn left" className="fc-big">
          ◀
        </KeyButton>
        <KeyButton game={game} k="right" label="Turn right" className="fc-big">
          ▶
        </KeyButton>
      </div>

      <div className="fc-touch-right">
        {prompting ? (
          <KeyButton game={game} k="y" label="Take off" className="fc-big fc-wide">
            y · take off
          </KeyButton>
        ) : (
          <>
            <KeyButton game={game} k="up" label="Faster" className="fc-big">
              ▲
            </KeyButton>
            <KeyButton game={game} k="space" label="Circle" className="fc-big">
              ◯
            </KeyButton>
            <KeyButton game={game} k="down" label="Slower" className="fc-big">
              ▼
            </KeyButton>
          </>
        )}
      </div>
    </div>
  );
}

/** Small links top right: sound and help. */
export function TopLinks({ onSound, onHelp }: { onSound: () => void; onHelp: () => void }) {
  const muted = useHud((s) => s.muted);
  return (
    <div className="fc-toplinks">
      <button className="fc-link" onClick={onSound} aria-label={muted ? 'Sound on' : 'Sound off'}>
        {muted ? 'sound: off' : 'sound: on'}
      </button>
      <button className="fc-link" onClick={onHelp}>
        help
      </button>
    </div>
  );
}

export function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="fc-help" onClick={onClose}>
      <div className="fc-help-card" onClick={(e) => e.stopPropagation()}>
        <h1>Flight Club</h1>
        <p>
          Fly cross-country from thermal to thermal. Cumulus clouds are fed by thermals: fly under one, circle to
          stay in the lift and climb to cloud base. Your vario beeps when you go up. Then glide on along the orange
          arrows, round the turn points, and race the other pilots back to the finish.
        </p>
        <table>
          <tbody>
            <tr><td>y</td><td>take off (restarts the race)</td></tr>
            <tr><td>← →</td><td>turn left / right (hold) — choose your wing before take-off</td></tr>
            <tr><td>space</td><td>circle left, slowest speed</td></tr>
            <tr><td>↑ ↓</td><td>fly faster / slower</td></tr>
            <tr><td>1 … 7</td><td>camera: me, others, plan, far out, task map, eagle eyes, stay there</td></tr>
            <tr><td>− +</td><td>camera further / closer (or mouse wheel)</td></tr>
            <tr><td>drag</td><td>rotate the camera — try it while paused for bullet time</td></tr>
            <tr><td>p · q</td><td>pause · fast forward (x10)</td></tr>
            <tr><td>m · h</td><td>sound on/off · this help</td></tr>
          </tbody>
        </table>
        <p className="fc-small-print">
          D: distance flown, H: height, T1: your flying time, T2: time of day (model units).
        </p>
        <p className="fc-small-print">
          Flight Club © 2001–2003 Dan Burton, with paraglider shapes and networking by Artem Nikulchev. Free
          software under the GNU GPL. This is a web port of the Java applet, revived from{' '}
          <a href="https://github.com/Robou/flightclub2026" target="_blank" rel="noreferrer">
            its source code
          </a>
          .
        </p>
        <button className="fc-link" onClick={onClose}>
          close
        </button>
      </div>
    </div>
  );
}
