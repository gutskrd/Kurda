/**
 * The one note about Hevalo+ after a learner's first week-long streak (src/streaks/today.ts). The day it was given is
 * kept with the streak, so it is given once an account, even when the learner deletes it from their notifications.
 */

export const up = (pgm) => {
  pgm.addColumn('user_streaks', { plus_noted_on: { type: 'date' } });
};

export const down = (pgm) => {
  pgm.dropColumn('user_streaks', 'plus_noted_on');
};
