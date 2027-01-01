// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FlatList, Text } from 'react-native';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('a list scrolled just before its page is gone leaves no timer behind', () => {
  vi.useFakeTimers();
  render(<FlatList testID="list" data={Array.from({ length: 40 }, (_, i) => i)} renderItem={({ item }) => <Text>{String(item)}</Text>} />);
  vi.advanceTimersByTime(1000);
  fireEvent.scroll(screen.getByTestId('list'));
  cleanup();
  vi.advanceTimersByTime(101);
  expect(vi.getTimerCount()).toBe(0);
});
