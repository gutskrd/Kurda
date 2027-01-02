import { useMemo } from 'react';
import { EndlessView } from '../../modules/hevalo-endless';
import type { EndlessProps } from './Endless';
import { EndlessSteps } from './EndlessSteps';
import { finely, goesAnywhere, mapOf, stepsOf } from './round';

export type { EndlessProps } from './Endless';

const MIDDLE = [0.5, 0.5] as const;
const NONE: readonly number[] = [];

/** An endless movement on an iPhone, which draws it without the app (`Endless`). */
export function Endless({ round, on, phase = 0, about = MIDDLE, children, ...rest }: EndlessProps): React.JSX.Element {
  const steps = useMemo(() => {
    const { times, poses } = stepsOf(finely(round), phase);
    return { times, moves: poses.flatMap((pose) => mapOf(pose, round.plane)), fades: poses[0]!.opacity === undefined ? NONE : poses.map((pose) => pose.opacity!) };
  }, [round, phase]);
  if (!EndlessView) {
    return (
      <EndlessSteps round={round} on={on} phase={phase} about={about} {...rest}>
        {children}
      </EndlessSteps>
    );
  }
  return (
    <EndlessView {...rest} {...steps} moving={on && goesAnywhere(round)} quick={round.quick ?? false} ms={round.ms} about={about}>
      {children}
    </EndlessView>
  );
}
