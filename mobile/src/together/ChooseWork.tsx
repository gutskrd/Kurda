/** The two things a circle chooses between, as pictures: one tap picks one, and another tap changes it until the building starts. */
import { StyleSheet, View } from 'react-native';
import type { CircleWorkKey, TogetherPerson, TogetherWork } from '@kurda/shared';
import { kindNamed } from '../garden/names';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { pressedDim } from '../theme/motion';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { WorkWhole } from './WorkArt';

/** A chooser's face under what they chose. */
const FACE = 28;

export function ChooseWork({
  work,
  people,
  mine,
  width,
  onChoose,
}: {
  work: TogetherWork;
  people: readonly TogetherPerson[];
  /** what this learner has chosen, shown before the server has it */
  mine: CircleWorkKey | null;
  width: number;
  onChoose: (kind: CircleWorkKey) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const picture = Math.floor((width - spacing.sm) / 2) - spacing.ms * 2;
  const chose = (kind: CircleWorkKey): TogetherPerson[] => people.filter((p) => (p.you ? mine : work.choices.find((c) => c.id === p.id)?.kind) === kind);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('together.work.ask')} style={[styles.pair, { flexDirection: dir.row }]}>
      <ReachGroup gap={spacing.sm}>
        {work.offers.map((kind) => {
          const on = mine === kind;
          const { name, meaning } = kindNamed(t, kind);
          const by = chose(kind);
          const names = by.map((p) => (p.you ? t('together.you') : p.name)).join(', ');
          return (
            <Pressable
              key={kind}
              onPress={() => onChoose(kind)}
              haptic={false}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={[name, meaning, by.length > 0 ? t('together.work.pickedBy', { names }) : null].filter(Boolean).join(', ')}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: on ? colors.chosenFill : colors.controlTrack, borderColor: on ? colors.chosenEdge : 'transparent', opacity: pressed ? pressedDim : 1 },
              ]}
              testID={`together-choose-${kind}`}
            >
              <WorkWhole kind={kind} beside={work.offers} width={picture} />
              <Text style={[styles.name, { color: on ? colors.chosenInk : colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                {name}
              </Text>
              {meaning ? (
                <Text style={[styles.meaning, { color: on ? colors.chosenInk : colors.textSecondary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                  {meaning}
                </Text>
              ) : null}
              <View style={[styles.faces, { flexDirection: dir.row }]}>
                {by.map((p) => (
                  <Avatar key={p.id} name={p.name} size={FACE} photoUrl={p.avatarUrl} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </ReachGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { gap: spacing.sm },
  tile: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.sm, paddingVertical: spacing.ms, borderRadius: radii.lg, borderWidth: 2 },
  name: { marginTop: spacing.xs, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  meaning: { fontSize: typography.sizes.text, textAlign: 'center' },
  // The room for the faces is there before anyone has chosen, so a choice never moves the pictures.
  faces: { minHeight: FACE, marginTop: spacing.xs, gap: spacing.xs, justifyContent: 'center' },
});
