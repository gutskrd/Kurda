/**
 * What the app knows of lessons downloaded for offline use (OfflineProvider.tsx fills it): the units this phone keeps,
 * downloads under way, and lessons finished offline still waiting to be sent. Kept apart from the provider so the
 * screens that read it pull in no file system or network module; without a provider (the web build, a test) it is null
 * and nothing offline is shown.
 */
import { createContext, useContext } from 'react';
import type { OfflineUnit } from '@kurda/shared';
import type { ApiResult } from '../api/types';
import type { FinishedAttempt } from './outbox';
import type { KeptUnit } from './store';

export type { KeptUnit } from './store';

/** Where a unit's download stands, for its control on the road. */
export type DownloadState =
  | { kind: 'none' }
  | { kind: 'downloading'; share: number }
  /** kept, but cut short before every recording was saved */
  | { kind: 'stopped' }
  | { kind: 'kept'; unit: KeptUnit }
  /** kept, but the road has changed a lesson since */
  | { kind: 'outdated'; unit: KeptUnit };

export interface OfflineValue {
  /** the phone app, which can keep downloads */
  supported: boolean;
  /** the network's last word; true while it has not said */
  online: boolean;
  /** a Hevalo+ member by the account as last read; past its end, downloads stay shut until it is read again */
  member: boolean;
  units: KeptUnit[];
  /** lessons finished offline, not yet counted by the server */
  waiting: number;
  /** The unit's download, given the lessons the road has for it now. */
  stateOf(unitId: string, lessonIds: readonly string[]): DownloadState;
  /** The whole downloaded unit holding a lesson, to play it from this phone while a member. */
  unitOf(lessonId: string): KeptUnit | null;
  /** Asks the server for a unit's lessons, which says how much the download takes before it is made. */
  prepare(unitId: string): Promise<ApiResult<OfflineUnit>>;
  /** Saves what `prepare` gave, recordings and all; false when it was cut short. */
  download(pack: OfflineUnit): Promise<boolean>;
  /** Goes on with a download cut short. */
  resume(unitId: string): Promise<boolean>;
  remove(unitId: string): Promise<void>;
  /** A kept unit's lessons, read from this phone; null when the saved file is damaged. */
  load(unit: KeptUnit): Promise<OfflineUnit | null>;
  /** A lesson finished offline, kept to send and sent as soon as it can be. */
  finish(attempt: FinishedAttempt): Promise<void>;
}

export const OfflineContext = createContext<OfflineValue | null>(null);

export function useOffline(): OfflineValue | null {
  return useContext(OfflineContext);
}
