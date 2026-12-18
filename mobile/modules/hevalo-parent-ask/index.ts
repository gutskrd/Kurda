/** A parent's answer to a significant-change question: the question it answers and whether they said yes. */
export interface ParentAnswer {
  questionId: string;
  approved: boolean;
}

/** The iPhone module (ios/HevaloParentAskModule.swift) that asks a child's parent to approve a significant change. */
export interface ParentAskModule {
  isAvailable(): boolean;
  /** Resolves with the sent question's id; rejects when it could not be put to the child. */
  askAsync(description: string): Promise<string>;
  addListener(event: 'onAnswer', listener: (answer: ParentAnswer) => void): { remove(): void };
}

/** Only iPhone asks this way (index.ios.ts); Android's store asks the parent by itself, so here there is no module. */
export const parentAsk: ParentAskModule | null = null;
