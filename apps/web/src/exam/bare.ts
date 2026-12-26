/** The timed test screen hides the app's menus. */
import { useEffect, useSyncExternalStore } from 'react';

let bare = false;
const listeners = new Set<() => void>();
const set = (value: boolean) => { bare = value; listeners.forEach(f => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useIsBare = () => useSyncExternalStore(subscribe, () => bare);
export function useBare() {
  useEffect(() => { set(true); return () => set(false); }, []);
}
