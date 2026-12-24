import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { radii, typography } from '../theme/tokens';
import { PAIRING_CODE_LENGTH, formatPairingCode, normalizePairingCode, westernDigits } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import type { FlowStep } from '../auth/guide/StepFlow';
import { useI18n } from '../i18n/I18nContext';
import { SkyFlow } from '../welcome/SkySheet';
import { SKY_GREEN } from '../welcome/SkyParts';

/**
 * "My parent gave me a code": a child's own phone signing in with the eight digits their parent's phone shows, shown in
 * two groups of four as on that phone; a pasted code's space or hyphen is ignored. Nothing else is asked: no name,
 * address or password. A wrong or old code says to ask for a new one. On the welcome's evening sky, as the rest of the
 * way in is.
 */
export function ChildCodeScreen({ onBack }: { onBack: () => void }): React.JSX.Element {
  const { childSignIn } = useAuth();
  const { t } = useI18n();
  const [typed, setTyped] = useState('');
  const code = normalizePairingCode(typed);
  const field = useRef<TextInput>(null);

  const steps: FlowStep[] = [
    {
      key: 'child',
      question: t('child.code.title'),
      says: t('child.code.lead'),
      action: t('child.code.go'),
      ready: Boolean(code),
      commit: async () => {
        if (!code) return { ok: false, error: null };
        const failed = await childSignIn(code);
        if (!failed) return { ok: true };
        return { ok: false, error: failed.code === 'PAIRING_CODE_INVALID' ? t('child.code.invalid') : failed.message };
      },
      render: (tools) => (
        <View style={styles.body}>
          <TextInput
            ref={field}
            value={formatPairingCode(typed)}
            onChangeText={(text) => {
              setTyped(westernDigits(text).replace(/\D/g, '').slice(0, PAIRING_CODE_LENGTH));
              tools.edited();
            }}
            onSubmitEditing={tools.submit}
            editable={!tools.busy}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            // room for a pasted code with its space or hyphen, which the digits are read out of
            maxLength={PAIRING_CODE_LENGTH * 2}
            accessibilityLabel={t('child.code.label')}
            selectionColor={SKY_GREEN}
            cursorColor={SKY_GREEN}
            testID="child-code-input"
            style={[styles.field, tools.error ? styles.fieldWrong : null]}
          />
          {tools.error ? null : <Text style={styles.hint}>{t('child.code.hint')}</Text>}
        </View>
      ),
    },
  ];
  return <SkyFlow steps={steps} progress={false} onFinish={() => undefined} onExit={onBack} testID="child-code-flow" />;
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  field: {
    minHeight: MIN_TOUCH_TARGET + 20,
    borderRadius: radii.xl,
    paddingHorizontal: 16,
    fontSize: typography.sizes.title,
    fontWeight: '600',
    letterSpacing: 8,
    textAlign: 'center',
    color: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.08)',
    boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)',
  },
  fieldWrong: { boxShadow: 'inset 0 0 0 1.5px #ffb4a8' },
  hint: { fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.55)', textAlign: 'center' },
});
