// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../auth/guide/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));

import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { SkyFlow } from './SkySheet';
import { WelcomeWorld } from './world';

/* The round sign over the questions on the evening sky: a colour and a glyph for each, and Kurdistan's flag over which Kurdish to learn. */

function Flow({ initialStep }: { initialStep?: string }) {
  return (
    <WelcomeWorld opened>
      <SkyFlow
        steps={[
          { key: 'dialect', question: 'Which Kurdish?', says: 'Choose one.', render: () => null },
          { key: 'for', question: 'Who is it for?', says: 'Tell me.', render: () => null },
        ]}
        initialStep={initialStep}
        onFinish={() => undefined}
      />
    </WelcomeWorld>
  );
}

beforeEach(() => patchReactNativeWeb({ reduceMotion: true }));
afterEach(() => cleanup());

describe('the sign over the sky’s questions', () => {
  it('asks which Kurdish to learn under Kurdistan’s flag, cropped to the round sign', () => {
    renderWithProviders(<Flow />);
    const flag = screen.getByTestId('sign-picture').querySelector('svg')!;
    expect(flag.getAttribute('data-markup')).toContain('#ED2024');
    expect(flag.getAttribute('data-markup')).toContain('viewBox="85.5 0 342 342"');
  });

  it('keeps a colour and a glyph for the other questions', () => {
    renderWithProviders(<Flow initialStep="for" />);
    expect(screen.queryByTestId('sign-picture')).toBeNull();
  });
});
