/** The iPhone module (ios/HevaloFrontModule.swift) that keeps the screen reader on whatever stands in front. */
export interface FrontModule {
  settleAsync(): Promise<void>;
  chainAsync(): Promise<string>;
}

/** Android reads what stands in front by itself, and so does a browser. */
export const front: FrontModule | null = null;
