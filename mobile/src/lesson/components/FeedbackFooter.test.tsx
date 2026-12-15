// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
import { act, cleanup } from '@testing-library/react';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { FeedbackFooter } from './FeedbackFooter';

const noop = (): void => undefined;
const props = { canCheck: true, submitting: false, onCheck: noop, onContinue: noop };

beforeEach(() => patchReactNativeWeb({ reduceMotion: true }));
afterEach(() => cleanup());

describe('a hard one', () => {
  it('earns a line of its own when answered right, and none after a miss', async () => {
    const view = renderWithProviders(<FeedbackFooter feedback={{ verdict: 'correct', accepted: true }} hardWon {...props} />);
    await act(async () => undefined);
    expect(view.getByText('That was a hard one, and you got it.')).toBeTruthy();
    view.rerender(<FeedbackFooter feedback={{ verdict: 'wrong', accepted: false, correction: 'silav' }} {...props} />);
    await act(async () => undefined);
    expect(view.queryByText('That was a hard one, and you got it.')).toBeNull();
  });
});
