import { Image, type ImageSourcePropType } from 'react-native';
import type { GardenLight } from '@kurda/shared';
import { lightOn } from './light';

/** Laid down and painted over, never touched or read on its own. */
export const UNSEEN = { pointerEvents: 'none' as const, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/** A still picture with the hour's light laid over exactly what is painted, and nothing round it. */
export function Lit({ source, style, light, testID }: { source: ImageSourcePropType; style: object; light: GardenLight | null; testID?: string }): React.JSX.Element {
  return (
    <>
      <Image {...UNSEEN} source={source} style={style} testID={testID} />
      {light ? <Image {...UNSEEN} source={source} style={[style, lightOn('multiply', light.alpha)]} tintColor={light.color} /> : null}
    </>
  );
}
