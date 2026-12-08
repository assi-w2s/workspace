import { useEffect, useState, type CSSProperties } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowLeft, ArrowRight, MagnifyingGlass, Plus, X } from '@phosphor-icons/react';
import { DAILY_WORK, type Page } from '../../core/model.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { NamedIcon, SectionIcon } from './icons.tsx';

function SectionLink({ s, onMove }: { s: Page; onMove: (dir: -1 | 1) => void }) {
  const { current, open } = useWs();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform && { ...transform, x: 0 }),
    transition,
    zIndex: isDragging ? 2 : undefined,
    position: 'relative',
  };
  // The drag library's keyboard handling would take Enter and Space from the button, so only the pointer drags;
  // ⌥↑ and ⌥↓ move a Section from the keyboard.
  const { role: _r, tabIndex: _t, ...dragAttrs } = attributes;
  return (
    <button
      ref={setNodeRef}
      data-section={s.id}
      style={style}
      {...dragAttrs}
      {...listeners}
      className={`nav${isDragging ? ' lifted' : ''}`}
      aria-current={current === s.id ? 'page' : undefined}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      title="Drag to reorder (or ⌥↑ ⌥↓)"
      onClick={(e) => open(s.id, { newTab: e.metaKey })}
      onKeyDown={(e) => {
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          onMove(e.key === 'ArrowUp' ? -1 : 1);
        }
      }}
    >
      <SectionIcon name={typeof s.props.icon === 'string' ? s.props.icon : undefined} />
      <span className="nav-label">{s.title || 'Untitled'}</span>
    </button>
  );
}

export function Sidebar() {
  const { boot, current, open, reload } = useWs();
  // The order shows at once; the server copy follows.
  const [order, setOrder] = useState(boot.sections);
  useEffect(() => setOrder(boot.sections), [boot.sections]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const reorder = async (next: Page[], focusId?: string) => {
    setOrder(next);
    await api.orderSections(next.map((s) => s.id));
    await reload();
    if (focusId) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-section="${focusId}"]`)?.focus());
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = order.map((s) => s.id);
    reorder(arrayMove(order, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };
  const move = (id: string, dir: -1 | 1) => {
    const i = order.findIndex((s) => s.id === id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    reorder(arrayMove(order, i, j), id);
  };

  return (
    <nav className="sidebar" aria-label="Sections">
      <div className="brand"><img src="/icon.svg" alt="" />Workspace</div>
      <button className="nav home-nav" aria-current={current === 'home' ? 'page' : undefined} onClick={(e) => open('home', { newTab: e.metaKey })}>
        <SectionIcon name="home" />Home
      </button>
      <button className="nav" aria-current={current === DAILY_WORK ? 'page' : undefined} onClick={(e) => open(DAILY_WORK, { newTab: e.metaKey })}>
        <SectionIcon name="diary" />Daily Work
      </button>
      <div className="sep tight" />
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {order.map((s) => <SectionLink key={s.id} s={s} onMove={(d) => move(s.id, d)} />)}
        </SortableContext>
      </DndContext>
      <button className="nav quiet" onClick={async () => {
        const p = await api.create({ title: 'New section', section: true });
        await reload();
        open(p.id);
      }}>
        <span className="ico plain" aria-hidden="true"><Plus size={15} /></span>New section
      </button>
      <div className="sep" />
      <button className="nav quiet" aria-current={current === 'settings' ? 'page' : undefined} onClick={() => open('settings')}>
        <span className="ico plain" aria-hidden="true"><NamedIcon name="gear" size={15} /></span>Settings
      </button>
      <button className="nav quiet" aria-current={current === 'trash' ? 'page' : undefined} onClick={() => open('trash')}>
        <span className="ico plain" aria-hidden="true"><NamedIcon name="trash" size={15} /></span>Trash
      </button>
    </nav>
  );
}

/** Back and forward through where you've been, like a browser (and Slack). */
function HistoryButtons() {
  const nav = (window as unknown as { navigation?: EventTarget & { canGoBack: boolean; canGoForward: boolean } }).navigation;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!nav) return;
    const on = () => tick((n) => n + 1);
    nav.addEventListener('currententrychange', on);
    return () => nav.removeEventListener('currententrychange', on);
  }, [nav]);
  return (
    <div className="histbtns">
      <button className="icon" aria-label="Back" title="Back (⌘[)" aria-keyshortcuts="Meta+BracketLeft" disabled={nav ? !nav.canGoBack : false} onClick={() => history.back()}>
        <ArrowLeft size={15} />
      </button>
      <button className="icon" aria-label="Forward" title="Forward (⌘])" aria-keyshortcuts="Meta+BracketRight" disabled={nav ? !nav.canGoForward : false} onClick={() => history.forward()}>
        <ArrowRight size={15} />
      </button>
    </div>
  );
}

export function Tabs() {
  const { tabs, titles, current, open, close, setSearchOpen } = useWs();
  // ⌘⇧W closes the current tab; closing the last one lands on Home.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.altKey || e.code !== 'KeyW') return;
      e.preventDefault();
      e.stopPropagation();
      if (tabs.length > 1 || current !== 'home') close(current);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [tabs, current, close]);
  const label = (id: string) => (id === 'home' ? 'Home' : id === DAILY_WORK ? titles[id] || 'Daily Work' : id === 'settings' ? 'Settings' : id === 'trash' ? 'Trash' : titles[id] || 'Untitled');
  return (
    <div className="tabs">
      <HistoryButtons />
      <div className="tablist" role="tablist" aria-label="Open pages">
      {tabs.map((id) => (
        <div key={id} className="tab" role="tab" aria-selected={id === current}>
          <button className="open" onClick={() => open(id)} title={label(id)}>{label(id)}</button>
          {tabs.length > 1 && (
            <button className="x" aria-label={`Close ${label(id)}`} title="Close (⌘⇧W)" onClick={() => close(id)}><X size={12} /></button>
          )}
        </div>
      ))}
      </div>
      <span className="spacer" />
      <button className="searchbtn" onClick={() => setSearchOpen(true)} aria-keyshortcuts="Meta+O">
        <MagnifyingGlass size={13} aria-hidden="true" /> Search <span className="faint">⌘O</span>
      </button>
    </div>
  );
}
