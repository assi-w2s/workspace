// Floating pickers: a Popover placed under its trigger, and an OptionList inside it
// (search, keyboard, tags, "Create …"). Used for every choice in the app instead of the browser's own menus.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { CaretDown, Check, Plus, X } from '@phosphor-icons/react';

/** A stable colour for an option, from its id: Notion-like tags without storing a colour. */
export function toneOf(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return `t${(Math.abs(h) % 8) + 1}`;
}

export interface Opt { id: string; name: string; hint?: string; tone?: string }

export function Tag({ opt, onRemove }: { opt: Opt; onRemove?: () => void }) {
  return (
    <span className={`pill ${opt.tone ?? toneOf(opt.id)}`}>
      {opt.name}
      {onRemove && (
        <button className="tag-x" aria-label={`Remove ${opt.name}`} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onRemove(); }}>
          <X size={10} weight="bold" />
        </button>
      )}
    </span>
  );
}

// Open popovers, oldest first: a click in a later one (a list opened from a panel) is not "outside" an earlier one.
const openStack: RefObject<HTMLDivElement | null>[] = [];

/** Rendered on top of everything, under (or above, if there's no room) its anchor. Closes on Escape or a click outside. */
export function Popover({ anchor, onClose, children, width = 260, align = 'start', label }: {
  anchor: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode; width?: number; align?: 'start' | 'end'; label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const h = ref.current?.offsetHeight ?? 200;
      if (!a) return;
      const up = a.bottom + 6 + h > window.innerHeight - 8 && a.top - 6 - h > 8;
      const left = align === 'end' ? a.right - width : a.left;
      setPos({ top: up ? a.top - 6 - h : a.bottom + 6, left: Math.max(8, Math.min(left, window.innerWidth - width - 8)), up });
    };
    place();
    const ro = new ResizeObserver(place);
    if (ref.current) ro.observe(ref.current);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { ro.disconnect(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [anchor, width, align]);

  useEffect(() => {
    openStack.push(ref);
    return () => { openStack.splice(openStack.indexOf(ref), 1); };
  }, []);
  // Escape closes the newest popover, wherever focus is.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || openStack[openStack.length - 1] !== ref) return;
      e.stopPropagation();
      e.preventDefault();
      onClose();
      anchor.current?.focus();
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [onClose, anchor]);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      const later = openStack.slice(openStack.indexOf(ref) + 1);
      if (!ref.current?.contains(t) && !anchor.current?.contains(t) && !later.some((r) => r.current?.contains(t))) onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [onClose, anchor]);

  return createPortal(
    <div ref={ref} className={`popover${pos?.up ? ' up' : ''}`} role="dialog" aria-label={label}
      style={{ width, top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
>
      {children}
    </div>,
    document.body,
  );
}

/**
 * A list to pick from. Filters as you type (or asks `onQuery` when the caller searches itself),
 * arrows move, Enter picks, and with `onCreate` a "Create …" row adds what you typed.
 */
export function OptionList({ label, options, selected = [], multiple, onPick, onRemove, onCreate, onQuery, searchable = true, placeholder, empty, footer }: {
  label: string; options: Opt[]; selected?: string[]; multiple?: boolean;
  onPick: (id: string) => void; onRemove?: (id: string) => void; onCreate?: (name: string) => void;
  onQuery?: (q: string) => void; searchable?: boolean; placeholder?: string; empty?: string; footer?: ReactNode;
}) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = useMemo(() => {
    if (onQuery || !q.trim()) return options;
    const n = q.trim().toLowerCase();
    return options.filter((o) => o.name.toLowerCase().includes(n) || o.hint?.toLowerCase().includes(n));
  }, [options, q, onQuery]);
  const canCreate = !!onCreate && !!q.trim() && !options.some((o) => o.name.toLowerCase() === q.trim().toLowerCase());
  const count = shown.length + (canCreate ? 1 : 0);
  useEffect(() => setActive(0), [q, options.length]);
  useEffect(() => { (searchable ? inputRef.current : listRef.current)?.focus(); }, [searchable]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (i: number) => {
    if (i < shown.length) onPick(shown[i].id);
    else if (canCreate) onCreate!(q.trim());
    if (multiple && q) { setQ(''); onQuery?.(''); }
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(count - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && count) { e.preventDefault(); choose(active); }
    else if (e.key === 'Backspace' && !q && multiple && selected.length && onRemove) onRemove(selected[selected.length - 1]);
  };
  const chosen = selected.map((id) => options.find((o) => o.id === id)).filter((o): o is Opt => !!o);
  const optId = (i: number) => `${listId}-${i}`;

  return (
    <div className="optlist">
      {(searchable || (multiple && chosen.length > 0)) && (
        <div className="opt-search">
          {multiple && chosen.map((o) => <Tag key={o.id} opt={o} onRemove={onRemove && (() => onRemove(o.id))} />)}
          {searchable && (
            <input ref={inputRef} role="combobox" aria-label={label} aria-expanded="true" aria-controls={listId}
              aria-activedescendant={count ? optId(active) : undefined} aria-autocomplete="list"
              placeholder={placeholder ?? (onCreate ? 'Search or create…' : 'Search…')} value={q}
              onChange={(e) => { setQ(e.target.value); onQuery?.(e.target.value); }} onKeyDown={keys} />
          )}
        </div>
      )}
      <div ref={listRef} id={listId} role="listbox" aria-label={label} aria-multiselectable={multiple || undefined} className="opts"
        tabIndex={searchable ? -1 : 0} aria-activedescendant={!searchable && count ? optId(active) : undefined} onKeyDown={searchable ? undefined : keys}>
        {shown.map((o, i) => {
          const on = selected.includes(o.id);
          return (
            <div key={o.id} id={optId(i)} data-i={i} role="option" aria-selected={on} className={`opt${i === active ? ' active' : ''}`}
              onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)}>
              <span className="opt-label">{o.tone === 'plain' ? o.name : <Tag opt={o} />}</span>
              {o.hint && <span className="opt-hint">{o.hint}</span>}
              <span className="opt-check" aria-hidden="true">{on && <Check size={13} weight="bold" />}</span>
            </div>
          );
        })}
        {canCreate && (
          <div id={optId(shown.length)} data-i={shown.length} role="option" aria-selected={false} className={`opt create${active === shown.length ? ' active' : ''}`}
            onMouseEnter={() => setActive(shown.length)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(shown.length)}>
            <Plus size={13} aria-hidden="true" /> Create <Tag opt={{ id: q.trim(), name: q.trim() }} />
          </div>
        )}
        {!count && <div className="opt-empty">{empty ?? (q ? 'No matches' : onCreate ? 'Type a name to create one' : 'Nothing to choose yet')}</div>}
      </div>
      {footer && <div className="opt-footer">{footer}</div>}
    </div>
  );
}

