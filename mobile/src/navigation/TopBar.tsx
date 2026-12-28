import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { PressAtOnce } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { fontScaleCap, layout, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { HeaderButton } from './HeaderButton';
import type { RootNavigation } from './rootStack';
import { useAuth } from '../auth/AuthContext';

/**
 * Search at the far end of a page's top, in the same corner on the tabs and pages to browse. It opens over the current
 * page, and Back returns there. Notifications are Activity, on Messages.
 */
export function GlobalActions(): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  // A child's profile has no search (family/ChildRoot).
  const { isChild } = useAuth();
  if (isChild) return null;
  return <HeaderButton icon="search" label={t('nav.search')} onPress={() => navigation.navigate('Search')} testID="top-search" />;
}

/**
 * The top of a tab: the tab's name (or `lead`) at the reading edge, then the tab's one `action` and search. The far
 * end is the same on every tab, but for the garden, which is played in and has no search; only the reading edge changes.
 *
 * `action` is the one thing this tab alone does (write a post, start a conversation, open the menu), in a disc of its
 * own. The name is the page's heading for a screen reader; where `lead` stands instead, the tab bar names the place.
 */
export function TabHeader({
  title,
  lead,
  action,
  ink,
  under = 0,
  search = true,
}: {
  /** The tab's name, large, at the reading edge. */
  title?: string;
  /** What stands at the reading edge instead of a name: Learn's streak, goal and purse. */
  lead?: ReactNode;
  action?: ReactNode;
  /** The name's colour where the header stands over a picture; the page's own ink otherwise. */
  ink?: string;
  /** Room kept under the name for a line the page lays there itself, in points: the garden's purse. */
  under?: number;
  /** Whether search stands at the far end: people and posts are looked for from every tab but the garden. */
  search?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const dir = useDirection();
  return (
    <PressAtOnce>
      {/* Only its words and buttons take a touch: the page lays its own things into the room kept `under` the name. */}
      <View pointerEvents="box-none" style={[styles.head, { paddingTop: insets.top + spacing.xs, flexDirection: dir.row }, under > 0 && styles.tall]}>
        {lead ? (
          <View style={[styles.lead, { flexDirection: dir.row }]}>{lead}</View>
        ) : (
          <View style={[styles.name, { marginBottom: under }]}>
            <Text
              style={[styles.title, dir.text, { color: ink ?? colors.textPrimary }]}
              numberOfLines={1}
              // One line beside the actions: grown without limit it would be cut off after a few letters.
              maxFontSizeMultiplier={fontScaleCap.heading}
              // A long name ("الملف الشخصي" beside the menu at 320pt, any name on a folded phone's cover screen) is set smaller
              // rather than cut, down to the text size.
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              accessibilityRole="header"
            >
              {title}
            </Text>
          </View>
        )}
        {action ?? null}
        {search ? <GlobalActions /> : null}
      </View>
    </PressAtOnce>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingBottom: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  // With a line under the name the actions stay where they are on every other tab.
  tall: { alignItems: 'flex-start' },
  // The name takes the room, pushing the actions to the far end.
  name: { flex: 1, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  title: display(typography.sizes.title),
  lead: { flex: 1, alignItems: 'center' },
});
