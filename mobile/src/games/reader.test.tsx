// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { cleanup, screen } from '@testing-library/react';
import { Text } from '../theme/Text';
import { renderWithProviders } from '../reports/testing/harness';
import { testAuth } from '../reports/testing/auth';
import { useReader } from './reader';

const Languages = (): React.JSX.Element => <Text>{useReader().join(' then ')}</Text>;
const user = testAuth.user;

afterEach(() => {
  cleanup();
  testAuth.user = user;
});

describe('useReader', () => {
  it('is the app’s language alone for a learner who learns through it', () => {
    testAuth.user = { ...user, lessonLang: 'en' };
    renderWithProviders(<Languages />);
    expect(screen.getByText('en')).toBeTruthy();
  });

  it('adds the language a learner learns through when it is another', () => {
    testAuth.user = { ...user, lessonLang: 'tr' };
    renderWithProviders(<Languages />);
    expect(screen.getByText('en then tr')).toBeTruthy();
  });
});
