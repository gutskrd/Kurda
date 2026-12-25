import { hexToRgb } from '../a11y/contrast';

/** An ink thinned to `share` of its strength, for lines and fills that must suit whatever paper lies under them. */
export const inked = (ink: string, share: number): string => {
  const { r, g, b } = hexToRgb(ink);
  return `rgba(${r},${g},${b},${share})`;
};
