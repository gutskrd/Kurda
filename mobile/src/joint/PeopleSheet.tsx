import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { JOINT_PEOPLE_MAX, type JointFriend, type JointPerson, type PostVoice } from '@kurda/shared';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { describePostError } from '../composer/errors';
import { haptic } from '../feedback/haptics';
import { SpeakingFace } from '../feed/voice/VoiceFace';
import { usePostVoice } from '../feed/voice/usePostVoice';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import type { FriendSummary } from '../play/api';
import { FriendPicker } from '../play/FriendPicker';
import { Avatar } from '../profile/Avatar';
import { useReport } from '../reports/ask';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { Alert } from '../theme/Alert';
import { ActionMenu } from '../theme/ActionMenu';
import type { SheetAction } from '../theme/actionSheet';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { SheetSlot } from '../theme/SheetSlot';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { askOnto, friendsToAsk, takeOff, throwAway } from './api';
import { usePages, type Together } from './together';

/** Everybody on a board: where each of them is, going to them, hearing what they said on it, asking one more, and leaving or ending it. */

const FACE = 48;

/** Why a friend cannot be asked, as said under their name. */
export const CANNOT: Readonly<Record<NonNullable<JointFriend['no']>, TranslationKey>> = {
  not_friends: 'joint.friend.no',
  not_with_everyone: 'joint.friend.notAll',
  switch: 'joint.friend.no',
  full: 'joint.friend.no',
};
export const asFriend = ({ id, username, displayName, avatarUrl }: JointFriend): FriendSummary =>
  ({ userId: id, username, displayName, avatarUrl, online: false }) as FriendSummary;

export interface PeopleSheetProps {
  visible: boolean;
  boardId: string;
  people: readonly JointPerson[];
  pages: readonly { id: string }[];
  me: string;
  starter: string;
  here: Together;
  onClose: () => void;
  onPeople: (people: readonly JointPerson[]) => void;
  onPage: (page: string) => void;
  /** This person left it, or threw it away. */
  onGone: () => void;
}

export function PeopleSheet({ visible, boardId, people, pages, me, starter, here, onClose, onPeople, onPage, onGone }: PeopleSheetProps): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const where = usePages(here);
  const report = useReport();
  /** What is done once the sheet has slid off, so a question or a page never stands over it. */
  const then = useRef<(() => void) | null>(null);
  const after = (act: () => void): void => {
    then.current = act;
    onClose();
  };
  const [asking, setAsking] = useState(false);
  const mine = starter === me;
  const others = people.filter((person) => person.id !== me);

  const gone = async (work: Promise<{ ok: true } | { ok: false; error: Parameters<typeof describePostError>[0] }>, done: () => void): Promise<void> => {
    const res = await work;
    if (res.ok) done();
    else showNotice(describePostError(res.error, t));
  };
  const askThen = (title: string, note: string, yes: string, act: () => void): void =>
    Alert.alert(title, note, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: yes, style: 'destructive', onPress: act },
    ]);
  const takeOffAsk = (person: JointPerson): void =>
    after(() =>
      askThen(t('joint.takeOff.ask', { name: shownName(person) }), t('joint.takeOff.note'), t('common.remove'), () =>
        void gone(takeOff(client, boardId, person.id), () => onPeople(people.filter((one) => one.id !== person.id))),
      ),
    );
  const leave = (): void =>
    after(() =>
      mine
        ? askThen(t('joint.throw.ask'), t('joint.throw.note'), t('joint.throw'), () => void gone(throwAway(client, boardId), onGone))
        : askThen(t('joint.leave.ask'), t('joint.leave.note'), t('together.leaveYes'), () => void gone(takeOff(client, boardId, me), onGone)),
    );

  const lineOf = (person: JointPerson): string => {
    if (person.asked) return t('joint.people.asked');
    if (person.ready) return t('joint.people.ready');
    const at = pages.findIndex((page) => page.id === where.get(person.id));
    return at >= 0 ? t('joint.people.page', { n: formatNumber(at + 1, locale) }) : t('joint.people.away');
  };
  const actionsFor = (person: JointPerson): SheetAction[] => [
    ...(person.asked
      ? []
      : [
          {
            label: t('moderation.report'),
            symbol: 'flag',
            destructive: true,
            onPress: () => after(() => report({ target: { type: 'joint_part', part: person.part }, name: shownName(person), blockable: { userId: person.id, name: shownName(person) } })),
          },
        ]),
    ...(mine ? [{ label: t('common.remove'), symbol: 'person.badge.minus', destructive: true, onPress: () => takeOffAsk(person) }] : []),
  ];

  return (
    <SheetSlot
      onGone={() => {
        setAsking(false);
        const act = then.current;
        then.current = null;
        act?.();
      }}
    >
      {visible ? (
        <BottomSheet
          visible
          title={t(asking ? 'joint.people.add' : 'joint.people.title')}
          onBack={asking ? () => setAsking(false) : undefined}
          onClose={onClose}
          toEdge
          contentStyle={styles.sheet}
          testID="joint-people-sheet"
        >
          <SheetScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {asking ? (
              <AskOne
                boardId={boardId}
                onAsked={(now) => {
                  onPeople(now);
                  setAsking(false);
                }}
              />
            ) : (
              <>
                {others.map((person) => {
                  const page = where.get(person.id);
                  const actions = actionsFor(person);
                  return (
                    <View key={person.id} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.glassFill }]}>
                      {person.voice ? <Spoken person={person} voice={person.voice} /> : null}
                      <PressableScale
                        disabled={!page}
                        onPress={() => {
                          haptic('select');
                          onClose();
                          if (page) onPage(page);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !page }}
                        accessibilityLabel={`${shownName(person)}, ${lineOf(person)}`}
                        accessibilityHint={page ? t('joint.people.goTo', { name: shownName(person) }) : undefined}
                        style={[styles.who, { flexDirection: dir.row }]}
                        testID={`joint-person-${person.username}`}
                      >
                        {person.voice ? null : <Avatar name={shownName(person)} size={FACE} photoUrl={person.avatarUrl} style={!page && styles.away} />}
                        <View style={styles.words}>
                          <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                            {shownName(person)}
                          </Text>
                          <Text style={[styles.under, dir.text, { color: person.ready || page ? colors.accentText : colors.textSecondary }]}>{lineOf(person)}</Text>
                        </View>
                      </PressableScale>
                      {actions.length > 0 ? (
                        <ActionMenu title={shownName(person)} actions={actions} cancel={t('common.cancel')}>
                          {(open) => (
                            <PressableScale onPress={open} accessibilityRole="button" accessibilityLabel={t('moderation.moreAbout', { name: shownName(person) })} style={styles.more} testID={`joint-person-${person.username}-more`}>
                              <Icon name="more" size={24} color={colors.textSecondary} />
                            </PressableScale>
                          )}
                        </ActionMenu>
                      ) : null}
                    </View>
                  );
                })}
                {people.length < JOINT_PEOPLE_MAX ? <ClayButton label={t('joint.people.add')} icon="user-plus" variant="outline" size="large" onPress={() => setAsking(true)} testID="joint-ask" /> : null}
                <ClayButton label={t(mine ? 'joint.throw' : 'together.leaveYes')} icon={mine ? 'trash' : 'sign-out'} tone="danger" variant="outline" size="large" onPress={leave} testID="joint-leave" />
              </>
            )}
          </SheetScrollView>
        </BottomSheet>
      ) : null}
    </SheetSlot>
  );
}

