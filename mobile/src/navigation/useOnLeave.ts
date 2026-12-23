import { useContext, useEffect, useEffectEvent } from 'react';
// The core package, as in a11y/useMotionAlive: the native entry pulls in modules component tests cannot load.
import { NavigationContext } from '@react-navigation/core';

/** Calls `leave` when another page comes in front of the one this stands on, by a link or a notification included. */
export function useOnLeave(leave: () => void): void {
  const navigation = useContext(NavigationContext);
  const left = useEffectEvent(leave);
  useEffect(() => navigation?.addListener('blur', () => left()), [navigation]);
}
