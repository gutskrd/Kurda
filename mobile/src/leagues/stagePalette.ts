import { DARK, type Palette } from '../theme/palette';

/** The green the rankings open on: the bar's own ground, and where the stage under it begins. */
export const STAGE_TOP = '#007F38';

/** The stage's green running down to its foot: by day it only deepens, by night it runs out into the page. */
export const STAGE_DAY = [STAGE_TOP, '#005F2D', '#004523'] as const;
export const STAGE_NIGHT = [STAGE_TOP, '#07492B', DARK.background] as const;

/** Everything standing on the stage is drawn in these, whatever the app's own scheme: white words, and light laid on green. */
export const STAGE: Palette = {
  ...DARK,
  textPrimary: '#FFFFFF',
  textSecondary: '#DDF1E4',
  primary: '#FFFFFF',
  controlTrack: 'rgba(0,32,16,0.32)',
  chosenFill: 'rgba(255,255,255,0.2)',
  chosenEdge: 'transparent',
  chosenInk: '#FFFFFF',
  accent: '#FFFFFF',
  textOnAccent: '#00552A',
  accentLip: '#BFDCCB',
  neutralFill: '#17773F',
  neutralLip: '#00351A',
  barFill: '#0A6B38',
  glassTint: 'rgba(0,48,24,0.36)',
  glassRim: 'rgba(255,255,255,0.28)',
  glassRimFar: 'rgba(255,255,255,0.12)',
  softShadow: '#00210F',
  locked: '#25824C',
  lockedMark: '#8FC7A6',
};
