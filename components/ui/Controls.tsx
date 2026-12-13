'use client';

import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { GameKey, GameVersion, PlayableGame } from '@/lib/sim/playable';
import { useHud } from '@/stores/hud';

/** A button that behaves like a key: pressed while the finger is down. */
function KeyButton({
  game,
  k,
  children,
  className = '',
  label,
}: {
  game: PlayableGame;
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
export function TouchControls({ game, scale }: { game: PlayableGame; scale: number }) {
  const version = useHud((s) => s.version);
  const prompting = useHud((s) => s.prompting);
  const cameraMode = useHud((s) => s.cameraMode);
  const paused = useHud((s) => s.paused);
  const speedy = useHud((s) => s.speedy);
  const old = version === '3.01';
  const cameras = old ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6, 7];

  return (
    <div className="fc-touch" style={{ fontSize: 13 * Math.min(scale, 1.3) }}>
      <div className="fc-touch-top">
        {cameras.map((n) => (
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
        {!old && (
          <>
            <span className="fc-gap" />
            <KeyButton game={game} k="minus" label="Zoom out" className="fc-small">
              −
            </KeyButton>
            <KeyButton game={game} k="plus" label="Zoom in" className="fc-small">
              +
            </KeyButton>
          </>
        )}
        <span className="fc-gap" />
        <KeyButton game={game} k="p" label="Pause" className={`fc-small ${paused ? 'fc-on' : ''}`}>
          p
        </KeyButton>
        <KeyButton game={game} k="q" label="Fast forward" className={`fc-small ${speedy ? 'fc-on' : ''}`}>
          q
        </KeyButton>
        {old && !prompting && (
          <KeyButton game={game} k="y" label="Restart" className="fc-small">
            y
          </KeyButton>
        )}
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
        ) : old ? (
          <>
            <KeyButton game={game} k="space" label="Work the lift" className="fc-big">
              ◯
            </KeyButton>
            <KeyButton game={game} k="a" label="Normal or fast glide" className="fc-big">
              a
            </KeyButton>
          </>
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

const VERSIONS: { v: GameVersion; label: string; title: string }[] = [
  { v: '3.02', label: '3.02', title: 'v3.02 (2003): cross-country triangle, three wings' },
  { v: '3.01', label: '3.01', title: 'v3.01 (2002): ridge & flatlands, 100 km north, hang gliders' },
];

/** Top left: which applet. */
export function VersionSwitch({ version, onChange }: { version: GameVersion; onChange: (v: GameVersion) => void }) {
  return (
    <nav className="fc-versions" aria-label="Game version">
      Flight Club{' '}
      {VERSIONS.map(({ v, label, title }, i) => (
        <span key={v}>
          {i > 0 && ' · '}
          <button
            className={`fc-link ${v === version ? 'fc-current' : ''}`}
            title={title}
            aria-current={v === version}
            onClick={() => onChange(v)}
          >
            {label}
          </button>
        </span>
      ))}
    </nav>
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

const SOURCE_302 = 'https://github.com/Robou/flightclub2026';
const SOURCE_301 = 'https://github.com/Turbo87/flight-club';

export function Help({ version, onClose }: { version: GameVersion; onClose: () => void }) {
  return (
    <div className="fc-help" onClick={onClose}>
      <div className="fc-help-card" onClick={(e) => e.stopPropagation()}>
        {version === '3.01' ? <Help301 /> : <Help302 />}
        <button className="fc-link" onClick={onClose}>
          close
        </button>
      </div>
    </div>
  );
}

function Help302() {
  return (
    <>
      <h1>Flight Club 3.02 — cross-country (2003)</h1>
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
      <p className="fc-small-print">D: distance flown, H: height, T1: your flying time, T2: time of day (model units).</p>
      <Credits source={SOURCE_302} years="2001–2003" artem />
    </>
  );
}

function Help301() {
  return (
    <>
      <h1>Flight Club 3.01 — ridge &amp; flatlands (2002)</h1>
      <p>
        <b>Your mission:</b> race against the other gliders; the finish line is 100 km away to the north. To find
        it, simply follow the road that runs north. You have a compass at the bottom right.
      </p>
      <p>
        <b>Thermals.</b> Cumulus clouds are fed by bubbles of warm rising air. Fly into a thermal and circle to stay
        in the lift and climb up to cloud base. Your vario beeps when you are in one.
      </p>
      <p>
        <b>Ridge lift.</b> Hills produce lift as the wind flows over them: fly back and forth in the rising air in
        front of the hill. Hills are also reliable thermal triggers.
      </p>
      <table>
        <tbody>
          <tr><td>y</td><td>take off (and fly again)</td></tr>
          <tr><td>z · x</td><td>turn left · right (or ← →)</td></tr>
          <tr><td>space</td><td>work the lift: circle under a cloud, beat along a ridge</td></tr>
          <tr><td>a</td><td>normal / fast glide</td></tr>
          <tr><td>1 … 4</td><td>my glider, the gaggle, view from 5,000 m above, view from 8 km to the south east</td></tr>
          <tr><td>drag</td><td>rotate the camera — while paused for a bullet time effect</td></tr>
          <tr><td>p · q</td><td>pause · speedy simulation</td></tr>
          <tr><td>m · h</td><td>sound on/off · this help</td></tr>
        </tbody>
      </table>
      <p className="fc-small-print">
        The gliders look a bit like hang gliders; imagine them to be paragliders or sailplanes if you prefer — the
        same rules apply.
      </p>
      <Credits source={SOURCE_301} years="2001–2002" />
    </>
  );
}

function Credits({ source, years, artem = false }: { source: string; years: string; artem?: boolean }) {
  return (
    <p className="fc-small-print">
      Flight Club © {years} Dan Burton{artem ? ', with paraglider shapes and networking by Artem Nikulchev' : ''}.
      Free software under the GNU GPL. This is a web port of the Java applet, revived from{' '}
      <a href={source} target="_blank" rel="noreferrer">
        its source code
      </a>
      .
    </p>
  );
}
