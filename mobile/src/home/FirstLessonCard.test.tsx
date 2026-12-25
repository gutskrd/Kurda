// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { memoryStore } from '../keyboard/deviceStore';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { FirstLessonCard } from './FirstLessonCard';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

describe('the invitation to a first lesson', () => {
  it('shows the three before their kilim where it stands tall', async () => {
    const onStart = vi.fn();
    renderWithProviders(<FirstLessonCard tall store={memoryStore()} onStart={onStart} />);
    const picture = await screen.findByTestId('first-lesson-picture');
    expect(picture.querySelector('img')).toBeTruthy();
    fireEvent.click(screen.getByTestId('first-lesson-go'));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('has Hevalo at his window beside the words where it is low', async () => {
    renderWithProviders(<FirstLessonCard store={memoryStore()} onStart={vi.fn()} />);
    expect(await screen.findByTestId('first-lesson-go')).toBeTruthy();
    expect(screen.queryByTestId('first-lesson-picture')).toBeNull();
  });
});
