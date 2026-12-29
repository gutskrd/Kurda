/** The app's icon on the phone's home screen: which of those packed in the app (plugins/withLogoIcons.cjs) it wears. */
export interface IconModule {
  /** The one worn now by its name; null for the usual one. */
  currentAsync(): Promise<string | null>;
  /** Puts one on. An iPhone changes it at once and says so itself; Android changes it as the app is left. */
  chooseAsync(name: string | null): Promise<void>;
}

/** A browser has no icon to change. */
export const appIcon: IconModule | null = null;
