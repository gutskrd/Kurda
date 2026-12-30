/**
 * The phone's side of Kevok's conversation with its page (shared flight/protocol.ts): each message the page sends is
 * answered here, with the round calls the website makes too (shared flight/host.ts), the device's own store and
 * haptics, and the way out. It holds no screen of its own, so the tests drive it with messages alone.
 */
import type { FlightConfig, FlightHaptic, FlightRounds, FlightSaved, FlightToHost, FlightToPage } from '@kurda/shared';
import type { HapticEvent } from '../../feedback/haptics';

/** The page's haptic moments as the phone's own. */
export const FLIGHT_HAPTICS: Readonly<Record<FlightHaptic, HapticEvent>> = {
  tap: 'tap',
  right: 'correct',
  golden: 'celebrate',
  wrong: 'wrong',
  goal: 'celebrate',
  star: 'tap',
};

/** Where the phone keeps the flight's bests, today's goals and the sound switch, under the website's name for them. */
export const FLIGHT_KEPT = 'hevalo_flight_v1';

export interface PhoneFlightHost {
  rounds: FlightRounds;
  /** The config, once everything in it is known; the page waits for it. */
  config: () => FlightConfig | null;
  save: (saved: FlightSaved) => void;
  haptic: (kind: FlightHaptic) => void;
  undrawn: (why: string) => void;
  exit: () => void;
}

/** What to send the page for one of its messages, if anything; `ready` waits for the config, which the screen sends later. */
export async function answerPage(message: FlightToHost, host: PhoneFlightHost): Promise<FlightToPage | null> {
  switch (message.type) {
    case 'ready': {
      const config = host.config();
      return config ? { type: 'config', config } : null;
    }
    case 'start':
      return { type: 'reply', id: message.id, reply: await host.rounds.start(message.difficulty) };
    case 'answer':
      return { type: 'reply', id: message.id, reply: await host.rounds.answer(message.index, message.choice) };
    case 'finish':
      return { type: 'reply', id: message.id, reply: await host.rounds.finish() };
    case 'save':
      host.save(message.saved);
      return null;
    case 'haptic':
      host.haptic(message.kind);
      return null;
    case 'undrawn':
      host.undrawn(message.why);
      return null;
    case 'exit':
      host.exit();
      return null;
  }
}
