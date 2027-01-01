/** Android's own pool for short sounds packed in the app, each called by its name there. */
export interface ChimeModule {
  /** Whether the app packs a sound of this name. */
  has(name: string): boolean;
  /** Reads it ahead, so it is heard at once when it is played. */
  ready(name: string): void;
  /** Plays it from its start, over whatever else is heard; on a silenced phone only if it is heard `evenSilent`. */
  play(name: string, volume: number, evenSilent: boolean): void;
}

/** An iPhone plays them with its usual players, and nothing is heard in a browser. */
export const chimes: ChimeModule | null = null;
