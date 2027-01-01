/** What react-native-web hands out, as far as this file needs it. */
interface Views {
  VirtualizedList: { prototype: { componentWillUnmount: () => void } };
}

/**
 * react-native-web, whose scroll view tells of the last scroll once more 100 ms later, also when its page is gone by
 * then. A list would set a timer for it, which can outlive the test file and fail a run whose tests all passed; so one
 * that has been taken down sets none.
 */
export function withQuietLists<T>(views: T): T {
  const list = (views as unknown as Views).VirtualizedList.prototype;
  const unmount = list.componentWillUnmount;
  list.componentWillUnmount = function (this: { _scheduleCellsToRenderUpdate: () => void }) {
    unmount.call(this);
    this._scheduleCellsToRenderUpdate = () => undefined;
  };
  return views;
}
