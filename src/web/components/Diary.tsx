// Daily Work: one long running diary. Opens at the end, ready to write; "Today" adds a heading for the day.
import { useEffect, useRef, useState } from 'react';
import { CalendarPlus } from '@phosphor-icons/react';
import { DAILY_WORK, type Page } from '../../core/model.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { Editor, type EditorHandle } from './Editor.tsx';
import { SectionIcon, usePageHue } from './icons.tsx';

export const todayHeading = (d = new Date()) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

const textOf = (b: { content?: unknown }) =>
  Array.isArray(b.content) ? (b.content as { text?: string }[]).map((c) => c.text ?? '').join('') : '';

export function DiaryPage() {
  const { setTitle } = useWs();
  const [page, setPage] = useState<Page | null>(null);
  const [title, setTitleDraft] = useState('');
  const editor = useRef<EditorHandle | null>(null);
  usePageHue('diary');
  useEffect(() => {
    api.page(DAILY_WORK).then((r) => { setPage(r.page); setTitleDraft(r.page.title); setTitle(DAILY_WORK, r.page.title); });
  }, []);

  /** Put the cursor at the end of the diary and bring it into view. */
  const toEnd = () => {
    const e = editor.current;
    if (!e) return;
    const last = e.document[e.document.length - 1];
    if (!last) return;
    try {
      e.setTextCursorPosition(last, 'end');
      e.focus();
    } catch { /* not on screen yet */ }
    requestAnimationFrame(() => document.querySelector('.diary-page .bn-block-outer:last-of-type')?.scrollIntoView({ block: 'center' }));
  };

  /** The editor appears a moment after it exists: try until the cursor is in it. */
  const focusWhenShown = (tries = 20) => {
    toEnd();
    if (tries > 0 && !document.activeElement?.closest('.bn-editor')) setTimeout(() => focusWhenShown(tries - 1), 50);
  };

  /** Today's heading at the end (once a day), with an empty line under it to write on. */
  const addToday = () => {
    const e = editor.current;
    if (!e) return;
    const label = todayHeading();
    const hasToday = e.document.some((b: { type: string; content?: unknown }) => b.type === 'heading' && textOf(b) === label);
    if (!hasToday) {
      const last = e.document[e.document.length - 1];
      const emptyLast = last && last.type === 'paragraph' && !textOf(last);
      const blocks = [{ type: 'heading' as const, props: { level: 2 as const }, content: label }, { type: 'paragraph' as const }];
      if (emptyLast) e.replaceBlocks([last], blocks); else e.insertBlocks(blocks, last, 'after');
    }
    toEnd();
  };

  if (!page) return <div className="content page"><p className="dim">Loading…</p></div>;
  const rename = async () => {
    const t = title.trim();
    if (!t || t === page.title) return setTitleDraft(page.title);
    setPage(await api.update(DAILY_WORK, { title: t }));
    setTitle(DAILY_WORK, t);
  };

  return (
    <div className="content page diary-page">
      <div className="diary-head">
        <SectionIcon name="diary" big />
        <input className="title" aria-label="Diary title" value={title} onChange={(e) => setTitleDraft(e.target.value)} onBlur={rename}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      </div>
      <div className="row">
        <button className="btn primary" onClick={addToday}><CalendarPlus size={14} aria-hidden="true" /> Today</button>
        <span className="dim">Adds today’s date as a heading at the end, once a day.</span>
      </div>
      <Editor pageId={DAILY_WORK} initial={page.body}
        onSave={(body) => api.update(DAILY_WORK, { body })}
        onReady={(e) => { editor.current = e; focusWhenShown(); }} />
    </div>
  );
}
