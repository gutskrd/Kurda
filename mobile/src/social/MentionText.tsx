import { createContext, useContext, useMemo, useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, type TextProps } from 'react-native';
import { ACCENT, mentionParts, type Mention } from '@kurda/shared';
import { pressFelt } from '../feedback/haptics';
import { Text, type Text as TextNode } from '../theme/Text';
import { TypedInk } from '../writing/TypedInk';
import { useOpenPerson } from './mentions';

/** How a mentioned name stands apart from the words round it: the app's green as it reads on that ground, or a line under it. */
export interface NameLook {
  color: string;
  underlined?: boolean;
}

/** How a name stands apart in words laid over a picture, which are always light. */
export const OVER_PICTURE: NameLook = { color: ACCENT.dark.text };

interface Called {
  mentions?: readonly Mention[] | null;
  /** Whether a tap on a name opens the person; false in a small picture of a post, which is one button. */
  live?: boolean;
  /** What holding a name does: the same as holding the words round it. */
  onHold?: () => void;
}

/**
 * The people a post's words call, for whatever paper the words are set on (feed/PaperPage.tsx, feed/PostPaper.tsx): a
 * paper is drawn in a dozen places, and only the post around it knows who is meant.
 */
export const PaperMentions = createContext<Called | null>(null);

/** Whether words laid over a paper take touches: only for a name in them, so a page is otherwise pressed through them. */
export function useNamesTouch(): 'box-none' | 'none' {
  const called = useContext(PaperMentions);
  return called?.mentions?.length && called.live !== false ? 'box-none' : 'none';
}

/** Words in a small picture of a page: their names stand out there too, but it is pressed as one thing. */
export function NamesShown({ children }: { children: ReactNode }): React.JSX.Element {
  const called = useContext(PaperMentions);
  const shown = useMemo(() => (called ? { ...called, live: false } : null), [called]);
  return <PaperMentions.Provider value={shown}>{children}</PaperMentions.Provider>;
}

interface MentionTextProps extends Omit<TextProps, 'children'>, Called {
  text: string;
  look: NameLook;
  /** The ink of a typewriter, whose letters take it unevenly; the words are set in its face. */
  typed?: string;
  ref?: Ref<TextNode>;
}

/** A text with the people it mentions set apart, each opening their profile. */
export function MentionText({ text, mentions, look, typed, live = true, onHold, ...props }: MentionTextProps): React.JSX.Element {
  const parts = mentions?.length ? mentionParts(text, mentions) : null;
  const plain = (words: string, key?: number): ReactNode => (typed ? <TypedInk key={key} text={words} ink={typed} /> : words);
  const words: ReactNode = parts
    ? parts.map((part, i) =>
        part.userId === undefined ? (
          plain(part.text, i)
        ) : live ? (
          <LiveName key={i} userId={part.userId} name={part.text} look={look} onHold={onHold} />
        ) : (
          <Text key={i} style={lookOf(look)}>
            {part.text}
          </Text>
        ),
      )
    : plain(text);
  return (
    <Text accessibilityLabel={typed ? text : undefined} {...props} said={text}>
      {words}
    </Text>
  );
}

const lookOf = (look: NameLook): TextProps['style'] => [{ color: look.color }, look.underlined ? styles.underlined : null];

function LiveName({ userId, name, look, onHold }: { userId: string; name: string; look: NameLook; onHold?: () => void }): React.JSX.Element {
  const open = useOpenPerson();
  const [pressed, setPressed] = useState(false);
  return (
    <Text
      onPress={() => pressFelt(() => open(userId))}
      onLongPress={onHold}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      // It fades under the finger as every press does, in place of the system's grey box.
      suppressHighlighting
      accessibilityRole="link"
      testID={`mention-${userId}`}
      style={[lookOf(look), pressed ? { color: `${look.color}80` } : null]}
    >
      {name}
    </Text>
  );
}

const styles = StyleSheet.create({
  underlined: { textDecorationLine: 'underline' },
});
