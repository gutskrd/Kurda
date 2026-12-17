/**
 * Kevok's flight page: it mounts the whole flight in an element the host gives it, and hands back the one way to take
 * it down again with everything it made.
 */
import type { FlightConfig, FlightHost } from '@kurda/shared';
import { runFlight } from './game';
import './flight.css';

export interface FlightMount {
  destroy(): void;
}

export function mountFlight(root: HTMLElement, config: FlightConfig, host: FlightHost): FlightMount {
  return runFlight(root, config, host);
}
