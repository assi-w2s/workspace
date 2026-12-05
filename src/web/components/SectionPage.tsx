// A Section: its title and its Views stacked in one column.
import { useState } from 'react';
import type { Page, View } from '../../core/model.ts';
import { useWs } from '../state.tsx';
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
  const { boot } = useWs();
  const views = boot.views.filter((v) => v.sectionId === section.id);
  const [showDone, setShowDone] = useState(false);
  const hasDoneToggle = views.some((v) => v.hideDone);
  const lede: Record<string, string> = {
    'sec-actions': 'Everything with Type Action item, sorted by Eisenhower priority.',
    'sec-backlog': 'Stories in no Sprint, in Rank order.',
  };

  return (
    <div className="content">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 className="title">{section.title}</h1>
        {lede[section.id] && <p className="lede">{lede[section.id]}{hasDoneToggle && !showDone ? ' Done items are hidden.' : ''}</p>}
        {hasDoneToggle && (
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn" aria-pressed={showDone} onClick={() => setShowDone((s) => !s)}>Show done</button>
          </div>
        )}
      </div>
      {views.map((v) => (
        <ViewTable key={v.id} view={v} showDone={showDone} heading={quadrantOf(v) ? <QuadrantHeading view={v} showDone={showDone} /> : undefined} />
      ))}
      {!views.length && <p className="empty">This Section has no Views yet.</p>}
    </div>
  );
}
