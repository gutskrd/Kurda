import { useClock } from '../i18n/useClock';
import { localDay } from './visits';

/** The day it is here, as the garden writes it; one left open goes on to the next at midnight. */
export const useGardenDay = (): string => useClock((now) => localDay(new Date(now)));
