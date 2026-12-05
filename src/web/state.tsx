// App-wide state: what the server told us at start, open tabs, and navigation.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Property } from '../core/model.ts';
import { api, type Bootstrap } from './api.ts';

interface Ctx {
  boot: Bootstrap;
  reload: () => Promise<void>;
  props: Map<string, Property>;
  current: string; // id of the Page on screen
  tabs: string[];
  titles: Record<string, string>; // tab labels
  open: (id: string, opts?: { newTab?: boolean }) => void;
  close: (id: string) => void;
  setTitle: (id: string, title: string) => void;
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
}

const WsContext = createContext<Ctx | null>(null);

export const useWs = (): Ctx => {
  const c = useContext(WsContext);
  if (!c) throw new Error('useWs outside provider');
  return c;
};

const load = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode: tabs are not remembered */
  }
};

const idFromPath = (): string | null => {
  const m = location.pathname.match(/^\/p\/([^/]+)$/);
  return m ? decodeURIComponent(m[1]) : null;
};

export function WsProvider({ boot: initial, children }: { boot: Bootstrap; children: ReactNode }) {
  const [boot, setBoot] = useState(initial);
  // Home is where a fresh start lands, and where closing the last tab goes.
  const first = 'home';
  const [current, setCurrent] = useState<string>(() => idFromPath() ?? load('ws.current', first));
  const [tabs, setTabs] = useState<string[]>(() => {
    const t = load<string[]>('ws.tabs', []);
    const c = idFromPath() ?? load('ws.current', first);
    return t.includes(c) ? t : [...t, c];
  });
  const [titles, setTitles] = useState<Record<string, string>>(() => ({
    ...load<Record<string, string>>('ws.titles', {}),
    ...Object.fromEntries(initial.sections.map((s) => [s.id, s.title])),
  }));
  const [searchOpen, setSearchOpen] = useState(false);
  const currentRef = useRef(current);
  currentRef.current = current;

  useEffect(() => save('ws.tabs', tabs), [tabs]);
  useEffect(() => save('ws.titles', titles), [titles]);
  useEffect(() => {
    save('ws.current', current);
    const path = `/p/${encodeURIComponent(current)}`;
    if (location.pathname !== path) history.pushState({ id: current }, '', path);
  }, [current]);
  useEffect(() => {
    const onPop = () => {
      const id = idFromPath();
      if (!id) return;
      // Back and forward stay in the current tab, as in a browser.
      setTabs((t) => {
        if (t.includes(id)) return t;
        const i = t.indexOf(currentRef.current);
        if (i < 0) return [...t, id];
        const next = [...t];
        next[i] = id;
        return next;
      });
      setCurrent(id);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = boot.settings.theme ?? 'dark';
  }, [boot.settings.theme]);

  const reload = useCallback(async () => setBoot(await api.bootstrap()), []);

  /** Opening replaces the current tab, like a browser; ⌘-click or newTab adds one. */
  const open = useCallback((id: string, opts: { newTab?: boolean } = {}) => {
    setTabs((t) => {
      if (t.includes(id)) return t;
      if (opts.newTab) return [...t, id];
      const i = t.indexOf(currentRef.current);
      if (i < 0) return [...t, id];
      const next = [...t];
      next[i] = id;
      return next;
    });
    setCurrent(id);
  }, []);

  const close = useCallback((id: string) => {
    setTabs((t) => {
      const i = t.indexOf(id);
      const next = t.filter((x) => x !== id);
      if (id === currentRef.current) setCurrent(next[Math.max(0, i - 1)] ?? first);
      return next.length ? next : [first];
    });
  }, [first]);

  const setTitle = useCallback((id: string, title: string) => setTitles((t) => (t[id] === title ? t : { ...t, [id]: title })), []);

  const props = useMemo(() => new Map(boot.properties.map((p) => [p.id, p])), [boot.properties]);

  const value: Ctx = { boot, reload, props, current, tabs, titles, open, close, setTitle, searchOpen, setSearchOpen };
  return <WsContext.Provider value={value}>{children}</WsContext.Provider>;
}
