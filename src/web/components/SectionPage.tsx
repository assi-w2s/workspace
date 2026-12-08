// A Section: a Page in the sidebar whose body holds Views as blocks, with text around them.
import { useEffect, useMemo, useState } from 'react';
import { BUILT_IN_SECTIONS, type Page, type View } from '../../core/model.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { Editor, SectionContext } from './Editor.tsx';
import { SectionIcon, usePageHue } from './icons.tsx';
import { confirm } from './Confirm.tsx';
import { useRowCount, ViewTable } from './ViewTable.tsx';

const QUADRANT_COLOUR: Record<string, string> = {
  iu: 'var(--urgent)', in: 'var(--accent)', nu: 'var(--amber)', nn: 'var(--muted)',
};

/** Views filtered on one Eisenhower priority (or its absence) get the quadrant heading. */
function quadrantOf(v: View): string | null {
  const c = v.filter.find((f) => f.field === 'priority');
  if (!c) return null;
  if (c.op === 'is_empty') return 'none';
  return c.op === 'is' && typeof c.value === 'string' ? c.value : null;
}

function QuadrantHeading({ view, showDone }: { view: View; showDone: boolean }) {
  const q = quadrantOf(view)!;
  const n = useRowCount(view.id, showDone, JSON.stringify([view.filter, view.sort, view.hideDone]));
  const colour = QUADRANT_COLOUR[q] ?? 'var(--faint)';
  return (
    <h2 className="quadrant" style={{ color: colour }}>
      <span className="dot" style={{ background: colour }} aria-hidden="true" />
      {view.name}
      {n !== null && <span className="count">{n}</span>}
    </h2>
  );
}

export function SectionPage({ section }: { section: Page }) {
  const { boot, reload, close, setTitle } = useWs();
  const views = boot.views.filter((v) => v.sectionId === section.id);
  const [showDone, setShowDone] = useState(false);
  const [title, setTitleDraft] = useState(section.title);
  const hasDoneToggle = views.some((v) => v.hideDone);
  usePageHue(typeof section.props.icon === 'string' ? section.props.icon : undefined);
  // The body is read fresh on opening, so saves don't have to refresh the whole app.
  const [body, setBody] = useState<unknown>(undefined);
  useEffect(() => { api.page(section.id).then((r) => setBody(r.page.body ?? null)); }, [section.id]);

  const ctx = useMemo(() => ({
    sectionId: section.id,
    renderView: (viewId: string) => {
      const v = boot.views.find((x) => x.id === viewId);
      if (!v) return <p className="dim">This view was deleted.</p>;
      return <ViewTable view={v} showDone={showDone} heading={quadrantOf(v) ? <QuadrantHeading view={v} showDone={showDone} /> : undefined} />;
    },
  }), [boot.views, showDone, section.id]);

  const rename = async () => {
    const t = title.trim();
    if (!t || t === section.title) return setTitleDraft(section.title);
    await api.update(section.id, { title: t });
    setTitle(section.id, t);
    await reload();
  };

  return (
    <div className="content wide">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="section-head">
        <SectionIcon name={typeof section.props.icon === 'string' ? section.props.icon : undefined} big />
        <input className="title" aria-label="Section title" value={title} onChange={(e) => setTitleDraft(e.target.value)} onBlur={rename}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </div>
        {hasDoneToggle && (
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn" aria-pressed={showDone} onClick={() => setShowDone((s) => !s)}>Show done</button>
            {!showDone && <span className="dim">Done items are hidden.</span>}
          </div>
        )}
      </div>
      <SectionContext.Provider value={ctx}>
        {body !== undefined && (
          <Editor key={section.id} pageId={section.id} initial={body} section onSave={(b) => api.update(section.id, { body: b })} />
        )}
      </SectionContext.Provider>
      {!BUILT_IN_SECTIONS.includes(section.id) && <div className="row">
        <button className="btn" onClick={async () => {
          if (!(await confirm({ title: `Move the “${section.title}” Section to Trash?`, body: 'Its Pages stay in the Database. You can restore the Section from Trash for 30 days.', action: 'Move to Trash' }))) return;
          await api.trash(section.id);
          close(section.id);
          await reload();
        }}>Move Section to Trash</button>
      </div>}
    </div>
  );
}
