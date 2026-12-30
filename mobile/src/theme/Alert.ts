import { Alert as SystemAlert, Platform, type AlertButton, type AlertOptions } from 'react-native';

/** Something the app stops for: a question with its answers, or a short word that only has to be read. */
export interface Question {
  title: string;
  message?: string;
  buttons: readonly AlertButton[];
  options?: AlertOptions;
}

type Host = (question: Question) => void;

let host: Host | null = null;

/** Mounts the app's own sheet as the place questions are asked; returns an unmount. */
export function hostQuestions(next: Host): () => void {
  host = next;
  return () => {
    if (host === next) host = null;
  };
}

/**
 * Asks as React Native's own `Alert` does. An iPhone shows the system's box. Android's draws "Delete" no differently from
 * "Cancel" and says "OK" in English whatever the app's language, so there and on the web the app's own sheet asks
 * (QuestionHost, mounted once at the root). The system's is only a fallback while no sheet is mounted.
 */
export const Alert = {
  alert(...asked: Parameters<typeof SystemAlert.alert>): void {
    const [title, message, buttons = [], options] = asked;
    if (host && Platform.OS !== 'ios') host({ title, message, buttons, options });
    else SystemAlert.alert(...asked);
  },
};

/** An answer as the sheet draws it; without `button` it only closes the sheet. */
export interface Answer {
  button?: AlertButton;
  tone: 'primary' | 'neutral' | 'danger';
  variant: 'solid' | 'outline';
}

/**
 * The answers from the top down. The one the question is about comes first and filled, the way back last. Where it cannot
 * be undone the way back is the filled one, and the other stands under it in red.
 */
export function answersOf(buttons: readonly AlertButton[]): Answer[] {
  if (buttons.length === 0) return [{ tone: 'primary', variant: 'solid' }];
  const back = buttons.filter((b) => b.style === 'cancel');
  const others = buttons.filter((b) => b.style !== 'cancel').reverse();
  const quiet = (button: AlertButton): Answer => ({ button, tone: button.style === 'destructive' ? 'danger' : 'neutral', variant: 'outline' });
  const [main, ...rest] = others;
  if (!main) return back.map((button) => ({ button, tone: 'primary', variant: 'solid' }));
  if (main.style === 'destructive' && back.length > 0) return [...back.map((button): Answer => ({ button, tone: 'neutral', variant: 'solid' })), ...others.map(quiet)];
  return [{ button: main, tone: main.style === 'destructive' ? 'danger' : 'primary', variant: 'solid' }, ...rest.map(quiet), ...back.map(quiet)];
}
