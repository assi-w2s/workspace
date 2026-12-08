// The Database: one SQLite file (ADR 0002, 0003, 0004). Plain SQL, JSON columns.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { latestLine } from '../core/diary.ts';
import { BUILT_IN_SECTIONS, DAILY_WORK, type Page, type Person, type Property, type PropertyValue, type Sprint, type Type, type View } from '../core/model.ts';
import { rankAfterLast, rankBetween } from '../core/rank.ts';
import { linkedPageIds, plainText } from '../core/links.ts';
import { epicOf, epicPoints, needsNumber, typesProblem } from '../core/points.ts';

/** Types whose new Pages get the first "Not started" status. */
const STARTS_NOT_STARTED = ['story', 'epic', 'action'];
import { defaultsFromFilter, indexProperties, isDone, runView, statusGroupOf } from '../core/views.ts';
import { currentSprint, endedWithUnfinished, nextSprint, validateSprint } from '../core/sprints.ts';
import { DEFAULT_SETTINGS, PROPERTIES, SECTIONS, TYPES } from './seed.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  number INTEGER UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  types TEXT NOT NULL DEFAULT '[]',
  props TEXT NOT NULL DEFAULT '{}',
  body TEXT,
  parent_id TEXT,
  rank TEXT NOT NULL,
  sidebar INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS pages_parent ON pages(parent_id);
