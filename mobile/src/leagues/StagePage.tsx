import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Modal } from '../theme/Modal';
import { MomentBody } from '../theme/MomentBody';
import { ReachReset } from '../theme/Pressable';
import { spacing } from '../theme/tokens';
import { FullStage } from './Stage';

/** A moment on the rankings' green, filling the screen: a badge earned, a league's week over. */
export function StagePage({ onClose, ways, children }: {
  onClose: () => void;
  /** The buttons; one of them continues. */
  ways: ReactNode;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Drawn over the page, not beside its controls: their groups' caps stop here. */}
      <ReachReset>
        <FullStage style={styles.fill}>
          {/* Light at the top over the green, whatever the app's own scheme. */}
          <StatusBar style="light" />
          <MomentBody ways={ways} waysStyle={styles.ways}>
            {children}
          </MomentBody>
        </FullStage>
      </ReachReset>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  ways: { marginTop: spacing.xl },
});
