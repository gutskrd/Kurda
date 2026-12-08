import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Whether this screen is the one in front, kept in a ref for event handlers: false while another screen is pushed over
 * it, such as a profile opened from a conversation, so what arrives there is not heard from underneath.
 */
export function useInFront(): { readonly current: boolean } {
  const inFront = useRef(true);
  useFocusEffect(
    useCallback(() => {
      inFront.current = true;
      return () => {
        inFront.current = false;
      };
    }, []),
  );
  return inFront;
}
