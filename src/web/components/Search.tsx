// ⌘O: find any Page by title or WS id.
import { useEffect, useRef, useState } from 'react';
import type { Page } from '../../core/model.ts';
import { visibleId } from '../../core/git.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';

export function SearchDialog() {
  const { searchOpen, setSearchOpen, open, boot } = useWs();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Page[]>([]);
  const [hitsFor, setHitsFor] = useState<string | null>(null);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'o' || e.key === 'k')) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setSearchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    setQ('');
    setSel(0);
    setTimeout(() => input.current?.focus(), 0);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    let live = true;
    const t = setTimeout(() => api.search(q).then((r) => live && (setHits(r), setHitsFor(q), setSel(0))).catch(() => {}), 80);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, searchOpen]);

  if (!searchOpen) return null;
  const typeName = (id: string) => boot.types.find((t) => t.id === id)?.name ?? '';
  const choose = (p: Page | undefined, newTab = false) => {
    if (!p) return;
    setSearchOpen(false);
    open(p.id, { newTab });
  };

  return (
    <div className="dialog-bg" onMouseDown={(e) => e.target === e.currentTarget && setSearchOpen(false)}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Search pages">
        <input
          ref={input}
          value={q}
          placeholder="Find a page by title or WS id"
          aria-label="Search"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSearchOpen(false);
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            if (e.key === 'Enter') {
              // Enter before the results arrive picks the first match for what was typed.
              const meta = e.metaKey;
              if (hitsFor === q) choose(hits[sel], meta);
              else api.search(q).then((r) => choose(r[0], meta)).catch(() => {});
            }
          }}
        />
        <ul role="listbox" aria-label="Results">
          {hits.map((p, i) => (
            <li key={p.id}>
              <button role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={(e) => choose(p, e.metaKey)}>
                {p.number !== null && <span className="dim">{visibleId(p.number)}</span>}
                <span>{p.title || 'Untitled'}</span>
                <span className="dim">{p.sidebar !== null ? 'Section' : p.types.map(typeName).join(', ')}</span>
              </button>
            </li>
          ))}
          {!hits.length && <li className="dim" style={{ padding: 12 }}>No pages match.</li>}
        </ul>
      </div>
    </div>
  );
}
