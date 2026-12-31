import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { badgeDef } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useUserEvents } from '../realtime/useUserEvents';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { SHEET_RANK, useSheetTurn } from '../theme/sheetTurns';
import { spacing } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { BadgeMedal } from '../ranks/art';
import { Celebration } from '../ranks/Celebration';
import { FLECKS } from '../ranks/motion';
import { badgeTint } from '../ranks/tint';
import { getUnseenBadges, markBadgesSeen } from '../ranks/api';
import { ShareWin } from '../share/ShareWin';
import { badgeShare } from '../share/winText';
import { badgeLabel, badgeMeaning, badgeName, badgeTextKey, nextTierLine, tierLabel, unitWord } from './format';
import { setCelebrating } from './calm';
import { CelebrationGateContext, type CelebrationGate } from './celebrationGate';
import { enqueue, fromEvent, fromUnseen, highestFirst, seenId, without, type PendingBadge } from './queue';

const NONE: ReadonlySet<string> = new Set();
const FreshContext = createContext<ReadonlySet<string>>(NONE);

/**
 * Badges unlocked since the app opened, by key: those waiting at start and those earned while open, celebrated or
 * not. They count as new until the next launch, so the Badges page and profile showcase mark them "New" (NewChip)
 * without asking the server.
 */
export function useFreshBadges(): ReadonlySet<string> {
  return useContext(FreshContext);
}

/**
 * A pause between unlock and celebration, so a badge from the game that just ended does not jump ahead of that
 * game's result before it can hold it back.
 */
const SETTLE_MS = 1200;

/** Badges earned with the highest stand small under it; more than these are found as new on the Badges page. */
const MOST_BESIDE = 6;
const BESIDE = 56;

/**
 * Celebrates each badge once as it is earned: from `badge_unlocked` on the realtime connection, and from unlocks
 * not yet seen at launch. Those waiting share one page, the highest large and the others small under it, each only at
 * its highest tier, so several earned together are closed with one tap. Never while something holds them back, and
 * once up the page stays until it is closed; they are then marked seen on the server. A quiet Share
 * sits under the two ways on (share/ShareWin.tsx); sharing neither closes the moment nor marks the badge seen.
 */
export function BadgeCelebrationHost({ children }: { children: ReactNode }): React.JSX.Element {
  const { client } = useAuth();
  const [queue, setQueue] = useState<PendingBadge[]>([]);
  const [holds, setHolds] = useState(0);
  const [shown, setShown] = useState<readonly PendingBadge[]>([]);
  // Every badge that arrived new this session, kept after its celebration for the "New" chips.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(NONE);
  const seen = useRef(new Set<string>());
  // Unlocks earned while the app was open get the haptic as they are celebrated; ones waiting from before are only shown.
  const live = useRef(new Set<string>());

  const add = useCallback((items: PendingBadge[]) => {
    const known = items.filter((i) => badgeDef(i.key) !== undefined);
    setQueue((q) => enqueue(q, known, seen.current));
    setFresh((f) => {
      if (known.every((i) => f.has(i.key))) return f;
      const next = new Set(f);
      for (const i of known) next.add(i.key);
      return next;
    });
  }, []);

  useEffect(() => {
    let live = true;
    void getUnseenBadges(client).then((res) => {
      if (live && res.ok) add(res.data.unseen.map(fromUnseen));
    });
    return () => {
      live = false;
    };
  }, [client, add]);

  useUserEvents(
    useCallback(
      (event) => {
        if (event.type === 'badge_unlocked' && typeof event.key === 'string' && typeof event.tier === 'number') {
          const badge = fromEvent(event);
          live.current.add(seenId(badge));
          add([badge]);
        }
      },
      [add],
    ),
  );

  const held = holds > 0;
  // What was just earned, or just let go, waits a moment before it shows (see SETTLE_MS).
  useEffect(() => {
    if (queue.length === 0 || held || shown.length > 0) return;
    const id = setTimeout(() => setShown(highestFirst(queue)), SETTLE_MS);
    return () => clearTimeout(id);
  }, [queue, held, shown]);
  const [first, ...beside] = shown;
  const turn = useSheetTurn(SHEET_RANK.badges, shown.length > 0);

  const busy = held || queue.length > 0;
  useEffect(() => {
    setCelebrating(busy);
    return () => setCelebrating(false);
  }, [busy]);

  const gate = useMemo<CelebrationGate>(
    () => ({
      hold: () => {
        setHolds((h) => h + 1);
        let released = false;
        return () => {
          if (released) return;
          released = true;
          setHolds((h) => Math.max(0, h - 1));
        };
      },
    }),
    [],
  );

  const close = useCallback(() => {
    for (const one of shown) for (let tier = 1; tier <= one.tier; tier++) seen.current.add(seenId({ key: one.key, tier }));
    void markBadgesSeen(client, shown.map((one) => one.key));
    setQueue((q) => without(q, shown));
    setShown([]);
  }, [client, shown]);

  return (
    <CelebrationGateContext.Provider value={gate}>
      <FreshContext.Provider value={fresh}>
        {children}
        {first && turn ? (
          <BadgeMoment key={seenId(first)} badge={first} beside={beside} felt={shown.some((one) => live.current.has(seenId(one)))} onClose={close} />
        ) : null}
      </FreshContext.Provider>
    </CelebrationGateContext.Provider>
  );
}

