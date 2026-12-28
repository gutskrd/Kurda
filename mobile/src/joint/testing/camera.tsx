import { Pressable } from 'react-native';

/** The camera page, for component tests: only its way to the photos on the phone. */
export function PostCamera({ onLibrary }: { onLibrary: () => void }): React.JSX.Element {
  return <Pressable onPress={onLibrary} testID="camera-library" />;
}
