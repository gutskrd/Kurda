// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
const given = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock('react-native', async () => {
  const rn = (await import('react-native-web')) as unknown as Record<string, unknown>;
  const { createElement, Fragment } = await import('react');
  const RefreshControl = (props: { children?: React.ReactNode }) => {
    given.push(props);
    return createElement(Fragment, null, props.children);
  };
  return { ...rn, RefreshControl };
});
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { PALETTES } from './palette';
import { RefreshControl } from './RefreshControl';
import { Text } from './Text';

afterEach(() => {
  cleanup();
  given.length = 0;
});

it('has a colour for an iPhone’s lines and two for Android’s ring and its ground', () => {
  renderWithProviders(<RefreshControl refreshing={false} />);
  const { textSecondary, accent, surfaceRaised } = PALETTES.dark;
  expect(given.at(-1)).toMatchObject({ tintColor: textSecondary, colors: [accent], progressBackgroundColor: surfaceRaised });
});

it('takes a page’s own colour on both phones', () => {
  renderWithProviders(<RefreshControl refreshing tintColor="#FDFEFE" />);
  expect(given.at(-1)).toMatchObject({ refreshing: true, tintColor: '#FDFEFE', colors: ['#FDFEFE'] });
});

it('passes on the page Android’s scroller puts inside it', () => {
  const style = { flex: 1 };
  renderWithProviders(
    <RefreshControl refreshing={false} style={style}>
      <Text>Rûpel</Text>
    </RefreshControl>,
  );
  expect(screen.getByText('Rûpel')).toBeTruthy();
  expect(given.at(-1)?.style).toBe(style);
});