function BadgeMoment({ badge, beside, felt, onClose }: {
  badge: PendingBadge;
  /** Earned with it, shown small under it. */
  beside: readonly PendingBadge[];
  felt: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const n = (v: number): string => formatNumber(v, locale);
  const def = badgeDef(badge.key)!;
  const tierCount = def.tiers.length;
  const name = badgeName(t, badge.key);
  const meaning = badgeMeaning(t, badge.key);
  const tierWords = tierCount > 1 && badge.tierKey ? tierLabel(t, badge.tierKey) : null;
  const kicker = beside.length > 0 ? t('badges.unlock.several') : badge.secret ? t('badges.unlock.secret') : badge.tier > 1 && tierCount > 1 ? t('badges.unlock.tierUp') : t('badges.unlock.title');
  const labelOf = (one: PendingBadge): string =>
    badgeLabel(t, { key: one.key, tier: one.tier, tierKey: one.tierKey, tierCount: badgeDef(one.key)!.tiers.length, hidden: false });
  const label = labelOf(badge);
  const [light, strong] = badgeTint(tierCount > 1 ? badge.tier : 3, 'dark');
  // What this tier took: "30 days", "25 wins" (a single badge has no number to name).
  const threshold = tierCount > 1 ? def.tiers[badge.tier - 1] : undefined;
  const reached = typeof threshold === 'number' ? `${n(threshold)} ${unitWord(t, def.unit, threshold)}` : null;
  // And the tier after it, so a new goal is in view the moment this one is won.
  const next = badge.secret ? null : nextTierLine(t, badge.key, badge.tier, n);
  return (
    <Celebration
      art={<BadgeMedal badgeKey={badge.key} tier={badge.tier} tierCount={tierCount} size={168} label={label} shine="once" />}
      flecks={FLECKS.badge}
      fleckColours={[light, strong, '#ffffff']}
      seed={badge.key.length * 97 + badge.tier}
      kicker={kicker}
      title={name}
      subtitle={[meaning, tierWords].filter(Boolean).join(' · ') || null}
      detail={reached}
      note={[t(badgeTextKey(badge.key, 'how')), next].filter(Boolean).join('\n')}
      announce={`${kicker}: ${[badge, ...beside].map(labelOf).join('. ')}`}
      beside={
        beside.length > 0 ? (
          <View style={[styles.beside, { flexDirection: dir.row }]} testID="badges-beside">
            {beside.slice(0, MOST_BESIDE).map((one) => (
              <BadgeMedal key={one.key} badgeKey={one.key} tier={one.tier} tierCount={badgeDef(one.key)!.tiers.length} size={BESIDE} label={labelOf(one)} />
            ))}
          </View>
        ) : null
      }
      onClose={onClose}
      felt={felt}
      actions={
        <>
          <ClayButton label={t('badges.unlock.continue')} tone="primary" size="large" onPress={onClose} />
          <ClayButton
            label={t('badges.unlock.see')}
            tone="neutral"
            size="large"
            onPress={() => {
              onClose();
              navigation.navigate('Badges');
            }}
          />
          {/* Under the ways on and quieter than either: the badge's name and the site's address, nothing about who earned it. */}
          <ShareWin text={badgeShare(t, locale, name)} testID="badge-share" />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  beside: { flexWrap: 'wrap', justifyContent: 'center', gap: spacing.ms, marginTop: spacing.md },
});
