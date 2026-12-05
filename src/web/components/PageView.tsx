// One Page: Title, Types and Properties at the top, the body below, then "Linked from".
import { useEffect, useState } from 'react';
import { CopySimple, GitBranch, Trash } from '@phosphor-icons/react';
import type { Page, PropertyValue } from '../../core/model.ts';
import { visibleId } from '../../core/git.ts';
import { api, type Backlink, type BranchLink } from '../api.ts';
import { useWs } from '../state.tsx';
import { formatDate, rememberTitle } from './Cell.tsx';
import { Editor } from './Editor.tsx';
import { PropertyEditor } from './PropertyEditor.tsx';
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
        setTitle(id, r.page.title || 'Untitled');
        rememberTitle(r.page);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [id]);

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
  const props = boot.properties.filter((p) => !(isEpic && p.id === 'points'));
  const filled = props.filter((p) => !isEmpty(page.props[p.id]));
  const empty = props.filter((p) => isEmpty(page.props[p.id]));
  const typeName = (t: string) => boot.types.find((x) => x.id === t)?.name ?? t;
  const otherTypes = boot.types.filter((t) => !page.types.includes(t.id));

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
          {page.types.map((t) => (
            <span key={t} className="pill type">
              {typeName(t)}{' '}
              <button className="linkbtn" aria-label={`Remove type ${typeName(t)}`} onClick={() => save({ types: page.types.filter((x) => x !== t) })}>×</button>
            </span>
          ))}
          <select aria-label="Add a type" value="" onChange={(e) => e.target.value && save({ types: [...page.types, e.target.value] })}
            style={{ border: 0, background: 'none', color: 'var(--faint)', cursor: 'pointer' }}>
            <option value="">{page.types.length ? '+' : 'No type'}</option>
            {otherTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </dd>
        {isEpic && (
          <>
            <dt>Points</dt>
            <dd>{String(page.props.points_done ?? 0)} of {String(page.props.points ?? 0)} done <span className="faint">(sum of its Stories)</span></dd>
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
      <Editor pageId={page.id} initial={page.body} theme={boot.settings.theme ?? 'dark'} onSave={(body) => save({ body })} />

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
        <button className="btn" onClick={async () => { await api.trash(page.id); announceChange(); close(page.id); }}>
          <Trash size={13} aria-hidden="true" /> Move to Trash
        </button>
      </div>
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
