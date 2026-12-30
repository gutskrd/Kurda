/** Whether what Android draws itself (a caret, the menu over marked words) is light or dark. */
export interface LookModule {
  /** Keeps the choice for the next start, which makes it before the app's window opens. */
  keep(look: 'light' | 'dark' | 'system'): void;
}

/** An iPhone and a browser keep to what they are told while the app runs. */
export const phoneLook: LookModule | null = null;
