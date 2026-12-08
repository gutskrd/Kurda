import { ActionSheetIOS, Alert, Platform } from 'react-native';
import type { MenuAction } from '@react-native-menu/menu';

export interface SheetAction {
  label: string;
  onPress: () => void;
  /** Shown in red: something that cannot be undone in a tap (block, delete). */
  destructive?: boolean;
  /** Its picture in the system menu on iOS, by the system's own symbol name (`trash`, `hand.raised`). */
  symbol?: string;
  /** Ticked: the one chosen now, where the menu picks one of a few (an order). */
  checked?: boolean;
}

/** What a "⋯" asks for: its title, its actions, and the label for going back without one. */
export interface ActionRequest {
  title?: string;
  actions: SheetAction[];
  cancel: string;
}

/**
 * A short list of actions on something (a person, a post) rising from the bottom: what a long press asks, and what a
 * screen reader opens by name (a "⋯" button itself hangs the system's menu, ActionMenu). On iOS it is the system
 * action sheet; elsewhere the app's own (ActionSheetHost, mounted once at the root), since Android's system dialog
 * shows at most three buttons. The system dialog is only a fallback while no sheet is mounted. Destructive actions go
 * last, in red, as the platform orders them.
 */
export function showActions({ title, actions, cancel }: ActionRequest): void {
  const ordered = orderActions(actions);
  if (Platform.OS === 'ios') {
    const destructive = ordered.flatMap((a, i) => (a.destructive ? [i] : []));
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...ordered.map((a) => a.label), cancel],
        cancelButtonIndex: ordered.length,
        destructiveButtonIndex: destructive.length > 0 ? destructive : undefined,
      },
      (index) => {
        if (index < ordered.length) ordered[index]?.onPress();
      },
    );
    return;
  }
  if (host) {
    host({ title, actions: ordered, cancel });
    return;
  }
  Alert.alert(
    title ?? '',
    undefined,
    [
      ...ordered.map((a) => ({ text: a.label, style: a.destructive ? ('destructive' as const) : ('default' as const), onPress: a.onPress })),
      { text: cancel, style: 'cancel' as const },
    ],
    // Dismissed by a tap outside or the back button, as the app's own sheet is.
    { cancelable: true },
  );
}

/** The destructive actions after the others, each group in its given order. */
export function orderActions(actions: readonly SheetAction[]): SheetAction[] {
  return [...actions.filter((a) => !a.destructive), ...actions.filter((a) => a.destructive)];
}

/**
 * Actions as the system menu takes them (theme/ActionMenu.native.tsx), already ordered: each is named by its place, so
 * the one chosen is found again by `chosenAction`. Pictures are iOS's alone, since Android's menus show none.
 */
export function menuActions(ordered: readonly SheetAction[], os: string): MenuAction[] {
  return ordered.map((a, i) => ({
    id: String(i),
    title: a.label,
    ...(a.destructive ? { attributes: { destructive: true } } : {}),
    ...(a.checked ? { state: 'on' as const } : {}),
    ...(a.symbol && os === 'ios' ? { image: a.symbol } : {}),
  }));
}

/** The action the system menu says was chosen, by the name `menuActions` gave it. */
export function chosenAction(ordered: readonly SheetAction[], id: string): SheetAction | undefined {
  return /^\d+$/.test(id) ? ordered[Number(id)] : undefined;
}

type Host = (request: ActionRequest) => void;

/** The app's sheet while mounted, which `showActions` uses on Android and the web. */
let host: Host | null = null;

/** Mounts the app's sheet as the place actions are shown; returns an unmount. */
export function hostActions(next: Host): () => void {
  host = next;
  return () => {
    if (host === next) host = null;
  };
}
