// The Sprints Section, and the offer to move unfinished Stories when a Sprint has ended.
import { useEffect, useState } from 'react';
import { Plus } from '@phosphor-icons/react';
import type { Page, Sprint, View } from '../../core/model.ts';
import { defaultEnd, phase, suggestSprint } from '../../core/sprints.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { formatDate, today } from './Cell.tsx';
import { announceChange, ViewTable } from './ViewTable.tsx';
import { SectionIcon, usePageHue } from './icons.tsx';
import { confirm } from './Confirm.tsx';

const storiesOf = (s: Sprint, columns: View['columns']): View => ({
  id: `sprint-${s.id}`, sectionId: 'sec-sprints', name: s.name,
  filter: [{ field: 'type', op: 'contains', value: 'story' }, { field: 'sprint', op: 'is', value: s.id }],
  sort: [{ field: 'rank', dir: 'asc' }], columns,
});

const PHASE_LABEL = { current: 'Current', future: 'Next', past: 'Ended' } as const;

export function SprintsPage({ section }: { section: Page }) {
  const { boot, reload } = useWs();
  usePageHue('pulse');
  const [form, setForm] = useState<{ name: string; startsOn: string; endsOn: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = today();
  // Sprint tables show the Backlog's Story columns, without the Sprint column itself.
  const backlogCols = boot.views.find((v) => v.id === 'v-stories')?.columns ?? [{ field: 'id' }, { field: 'title' }, { field: 'status' }, { field: 'points' }];
  const columns = backlogCols.filter((c) => c.field !== 'sprint');
  const order = { current: 0, future: 1, past: 2 } as const;
  const sprints = [...boot.sprints].sort((a, b) => order[phase(a, now)] - order[phase(b, now)] || (phase(a, now) === 'past' ? b.startsOn.localeCompare(a.startsOn) : a.startsOn.localeCompare(b.startsOn)));

  const create = async () => {
    if (!form) return;
    try {
      await api.newSprint(form);
      setForm(null);
      setError(null);
      await reload();
      announceChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const formEl = form && (
    <form className="viewsettings" aria-label="New sprint" onSubmit={(e) => { e.preventDefault(); create(); }}>
      <div className="row">
        <label className="row"><span className="dim">Name</span>
          <input className="field" aria-label="Sprint name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></label>
        <label className="row"><span className="dim">Starts</span>
          <input className="field" type="date" aria-label="Starts on" value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value, endsOn: defaultEnd(e.target.value) })} /></label>
        <label className="row"><span className="dim">Ends</span>
          <input className="field" type="date" aria-label="Ends on" value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} /></label>
        <button className="btn primary" type="submit">Create sprint</button>
        <button className="btn" type="button" onClick={() => { setForm(null); setError(null); }}>Cancel</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );

  return (
    <div className="content wide">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="section-head"><SectionIcon name="pulse" big /><h1 className="title">{section.title}</h1></div>
        <p className="lede">Optional. A Story in a Sprint leaves the Backlog. Nothing moves on its own.</p>
        {sprints.length > 0 && !form && (
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn" onClick={() => setForm(suggestSprint(boot.sprints, now))}><Plus size={12} /> New sprint</button>
          </div>
        )}
      </div>
      {formEl}
      {!sprints.length && !form && (
        <div className="empty" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <span>No sprints yet. Work straight from the Backlog, or plan in two-week Sprints.</span>
          <button className="btn primary" onClick={() => setForm(suggestSprint([], now))}>Create your first sprint</button>
        </div>
      )}
      <EndedSprintOffer />
      {sprints.map((s) => {
        const ph = phase(s, now);
        return (
          <ViewTable key={s.id} adhoc view={storiesOf(s, columns)} heading={
            <h2>
              {s.name}
              <span className={`pill ${ph === 'current' ? 'in_progress' : ph === 'past' ? 'done' : ''}`}>{PHASE_LABEL[ph]}</span>
              <span className="count dim" style={{ fontWeight: 400 }}>{formatDate(s.startsOn)} – {formatDate(s.endsOn)}</span>
              {edit === s.id ? (
                <SprintEditor sprint={s} onDone={() => setEdit(null)} />
              ) : (
                <button className="linkbtn" onClick={() => setEdit(s.id)}>Edit</button>
              )}
            </h2>
          } />
        );
      })}
    </div>
  );
}

function SprintEditor({ sprint, onDone }: { sprint: Sprint; onDone: () => void }) {
  const { reload } = useWs();
  const [s, setS] = useState(sprint);
  const [error, setError] = useState<string | null>(null);
  const run = async (f: () => Promise<unknown>) => {
    try { await f(); await reload(); announceChange(); onDone(); } catch (e) { setError((e as Error).message); }
  };
  return (
    <span className="row" style={{ fontSize: 13, fontWeight: 400 }}>
      <input className="field" aria-label="Sprint name" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />
      <input className="field" type="date" aria-label="Starts on" value={s.startsOn} onChange={(e) => setS({ ...s, startsOn: e.target.value })} />
      <input className="field" type="date" aria-label="Ends on" value={s.endsOn} onChange={(e) => setS({ ...s, endsOn: e.target.value })} />
      <button className="btn primary" onClick={() => run(() => api.saveSprint(s))}>Save</button>
      <button className="btn" onClick={async () => (await confirm({ title: `Delete ${sprint.name}?`, body: "Its Stories go back to the Backlog. This can't be undone.", action: 'Delete sprint', permanent: true })) && run(() => api.deleteSprint(sprint.id))}>Delete</button>
      <button className="btn" onClick={onDone}>Cancel</button>
      {error && <span className="error" role="alert">{error}</span>}
    </span>
  );
}

/** When a Sprint has ended with unfinished Stories, offer to move them on. Shown anywhere in the app. */
export function EndedSprintOffer() {
  const { boot } = useWs();
  const [ended, setEnded] = useState<{ sprint: Sprint; unfinished: number; next: Sprint | null }[]>([]);
  const [dismissed, setDismissed] = useState<string[]>(() => JSON.parse(sessionStorage.getItem('ws.notNow') ?? '[]'));
  const load = () => api.endedSprints(today()).then(setEnded).catch(() => {});
  useEffect(() => {
    load();
    window.addEventListener('ws:changed', load);
    return () => window.removeEventListener('ws:changed', load);
  }, [boot.sprints]);
  const shown = ended.filter((e) => !dismissed.includes(e.sprint.id));
  if (!shown.length) return null;
  return (
    <>
      {shown.map(({ sprint, unfinished, next }) => (
        <div key={sprint.id} className="offer" role="status">
          <span>
            <strong>{sprint.name}</strong> has ended with {unfinished} unfinished {unfinished === 1 ? 'Story' : 'Stories'}.
          </span>
          <button className="btn primary" onClick={async () => { await api.moveUnfinished(sprint.id, next?.id ?? null); announceChange(); }}>
            Move to {next ? next.name : 'the Backlog'}
          </button>
          <button className="btn" onClick={() => {
            const d = [...dismissed, sprint.id];
            setDismissed(d);
            sessionStorage.setItem('ws.notNow', JSON.stringify(d));
          }}>Not now</button>
        </div>
      ))}
    </>
  );
}
