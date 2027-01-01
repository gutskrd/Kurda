'use no memo'; // These hand on what they are given, which leaves nothing to remember.
import { memo, useMemo, type ReactElement, type Ref } from 'react';
import {
  FlatList as NativeFlatList,
  ScrollView as NativeScrollView,
  SectionList as NativeSectionList,
  StyleSheet,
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

/**
 * A row that scrolls sideways is as tall as what it holds. The platform's own takes all the height its page has left,
 * on a phone though not in a browser, and pushes what follows it off the screen. Pages turned sideways still fill, and so
 * does a row that says itself how it grows: beside its `flex: 1`, a phone would take this for its size and draw it flat.
 */
const ROW = { flexGrow: 0 } as const;
const rowOf = ({ horizontal, pagingEnabled, style }: ScrollViewProps): ScrollViewProps['style'] => {
  if (!horizontal || pagingEnabled) return style;
  const own = StyleSheet.flatten(style);
  return own?.flex !== undefined || own?.flexGrow !== undefined ? style : [ROW, style];
};

export type ScrollView = NativeScrollView;
export function ScrollView(props: ScrollViewProps & { ref?: Ref<NativeScrollView> }): React.JSX.Element {
  return <NativeScrollView keyboardShouldPersistTaps={TAPS} {...props} style={rowOf(props)} />;
}

interface RowInfo {
  item: unknown;
  index: number;
  section?: unknown;
}
interface ListRowProps {
  info: RowInfo;
  draw: (info: never) => ReactElement | null;
  extra: unknown;
}

/**
 * One row of a list. The platform's list draws every row it holds again each time a scroll brings a new one or the next
 * page arrives; here a row stays as it is until its own item, its place or the way it is drawn changes.
 */
const ListRow = memo(
  function ListRow({ info, draw }: ListRowProps): ReactElement | null {
    return draw(info as never);
  },
  (was, is) =>
    was.draw === is.draw && was.extra === is.extra && was.info.item === is.info.item && was.info.index === is.info.index && was.info.section === is.info.section,
);

/** A list's `renderItem` with each row held still, the same one for as long as the list's own and its `extraData` are. */
function useStillRows<Draw extends ((info: never) => ReactElement | null) | null | undefined>(draw: Draw, extra: unknown): Draw {
  return useMemo(() => (draw ? (((info: RowInfo) => <ListRow info={info} draw={draw} extra={extra} />) as unknown as Draw) : draw), [draw, extra]);
}

export type FlatList<Item = unknown> = NativeFlatList<Item>;
export function FlatList<Item>(props: FlatListProps<Item> & { ref?: Ref<NativeFlatList<Item>> }): React.JSX.Element {
  const row = useStillRows(props.renderItem, props.extraData);
  return <NativeFlatList keyboardShouldPersistTaps={TAPS} {...props} renderItem={row} style={rowOf(props)} />;
}

export type SectionList<Item = unknown, Section = unknown> = NativeSectionList<Item, Section>;
export function SectionList<Item, Section>(props: SectionListProps<Item, Section> & { ref?: Ref<NativeSectionList<Item, Section>> }): React.JSX.Element {
  const row = useStillRows(props.renderItem, props.extraData);
  return <NativeSectionList keyboardShouldPersistTaps={TAPS} {...props} renderItem={row} />;
}
