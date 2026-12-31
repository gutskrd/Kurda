/**
 * Short app-wide notices, such as a change the server refused (api/optimistic.ts). Kept outside React so any code can
 * raise one; NoticeToasts, mounted once at the root, shows them.
 */

/** How long one stays, as on the website (web/src/chat/MessagesProvider.tsx). */
export const NOTICE_MS = 6000;

type Listener = (text: string) => void;

const listeners = new Set<Listener>();

export function showNotice(text: string): void {
  for (const listener of listeners) listener(text);
}

/** Calls `listener` with each notice raised; returns the way to stop. */
export function onNotice(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
