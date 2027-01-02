import { useMemo } from 'react';
import { EndlessView } from '../../modules/hevalo-endless';
import type { EndlessProps } from './Endless';
import { EndlessSteps } from './EndlessSteps';
import { mapOf, posesOf } from './round';

export type { EndlessProps } from './Endless';

const MIDDLE = [0.5, 0.5] as const;
const NONE: readonly number[] = [];

/** An endless movement on an iPhone, which draws it without the app (`Endless`). */
export function Endless({ round, on, phase = 0, about = MIDDLE, children, ...rest }: EndlessProps): React.JSX.Element {
  const steps = useMemo(() => {
    const poses = posesOf(round);
    return { moves: poses.flatMap(mapOf), fades: poses[0]!.opacity === undefined ? NONE : poses.map((pose) => pose.opacity!) };
  }, [round]);
  if (!EndlessView) {
    return (
      <EndlessSteps round={round} on={on} phase={phase} about={about} {...rest}>
        {children}
      </EndlessSteps>
    );
  }
  return (
    <EndlessView {...rest} moving={on} quick={round.quick ?? false} ms={round.ms} phase={phase} moves={steps.moves} fades={steps.fades} about={about}>
      {children}
    </EndlessView>
  );
}
