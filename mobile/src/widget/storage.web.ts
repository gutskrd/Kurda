import type { WidgetConfig } from './contract';
import { NOTHING_OWN, type WindowDay, type WindowOwn } from './window';

/** The web build has no home screen to put a widget on, so there is nowhere to store anything (storage.ts is the phone's). */

export async function readWidgetConfig(): Promise<WidgetConfig | null> {
  return null;
}

export async function widgetTokenMadeAt(): Promise<number | null> {
  return null;
}

export async function writeWidgetConfig(_config: WidgetConfig, _madeAt: number): Promise<void> {}

export async function writeWidgetLocale(_locale: string): Promise<void> {}

export async function clearWidgetConfig(): Promise<void> {}

export async function widgetTokenRejected(): Promise<boolean> {
  return false;
}

export async function markWidgetTokenRejected(): Promise<void> {}

export async function readWindow(): Promise<{ day: WindowDay | null; locale: string | null; own: WindowOwn }> {
  return { day: null, locale: null, own: NOTHING_OWN };
}

export async function writeWindowDay(_day: WindowDay | null): Promise<void> {}

export async function writeWindowLocale(_locale: string): Promise<void> {}

export async function writeWindowOwn(_own: WindowOwn): Promise<void> {}
