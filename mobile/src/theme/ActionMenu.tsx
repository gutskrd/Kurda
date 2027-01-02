import type { ReactNode } from 'react';
import type { Insets } from 'react-native';
import { showActions, type SheetAction } from './actionSheet';

export interface ActionMenuProps {
  /** Over the actions: whom or what they are about. */
  title?: string;
  actions: readonly SheetAction[];
  /** The label for going back without one, where the list is the app's own. */
  cancel: string;
  /** How far past the button a tap still opens the menu, as its own reach would. */
  hitSlop?: Insets;
  /** How light the page is where the menu opens, if it is not as the app is. */
  ground?: 'light' | 'dark' | null;
  testID?: string;
  /** The button that opens the menu, given what its press does. */
  children: (open: () => void) => ReactNode;
}

/**
 * A "⋯" and its actions. An iPhone shows the system's own menu, hanging from the button (ActionMenu.ios.tsx); Android
 * and the web build list them from the bottom (`showActions`): Android's popup draws no pictures, and is white over a
 * dark app.
 */
export function ActionMenu({ title, actions, cancel, children }: ActionMenuProps): React.JSX.Element {
  return <>{children(() => showActions({ title, actions: [...actions], cancel }))}</>;
}
