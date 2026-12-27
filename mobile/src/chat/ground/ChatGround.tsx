import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import { chatBackgroundPath, isReadyChatBackground, type ChatBackground, type ChatBackgroundLook } from '@kurda/shared';
import { assetUrl } from '../../api/env';
import { Picture } from '../../theme/Picture';
import { useTheme } from '../../theme/ThemeProvider';
import { radii, spacing } from '../../theme/tokens';

/**
 * What lies behind a chat's messages: the plain page, one of the ready-made pictures or somebody's own photo. It keeps
 * still while the messages move and the keyboard rises, and by night a little dark lies over it.
 */

/** The writing bar's height over the phone's own foot while one line stands in it. */
export const FOOT_AT_REST = 57;

const OnPicture = createContext(false);

/** Where a background's picture is; null for the plain page. */
export const groundUri = (ground: Pick<ChatBackground, 'look' | 'photo'> | null, small = false): string | null => {
  if (!ground) return null;
  if (ground.look === 'photo') return ground.photo;
  // One that a newer app put there is not known here.
  return isReadyChatBackground(ground.look) ? assetUrl(chatBackgroundPath(ground.look, small)) : null;
};

export function ChatGround({
  ground,
  foot,
  children,
}: {
  ground: ChatBackground | null;
  /** The height of the bar at rest, which the picture stands on. */
  foot: number;
  children: ReactNode;
}): React.JSX.Element {
  const { scheme } = useTheme();
  const uri = groundUri(ground);
  return (
    <OnPicture value={uri !== null}>
      <View style={styles.flex}>
        {ground && uri ? (
          <View style={[styles.behind, { bottom: foot }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="chat-ground">
            <Picture uri={uri} contentPosition={standsOnItsFoot(ground.look) ? 'bottom' : 'center'} style={styles.whole} fade />
            {scheme === 'dark' ? <View style={styles.night} /> : null}
          </View>
        ) : null}
        {children}
      </View>
    </OnPicture>
  );
}

/** A view has its ground at its foot and gives up some of its sky; a carpet, cloth or photo is held by its middle. */
const standsOnItsFoot = (look: ChatBackgroundLook): boolean => look !== 'photo' && !look.startsWith('made-kilima-') && look !== 'plus-qedife';

/** A solid plate for words that stand on the page itself, so that they can be read on a picture; null on the plain page. */
export function usePlate(): TextStyle | null {
  const { colors } = useTheme();
  const on = useContext(OnPicture);
  return on ? { backgroundColor: colors.surfaceRaised, borderRadius: radii.sm, paddingHorizontal: spacing.sm, overflow: 'hidden' } : null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  behind: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  whole: { width: '100%', height: '100%' },
  night: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,14,18,0.42)' },
});
