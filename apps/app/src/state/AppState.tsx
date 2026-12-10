import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type Dispatch, type ReactNode } from 'react';
import type { A11yStorage } from './deviceA11y.ts';
import type { DefaultModeStorage } from './deviceDefaultMode.ts';
import type { FavoritesStorage } from './favoritesStorage.ts';
import { appReducer, INITIAL_STATE, type Action, type AppState, type Tab } from './model.ts';
/**
 * App state lives in a tiny external store (same reducer). Components subscribe to what they read: `useAppSelector`
 * re-renders only when the selected value changes, so switching tabs does not re-render screens that never read `tab`.
 * `useAppState()` keeps its old shape (whole state + actions) for screens that read several fields.
 */
export interface AppStore {
  get: () => AppState;
  dispatch: Dispatch<Action>;
  subscribe: (listener: () => void) => () => void;
}
type Store = AppStore;
/** A store outside React (tests pass one to `AppStateProvider` to read state after a press). */
export function createAppStore(initial: AppState = INITIAL_STATE): AppStore { return createStore(initial); }
function createStore(initial: AppState): Store {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    dispatch: (action) => {
      const next = appReducer(state, action);
      if (next === state) return;
      state = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
interface Actions {
  store: Store;
  dispatch: Dispatch<Action>;
  registerBack: (callback: () => void) => () => void;
  handleBack: () => boolean;
}
interface StateContext extends Omit<Actions, 'store'> {
  state: AppState;
}
const Context = createContext<Actions | null>(null);
const sameA11y = (a: AppState['a11y'], b: AppState['a11y']) =>
  a.largeText === b.largeText && a.highContrast === b.highContrast && a.reduceMotion === b.reduceMotion && a.darkMode === b.darkMode && a.language === b.language;
/**
 * Accessibility settings ↔ device storage, the same pattern as the default mode: restore once (unless the user already
 * toggled before the read finished), then write every change in order. Returns `{ stop, settled }`; `settled` resolves
 * when the queued read/writes so far are done (tests await it).
 */
export function syncA11yStorage(store: AppStore, storage: A11yStorage): { stop: () => void; settled: () => Promise<void> } {
  let active = true;
  let changed = false;
  let last = store.get().a11y;
  let pending = storage.read().then((saved) => {
    if (!active || changed || saved === null || sameA11y(saved, last)) return;
    last = saved; // the restore itself is not written back
    store.dispatch({ type: 'a11y', a11y: saved });
  }).catch(() => {
    if (__DEV__) console.warn('기기에 저장된 접근성 설정을 읽지 못했습니다.');
  });
  const unsubscribe = store.subscribe(() => {
    const settings = store.get().a11y;
    if (sameA11y(settings, last)) return;
    last = settings;
    changed = true;
    pending = pending.then(() => storage.write(settings)).catch(() => {
      if (__DEV__) console.warn('접근성 설정을 기기에 저장하지 못했습니다.');
    });
  });
  return { stop: () => { active = false; unsubscribe(); }, settled: () => pending };
}
export function AppStateProvider({ children, initialState = INITIAL_STATE, store: givenStore, favoritesStorage, defaultModeStorage, a11yStorage }: {
  children: ReactNode; initialState?: AppState; store?: AppStore; favoritesStorage?: FavoritesStorage; defaultModeStorage?: DefaultModeStorage; a11yStorage?: A11yStorage;
}) {
  const [store] = useState(() => givenStore ?? createStore(initialState));
  useEffect(() => {
    if (!a11yStorage) return;
    return syncA11yStorage(store, a11yStorage).stop;
  }, [a11yStorage, store]);
  useEffect(() => {
    if (!defaultModeStorage) return;
    let active = true;
    let changed = false;
    let last = store.get().defaultMode;
    let pending = defaultModeStorage.read().then((saved) => {
      if (!active || changed || saved === null || saved === last) return;
      last = saved;
      store.dispatch({ type: 'mode', mode: saved });
    }).catch(() => {
      if (__DEV__) console.warn('기기에 저장된 기본 이동 방식을 읽지 못했습니다.');
    });
    const stop = store.subscribe(() => {
      const mode = store.get().defaultMode;
      if (mode === last) return;
      last = mode;
      changed = true;
      pending = pending.then(() => defaultModeStorage.write(mode)).catch(() => {
        if (__DEV__) console.warn('기본 이동 방식을 기기에 저장하지 못했습니다.');
      });
    });
    return () => { active = false; stop(); };
  }, [defaultModeStorage, store]);
  useEffect(() => {
    if (!favoritesStorage) return;
    let active = true;
    let stop: (() => void) | undefined;
    const initial = store.get().favorites;
    void favoritesStorage.read().then((saved) => {
      if (!active) return;
      const current = store.get().favorites;
      const currentKeys = new Set(current.map((item) => item.key));
      const removed = new Set(initial.filter((item) => !currentKeys.has(item.key)).map((item) => item.key));
      const merged = new Map(saved.filter((item) => !removed.has(item.key)).map((item) => [item.key, item]));
      for (const item of current) merged.set(item.key, item);
      let last = [...merged.values()];
      let pending = Promise.resolve();
      const persist = (items: AppState['favorites']) => {
        pending = pending.then(() => favoritesStorage.write(items)).catch(() => {
          if (__DEV__) console.warn('즐겨찾기를 기기에 저장하지 못했습니다.');
        });
      };
      store.dispatch({ type: 'restoreFavorites', favorites: last });
      if (current !== initial) persist(last);
      stop = store.subscribe(() => {
        const next = store.get().favorites;
        if (next === last) return;
        last = next;
        persist(next);
      });
    }).catch(() => {
      if (__DEV__) console.warn('기기에 저장된 즐겨찾기를 읽지 못했습니다.');
    });
    return () => { active = false; stop?.(); };
  }, [favoritesStorage, store]);
  const [backHandlers] = useState(() => new Map<Tab, () => void>());
  const registerBack = useCallback((callback: () => void) => {
    const tab = store.get().tab;
    backHandlers.set(tab, callback);
    return () => { if (backHandlers.get(tab) === callback) backHandlers.delete(tab); };
  }, [store, backHandlers]);
  const handleBack = useCallback(() => {
    const { tab, returnTab } = store.get();
    const callback = backHandlers.get(tab);
    if (callback) { callback(); return true; }
    if (tab === '지도·길찾기' && returnTab) { store.dispatch({ type: 'returnFromMap' }); return true; }
    if (tab !== '지도·길찾기') { store.dispatch({ type: 'tab', tab: '지도·길찾기' }); return true; }
    return false;
  }, [store, backHandlers]);
  // Stable for the provider's lifetime: a state change never re-renders consumers through this context.
  const value = useMemo(() => ({ store, dispatch: store.dispatch, registerBack, handleBack }), [store, registerBack, handleBack]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
function useActions(): Actions {
  const value = useContext(Context);
  if (!value) throw new Error('AppStateProvider가 필요합니다.');
  return value;
}
/** Whole state and actions. Re-renders on every state change; prefer `useAppSelector` + `useAppActions` on heavy screens. */
export function useAppState(): StateContext {
  const { store, dispatch, registerBack, handleBack } = useActions();
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  return { state, dispatch, registerBack, handleBack };
}
/** One slice of state. The selector must return a stored value (or a primitive), not a new object. */
export function useAppSelector<T>(selector: (state: AppState) => T): T {
  const { store } = useActions();
  const read = () => selector(store.get());
  return useSyncExternalStore(store.subscribe, read, read);
}
/** dispatch / back registration only: never re-renders on state changes. */
export function useAppActions(): Omit<StateContext, 'state'> {
  const { dispatch, registerBack, handleBack } = useActions();
  return { dispatch, registerBack, handleBack };
}
