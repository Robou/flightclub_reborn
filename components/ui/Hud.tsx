'use client';

import type { PlayableGame } from '@/lib/sim/playable';
import { useHud } from '@/stores/hud';

/** Text and instrument colours of each applet. */
const LOOK = {
  '3.02': { text: '#333333', line: '#666666', fill: '#333333' },
  // v3.01 wrote in java.awt.Color.lightGray, instruments lightGray / gray
  '3.01': { text: '#c0c0c0', line: '#c0c0c0', fill: '#808080' },
} as const;

/**
 * The applet's text lines (bottom left) and instruments (bottom right):
 * DataSlider 'vario' and Compass, redrawn in SVG with the original geometry.
 */
export function Hud({ game, scale }: { game: PlayableGame; scale: number }) {
  const version = useHud((s) => s.version);
  const lines = useHud((s) => s.lines);
  const prompting = useHud((s) => s.prompting);
  const gliderType = useHud((s) => s.gliderType);
  const paused = useHud((s) => s.paused);
  const speedy = useHud((s) => s.speedy);
  const instruments = useHud((s) => s.instruments);
  const look = LOOK[version];
  const line = (i: number) => ({ bottom: 15 * (i + 1) * scale - 3 * scale });

  if (version === '3.01') {
    return (
      <div className="fc-hud" style={{ fontSize: 10 * scale, color: look.text }}>
        <div className="fc-line" style={line(0)}>
          {lines[0]}
        </div>
        {instruments && <Instruments scale={scale} look={look} />}
      </div>
    );
  }

  let server = lines[1];
  if (paused) server += '   [paused]';
  else if (speedy) server += '   [x10]';

  return (
    <div className="fc-hud" style={{ fontSize: 10 * scale, color: look.text }}>
      <div className="fc-line" style={line(2)}>
        {lines[2]}
      </div>
      <div className="fc-line" style={line(1)}>
        {server}
      </div>
      <div className="fc-line fc-prompt" style={line(0)}>
        {prompting ? <Prompt game={game} gliderType={gliderType} /> : lines[0]}
      </div>
      {instruments && <Instruments scale={scale} look={look} />}
    </div>
  );
}

/** "Press <y> to take off..." — the wing names and <y> are clickable too. */
function Prompt({ game, gliderType }: { game: PlayableGame; gliderType: number }) {
  return (
    <>
      Press{' '}
      <button className="fc-link" onClick={() => game.keyPressed('y')}>
        {'<y>'}
      </button>{' '}
      to take off. Use left/right arrow keys to choose your wing (
      {game.typeNames.map((name, i) => (
        <button key={name} className="fc-link" onClick={() => game.selectType(i)}>
          {i === gliderType ? ` <${name}> ` : `  ${name}  `}
        </button>
      ))}
      ).
    </>
  );
}

function Instruments({ scale, look }: { scale: number; look: { line: string; fill: string } }) {
  const compassX = useHud((s) => s.compassX);
  const compassY = useHud((s) => s.compassY);
  const vario = useHud((s) => s.vario);
  const varioMax = useHud((s) => s.varioMax);

  // DataSlider: size 30, centre (15, 45) in this 75 x 60 box
  const size = 30;
  const sx = 15;
  const y0 = 45;
  const dy = 10;
  const v = Math.max(-varioMax, Math.min(varioMax, vario));
  const v_ = Math.trunc(((v + varioMax) / (2 * varioMax || 1)) * size);

  // Compass: radius 12 at (45, 45); arrow head and tail scaled by (r - 2) / 5
  const r = 12;
  const cx = 45;
  const s = (r - 2) / 5;
  const d = Math.hypot(compassX, compassY) || 1;
  const vx = compassX / d;
  const vy = compassY / d;
  const oy = y0 - dy - r;
  const tf = (x: number, y: number) => {
    const X = x * s;
    const Y = y * -s;
    return [vy * X - vx * Y + cx, vx * X + vy * Y + oy];
  };
  const head = [tf(0, 5), tf(2, 2), tf(-2, 2)].map((p) => p.join(',')).join(' ');
  const [t0x, t0y] = tf(0, 1);
  const [t1x, t1y] = tf(0, -5);

  return (
    <svg className="fc-instruments" width={75 * scale} height={60 * scale} viewBox="0 0 75 60" aria-hidden>
      <g stroke={look.line} strokeWidth={1} fill="none" shapeRendering="crispEdges">
        <line x1={sx - 2} y1={y0 - size - dy} x2={sx + 2} y2={y0 - size - dy} />
        <line x1={sx - 2} y1={y0 - dy} x2={sx + 2} y2={y0 - dy} />
        <line x1={sx} y1={y0 - dy} x2={sx} y2={y0 - size - dy} />
        <line x1={t0x} y1={t0y} x2={t1x} y2={t1y} />
      </g>
      <circle cx={sx + 0.5} cy={y0 - v_ - dy + 0.5} r={1.6} fill={look.fill} />
      <polygon points={head} fill={look.fill} />
      <g fill={look.line} fontSize={10} fontFamily="Arial, Helvetica, sans-serif">
        <text x={sx - 10} y={y0}>vario</text>
        <text x={cx - 3} y={y0 - r * 2 - dy}>N</text>
        <text x={cx - 3} y={y0}>S</text>
      </g>
    </svg>
  );
}
