import { CharacterWindow, type CharacterWindowProps } from './CharacterWindow';

/** Hevalo putting his head in at his window, as he does wherever he looks in on the learner. */
export function HevaloWindow(props: Omit<CharacterWindowProps, 'speaker' | 'named' | 'onPress'>): React.JSX.Element {
  return <CharacterWindow speaker="hevalo" {...props} />;
}
