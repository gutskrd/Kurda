// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** An iPhone, whose VoiceOver reads no live regions and is told what changed instead. */
vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  return { ...web, Platform: { ...web.Platform, OS: 'ios' } };
});
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
import { AccessibilityInfo } from 'react-native';
import { act, cleanup } from '@testing-library/react';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { FeedbackFooter } from './FeedbackFooter';

const noop = (): void => undefined;
const props = { canCheck: true, submitting: false, onCheck: noop, onContinue: noop };

beforeEach(() => patchReactNativeWeb({ reduceMotion: true }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the verdict, with VoiceOver on an iPhone', () => {
  it('is read out as each answer is checked, and not before', async () => {
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const view = renderWithProviders(<FeedbackFooter feedback={null} {...props} />);
    await act(async () => undefined);
    expect(announce).not.toHaveBeenCalled();
    view.rerender(<FeedbackFooter feedback={{ verdict: 'correct', accepted: true }} {...props} />);
    await act(async () => undefined);
    expect(announce).toHaveBeenLastCalledWith('Correct');
    view.rerender(<FeedbackFooter feedback={{ verdict: 'wrong', accepted: false, correction: 'silav' }} {...props} />);
    await act(async () => undefined);
    expect(announce).toHaveBeenLastCalledWith('Not quite');
    expect(announce).toHaveBeenCalledTimes(2);
  });
});
