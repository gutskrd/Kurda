// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { MarkdownView } from './MarkdownView';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

/* A tip told by the characters reads as their cards; any other note as written. */

describe('MarkdownView', () => {
  it('draws a character’s card with their name, their line and the examples', () => {
    renderWithProviders(<MarkdownView source={'**Hamo:** For “my name”, say “name of me”.\n\n- **Nav==ê== min Hamo ye.** My name is Hamo.'} lang="en" />);
    expect(screen.getByText('Hamo')).toBeTruthy();
    expect(screen.getByText('For “my name”, say “name of me”.')).toBeTruthy();
    expect(screen.getByText('ê')).toBeTruthy();
    expect(screen.getByText('My name is Hamo.')).toBeTruthy();
    expect(screen.queryByText('**Hamo:**')).toBeNull();
  });

  it('names each card’s character as the note’s language writes the name, its Kurdish as it is', () => {
    renderWithProviders(<MarkdownView source={'**Hamo:** بۆ «ناوی من».\n\n- **Nav==ê== min Hamo ye.** ناوی من حەمۆیە.'} lang="ckb" />);
    expect(screen.getByText('حەمۆ')).toBeTruthy();
    expect(screen.queryByText('Hamo')).toBeNull();
    expect(screen.getByText('ê')).toBeTruthy();
  });

  it('draws any other note as its paragraphs and lists', () => {
    renderWithProviders(<MarkdownView source={'**Ez baş im.** I am well.\n\n- one'} />);
    expect(screen.getByText('Ez baş im.')).toBeTruthy();
    expect(screen.getByText('•')).toBeTruthy();
  });
});
