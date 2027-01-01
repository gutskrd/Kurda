/** The iPhone module (ios/HevaloFrontModule.swift) that knows what stands over the app's own page. */
export interface FrontModule {
  /** Keeps the screen reader on whatever stands in front. */
  settleAsync(): Promise<void>;
  /** Whether a page or a sheet is on its way in or out. The answer comes once the phone has time for it. */
  movingAsync(): Promise<boolean>;
}

/** Android reads what stands in front by itself, and so does a browser. */
export const front: FrontModule | null = null;
