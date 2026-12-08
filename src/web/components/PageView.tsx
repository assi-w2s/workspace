// One Page: Title, Types and Properties at the top, the body below, then "Linked from".
import { useEffect, useRef, useState } from 'react';
import { CopySimple, GitBranch, Trash } from '@phosphor-icons/react';
import type { Page, PropertyValue } from '../../core/model.ts';
import { visibleId } from '../../core/git.ts';
import { api, type Backlink, type BranchLink } from '../api.ts';
import { useWs } from '../state.tsx';
import { formatDate, labelOf, rememberTitle } from './Cell.tsx';
import { OptionList, Popover } from './Menu.tsx';
import { epicOf } from '../../core/points.ts';
import { confirm } from './Confirm.tsx';
import { Editor } from './Editor.tsx';
import { PropertyEditor, TagPicker } from './PropertyEditor.tsx';
import { announceChange } from './ViewTable.tsx';

const isEmpty = (v: PropertyValue | undefined) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

export function PageView({ id }: { id: string }) {
  const { boot, setTitle, open, close } = useWs();
  const [page, setPage] = useState<Page | null>(null);
  const [backlinks, setBacklinks] = useState<Backlink[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showEmpty, setShowEmpty] = useState(false);
  const [title, setTitleDraft] = useState('');
  const [stories, setStories] = useState<Page[] | undefined>(undefined);

  useEffect(() => {
    let live = true;
    setPage(null);
    setError(null);
    api.page(id)
      .then((r) => {
        if (!live) return;
        setPage(r.page);
        setTitleDraft(r.page.title);
        setBacklinks(r.backlinks);
        setStories(r.stories);
        setTitle(id, r.page.title || 'Untitled');
        rememberTitle(r.page);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [id]);

  // Changed elsewhere (Claude, another window): take the new properties and title; the open editor keeps its text.
  useEffect(() => {
    const pull = () => api.page(id).then((r) => {
      setPage((prev) => (prev ? { ...r.page, body: prev.body } : prev));
      setBacklinks(r.backlinks);
      setStories(r.stories);
      if (!(document.activeElement as HTMLElement | null)?.matches('input.title')) setTitleDraft(r.page.title);
    }).catch(() => {});
    // An Epic shows its Stories and their points: any edit may change them.
    const pullEpic = () => { if (stories !== undefined) pull(); };
    window.addEventListener('ws:external', pull);
    window.addEventListener('ws:changed', pullEpic);
    return () => { window.removeEventListener('ws:external', pull); window.removeEventListener('ws:changed', pullEpic); };
  }, [id, stories !== undefined]);

  if (error) return <div className="content page"><p className="error">{error}</p></div>;
  if (!page) return <div className="content page"><p className="dim">Loading…</p></div>;

  const save = async (patch: Parameters<typeof api.update>[1]) => {
    try {
      const next = await api.update(page.id, patch);
      setPage(next);
      rememberTitle(next);
      setSaveError(null);
      announceChange();
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };
  const setProp = (pid: string) => (v: PropertyValue) => {
    // An Epic relation holds one Page.
    if (pid === 'epic' && Array.isArray(v) && v.length > 1) v = v.slice(-1);
    save({ props: { [pid]: v } });
  };
  const commitTitle = () => {
    if (title === page.title) return;
    setTitle(page.id, title || 'Untitled');
    save({ title });
  };

  const isEpic = page.types.includes('epic');
  // An Epic's points are its Stories', and an Epic has no Epic: both show apart, not as editors.
  const props = boot.properties.filter((p) => !(isEpic && (p.id === 'points' || p.id === 'epic')));
  const filled = props.filter((p) => !isEmpty(page.props[p.id]));
  const empty = props.filter((p) => isEmpty(page.props[p.id]));
  const typeName = (t: string) => boot.types.find((x) => x.id === t)?.name ?? t;

  return (
    <div className="content page">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {page.number !== null && <span className="dim">{visibleId(page.number)}</span>}
        <input className="title" aria-label="Title" placeholder="Untitled" value={title}
          onChange={(e) => setTitleDraft(e.target.value)} onBlur={commitTitle}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      </div>

      {saveError && <p className="error" role="alert">{saveError} <button className="linkbtn" onClick={() => setSaveError(null)}>Dismiss</button></p>}
      <dl className="props">
        <dt>Type</dt>
        <dd>
          <TagPicker label="Type" emptyText="No type" multiple value={page.types} set={(v) => save({ types: Array.isArray(v) ? v : [] })}
            options={boot.types.map((t) => ({ id: t.id, name: t.name, tone: 'type' }))} />
        </dd>
        {isEpic && (
          <>
            <dt>Points</dt>
            <dd>{String(page.props.points_done ?? 0)} of {String(page.props.points ?? 0)} done <span className="faint">(sum of its Stories)</span></dd>
            <dt>Stories</dt>
            <dd><EpicStories epic={page} stories={stories ?? []} onError={setSaveError} /></dd>
            <dt className="faint">Epic</dt>
            <dd className="faint" title="Stories belong to Epics; an Epic has none">Not for an Epic</dd>
          </>
        )}
        {(showEmpty ? props : filled).map((p) => (
          <PropRow key={p.id} name={p.name}><PropertyEditor prop={p} page={page} set={setProp(p.id)} /></PropRow>
        ))}
        <dt className="faint">Created</dt><dd className="dim">{formatDate(page.createdAt)}</dd>
        <dt className="faint">Last edited</dt><dd className="dim">{formatDate(page.updatedAt)}</dd>
      </dl>
      {empty.length > 0 && (
        <button className="linkbtn" style={{ alignSelf: 'flex-start' }} onClick={() => setShowEmpty((s) => !s)}>
          {showEmpty ? 'Hide empty properties' : `+ ${empty.length} empty`}
        </button>
      )}

      {page.number !== null && <Branches page={page} />}

      <div className="hr" />
      <Editor pageId={page.id} initial={page.body} onSave={(body) => save({ body })} />

      {backlinks.length > 0 && (
        <section className="backlinks" aria-label="Linked from">
          <h2>Linked from</h2>
          {backlinks.map((b) => (
            <button key={b.id} className="backlink" onClick={(e) => open(b.id, { newTab: e.metaKey })}>
              {b.number !== null && <span className="dim">{visibleId(b.number)}</span>}
              <strong>{b.title || 'Untitled'}</strong>
              <span className="dim">{b.types.map(typeName).join(', ')}</span>
              {b.snippet && <span className="snip">{b.snippet}</span>}
            </button>
          ))}
        </section>
      )}

      <div className="row">
        <button className="btn" onClick={async () => {
          const name = page.title || 'Untitled';
          if (!(await confirm({ title: `Move “${name}” to Trash?`, body: 'You can restore it from Trash for 30 days. After that it is deleted for good.', action: 'Move to Trash' }))) return;
          await api.trash(page.id); announceChange(); close(page.id);
        }}>
          <Trash size={13} aria-hidden="true" /> Move to Trash
        </button>
      </div>
    </div>
  );
}

/** An Epic's Stories: open one, take one out of the Epic, or add Stories to it. */
function EpicStories({ epic, stories, onError }: { epic: Page; stories: Page[]; onError: (m: string) => void }) {
  const { boot, open } = useWs();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Page[]>([]);
  const addBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!adding) return;
    const t = setTimeout(() => api.search(q, 'story').then(setHits), 80);
    return () => clearTimeout(t);
  }, [q, adding]);
  const status = boot.properties.find((p) => p.id === 'status');
  const setEpic = async (story: string, v: string[] | null) => {
    try { await api.update(story, { props: { epic: v } }); } catch (e) { onError((e as Error).message); }
    announceChange();
  };
  const ws = (p: Page) => (p.number !== null ? visibleId(p.number) : '');
  const opts = hits.filter((h) => !stories.some((s) => s.id === h.id)).map((h) => {
    const other = epicOf(h);
    const otherEpic = other ? (labelOf(other) ?? 'another Epic') : null;
    return { id: h.id, name: h.title || 'Untitled', tone: 'plain', hint: [ws(h), otherEpic && `now in ${otherEpic}`].filter(Boolean).join(' · ') };
  });
  return (
    <div className="epic-stories" role="group" aria-label="Stories of this Epic">
      {stories.map((p) => {
        const st = status?.options?.find((o) => o.id === p.props.status);
        return (
          <span key={p.id} className="epic-story">
            <span className="dim">{ws(p)}</span>
            <button className="linkbtn" onClick={(e) => open(p.id, { newTab: e.metaKey })}>{p.title || 'Untitled'}</button>
            {st && <span className={`pill ${st.group}`}>{st.name}</span>}
            {typeof p.props.points === 'number' && <span className="faint">{p.props.points} pt</span>}
            <button className="tag-x" aria-label={`Take ${p.title || 'Untitled'} out of this Epic`} title="Take out of this Epic" onClick={() => setEpic(p.id, null)}>×</button>
          </span>
        );
      })}
      <button ref={addBtn} type="button" className="prop-trigger add" aria-label="Add a Story to this Epic" aria-expanded={adding} onClick={() => setAdding((a) => !a)}>
        <span className="faint">{stories.length ? '+ Add a Story' : 'No Stories yet. + Add one'}</span>
      </button>
      {adding && (
        <Popover anchor={addBtn} label="Add a Story to this Epic" width={360} onClose={() => setAdding(false)}>
          <OptionList label="Find a Story" placeholder="Find a Story by title or id" empty="No Story matches" onQuery={setQ} options={opts}
            onPick={(sid) => { const h = hits.find((x) => x.id === sid); if (h) rememberTitle(h); setEpic(sid, [epic.id]); setAdding(false); }} />
        </Popover>
      )}
    </div>
  );
}

function PropRow({ name, children }: { name: string; children: React.ReactNode }) {
  return <><dt>{name}</dt><dd>{children}</dd></>;
}

/** Local branches whose name contains this Page's WS id, and the name to create one. */
function Branches({ page }: { page: Page }) {
  const [data, setData] = useState<{ name: string | null; branches: BranchLink[] } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { api.branches(page.id).then(setData).catch(() => setData({ name: null, branches: [] })); }, [page.id, page.title]);
  if (!data?.name) return null;
  return (
    <div className="row">
      <GitBranch size={15} aria-hidden="true" className="faint" />
      {data.branches.map((b) => (
        b.url
          ? <a key={b.repo + b.branch} className="chip" href={b.url} target="_blank" rel="noreferrer"><span className="dim">{b.repo}</span>{b.branch}</a>
          : <span key={b.repo + b.branch} className="chip"><span className="dim">{b.repo}</span>{b.branch}</span>
      ))}
      {!data.branches.length && <span className="dim">No branch yet.</span>}
      <button className="btn" onClick={async () => { await navigator.clipboard.writeText(data.name!); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
        <CopySimple size={13} aria-hidden="true" /> {copied ? 'Copied' : 'Copy branch name'}
      </button>
    </div>
  );
}
