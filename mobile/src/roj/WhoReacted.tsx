import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { MessageMark } from '@kurda/shared';
import { describeError } from '../api/errors';
import type { ApiResult } from '../api/types';
import { formatCompact, formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { ReportSheet } from '../reports/ReportSheet';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Loading } from '../theme/Loading';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { FaceRound } from './FaceRound';
import { RojFacesSheet, personName, type FacesOpen, type Reactor } from './RojFaces';
import { SeenLine, type RojAction } from './RojSheets';

export interface Reactors {
  marks: readonly { reaction: MessageMark; count: number }[];
  people: readonly Reactor[];
}

/**
 * Who reacted to a post or a chat message: how often each reaction was given, and under it the people this reader is told
 * about. A face opens large, to report it, or to take it off where that is the reader's to do.
 */
export function WhoReacted({
  open,
  read: readOnce,
  mayTakeOff,
  onTakeOff,
  onClose,
  testID,
}: {
  open: boolean;
  read: () => Promise<ApiResult<Reactors>>;
  mayTakeOff: (person: Reactor) => boolean;
  onTakeOff: (person: Reactor) => void;
  onClose: () => void;
  testID: string;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const [read, setRead] = useState<Reactors | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [looking, setLooking] = useState<FacesOpen | null>(null);
  const [reporting, setReporting] = useState<{ faceId: string; person: Reactor } | null>(null);

  const readAll = useCallback(async (): Promise<void> => {
    setFailed(null);
    const res = await readOnce();
    if (res.ok) setRead(res.data);
    else setFailed(describeError(res.error, t));
  }, [readOnce, t]);
  useEffect(() => {
    if (open) void readAll();
  }, [open, readAll]);

  const takeOff = (from: FacesOpen, person: Reactor): void => {
    const people = from.people.filter((p) => p !== person);
    setLooking(people.length > 0 ? { ...from, people, at: Math.min(from.at, people.length - 1) } : null);
    onTakeOff(person);
  };
  const shown = looking?.people[looking.at] ?? null;
  const faceId = shown?.reacted?.faceId;
  const actions: RojAction[] =
    looking && shown
      ? [
          ...(mayTakeOff(shown) ? [{ key: 'off', icon: 'close', label: t('roj.face.takeOff'), onPress: () => takeOff(looking, shown) } as const] : []),
          ...(faceId
            ? [
                {
                  key: 'report',
                  icon: 'flag',
                  label: t('moderation.report'),
                  destructive: true,
                  onPress: () => {
                    setLooking(null);
                    setReporting({ faceId, person: shown });
                  },
                } as const,
              ]
            : []),
        ]
      : [];

  return (
    <>
      <BottomSheet visible={open} onClose={onClose} title={t('chat.reactions.label')} icon="smiley" contentStyle={styles.flush} testID={testID}>
        <SheetScrollView contentContainerStyle={styles.list}>
          {read === null ? (
            failed ? (
              <View style={styles.middle}>
                <Text style={[styles.soft, { color: colors.textSecondary }]}>{failed}</Text>
                <ClayButton label={t('common.retry')} onPress={() => void readAll()} />
              </View>
            ) : (
              <Loading style={styles.middle} />
            )
          ) : (
            <>
              <View style={[styles.marks, { flexDirection: dir.row }]}>
                {read.marks.map(({ reaction, count }) => (
                  <Given key={reaction} mark={reaction} count={formatCompact(count, locale)} said={formatNumber(count, locale)} />
                ))}
              </View>
              {read.people.map((p, i) => (
                <SeenLine
                  key={p.user.id}
                  person={p}
                  onPerson={() => {
                    onClose();
                    navigation.navigate('UserProfile', { userId: p.user.id });
                  }}
                  onFace={() => {
                    onClose();
                    setLooking({ itemId: testID, people: read.people, at: i });
                  }}
                />
              ))}
            </>
          )}
        </SheetScrollView>
      </BottomSheet>
      <RojFacesSheet open={looking} onAt={(at) => setLooking((was) => was && { ...was, at })} actions={actions} onClose={() => setLooking(null)} />
      {reporting ? (
        <ReportSheet
          visible
          target={{ type: 'roj_face', faceId: reporting.faceId }}
          blockable={{ userId: reporting.person.user.id, name: personName(reporting.person) }}
          onClose={() => setReporting(null)}
        />
      ) : null}
    </>
  );
}

/** One reaction and how often it was given. */
function Given({ mark, count, said }: { mark: MessageMark; count: string; said: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.given, { flexDirection: dir.row }]} accessible accessibilityLabel={`${mark} ${said}`}>
      <FaceRound mark={mark} face={null} size={MARK} ground="none" ink={colors.textPrimary} />
      <Text style={[styles.count, { color: colors.textPrimary }]}>{count}</Text>
    </View>
  );
}

const MARK = 36;

const styles = StyleSheet.create({
  flush: { paddingHorizontal: 0 },
  list: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md },
  middle: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.xl },
  soft: { fontSize: typography.sizes.text, textAlign: 'center' },
  marks: { flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs, paddingBottom: spacing.sm },
  given: { alignItems: 'center', gap: spacing.xs },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
