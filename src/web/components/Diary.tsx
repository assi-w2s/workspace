// Daily Work: one long running diary, newest day on top. Opens at the end of the newest day; "Today" adds a dd/mm/yyyy heading at the top.
import { useEffect, useRef, useState } from 'react';
import { CalendarPlus } from '@phosphor-icons/react';
import { DAILY_WORK, type Page } from '../../core/model.ts';
import { diaryDate, startsWithDay, textOf, topDayEnd } from '../../core/diary.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { Editor, type EditorHandle } from './Editor.tsx';
import { SectionIcon, usePageHue } from './icons.tsx';

export function DiaryPage() {
  const { setTitle } = useWs();
  const [page, setPage] = useState<Page | null>(null);
  const [title, setTitleDraft] = useState('');
  const editor = useRef<EditorHandle | null>(null);
  usePageHue('diary');
  useEffect(() => {
    api.page(DAILY_WORK).then((r) => { setPage(r.page); setTitleDraft(r.page.title); setTitle(DAILY_WORK, r.page.title); });
  }, []);

  /** Put the cursor at the end of the newest day (the top of the diary) and bring it into view. */
  const toNewest = () => {
    const e = editor.current;
    if (!e) return;
    const doc = e.document;
    const at = doc[Math.max(0, topDayEnd(doc as never[]))];
    if (!at) return;
    try {
      e.setTextCursorPosition(at, 'end');
      e.focus();
    } catch { /* not on screen yet */ }
    requestAnimationFrame(() => document.querySelector(`.diary-page [data-id="${at.id}"]`)?.scrollIntoView({ block: 'nearest' }));
  };

  /** The editor appears a moment after it exists: try until the cursor is in it. */
  const focusWhenShown = (tries = 20) => {
    toNewest();
    if (tries > 0 && !document.activeElement?.closest('.bn-editor')) setTimeout(() => focusWhenShown(tries - 1), 50);
  };

  /** Today's heading at the top (once a day), with an empty line under it to write on. */
  const addToday = () => {
    const e = editor.current;
    if (!e) return;
    const label = diaryDate();
    const doc = e.document;
    if (!startsWithDay(doc as never[], label)) {
      const blocks = [{ type: 'heading' as const, props: { level: 2 as const }, content: label }, { type: 'paragraph' as const }];
      const only = doc.length === 1 && doc[0].type === 'paragraph' && !textOf(doc[0] as never);
      if (only) e.replaceBlocks([doc[0]], blocks); else e.insertBlocks(blocks, doc[0], 'before');
      const line = e.document[1];
      e.setTextCursorPosition(line, 'end');
      e.focus();
      requestAnimationFrame(() => document.querySelector('.diary-page .bn-editor')?.scrollIntoView({ block: 'start' }));
      return;
    }
    toNewest();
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
        <span className="dim">Adds today’s date as a heading at the top, once a day.</span>
      </div>
      <Editor pageId={DAILY_WORK} initial={page.body}
        onSave={(body) => api.update(DAILY_WORK, { body })}
        onReady={(e) => { editor.current = e; focusWhenShown(); }} />
    </div>
  );
}
