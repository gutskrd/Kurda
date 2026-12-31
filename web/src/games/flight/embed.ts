/**
 * Kevok's page for the phone app (web/flight.html, which the app carries whole: mobile/scripts/generate-flight-page.mjs).
 * The phone shows it in a web view and is its host: this file says
 * it is ready, mounts the flight with the config the phone sends, and turns each host call into a message whose reply
 * comes back with the same id. Every message is read through the shared bridge, so anything out of shape is dropped.
 */
import '../../styles/tokens.css';
import './embed.css';
import {
  readFlightReply,
  readFlightToPage,
  type FlightCallKind,
  type FlightHost,
  type FlightReply,
  type FlightToHost,
} from '@kurda/shared';
import { mountFlight } from './engine';

/** A reply that never comes reads as no connection, so the page offers a retry rather than waiting for ever. */
const REPLY_WAIT_MS = 30_000;

type Phone = { postMessage(data: string): void };

function tell(message: FlightToHost): void {
  (window as { ReactNativeWebView?: Phone }).ReactNativeWebView?.postMessage(JSON.stringify(message));
}

const waiting = new Map<number, { kind: FlightCallKind; settle: (reply: FlightReply<unknown>) => void }>();
let lastId = 0;

function call<T>(kind: FlightCallKind, message: (id: number) => FlightToHost): Promise<FlightReply<T>> {
  const id = ++lastId;
  return new Promise((resolve) => {
    const timer = setTimeout(() => settle({ ok: false, trouble: 'offline' }), REPLY_WAIT_MS);
    function settle(reply: FlightReply<unknown>): void {
      clearTimeout(timer);
      waiting.delete(id);
      resolve(reply as FlightReply<T>);
    }
    waiting.set(id, { kind, settle });
    tell(message(id));
  });
}

const host: FlightHost = {
  start: (difficulty) => call('start', (id) => ({ type: 'start', id, difficulty })),
  answer: (index, choice) => call('answer', (id) => ({ type: 'answer', id, index, choice })),
  finish: () => call('finish', (id) => ({ type: 'finish', id })),
  save: (saved) => tell({ type: 'save', saved }),
  haptic: (kind) => tell({ type: 'haptic', kind }),
  undrawn: (why) => tell({ type: 'undrawn', why }),
  exit: () => tell({ type: 'exit' }),
};

// The phone's scheme, written on the page it carries or in the address it opened, so the page's own ground matches the
// screen around it.
const root = document.documentElement;
const scheme = (root.getAttribute('data-theme') ?? new URLSearchParams(location.search).get('theme')) === 'light' ? 'light' : 'dark';
root.setAttribute('data-theme', scheme);
root.style.colorScheme = scheme;

let mounted = false;

function hear(event: Event): void {
  const message = readFlightToPage((event as MessageEvent).data);
  if (!message) return;
  if (message.type === 'reply') {
    const pending = waiting.get(message.id);
    pending?.settle(readFlightReply(pending.kind, message.reply));
    return;
  }
  // One flight per page: a second config is a repeat of the first.
  if (mounted) return;
  mounted = true;
  const { config } = message;
  root.lang = config.locale;
  root.dir = config.dir;
  const stage = document.getElementById('flight');
  if (stage) mountFlight(stage, config, host);
}

if ((window as { ReactNativeWebView?: Phone }).ReactNativeWebView) {
  // The phone's messages arrive on the window on iOS and on the document on Android.
  window.addEventListener('message', hear);
  document.addEventListener('message', hear);
  tell({ type: 'ready' });
} else {
  // Opened in a browser, outside the app: the website's own Kevok, which needs no host around it.
  location.replace('/app/games/flight');
}
