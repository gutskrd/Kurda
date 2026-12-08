import { useMemo } from 'react';
import { Platform } from 'react-native';
import { MenuView } from '@react-native-menu/menu';
import { chosenAction, menuActions, orderActions } from './actionSheet';
import type { ActionMenuProps } from './ActionMenu';
import { useTheme } from './ThemeProvider';

export type { ActionMenuProps } from './ActionMenu';

/** The system menu takes every touch on its button, so the button's own press does nothing. */
const NOTHING = (): void => undefined;

/**
 * A "⋯" and its actions in the system's own menu, hanging from the button: a pull-down on iOS, a popup on Android, in
 * the app's light or dark. Destructive actions come last, in red. The button inside draws only; the menu answers its
 * taps, a fingertip past its edges as the button's own reach did.
 */
export function ActionMenu({ title, actions, hitSlop, testID, children }: ActionMenuProps): React.JSX.Element {
  const { scheme } = useTheme();
  const ordered = useMemo(() => orderActions(actions), [actions]);
  const items = useMemo(() => menuActions(ordered, Platform.OS), [ordered]);
  return (
    <MenuView
      title={title}
      actions={items}
      onPressAction={({ nativeEvent }) => chosenAction(ordered, nativeEvent.event)?.onPress()}
      themeVariant={scheme}
      hitSlop={hitSlop ? { top: hitSlop.top ?? 0, bottom: hitSlop.bottom ?? 0, left: hitSlop.left ?? 0, right: hitSlop.right ?? 0 } : undefined}
      testID={testID}
    >
      {children(NOTHING)}
    </MenuView>
  );
}
