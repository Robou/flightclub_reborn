import type { GliderType } from '../data/gliderTypes';
import type { Game } from './Game';
import type { Glider } from './Glider';
import { GliderAI } from './GliderAI';
import type { GliderTask } from './GliderTask';
import { GliderUser } from './GliderUser';
import type { Node } from './Node';

const T_INTERVAL = 1.19; // time between calls to loadNodes()

/**
 * Port of GliderManager.java (single player part): the user's glider plus
 * the AI gaggle. Sets the lift under each glider and loads the nodes
 * around 'the' glider.
 */
export class GliderManager {
  gliderUser!: GliderUser;
  readonly gliderAIs: GliderAI[] = [];
  private pNode_ = 0;
  private n = 1; // user glider is always 0
  private pilotType_ = -1;
  private nextGaggle = 0;
  private t_ = 0;

  constructor(private game: Game, private types: GliderType[], pilotType: number) {
    this.createUser(pilotType);
  }

  createUser(pilotType: number): void {
    if (this.gliderUser) {
      if (pilotType === this.pilotType_) return;
      this.gliderUser.destroyMe();
    }
    this.gliderUser = new GliderUser(this.game, this.types[pilotType], 0);
    this.pilotType_ = pilotType;
  }

  /** Creates x paragliders, y hang gliders and z sailplanes. */
  createAIs(x: number, y: number, z: number): void {
    const nums = [x, y, z];
    for (let type = 0; type < 3; type++) {
      for (let j = 0; j < nums[type]; j++) this.gliderAIs.push(new GliderAI(this.game, this.types[type], this.n++));
    }
  }

  /** All the gliders, user first. */
  all(): GliderTask[] {
    return [this.gliderUser, ...this.gliderAIs];
  }

  launchUser(): void {
    this.gliderUser.takeOff();
    this.pNode_ = 0;
  }

  launchAIs(): void {
    for (const g of this.gliderAIs) g.takeOff();
    this.pNode_ = 0;
  }

  /** Vertical air movement under a glider: search the loaded nodes' lift sources. */
  private setLift(glider: Glider, nodes: Node[]): void {
    let lift = 0;
    for (const node of nodes) {
      const ls = node.myLiftSource(glider.p);
      if (ls) {
        lift = ls.getLift(glider.p);
        break;
      }
    }
    glider.air[2] = lift;
  }

  /** The glider watched in camera view #2; we cycle round the gaggle. */
  gaggleGlider(): GliderAI | null {
    if (this.gliderAIs.length === 0) return null;
    return this.gliderAIs[this.nextGaggle++ % this.gliderAIs.length];
  }

  /** Either the user's glider or a demo glider. */
  theGlider(): GliderTask | null {
    return this.game.mode === 'DEMO' ? this.gaggleGlider() : this.gliderUser;
  }

  tick(t: number): void {
    const nodes = this.game.task.nodeManager.loadedNodes();
    this.setLift(this.gliderUser, nodes);
    for (const g of this.gliderAIs) this.setLift(g, nodes);
    if (t - this.t_ > T_INTERVAL) this.loadNodes(t);
  }

  /**
   * Loads the nodes in task order: pNode moves on to n + 1 when the glider is
   * nearer to node n + 1 than to node n.
   */
  private loadNodes(t: number): void {
    const g = this.theGlider();
    if (g) {
      const nm = this.game.task.nodeManager;
      if (this.pNode_ < nm.nodes.length - 1) {
        const n1 = nm.nodes[this.pNode_];
        const n2 = nm.nodes[this.pNode_ + 1];
        if (n2.distanceSqd(g.p[0], g.p[1]) < n1.distanceSqd(g.p[0], g.p[1])) nm.loadNodes(++this.pNode_, t);
      }
    }
    this.t_ = t;
  }
}
