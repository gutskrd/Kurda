/**
 * When a list of whole pages builds the ones further on: once the turn is over, since building a page while the finger
 * moves holds the movement up. The neighbours stand already, and where several quick flicks outrun them the next page is
 * built at once all the same. The time is a turn's length, from the finger's first movement to the page at rest.
 */
export const BUILT_AFTER_TURN = { updateCellsBatchingPeriod: 450, onStartReachedThreshold: 0.2, onEndReachedThreshold: 0.2 } as const;
