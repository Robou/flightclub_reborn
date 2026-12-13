'use client';

import type { Game } from '@/lib/sim/Game';
import { useHud } from '@/stores/hud';

/**
 * The applet's text lines (bottom left) and instruments (bottom right):
 * DataSlider 'vario' and Compass, redrawn in SVG with the original geometry.
 */
export function Hud({ game, scale }: { game: Game; scale: number }) {
  const lines = useHud((s) => s.lines);
  const prompting = useHud((s) => s.prompting);
  const gliderType = useHud((s) => s.gliderType);
  const paused = useHud((s) => s.paused);
  const speedy = useHud((s) => s.speedy);
  const instruments = useHud((s) => s.instruments);

  let server = lines[1];
  if (paused) server += '   [paused]';
  else if (speedy) server += '   [x10]';

  return (
    <div className="fc-hud" style={{ fontSize: 10 * scale }}>
      <div className="fc-line" style={{ bottom: 15 * 3 * scale - 3 * scale }}>{lines[2]}</div>
      <div className="fc-line" style={{ bottom: 15 * 2 * scale - 3 * scale }}>{server}</div>
      <div className="fc-line fc-prompt" style={{ bottom: 15 * scale - 3 * scale }}>
        {prompting ? <Prompt game={game} gliderType={gliderType} /> : lines[0]}
      </div>
      {instruments && <Instruments scale={scale} />}
    </div>
  );
}

/** "Press <y> to take off..." — the wing names and <y> are clickable too. */
function Prompt({ game, gliderType }: { game: Game; gliderType: number }) {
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

function Instruments({ scale }: { scale: number }) {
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
  const ox = cx;
  const oy = y0 - dy - r;
  const tf = (x: number, y: number) => {
    const X = x * s;
    const Y = y * -s;
    return [vy * X - vx * Y + ox, vx * X + vy * Y + oy];
  };
  const head = [tf(0, 5), tf(2, 2), tf(-2, 2)].map((p) => p.join(',')).join(' ');
  const [t0x, t0y] = tf(0, 1);
  const [t1x, t1y] = tf(0, -5);

  return (
    <svg className="fc-instruments" width={75 * scale} height={60 * scale} viewBox="0 0 75 60" aria-hidden>
      <g stroke="#666666" strokeWidth={1} fill="none" shapeRendering="crispEdges">
        <line x1={sx - 2} y1={y0 - size - dy} x2={sx + 2} y2={y0 - size - dy} />
        <line x1={sx - 2} y1={y0 - dy} x2={sx + 2} y2={y0 - dy} />
        <line x1={sx} y1={y0 - dy} x2={sx} y2={y0 - size - dy} />
        <line x1={t0x} y1={t0y} x2={t1x} y2={t1y} />
      </g>
      <circle cx={sx + 0.5} cy={y0 - v_ - dy + 0.5} r={1.6} fill="#333333" />
      <polygon points={head} fill="#333333" />
      <g fill="#666666" fontSize={10} fontFamily="Arial, Helvetica, sans-serif">
        <text x={sx - 10} y={y0 + 0}>vario</text>
        <text x={cx - 3} y={y0 - r * 2 - dy}>N</text>
        <text x={cx - 3} y={y0}>S</text>
      </g>
    </svg>
  );
}
