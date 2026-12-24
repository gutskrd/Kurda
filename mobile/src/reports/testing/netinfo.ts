/**
 * @react-native-community/netinfo for component tests: online, told to a listener at once, until a test takes the
 * connection away (`goOffline`) or gives it back. `AsyncBoundary` reads it to tell "offline" from "the server said no".
 */
type Listener = (state: { isConnected: boolean | null }) => void;

let connected = true;
const listeners = new Set<Listener>();
const turn = (to: boolean): void => {
  connected = to;
  for (const listener of listeners) listener({ isConnected: to });
};
export const goOffline = (): void => turn(false);
export const goOnline = (): void => turn(true);

const NetInfo = {
  addEventListener(listener: Listener): () => void {
    listeners.add(listener);
    listener({ isConnected: connected });
    return () => {
      listeners.delete(listener);
    };
  },
  async fetch(): Promise<{ isConnected: boolean }> {
    return { isConnected: connected };
  },
};

export default NetInfo;
