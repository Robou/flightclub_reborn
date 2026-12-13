/* Headless sanity check of the simulation: npx tsx scripts/simcheck.ts */
import { Game } from '../lib/sim/Game';

const game = new Game();
const nm = game.task.nodeManager;
console.log('nodes', nm.nodes.map((n) => `(${n.x.toFixed(1)},${n.y.toFixed(1)}) trig=${n.triggers.length}`).join(' '));
console.log('total distance', game.task.getTotalDistance().toFixed(2), 'triggers', game.task.triggers.length);
console.log('first triggers', game.task.triggers.slice(0, 3).map((t) => `${t.thermalStrength.toFixed(4)}/${t.phase.toFixed(3)}`).join(' '));
console.log('roads', game.task.roadManager.roads.map((r) => r.ps.length).join(','));

const report = (label: string) => {
  const ais = game.gliderManager.gliderAIs;
  console.log(
    label,
    `t=${game.time.toFixed(1)} clouds=${game.clouds.length} node=${nm.currentNode} loaded=${nm.loadedNodes().map((n) => n.myID)}`
  );
  for (const g of ais) {
    console.log(
      `  #${g.myID} ${g.type.typeName.padEnd(10)} ${g.landed ? 'LANDED' : 'flying'} h=${g.p[2].toFixed(2)} tp=${g.nextTP.myID} ${g.getStatusMsg()}`
    );
  }
};

// demo for 60 model seconds
for (let i = 0; i < 60 * 60; i++) game.update(1 / 60);
report('after 60s demo');

// user takes off
game.keyPressed('y');
const u = game.gliderManager.gliderUser;
console.log('user', u.type.typeName, 'landed', u.landed, 'p', u.p.map((c) => c.toFixed(2)), 'mode', game.mode);
game.toggleFastForward();
for (let i = 0; i < 60 * 60; i++) game.update(1 / 60);
report('after +600s fast');
console.log('user:', u.getStatusMsg());
console.log('HUD', game.hud().lines);
