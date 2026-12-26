import { memo } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { Text } from '../theme/Text';
import { inked } from '../theme/inked';
import { typedStretches, type TypedRun } from './typed';

/**
 * Words in a typewriter's uneven ink, to stand in a Text that wears the typewriter's face. The letters drawn are the
 * face's own codes, which a screen reader cannot read, so the Text round them says the words itself. Every letter takes
 * the full ink for a reader whose phone asks for stronger contrast.
 */
export const TypedInk = memo(function TypedInk({ text, ink }: { text: string; ink: string }): React.JSX.Element {
  const { contrast } = useTheme();
  return (
    <>
      {typedStretches(text).map((runs, i) => (
        <Stretch key={i} runs={runs} ink={ink} full={contrast} />
      ))}
    </>
  );
});

const Stretch = memo(function Stretch({ runs, ink, full }: { runs: readonly TypedRun[]; ink: string; full: boolean }): React.JSX.Element {
  return (
    <>
      {runs.map((run, i) => (
        <Text key={i} style={{ color: full ? ink : inked(ink, run.ink) }}>
          {run.text}
        </Text>
      ))}
    </>
  );
});
