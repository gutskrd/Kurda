/** A value over the opening's clock, written out as points a native interpolation runs through. */
export interface Track {
  inputRange: number[];
  outputRange: number[];
}

const STEP = 24;

/** `at` read every `step` ms from `from` to `to`; it holds its ends before and after. */
export function track(at: (t: number) => number, from: number, to: number, step = STEP): Track {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let t = from; t < to; t += step) {
    inputRange.push(t);
    outputRange.push(at(t));
  }
  inputRange.push(to);
  outputRange.push(at(to));
  return { inputRange, outputRange };
}
