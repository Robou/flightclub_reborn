import type { Vec3 } from '../math/Tools3d';
import { CLOUDBASE } from './constants';
import type { Game } from './Game';
import { AWAKE, Node } from './Node';
import type { Task } from './Task';

const AWAKE_NODES = 2; // how many nodes are awake at the same time

/**
 * Port of NodeManager.java. Carves the task up into nodes along the course
 * and wakes the current node and the next one.
 */
export class NodeManager {
  nodes: Node[] = [];
  currentNode = -1;
  readonly nodeSpacing = CLOUDBASE * 12;
  readonly nodeRadius = this.nodeSpacing * 0.6;
  allLoad = false;
  /** Bumped whenever the set of loaded nodes changes (ground wires must be redrawn). */
  version = 0;
  private loaded: Node[] = [];

  constructor(private game: Game, private task: Task) {
    this.carveUpTask();
  }

  /** Creates a node every nodeSpacing along the course, then registers the triggers. */
  private carveUpTask(): void {
    const dTotal = this.task.getTotalDistance();
    let numNodes = Math.floor(dTotal / this.nodeSpacing) + 1;
    if (dTotal % this.nodeSpacing !== 0) numNodes++;

    const p: Vec3 = [0, 0, 0];
    let tp = this.task.turnPointManager.turnPoints[0];
    let d = 0;
    for (let next = 0; next < numNodes; next++) {
      tp.getPointOnLine(d, p);
      const node = new Node(this.game, p[0], p[1], this.nodeRadius, next);
      node.turnPoint = tp;
      this.nodes.push(node);
      d += this.nodeSpacing;
      if (d >= tp.distanceToNext && tp.nextTP !== null) {
        d -= tp.distanceToNext;
        tp = tp.nextTP;
      }
    }

    for (const trigger of this.task.triggers) {
      for (const node of this.nodes) {
        if (node.contains(trigger.x, trigger.y)) node.addTrigger(trigger);
      }
    }
  }

  /** Loads node pNode and the next one. Sleep first so shared triggers end up awake. */
  loadNodes(pNode: number, t: number): void {
    if (pNode === this.currentNode || this.allLoad) return;
    for (let i = 0; i < this.nodes.length; i++) {
      if (i < pNode || i >= pNode + AWAKE_NODES) this.nodes[i].sleep();
    }
    for (let i = 0; i < this.nodes.length; i++) {
      if (!(i < pNode || i >= pNode + AWAKE_NODES)) this.nodes[i].wakeUp(t);
    }
    this.currentNode = pNode;
    this.changed();
  }

  /** Loads every node (task map view). */
  loadAllNodes(flag: boolean): void {
    const t = this.game.time;
    if (flag) {
      for (const node of this.nodes) node.wakeUp(t);
      this.allLoad = true;
      this.changed();
    } else {
      this.allLoad = false;
      const tmp = this.currentNode;
      this.currentNode = -1;
      this.loadNodes(Math.max(0, tmp), t);
    }
  }

  private changed(): void {
    this.loaded = this.nodes.filter((n) => n.mode === AWAKE);
    this.version++;
  }

  loadedNodes(): Node[] {
    return this.loaded;
  }

  current(): Node {
    return this.nodes[Math.max(0, this.currentNode)];
  }

  /** True if (x, y) falls within a loaded node. */
  contains(x: number, y: number): boolean {
    for (const n of this.loaded) if (n.contains(x, y)) return true;
    return false;
  }
}
