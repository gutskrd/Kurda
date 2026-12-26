import type { Ref } from 'react';
import {
  FlatList as NativeFlatList,
  ScrollView as NativeScrollView,
  SectionList as NativeSectionList,
  type FlatListProps,
  type ScrollViewProps,
  type SectionListProps,
} from 'react-native';

/**
 * What scrolls, with the buttons in it answering while the keyboard is up. The platform's own takes the first tap
 * outside a field to put the keyboard away, also from a sheet that belongs to the page, whose Save then needs two.
 * A tap on nothing still puts it away.
 */
const TAPS = 'handled';

export type ScrollView = NativeScrollView;
export function ScrollView(props: ScrollViewProps & { ref?: Ref<NativeScrollView> }): React.JSX.Element {
  return <NativeScrollView keyboardShouldPersistTaps={TAPS} {...props} />;
}

export type FlatList<Item = unknown> = NativeFlatList<Item>;
export function FlatList<Item>(props: FlatListProps<Item> & { ref?: Ref<NativeFlatList<Item>> }): React.JSX.Element {
  return <NativeFlatList keyboardShouldPersistTaps={TAPS} {...props} />;
}

export type SectionList<Item = unknown, Section = unknown> = NativeSectionList<Item, Section>;
export function SectionList<Item, Section>(props: SectionListProps<Item, Section> & { ref?: Ref<NativeSectionList<Item, Section>> }): React.JSX.Element {
  return <NativeSectionList keyboardShouldPersistTaps={TAPS} {...props} />;
}
