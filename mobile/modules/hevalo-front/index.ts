/** The iPhone module (ios/HevaloFrontModule.swift) that knows what stands over the app's own page. */
export interface FrontModule {
  /** Keeps the screen reader on whatever stands in front. */
  settleAsync(): Promise<void>;
  /** Whether a page or a sheet is on its way in or out. The answer comes once the phone has time for it. */
  movingAsync(): Promise<boolean>;
  /** Gives the tab bar's glass the look of the page under it, or the app's own again. Does nothing where the glass turns by itself. */
  dressBarAsync(look: 'light' | 'dark' | null): Promise<void>;
  /** Takes the system's haze off the top and foot of a list, named by its view's number. */
  clearEdgesAsync(list: number): Promise<void>;
}

/** Android reads what stands in front by itself, and so does a browser. */
export const front: FrontModule | null = null;
