import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { MIN_SIGNUP_AGE, type SignupRefusal } from '@kurda/shared';
import { Text } from '../../theme/Text';
import { fontScaleCap, radii } from '../../theme/tokens';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { useDirection } from '../../reports/direction';
import type { AgeStopKind } from '../../auth/birthMonth';
import { ChildCodeScreen } from '../../family/ChildCodeScreen';
import { LEGAL_URLS } from '../../legal/links';
import type { FlowStep } from '../../auth/guide/StepFlow';
import { Pill } from '../../welcome/Pill';
import { SkyFlow } from '../../welcome/SkySheet';
import { SKY_GREEN } from '../../welcome/SkyParts';
import { PLAIN_AGE_LINE } from '../../auth/ageStop';

/** The three things a parent does, in order; the menu names come from the app's own words, so they match on the parent's phone. */
const STEPS: readonly TranslationKey[] = ['age.parent.step.signIn', 'age.parent.step.add', 'age.parent.step.code'];

/**
 * What someone too young for an account sees instead, on the welcome's evening sky: why there is no account, and how a
 * parent makes them a child profile, with a message to send that parent and the way in with the code they get back.
 * Where a country sets the age above 13 the screen names it (`line`), and where no child profile covers the years
 * between, it leaves the parent's steps out. There is deliberately no way back to the age question, which would only
 * invite a different year; the screen comes back each time the app opens while the phone remembers the stop
 * (auth/ageStop.ts). Nothing is asked of the child, and the message is sent by the child's own choice of app and person.
 */
export function AgeStopScreen({ kind, line = PLAIN_AGE_LINE }: { kind: AgeStopKind; line?: SignupRefusal }): React.JSX.Element {
  const [pairing, setPairing] = useState(false);
  // A parent's code is the way for a child: its screen comes back here, never to the sign-up it stopped.
  if (pairing) return <ChildCodeScreen onBack={() => setPairing(false)} />;
  return <AskParent kind={kind} line={line} onCode={() => setPairing(true)} />;
}

function AskParent({ kind, line, onCode }: { kind: AgeStopKind; line: SignupRefusal; onCode: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const menu = { settings: t('settings.title'), family: t('family.title'), add: t('family.addChild') };

  const share = (): void => {
    void Share.share({ message: t('age.parent.shareMessage', { ...menu, link: LEGAL_URLS.childProfiles }) }).catch(() => undefined);
  };

  // A country that asks more than 13 names its age; where no child profile covers the years between, only the reason stays.
  const here = line.minimumAge > MIN_SIGNUP_AGE;
  const says =
    kind === 'closed'
      ? t('age.stop.closed')
      : !here
        ? t('age.parent.lead')
        : t(line.parentMakes ? 'age.here.refusedParent' : 'age.here.refused', { age: line.minimumAge });

  const steps: FlowStep[] = [
    {
      key: 'parent',
      question: line.parentMakes ? t('age.parent.title') : t('age.here.title'),
      says,
      // The two ways on are the page's own: there is nothing to answer here.
      choices: true,
      render: () => (
        <View>
          {/* The parent's way in, only where a child profile covers this age. */}
          {line.parentMakes ? (
            <>
              <Text style={[styles.how, dir.text]} accessibilityRole="header">
                {t('age.parent.how')}
              </Text>
              <View style={styles.steps} accessibilityRole="list">
                {STEPS.map((step, i) => (
                  <View key={step} style={[styles.step, { flexDirection: dir.row }]} accessibilityRole="text">
                    <View style={styles.number}>
                      <Text style={styles.numberText} maxFontSizeMultiplier={fontScaleCap.fixedBox}>{i + 1}</Text>
                    </View>
                    <Text style={[styles.stepText, dir.text]}>{t(step, menu)}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.actions}>
                <Pill label={t('age.parent.share')} onPress={share} testID="ask-parent-share" />
                <Pill label={t('child.code.title')} tone="glass" felt onPress={onCode} testID="ask-parent-code" />
              </View>
            </>
          ) : null}
          {kind === 'refused' ? (
            <Text style={styles.kept} accessibilityLiveRegion="polite">
              {t('age.parent.nothingKept')}
            </Text>
          ) : null}
        </View>
      ),
    },
  ];
  // No way back: the age question would only invite a different year.
  return <SkyFlow steps={steps} progress={false} onFinish={() => undefined} testID="ask-parent" />;
}

const styles = StyleSheet.create({
  how: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  steps: { gap: 14, marginTop: 14 },
  step: { alignItems: 'flex-start', gap: 12 },
  number: { width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  numberText: { fontSize: 14, fontWeight: '700', color: SKY_GREEN },
  stepText: { flex: 1, fontSize: 15, lineHeight: 22, paddingTop: 3, color: 'rgba(255,255,255,0.72)' },
  actions: { gap: 10, marginTop: 28 },
  kept: { fontSize: 14, lineHeight: 21, marginTop: 16, textAlign: 'center', color: 'rgba(255,255,255,0.6)' },
});
