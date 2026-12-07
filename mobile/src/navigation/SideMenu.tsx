import { createContext, useContext } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthContext';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { SettingsRow, SettingsSection } from '../settings/list';
import type { IconName } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { HeaderButton } from './HeaderButton';
import { useEdgePanel } from './edgePanel';
import { pageWidth } from '../theme/pageWidth';
import { atHandle } from '../profile/handle';

/**
 * How much of the screen the panel covers. The strip left over shows the app is still behind it, and a tap there closes
 * it.
 */
const WIDTH_RATIO = 0.84;

/** The picture heading the menu: a little larger than a row's, as a page's own subject is. */
const AVATAR = 48;

export interface MenuLink {
  key: string;
  labelKey: TranslationKey;
  icon: IconName;
  onPress: () => void;
  /** How many wait behind it (unopened gifts, friend requests), counted at the end of the row. */
  badge?: number;
}

export interface MenuGroup {
  /** Null for the first group, which needs no heading. */
  titleKey: TranslationKey | null;
  links: MenuLink[];
}

/**
 * The menu panel: the places with no tab of their own. It belongs to Profile and slides in over the app, on a scrim,
 * from the edge its button is on. Whose menu it is heads it, beside a close button, and its places stand on cards
 * laid out as Settings lays out its own, so the two read as one app. It moves with `useEdgePanel` (React Native's
 * `Animated` and `PanResponder`), shared with the new-message panel, so one panel needs no extra native dependencies.
 */
export function SideMenu({
  open,
  onClose,
  groups,
  side = 'start',
}: {
  open: boolean;
  onClose: () => void;
  groups: MenuGroup[];
  /** The edge it comes from: the side its button is on. Mirrored in a right-to-left language. */
  side?: 'start' | 'end';
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  // Which physical edge: the end is the right in a left-to-right language.
  const fromRight = (side === 'end') !== (dir.row === 'row-reverse');
  const sign = fromRight ? 1 : -1;
  const insets = useSafeAreaInsets();
  const width = Math.round(pageWidth() * WIDTH_RATIO);
  // The motion every edge panel shares: the interface spring, a drag to close, and Android's back.
  const { away, panHandlers } = useEdgePanel({ open, onClose, width, sign });

  const { user } = useAuth();
  const name = user?.displayName || user?.username || '';

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? 'box-none' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.scrim, opacity: away.interpolate({ inputRange: [0, width], outputRange: [1, 0], extrapolate: 'clamp' }) },
        ]}
        pointerEvents={open ? 'auto' : 'none'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        />
      </Animated.View>

      <Animated.View
        {...panHandlers}
        accessibilityViewIsModal={open}
        style={[
          styles.panel,
          fromRight ? styles.panelRight : styles.panelLeft,
          {
            width,
            backgroundColor: colors.background,
            paddingTop: insets.top + spacing.sm,
            paddingBottom: insets.bottom,
            transform: [{ translateX: away.interpolate({ inputRange: [0, 1], outputRange: [0, sign] }) }],
          },
        ]}
      >
        {/* Past the screen's edge, so a panel pulled further open shows more panel rather than a gap. */}
        <View pointerEvents="none" style={[styles.skirt, fromRight ? styles.skirtRight : styles.skirtLeft, { width, backgroundColor: colors.background }]} />

        <View style={[styles.head, { flexDirection: dir.row }]}>
          {/* Whose menu it is: their picture and name, as their profile shows them. */}
          <View style={[styles.who, { flexDirection: dir.row }]}>
            {user ? <Avatar name={name} size={AVATAR} photoUrl={ownAvatarUrl(user)} /> : null}
            <View style={styles.whoWords}>
              <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
                {name}
              </Text>
              {user?.displayName ? (
                <Text style={[styles.handle, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
                  {atHandle(user.username)}
                </Text>
              ) : null}
            </View>
          </View>
          <HeaderButton icon="close" label={t('common.close')} onPress={onClose} testID="side-menu-close" />
        </View>

        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {groups.map((group, i) => (
            <SettingsSection key={group.titleKey ?? 'group-' + i} title={group.titleKey ? t(group.titleKey) : undefined} first={i === 0}>
              {group.links.map((link) => (
                <SettingsRow
                  key={link.key}
                  icon={link.icon}
                  title={t(link.labelKey)}
                  badge={link.badge ? { count: link.badge, label: String(link.badge) } : undefined}
                  onPress={() => {
                    onClose();
                    link.onPress();
                  }}
                />
              ))}
            </SettingsSection>
          ))}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

/** Lets any screen open the panel without a callback: the tab shell owns the panel, since it must cover the tab bar. */
const OpenMenu = createContext<() => void>(() => {});

export const MenuProvider = OpenMenu.Provider;

/** Returns a function that opens the side panel, or a no-op outside the tabs. */
export function useOpenMenu(): () => void {
  return useContext(OpenMenu);
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
  panelLeft: { left: 0 },
  panelRight: { right: 0 },
  skirt: { position: 'absolute', top: 0, bottom: 0 },
  skirtLeft: { right: '100%' },
  skirtRight: { left: '100%' },
  // The name keeps the gutter the cards' words keep; the close button sits in the same gutter at the far end.
  head: { alignItems: 'center', gap: spacing.md, paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  who: { flex: 1, alignItems: 'center', gap: spacing.md },
  whoWords: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  handle: { fontSize: typography.sizes.text },
  body: { paddingBottom: spacing.xl },
});
