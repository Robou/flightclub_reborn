/* Headless check of the v3.01 engine: npx tsx scripts/simcheck301.ts */
import { Game301 } from '../lib/sim301/Game301';

const g = new Game301();
const step = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) g.update(1 / 60); };
const report = (label: string) => {
  const tiles = g.landscape.tiles.map((t, i) => (t.loaded ? i : '.')).join('');
  console.log(`${label}: tiles ${tiles} clouds ${g.clouds.length} (sky ${g.sky.clouds.length}) text "${g.textMessage}"`);
  console.log('  gaggle', g.gaggle.map((x) => `${x.landed ? 'L' : x.reachedGoal ? 'G' : ''}${x.p[1].toFixed(0)}/${x.p[2].toFixed(2)}`).join(' '));
};

step(30); report('demo 30s');
g.keyPressed('q'); step(60); report('demo +60s fast (=150 model min)');

g.keyPressed('y');
const u = g.gliderUser;
console.log('user takeoff', u.p.map((c) => c.toFixed(2)), 'demoMode', u.demoMode);
step(20); report('user +20s');
console.log('  user', u.p.map((c) => c.toFixed(2)), 'landed', u.landed);

// ridge test: tile 2 hill at (-5, 50): put the user in front of it and work the lift
g.keyPressed('y');
g.landscape.loadTile(2);
const hill = g.landscape.tiles[2].hills[0];
u.p = [hill.x0 + 2, hill.y0 - 1.2, hill.maxH * 0.8];
u.v = [u.ds, 0, 0];
g.keyPressed('space');
let maxH = 0;
for (let s = 0; s < 40; s++) { step(1); maxH = Math.max(maxH, u.p[2]); }
console.log(`ridge: hill y0=${hill.y0} maxH=${hill.maxH.toFixed(2)} user now p=${u.p.map((c) => c.toFixed(2))} max height ${maxH.toFixed(2)} landed=${u.landed}`);
console.log('  text', g.textMessage);