/** A compact dropdown for settings: a button showing the choice, a list under it. */
export function Select({ label, value, options, onChange, placeholder = 'Choose…', width, className }: {
  label: string; value: string | null | undefined; options: { id: string; name: string }[]; onChange: (id: string) => void;
  placeholder?: string; width?: number; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const current = options.find((o) => o.id === value);
  return (
    <>
      <button ref={ref} type="button" className={`select ${className ?? ''}`} aria-label={label} aria-haspopup="listbox" aria-expanded={open}
        onClick={() => setOpen((o) => !o)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}>
        <span className={current ? undefined : 'faint'}>{current?.name ?? placeholder}</span>
        <CaretDown size={11} aria-hidden="true" />
      </button>
      {open && (
        <Popover anchor={ref} label={label} width={width ?? Math.max(180, ref.current?.offsetWidth ?? 0)} onClose={() => setOpen(false)}>
          <OptionList label={label} searchable={options.length > 8} selected={value ? [value] : []}
            options={options.map((o) => ({ ...o, tone: 'plain' }))}
            onPick={(id) => { onChange(id); setOpen(false); ref.current?.focus(); }} />
        </Popover>
      )}
    </>
  );
}

/** An on/off switch, for settings that are either on or off. */
export function Switch({ label, checked, onChange, children }: { label: string; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch-row" onClick={() => onChange(!checked)}>
      {children}
      <span className="switch" aria-hidden="true"><i /></span>
    </button>
  );
}
