import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { mentionTyped, putMention, type MentionPerson } from '@kurda/shared';
import { reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { atHandle } from '../profile/handle';
import { useDirection } from '../reports/direction';
import { ScrollView } from '../theme/Scroll';
import { useEnter } from '../theme/animate';
import { duration } from '../theme/motion';
import { heldDim } from '../theme/MotionParts';
import { PressAtOnce, Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { findsPerson } from './toWhom';

/** In which chat somebody is being mentioned, which decides who can be: a group's members, or the other person. */
export interface Among {
  group?: string;
  with?: string;
}

export interface Mentioning {
  /** For the text field: it tells where the caret stands, and moves it once somebody is chosen. */
  field: Pick<TextInputProps, 'selection' | 'onSelectionChange'>;
  /** Who can be meant by the "@…" being typed; nobody while none is. */
  people: readonly MentionPerson[];
  choose: (person: MentionPerson) => void;
}

/** How long typing rests before the next letters are looked up; the "@" itself is at once. */
const REST_MS = 150;
const NOBODY: readonly MentionPerson[] = [];

/** While an "@" is typed in a field: whom it can stand for, and putting the chosen name in its place. */
export function useMentioning(value: string, onChangeText: (text: string) => void, among: Among = {}): Mentioning {
  const { client, isGuest, isChild } = useAuth();
  // Where the caret was last said to stand, and in which words; null at their end, where it goes along with what is typed.
  const [at, setAt] = useState<{ caret: number; in: string } | null>(null);
  const caret = !at || (at.in !== value && at.caret === at.in.length) ? value.length : Math.min(at.caret, value.length);
  const typed = isGuest || isChild ? null : mentionTyped(value, caret);
  const query = typed?.query ?? null;
  const [found, setFound] = useState<{ query: string; people: readonly MentionPerson[] } | null>(null);
  const asked = useRef(false);

  const { group, with: other } = among;
  useEffect(() => {
    if (query === null) {
      asked.current = false;
      setFound(null);
      return;
    }
    let live = true;
    const look = async (): Promise<void> => {
      const params = new URLSearchParams({ q: query, ...(group ? { group } : other ? { with: other } : null) });
      const res = await client.get<{ people: MentionPerson[] }>(`/mentions/people?${params.toString()}`);
      if (live && res.ok) setFound({ query, people: res.data.people });
    };
    const wait = setTimeout(() => void look(), asked.current ? REST_MS : 0);
    asked.current = true;
    return () => {
      live = false;
      clearTimeout(wait);
    };
  }, [query, group, other, client]);

  /** Where the caret goes once a name is put in, for the moment it takes the field to go there. */
  const [put, setPut] = useState<{ start: number; end: number } | undefined>();
  useEffect(() => {
    if (!put) return;
    const done = setTimeout(() => setPut(undefined), 60);
    return () => clearTimeout(done);
  }, [put]);

  return {
    field: {
      selection: put,
      // At the end it is no news: each letter would draw the whole page a second time.
      onSelectionChange: ({ nativeEvent: { selection } }) => {
        if (selection.end < value.length) setAt({ caret: selection.end, in: value });
        else if (at) setAt(null);
      },
    },
    // Until the answer for the last letters is here, those of the answer before it who still fit.
    people: query === null || !found ? NOBODY : found.query === query ? found.people : found.people.filter(findsPerson(query)),
    choose: (person) => {
      if (!typed) return;
      haptic('select');
      const next = putMention(value, typed, person.username);
      onChangeText(next.text);
      setAt({ caret: next.caret, in: next.text });
      setPut({ start: next.caret, end: next.caret });
    },
  };
}

/** The people an "@" being typed can stand for, side by side over the keyboard: a face and the name a tap writes. */
export function MentionPeople({ of, style }: { of: Mentioning; style?: StyleProp<ViewStyle> }): React.JSX.Element | null {
  return of.people.length > 0 ? <Row of={of} style={style} /> : null;
}

function Row({ of, style }: { of: Mentioning; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const scroller = useRef<ScrollView>(null);
  const enter = useEnter(!useReducedMotion(), 0, duration.quick);
  return (
    <Animated.View style={[styles.over, { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }, style]} accessibilityLabel={t('mention.pick')} testID="mention-people">
      <ScrollView
        ref={scroller}
        // Right to left, the first of them stands at the right.
        onContentSizeChange={() => {
          if (dir.rtl) scroller.current?.scrollToEnd({ animated: false });
        }}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        style={ROOM.scroller}
        contentContainerStyle={[styles.row, ROOM.content, { flexDirection: dir.row }]}
      >
        <PressAtOnce>
          {of.people.map((person) => (
            <Pressable
              key={person.userId}
              onPress={() => of.choose(person)}
              accessibilityRole="button"
              accessibilityLabel={person.displayName ? `${person.displayName}, ${atHandle(person.username)}` : atHandle(person.username)}
              testID={`mention-pick-${person.userId}`}
              style={({ pressed }) => [styles.person, { flexDirection: dir.row, backgroundColor: colors.controlTrack }, dir.rtl ? styles.personRtl : null, pressed && heldDim]}
            >
              <Avatar name={person.displayName || person.username} size={FACE} photoUrl={person.avatarUrl} />
              {/* As it will stand in the words. */}
              <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} style={[styles.name, { color: colors.accentText }]}>
                {atHandle(person.username)}
              </Text>
            </Pressable>
          ))}
        </PressAtOnce>
      </ScrollView>
    </Animated.View>
  );
}

const FACE = 36;
const INSET = 4;
const ROOM = reachRoom(spacing.xs);

const styles = StyleSheet.create({
  over: { paddingVertical: spacing.sm },
  row: { flexGrow: 1, gap: spacing.sm, paddingHorizontal: layout.gutter },
  person: { alignItems: 'center', gap: spacing.sm, height: FACE + 2 * INSET, paddingLeft: INSET, paddingRight: spacing.md, borderRadius: radii.pill },
  personRtl: { paddingLeft: spacing.md, paddingRight: INSET },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
