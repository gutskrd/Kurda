/**
 * The web view's stand-in for tests, which cannot run the native view: it draws nothing and keeps the props of each
 * one on screen, so a test can play the check's page saying something (`pageSays`). It imports no React Native, as the
 * test setup loads it for every file.
 */
import { useImperativeHandle, type Ref } from 'react';
import type { WebViewProps } from 'react-native-webview';

const open = new Set<WebViewProps>();
/** What the app sent each page through the view's `postMessage`, newest last. */
const sent: unknown[] = [];

export function WebView({ ref, ...props }: WebViewProps & { ref?: Ref<{ postMessage(data: string): void }> }): null {
  useImperativeHandle(ref, () => ({ postMessage: (data: string) => void sent.push(JSON.parse(data)) }), []);
  open.add(props);
  return null;
}

/** Every message the app has sent a page since the last reset. */
export function pageHeard(): unknown[] {
  return [...sent];
}

/** The address of the page the newest view shows, or null with none open. */
export function pageShown(): string | null {
  const source = pageSource();
  return source?.uri ?? source?.baseUrl ?? null;
}

/** What the newest view was given to show: an address, or a page of the app's own. */
export function pageSource(): { uri?: string; html?: string; baseUrl?: string } | undefined {
  return [...open].at(-1)?.source as { uri?: string; html?: string; baseUrl?: string } | undefined;
}

/** The newest view's page sends `message`, from `url` (its own page unless given). */
export function pageSays(message: unknown, url?: string): void {
  const last = [...open].at(-1);
  if (!last) throw new Error('no web view is open');
  const from = url ?? pageShown() ?? undefined;
  last.onMessage?.({ nativeEvent: { data: JSON.stringify(message), url: from } } as never);
}

/** The newest view's page could not load. */
export function pageFails(): void {
  [...open].at(-1)?.onError?.({ nativeEvent: {} } as never);
}

/** The phone ended the newest view's page while it ran, as Android or an iPhone tells it. */
export function pageEnds(on: 'android' | 'ios'): void {
  const last = [...open].at(-1);
  if (on === 'android') last?.onRenderProcessGone?.({ nativeEvent: { didCrash: false } } as never);
  else last?.onContentProcessDidTerminate?.({ nativeEvent: {} } as never);
}

/** Whether the newest view would let its page go to `url`, as the top page or a frame in it. */
export function mayLoad(url: string, isTopFrame = true): boolean {
  const last = [...open].at(-1);
  return last?.onShouldStartLoadWithRequest?.({ url, isTopFrame } as never) ?? true;
}

/** Forget the views of the last test. */
export function resetWebViews(): void {
  open.clear();
  sent.length = 0;
}

export default WebView;