CREATE TABLE IF NOT EXISTS links (
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE INDEX IF NOT EXISTS links_to ON links(to_id);
CREATE TABLE IF NOT EXISTS properties (id TEXT PRIMARY KEY, position INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS types (id TEXT PRIMARY KEY, position INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS views (id TEXT PRIMARY KEY, section_id TEXT NOT NULL, position INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sprints (id TEXT PRIMARY KEY, name TEXT NOT NULL, starts_on TEXT NOT NULL, ends_on TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export class NotFound extends Error {}
export class Invalid extends Error {}

interface PageRow {
  id: string; number: number | null; title: string; types: string; props: string; body: string | null;
  parent_id: string | null; rank: string; sidebar: number | null; created_at: string; updated_at: string; deleted_at: string | null;
}

const toPage = (r: PageRow): Page => ({
  id: r.id, number: r.number, title: r.title, types: JSON.parse(r.types), props: JSON.parse(r.props),
  body: r.body ? JSON.parse(r.body) : null, parentId: r.parent_id, rank: r.rank, sidebar: r.sidebar,
  createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at,
});

export interface Backlink { id: string; number: number | null; title: string; types: string[]; snippet: string }

export class Store {
  readonly db: DatabaseSync;
  private now: () => Date;

  /** `readOnly`: open an existing database without changing anything (the export uses this). */
  constructor(path: string, opts: { now?: () => Date; readOnly?: boolean } = {}) {
    this.db = new DatabaseSync(path, { readOnly: !!opts.readOnly });
    this.now = opts.now ?? (() => new Date());
    if (opts.readOnly) {
      this.db.exec('PRAGMA busy_timeout = 5000;');
      return;
    }
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.db.exec(SCHEMA);
    if (!this.getSetting('seeded')) this.seed();
    this.ensureDailyWork();
    this.purgeTrash();
  }

  close(): void {
    this.db.close();
  }

  private stamp(): string {
    return this.now().toISOString();
  }

  /** One transaction; a tx inside another joins the outer one. */
  private tx<T>(fn: () => T): T {
    if (this.db.isTransaction) return fn();
    this.db.exec('BEGIN');
    try {
      const out = fn();
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  // ---- settings ----
  getSetting<T = unknown>(key: string): T | null {
    const r = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return r ? (JSON.parse(r.value) as T) : null;
  }
  setSetting(key: string, value: unknown): void {
    this.db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
  }

  /** The Daily Work Page exists once; added here so older databases get it too. Never overwritten. */
  private ensureDailyWork(): void {
    const stamp = this.stamp();
    this.db
      .prepare('INSERT OR IGNORE INTO pages(id, title, types, props, body, rank, sidebar, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(DAILY_WORK, 'Daily Work', '[]', '{}', null, rankAfterLast([]), null, stamp, stamp);
  }

  private seed(): void {
    this.tx(() => {
      TYPES.forEach((t, i) => this.db.prepare('INSERT INTO types(id, position, data) VALUES (?, ?, ?)').run(t.id, i, JSON.stringify(t)));
      PROPERTIES.forEach((p, i) => this.db.prepare('INSERT INTO properties(id, position, data) VALUES (?, ?, ?)').run(p.id, i, JSON.stringify(p)));
      const stamp = this.stamp();
      let rank: string | null = null;
      SECTIONS.forEach((s, i) => {
        rank = rankBetween(rank, null);
        const intro = s.intro ? [{ type: 'paragraph', content: [{ type: 'text', text: s.intro, styles: {} }] }] : [];
        const body = [...intro, ...s.views.map((v) => ({ type: 'view', props: { viewId: v.id } }))];
        this.db
          .prepare('INSERT INTO pages(id, title, types, props, body, rank, sidebar, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(s.id, s.title, '[]', JSON.stringify({ icon: s.icon }), JSON.stringify(body), rank, i, stamp, stamp);
        s.views.forEach((v, j) => this.db.prepare('INSERT INTO views(id, section_id, position, data) VALUES (?, ?, ?, ?)').run(v.id, s.id, j, JSON.stringify({ ...v, sectionId: s.id })));
      });
      for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) this.setSetting(k, v);
      this.setSetting('next_number', 1);
      this.setSetting('seeded', true);
    });
  }

  // ---- schema-ish lists ----
  types(): Type[] {
    return (this.db.prepare('SELECT data FROM types ORDER BY position').all() as { data: string }[]).map((r) => JSON.parse(r.data));
  }
  properties(): Property[] {
    return (this.db.prepare('SELECT data FROM properties ORDER BY position').all() as { data: string }[]).map((r) => JSON.parse(r.data));
  }
  views(sectionId?: string): View[] {
    const rows = sectionId
      ? this.db.prepare('SELECT data FROM views WHERE section_id = ? ORDER BY position').all(sectionId)
      : this.db.prepare('SELECT data FROM views ORDER BY section_id, position').all();
    return (rows as { data: string }[]).map((r) => JSON.parse(r.data));
  }
  view(id: string): View {
    const r = this.db.prepare('SELECT data FROM views WHERE id = ?').get(id) as { data: string } | undefined;
    if (!r) throw new NotFound(`No View ${id}`);
    return JSON.parse(r.data);
  }
  people(): Person[] {
    return this.db.prepare('SELECT id, name FROM people ORDER BY name').all() as unknown as Person[];
  }
  sprints(): Sprint[] {
    return (this.db.prepare('SELECT id, name, starts_on, ends_on FROM sprints ORDER BY starts_on').all() as { id: string; name: string; starts_on: string; ends_on: string }[])
      .map((r) => ({ id: r.id, name: r.name, startsOn: r.starts_on, endsOn: r.ends_on }));
  }

  saveType(t: Type): Type {
    const exists = this.db.prepare('SELECT 1 FROM types WHERE id = ?').get(t.id);
    if (exists) this.db.prepare('UPDATE types SET data = ? WHERE id = ?').run(JSON.stringify(t), t.id);
    else this.db.prepare('INSERT INTO types(id, position, data) VALUES (?, (SELECT COALESCE(MAX(position), -1) + 1 FROM types), ?)').run(t.id, JSON.stringify(t));
    return t;
  }
  deleteType(id: string): void {
    const t = this.types().find((x) => x.id === id);
    if (t?.builtin) throw new Invalid('Epic and Story are built in and cannot be deleted.');
    this.tx(() => {
      this.db.prepare('DELETE FROM types WHERE id = ?').run(id);
      // Pages that had the Type lose it.
      const rows = this.db.prepare("SELECT id, types FROM pages WHERE EXISTS (SELECT 1 FROM json_each(pages.types) WHERE value = ?)").all(id) as { id: string; types: string }[];
      for (const r of rows) this.db.prepare('UPDATE pages SET types = ? WHERE id = ?').run(JSON.stringify((JSON.parse(r.types) as string[]).filter((x) => x !== id)), r.id);
    });
  }

  saveProperty(p: Property): Property {
    const exists = this.db.prepare('SELECT 1 FROM properties WHERE id = ?').get(p.id);
    if (exists) this.db.prepare('UPDATE properties SET data = ? WHERE id = ?').run(JSON.stringify(p), p.id);
    else this.db.prepare('INSERT INTO properties(id, position, data) VALUES (?, (SELECT COALESCE(MAX(position), -1) + 1 FROM properties), ?)').run(p.id, JSON.stringify(p));
    return p;
  }
  deleteProperty(id: string): void {
    const p = this.properties().find((x) => x.id === id);
    if (p?.builtin) throw new Invalid(`${p.name} is used by the app and cannot be deleted.`);
    this.tx(() => {
      this.db.prepare('DELETE FROM properties WHERE id = ?').run(id);
      this.db.prepare("UPDATE pages SET props = json_remove(props, '$.' || ?) WHERE json_type(props, '$.' || ?) IS NOT NULL").run(id, id);
    });
  }

  saveView(v: View): View {
    const exists = this.db.prepare('SELECT 1 FROM views WHERE id = ?').get(v.id);
    if (exists) this.db.prepare('UPDATE views SET data = ?, section_id = ? WHERE id = ?').run(JSON.stringify(v), v.sectionId, v.id);
    else this.db.prepare('INSERT INTO views(id, section_id, position, data) VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM views WHERE section_id = ?), ?)').run(v.id, v.sectionId, v.sectionId, JSON.stringify(v));
    return v;
  }
  deleteView(id: string): void {
    this.db.prepare('DELETE FROM views WHERE id = ?').run(id);
  }

  addPerson(name: string): Person {
    const p = { id: randomUUID(), name: name.trim() };
    if (!p.name) throw new Invalid('A person needs a name.');
    this.db.prepare('INSERT INTO people(id, name) VALUES (?, ?)').run(p.id, p.name);
    return p;
  }
  renamePerson(id: string, name: string): void {
    this.db.prepare('UPDATE people SET name = ? WHERE id = ?').run(name.trim(), id);
  }
  deletePerson(id: string): void {
    this.db.prepare('DELETE FROM people WHERE id = ?').run(id);
  }

  saveSprint(s: Sprint): Sprint {
    const errors = validateSprint(s, this.sprints());
    if (errors.length) throw new Invalid(errors.join(' '));
    this.db
      .prepare('INSERT INTO sprints(id, name, starts_on, ends_on) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, starts_on = excluded.starts_on, ends_on = excluded.ends_on')
      .run(s.id, s.name, s.startsOn, s.endsOn);
    return s;
  }
  deleteSprint(id: string): void {
    this.tx(() => {
      this.db.prepare("UPDATE pages SET props = json_remove(props, '$.sprint') WHERE json_extract(props, '$.sprint') = ?").run(id);
      this.db.prepare('DELETE FROM sprints WHERE id = ?').run(id);
    });
  }
  /** Move a Sprint's unfinished Stories to another Sprint, or to the Backlog when `to` is null. */
  moveUnfinished(fromSprintId: string, to: string | null): number {
    const props = indexProperties(this.properties());
    const stories = this.allPages().filter((p) => p.props.sprint === fromSprintId && statusGroupOf(props.get('status'), p.props.status ?? null) !== 'done');
    for (const s of stories) this.updatePage(s.id, { props: { sprint: to } });
    return stories.length;
  }

  /** Ended Sprints that still hold unfinished Stories, with where they would move. */
  endedSprints(today: string): { sprint: Sprint; unfinished: number; next: Sprint | null }[] {
    const status = indexProperties(this.properties()).get('status');
    const pages = this.allPages();
    const count = (id: string) => pages.filter((p) => p.props.sprint === id && statusGroupOf(status, p.props.status ?? null) !== 'done').length;
    const sprints = this.sprints();
    return endedWithUnfinished(sprints, today, count).map((sprint) => ({ sprint, unfinished: count(sprint.id), next: nextSprint(sprint, sprints) }));
  }

  /** Rows for a View that isn't stored (a Sprint's Stories). */
  runAdhoc(view: View, showDone = false): Page[] {
    const all = this.allPages();
    return runView(view, all, indexProperties(this.properties()), showDone).map((p) => this.withComputed(p, all));
  }

  // ---- pages ----
  allPages(includeTrash = false): Page[] {
    const rows = this.db.prepare(`SELECT * FROM pages ${includeTrash ? '' : 'WHERE deleted_at IS NULL'}`).all() as unknown as PageRow[];
    return rows.map(toPage);
  }

  page(id: string): Page {
    const r = this.db.prepare('SELECT * FROM pages WHERE id = ?').get(id) as PageRow | undefined;
    if (!r) throw new NotFound(`No Page ${id}`);
    return this.withComputed(toPage(r));
  }

  pageByNumber(n: number): Page | null {
    const r = this.db.prepare('SELECT * FROM pages WHERE number = ?').get(n) as PageRow | undefined;
    return r ? this.withComputed(toPage(r)) : null;
  }

  /** Epic points are derived, never stored. */
  private withComputed(p: Page, all?: Page[]): Page {
    if (!p.types.includes('epic')) return p;
    const props = indexProperties(this.properties());
    const pts = epicPoints(p.id, all ?? this.allPages(), (s) => statusGroupOf(props.get('status'), s.props.status ?? null) === 'done');
    return { ...p, props: { ...p.props, points: pts.total, points_done: pts.done } };
  }

  sections(): Page[] {
    return (this.db.prepare('SELECT * FROM pages WHERE sidebar IS NOT NULL AND deleted_at IS NULL ORDER BY sidebar').all() as unknown as PageRow[]).map(toPage);
  }

  /** Puts the sidebar in this order. Every Section must be listed once. */
  orderSections(ids: string[]): void {
    const now = this.sections().map((p) => p.id);
    if (ids.length !== now.length || new Set(ids).size !== ids.length || !now.every((id) => ids.includes(id))) {
      throw new Invalid('List every Section once to reorder them.');
    }
    const set = this.db.prepare('UPDATE pages SET sidebar = ? WHERE id = ?');
    this.db.exec('BEGIN');
    try {
      ids.forEach((id, i) => set.run(i, id));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  /** What the Home page shows: open Pages per Section, the current Sprint, and recently edited Pages. */
  home(today: string): {
    sections: { id: string; count: number }[];
    urgent: number;
    sprint: { id: string; name: string; startsOn: string; endsOn: string; daysLeft: number; stories: number; done: number; points: number; pointsDone: number } | null;
    daily: { updatedAt: string; last: string | null } | null;
    recent: Page[];
  } {
    const all = this.allPages();
    const props = indexProperties(this.properties());
    const views = this.views();
    const cur = currentSprint(this.sprints(), today);
    const inSprint = cur ? all.filter((p) => p.types.includes('story') && p.props.sprint === cur.id) : [];
    const doneInSprint = inSprint.filter((p) => isDone(p, props));
    const pts = (ps: Page[]) => ps.reduce((n, p) => n + (typeof p.props.points === 'number' ? p.props.points : 0), 0);
    const sections = this.sections().map((sec) => {
      if (sec.id === 'sec-sprints') return { id: sec.id, count: inSprint.length - doneInSprint.length };
      const ids = new Set<string>();
      for (const v of views.filter((x) => x.sectionId === sec.id)) {
        for (const p of runView({ ...v, hideDone: true }, all, props, false)) ids.add(p.id);
      }
      return { id: sec.id, count: ids.size };
    });
    const day = (iso: string) => Date.parse(iso + 'T00:00:00Z') / 86_400_000;
    return {
      sections,
      urgent: views.some((v) => v.id === 'v-iu') ? runView({ ...this.view('v-iu'), hideDone: true }, all, props, false).length : 0,
      sprint: cur && {
        id: cur.id, name: cur.name, startsOn: cur.startsOn, endsOn: cur.endsOn, daysLeft: day(cur.endsOn) - day(today) + 1,
        stories: inSprint.length, done: doneInSprint.length, points: pts(inSprint), pointsDone: pts(doneInSprint),
      },
      daily: this.dailySummary(),
      recent: all.filter((p) => p.sidebar === null && p.id !== DAILY_WORK).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6),
    };
  }

  /** When Daily Work was last written, and its newest line (the diary is newest first). */
  private dailySummary(): { updatedAt: string; last: string | null } | null {
    let d: Page;
    try { d = this.page(DAILY_WORK); } catch { return null; }
    const blocks = Array.isArray(d.body) ? (d.body as unknown[]) : [];
    const last = latestLine(blocks as never[], (b) => plainText([b], 140));
    return { updatedAt: d.updatedAt, last };
  }

  /** A Story's Epic is an Epic, and an Epic has none. */
  private checkEpic(types: string[], value: PropertyValue | undefined): void {
    const ids = value === null || value === undefined ? [] : Array.isArray(value) ? value : [String(value)];
    if (!ids.length) return;
    if (types.includes('epic')) throw new Invalid('An Epic has no Epic: Stories belong to Epics.');
    for (const id of ids) {
      let target: Page;
      try { target = this.page(id); } catch { throw new Invalid('The Epic must be an Epic, and that Page is gone.'); }
      if (!target.types.includes('epic') || target.deletedAt) throw new Invalid(`The Epic must be an Epic; “${target.title || 'Untitled'}” is not one.`);
    }
  }

  /** The Stories of an Epic, not in Trash, in Rank order. */
  storiesOf(epicId: string): Page[] {
    return this.allPages().filter((p) => p.types.includes('story') && epicOf(p) === epicId).sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0));
  }

  runView(viewId: string, showDone = false): Page[] {
    const all = this.allPages();
    const rows = runView(this.view(viewId), all, indexProperties(this.properties()), showDone);
    return rows.map((p) => this.withComputed(p, all));
  }

  private takeNumber(): number {
    const n = this.getSetting<number>('next_number') ?? 1;
    this.setSetting('next_number', n + 1);
    return n;
  }

  createPage(input: { title?: string; types?: string[]; props?: Record<string, PropertyValue>; parentId?: string | null; body?: unknown; viewId?: string; view?: View; section?: boolean }): Page {
    return this.tx(() => {
      let types = input.types ?? [];
      let props: Record<string, PropertyValue> = {};
      const view = input.view ?? (input.viewId ? this.view(input.viewId) : null);
      if (view) {
        const d = defaultsFromFilter(view, indexProperties(this.properties()));
        types = [...new Set([...d.types, ...types])];
        props = { ...d.props };
      }
      props = { ...props, ...(input.props ?? {}) };
      const problem = typesProblem(types);
      if (problem) throw new Invalid(problem);
      if ('epic' in props) this.checkEpic(types, props.epic);
      // Stories, Epics and Action items start "Not started".
      if (props.status === undefined && STARTS_NOT_STARTED.some((t) => types.includes(t))) {
        const first = this.properties().find((p) => p.id === 'status')?.options?.find((o) => o.group === 'not_started');
        if (first) props.status = first.id;
      }
      const ranks = (this.db.prepare('SELECT rank FROM pages').all() as { rank: string }[]).map((r) => r.rank);
      const stamp = this.stamp();
      const page: Page = {
        id: randomUUID(), number: needsNumber(types) ? this.takeNumber() : null, title: input.title ?? '', types, props,
        body: input.body ?? null, parentId: input.parentId ?? null, rank: rankAfterLast(ranks),
        // A new Section goes to the bottom of the sidebar.
        sidebar: input.section ? ((this.db.prepare('SELECT MAX(sidebar) AS m FROM pages').get() as { m: number | null }).m ?? -1) + 1 : null,
        createdAt: stamp, updatedAt: stamp, deletedAt: null,
      };
      this.db
        .prepare('INSERT INTO pages(id, number, title, types, props, body, parent_id, rank, sidebar, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(page.id, page.number, page.title, JSON.stringify(types), JSON.stringify(props), page.body === null ? null : JSON.stringify(page.body), page.parentId, page.rank, page.sidebar, stamp, stamp);
      this.writeLinks(page.id, page.body);
      return page;
    });
  }

  /** `props` merges: a key set to null removes that value. */
  updatePage(id: string, patch: { title?: string; types?: string[]; props?: Record<string, PropertyValue>; body?: unknown; parentId?: string | null }): Page {
    return this.tx(() => {
      const cur = this.page(id);
      const types = patch.types ?? cur.types;
      const problem = typesProblem(types);
      if (problem) throw new Invalid(problem);
      const props = { ...cur.props };
      delete props.points_done;
      if (cur.types.includes('epic')) delete props.points; // derived
      if (patch.props && 'epic' in patch.props) this.checkEpic(types, patch.props.epic);
      for (const [k, v] of Object.entries(patch.props ?? {})) {
        if (v === null || (Array.isArray(v) && v.length === 0)) delete props[k];
        else props[k] = v;
      }
      if (types.includes('epic')) { delete props.epic; delete props.points; } // an Epic has no Epic; its points are its Stories'
      const number = cur.number ?? (needsNumber(types) ? this.takeNumber() : null);
      const body = 'body' in patch ? patch.body : cur.body;
      this.db
        .prepare('UPDATE pages SET number = ?, title = ?, types = ?, props = ?, body = ?, parent_id = ?, updated_at = ? WHERE id = ?')
        .run(number, patch.title ?? cur.title, JSON.stringify(types), JSON.stringify(props), body === null || body === undefined ? null : JSON.stringify(body), 'parentId' in patch ? (patch.parentId ?? null) : cur.parentId, this.stamp(), id);
      if ('body' in patch) this.writeLinks(id, body);
      return this.page(id);
    });
  }

  /** Drop a Page between two neighbours (their ids; null = list edge). */
  moveRank(id: string, beforeId: string | null, afterId: string | null): Page {
    const rankOf = (x: string | null) => (x ? this.page(x).rank : null);
    const rank = rankBetween(rankOf(beforeId), rankOf(afterId));
    this.db.prepare('UPDATE pages SET rank = ?, updated_at = ? WHERE id = ?').run(rank, this.stamp(), id);
    return this.page(id);
  }

  trashPage(id: string): void {
    this.page(id);
    if (BUILT_IN_SECTIONS.includes(id)) throw new Invalid('The built-in Sections stay; only Sections you added can go to Trash.');
    if (id === DAILY_WORK) throw new Invalid('Daily Work stays; it is your running diary.');
    this.db.prepare('UPDATE pages SET deleted_at = ? WHERE id = ?').run(this.stamp(), id);
  }
  /** Several Pages at once, all or none: to Trash, back from Trash, or the same property values on each. */
  bulk(ids: string[], op: { action: 'trash' } | { action: 'restore' } | { action: 'set'; props: Record<string, PropertyValue> }): number {
    if (!ids.length) return 0;
    return this.tx(() => {
      for (const id of ids) {
        if (op.action === 'trash') this.trashPage(id);
        else if (op.action === 'restore') this.restorePage(id);
        else this.updatePage(id, { props: op.props });
      }
      return ids.length;
    });
  }

  restorePage(id: string): Page {
    this.db.prepare('UPDATE pages SET deleted_at = NULL WHERE id = ?').run(id);
    return this.page(id);
  }
  trash(): Page[] {
    return (this.db.prepare('SELECT * FROM pages WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC').all() as unknown as PageRow[]).map(toPage);
  }
  /** Trash empties after 30 days. */
  purgeTrash(): number {
    const cutoff = new Date(this.now().getTime() - 30 * 24 * 3600 * 1000).toISOString();
    const gone = this.db.prepare('SELECT id FROM pages WHERE deleted_at IS NOT NULL AND deleted_at < ?').all(cutoff) as { id: string }[];
    this.tx(() => {
      for (const { id } of gone) {
        this.db.prepare('DELETE FROM links WHERE from_id = ? OR to_id = ?').run(id, id);
        this.db.prepare('DELETE FROM pages WHERE id = ?').run(id);
      }
    });
    return gone.length;
  }

  // ---- links ----
  private writeLinks(fromId: string, body: unknown): void {
    this.db.prepare('DELETE FROM links WHERE from_id = ?').run(fromId);
    for (const to of linkedPageIds(body)) if (to !== fromId) this.db.prepare('INSERT OR IGNORE INTO links(from_id, to_id) VALUES (?, ?)').run(fromId, to);
  }

  /** Pages whose bodies link to this one ("Linked from"). */
  backlinks(id: string): Backlink[] {
    const rows = this.db
      .prepare('SELECT p.* FROM links l JOIN pages p ON p.id = l.from_id WHERE l.to_id = ? AND p.deleted_at IS NULL ORDER BY p.updated_at DESC')
      .all(id) as unknown as PageRow[];
    const label = (pid: string) => {
      const r = this.db.prepare('SELECT number, title FROM pages WHERE id = ?').get(pid) as { number: number | null; title: string } | undefined;
      return r ? `${r.number !== null ? `WS-${r.number} ` : ''}${r.title || 'Untitled'}` : '';
    };
    return rows.map(toPage).map((p) => ({ id: p.id, number: p.number, title: p.title, types: p.types, snippet: plainText(p.body, 160, label) }));
  }

  // ---- search (⌘O) ----
  /** `type`: only Pages of that Type (the Epic picker lists Epics). */
  search(q: string, limit = 20, type?: string): Page[] {
    if (type) return this.search(q, 500).filter((p) => p.types.includes(type)).slice(0, limit);
    const s = q.trim();
    if (!s) return (this.db.prepare('SELECT * FROM pages WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT ?').all(limit) as unknown as PageRow[]).map(toPage);
    const num = s.match(/^(?:ws-?)?(\d+)$/i);
    const rows = this.db
      .prepare(`SELECT *, CASE WHEN number = ? THEN 0 WHEN title LIKE ? THEN 1 ELSE 2 END AS score
                FROM pages WHERE deleted_at IS NULL AND (number = ? OR title LIKE ?) ORDER BY score, updated_at DESC LIMIT ?`)
      .all(num ? Number(num[1]) : -1, `${s}%`, num ? Number(num[1]) : -1, `%${s}%`, limit) as unknown as PageRow[];
    return rows.map(toPage);
  }

  // ---- images (pasted into bodies; kept in the database so one backup covers them) ----
  addImage(mime: string, data: Uint8Array): string {
    const id = randomUUID();
    this.db.prepare('INSERT INTO images(id, mime, data, created_at) VALUES (?, ?, ?, ?)').run(id, mime, data, this.stamp());
    return id;
  }
  image(id: string): { mime: string; data: Uint8Array } {
    const r = this.db.prepare('SELECT mime, data FROM images WHERE id = ?').get(id) as { mime: string; data: Uint8Array } | undefined;
    if (!r) throw new NotFound(`No image ${id}`);
    return r;
  }
}
