// Which part of the evening it is. The screens ask for a change here; the game,
// the sound and the screens all listen. No pictures, no rules of riding.

export type Stage = 'title' | 'play' | 'watch' | 'beach' | 'print';
/** What stands over the sea while time stands still. */
export type Over = 'none' | 'menu' | 'hidden';
export type FlowEvent =
  | { e: 'stage'; from: Stage; to: Stage }
  | { e: 'over'; from: Over; to: Over };

/** title -> play | watch;  watch -> play;  play -> beach -> print -> play. The menu can stand over any of them. */
const WAYS: Record<Stage, readonly Stage[]> = { title: ['play', 'watch'], watch: ['play', 'title'], play: ['beach', 'watch'], beach: ['print', 'play'], print: ['play'] };

export class Flow {
  stage: Stage = 'title'; over: Over = 'none';
  /** Seconds in this stage; stands still while something stands over the sea. */ since = 0;
  /** The hands belong to the player (not to the ghost, not to nobody). */ get playing(): boolean { return this.stage === 'play'; }
  get still(): boolean { return this.over !== 'none'; }
  private readonly ears = new Set<(e: FlowEvent) => void>();
  on(f: (e: FlowEvent) => void): () => void { this.ears.add(f); return () => this.ears.delete(f); }
  /** Goes to another stage; false when there is no way from here. */
  go(to: Stage): boolean { const from = this.stage; if (from === to || !WAYS[from].includes(to)) return false; this.stage = to; this.since = 0; this.tell({ e: 'stage', from, to }); return true; }
  /** Puts something over the sea, or takes it away. */
  cover(to: Over): void { const from = this.over; if (from === to) return; this.over = to; this.tell({ e: 'over', from, to }); }
  step(dt: number): void { if (!this.still) this.since += dt; }
  private tell(e: FlowEvent): void { for (const f of [...this.ears]) f(e); }
}