/** The face of somebody who said something on it, to hear them by. */
function Spoken({ person, voice }: { person: JointPerson; voice: PostVoice }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const heard = usePostVoice([voice], NOW);
  return (
    <SpeakingFace
      speaker={{ id: person.id, name: shownName(person), photoUrl: person.avatarUrl, voice }}
      heard={heard}
      onPress={heard.press}
      look={{ ink: colors.textPrimary, glyph: colors.background }}
      size={FACE + 2 * spacing.xs}
      // As far in as the faces without a voice, whose room this ring takes.
      style={dir.rtl ? { marginRight: IN, marginLeft: -spacing.xs } : { marginLeft: IN, marginRight: -spacing.xs }}
      testID={`joint-person-${person.username}-voice`}
    />
  );
}
const NOW = {};
const IN = spacing.ms - spacing.xs;

/** One more friend to ask onto it, asked with a tap. */
function AskOne({ boardId, onAsked }: { boardId: string; onAsked: (people: readonly JointPerson[]) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const [friends, setFriends] = useState<readonly JointFriend[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void friendsToAsk(client, boardId).then((res) => {
      if (!live) return;
      if (res.ok) setFriends(res.data.people);
      else setFailed(describeError(res.error, t));
    });
    return () => {
      live = false;
    };
  }, [client, boardId, t, round]);
  const ask = async (id: string): Promise<void> => {
    if (asked) return;
    setAsked(id);
    const res = await askOnto(client, boardId, id);
    if (res.ok) {
      haptic('strike');
      onAsked(res.data.people);
      return;
    }
    setAsked(null);
    showNotice(describePostError(res.error, t));
  };
  const why = new Map((friends ?? []).flatMap(({ id, no }) => (no ? [[id, t(CANNOT[no])] as const] : [])));
  return (
    <FriendPicker
      friends={friends?.map(asFriend) ?? null}
      recentIds={[]}
      failed={failed}
      onRetry={() => {
        setFailed(null);
        setRound((n) => n + 1);
      }}
      picked={asked ? [asked] : []}
      onToggle={(id) => void ask(id)}
      single
      limit={1}
      cannot={(friend) => why.get(friend.userId) ?? null}
    />
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: 0 },
  body: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.sm },
  row: { alignItems: 'center', borderRadius: radii.lg },
  who: { flex: 1, alignItems: 'center', gap: spacing.ms, padding: spacing.ms, minHeight: FACE + 2 * spacing.ms },
  away: { opacity: 0.55 },
  words: { flex: 1, minWidth: 0 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  under: { fontSize: typography.sizes.text },
  more: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
