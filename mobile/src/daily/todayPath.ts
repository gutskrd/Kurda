import { weekStartsOn } from '@kurda/shared';

/** Where today's streak, week and next step are read, with the week starting where the reader's language starts it. */
export const todayPath = (locale: string): string => `/me/today?weekStart=${weekStartsOn(locale)}`;
