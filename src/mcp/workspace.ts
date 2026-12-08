// What the MCP tools do, in the Workspace's own terms. Every change goes through the app's HTTP API
// (the same calls the web app makes), so the app's rules apply and an open window sees it at once.
import { visibleId } from '../core/git.ts';
import { blocksToMarkdown, markdownToBlocks, type LinkCtx } from '../core/markdown.ts';
import { DAILY_WORK, type Page, type Person, type Property, type PropertyValue, type Sprint, type Type, type View } from '../core/model.ts';
import { addToToday, diaryDate } from '../core/diary.ts';
import { phase } from '../core/sprints.ts';

export type Fetch = (path: string, init?: RequestInit) => Promise<Response>;

interface Boot { sections: Page[]; views: View[]; types: Type[]; properties: Property[]; people: Person[]; sprints: Sprint[] }

export class WorkspaceError extends Error {}

const norm = (s: string) => s.trim().toLowerCase();
const today = () => new Date().toISOString().slice(0, 10);

export class Workspace {
  private fetch: Fetch;
  private base: string;
  constructor(fetch: Fetch, base = 'http://127.0.0.1:4317') {
    this.fetch = fetch;
    this.base = base;
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let r: Response;
    try {
      r = await this.fetch(path, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new WorkspaceError(`The Workspace app isn't answering at ${this.base}. Start it with "npm run service:install" in ~/Projects/workspace.`);
    }
    if (r.status === 204) return undefined as T;
    const data = await r.json().catch(() => null);
    if (!r.ok) throw new WorkspaceError((data as { error?: string } | null)?.error ?? `HTTP ${r.status}`);
    return data as T;
  }

  private boot(): Promise<Boot> { return this.call<Boot>('GET', '/api/bootstrap'); }
  private async pageById(id: string): Promise<Page> { return (await this.call<{ page: Page }>('GET', `/api/pages/${id}`)).page; }

  // ---- finding things by the names people use ----

  /** A Page from "WS-12", its internal id, or its exact (or only matching) title. */
  async findPage(ref: string): Promise<Page> {
    const r = ref.trim();
    const ws = r.match(/^ws-?(\d+)$/i);
    const hits = await this.call<Page[]>('GET', `/api/search?q=${encodeURIComponent(ws ? `WS-${ws[1]}` : r)}`);
    if (ws) {
      const p = hits.find((h) => h.number === Number(ws[1]));
      if (p) return this.pageById(p.id);
      throw new WorkspaceError(`No Page ${r.toUpperCase()}.`);
    }
    try { return await this.pageById(r); } catch { /* not an id */ }
    const exact = hits.filter((h) => norm(h.title) === norm(r));
    if (exact.length === 1) return this.pageById(exact[0].id);
    if (!exact.length && hits.length === 1) return this.pageById(hits[0].id);
    if (!hits.length) throw new WorkspaceError(`No Page matches "${r}".`);
    throw new WorkspaceError(`"${r}" matches several Pages: ${hits.slice(0, 8).map(this.label).join('; ')}. Use the WS id or the exact title.`);
  }

  private label = (p: Page) => `${p.number !== null ? visibleId(p.number) + ' ' : ''}${p.title || 'Untitled'}`;

  private typeId(b: Boot, name: string): string {
    const t = b.types.find((x) => norm(x.name) === norm(name) || x.id === name || norm(x.name) === norm(name).replace(/s$/, ''));
    if (!t) throw new WorkspaceError(`No Type "${name}". Types: ${b.types.map((x) => x.name).join(', ')}.`);
    return t.id;
  }

  private property(b: Boot, name: string): Property {
    const p = b.properties.find((x) => norm(x.name) === norm(name) || x.id === name);
    if (!p) throw new WorkspaceError(`No property "${name}". Properties: ${b.properties.map((x) => x.name).join(', ')}.`);
    return p;
  }

  /** Readable values ("In progress", "Dana", "S3", "WS-4") into what the database stores. New select options and people are added. */
  private async toProps(b: Boot, input: Record<string, unknown>): Promise<Record<string, PropertyValue>> {
    const out: Record<string, PropertyValue> = {};
    for (const [name, raw] of Object.entries(input)) {
      const prop = this.property(b, name);
      const list = (v: unknown): string[] => (v === null || v === undefined || v === '' ? [] : Array.isArray(v) ? v.map(String) : [String(v)]);
      if (raw === null || raw === '' || (Array.isArray(raw) && !raw.length)) { out[prop.id] = null; continue; }
      switch (prop.kind) {
        case 'select': {
          const ids: string[] = [];
          for (const v of list(raw)) {
            let o = prop.options?.find((x) => norm(x.name) === norm(v) || x.id === v);
            if (!o) {
              o = { id: crypto.randomUUID(), name: v.trim() };
              prop.options = [...(prop.options ?? []), o];
              await this.call('PUT', `/api/properties/${prop.id}`, prop);
            }
            ids.push(o.id);
          }
          out[prop.id] = prop.multiple ? ids : ids[ids.length - 1];
          break;
        }
        case 'status': {
          const v = norm(String(raw));
          const o = prop.options?.find((x) => norm(x.name) === v || x.id === v || x.group === v.replace(/ /g, '_'));
          if (!o) throw new WorkspaceError(`${prop.name} can be: ${prop.options?.map((x) => x.name).join(', ')}.`);
          out[prop.id] = o.id;
          break;
        }
        case 'person': {
          const ids: string[] = [];
          for (const v of list(raw)) {
            let p = b.people.find((x) => norm(x.name) === norm(v) || x.id === v);
            if (!p) { p = await this.call<Person>('POST', '/api/people', { name: v.trim() }); b.people.push(p); }
            ids.push(p.id);
          }
          out[prop.id] = ids;
          break;
        }
        case 'relation': {
          const ids: string[] = [];
          for (const v of list(raw)) ids.push((await this.findPage(v)).id);
          out[prop.id] = prop.id === 'epic' ? ids.slice(-1) : ids;
          break;
        }
        case 'sprint': {
          const v = String(raw);
          if (norm(v) === 'backlog' || norm(v) === 'none') { out[prop.id] = null; break; }
          const s = b.sprints.find((x) => norm(x.name) === norm(v) || x.id === v) ?? (norm(v) === 'current' ? b.sprints.find((x) => phase(x, today()) === 'current') : undefined);
          if (!s) throw new WorkspaceError(`No Sprint "${v}". Sprints: ${b.sprints.map((x) => x.name).join(', ') || 'none yet (create one first)'}.`);
          out[prop.id] = s.id;
          break;
        }
        case 'number': {
          const n = Number(raw);
          if (Number.isNaN(n)) throw new WorkspaceError(`${prop.name} takes a number.`);
          out[prop.id] = n;
          break;
        }
        case 'checkbox': out[prop.id] = raw === true || norm(String(raw)) === 'true' || norm(String(raw)) === 'yes' ? true : null; break;
        case 'date': {
          const v = String(raw).slice(0, 10);
          if (!/^\d{4}-\d\d-\d\d$/.test(v)) throw new WorkspaceError(`${prop.name} takes a date like 2026-12-31.`);
          out[prop.id] = v;
          break;
        }
        default: out[prop.id] = String(raw);
      }
    }
    return out;
  }

  /** "[[WS-12]]" and "[[Title]]" in Markdown become links to those Pages. */
  private async blocks(md: string): Promise<unknown[]> {
    const refs = [...md.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].trim());
    const ids = new Map<string, string>();
    for (const r of refs) { try { ids.set(r, (await this.findPage(r)).id); } catch { /* left as text */ } }
    return markdownToBlocks(md, (r) => ids.get(r) ?? null);
  }

  // ---- what Claude reads ----

  private readable(b: Boot, p: Page) {
    const props: Record<string, unknown> = {};
    for (const prop of b.properties) {
      const v = p.props[prop.id];
      if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
      const list = Array.isArray(v) ? v.map(String) : [String(v)];
      const opt = (id: string) => prop.options?.find((o) => o.id === id)?.name ?? id;
      props[prop.name] =
        prop.kind === 'select' ? (prop.multiple ? list.map(opt) : opt(list[0]))
        : prop.kind === 'status' ? opt(list[0])
        : prop.kind === 'person' ? list.map((id) => b.people.find((x) => x.id === id)?.name ?? id)
        : prop.kind === 'sprint' ? b.sprints.find((s) => s.id === list[0])?.name ?? list[0]
        : prop.kind === 'relation' ? list
        : v;
    }
    return {
      id: p.id,
      ws: p.number !== null ? visibleId(p.number) : null,
      title: p.title || 'Untitled',
      types: p.types.map((t) => b.types.find((x) => x.id === t)?.name ?? t),
      properties: props,
      last_edited: p.updatedAt,
      url: `${this.base}/p/${encodeURIComponent(p.id)}`,
    };
  }

  /** Relation values are shown as "WS-4 Title". */
  private async withRelations(b: Boot, p: Page) {
    const r = this.readable(b, p);
    for (const prop of b.properties.filter((x) => x.kind === 'relation')) {
      const ids = r.properties[prop.name] as string[] | undefined;
      if (ids) r.properties[prop.name] = await Promise.all(ids.map(async (id) => { try { return this.label(await this.pageById(id)); } catch { return '(deleted)'; } }));
    }
    return r;
  }

  async overview() {
    const b = await this.boot();
    return {
      sections: b.sections.map((s) => ({ title: s.title, tables: b.views.filter((v) => v.sectionId === s.id).map((v) => v.name) })),
      types: b.types.map((t) => t.name),
      properties: b.properties.map((p) => ({
        name: p.name, kind: p.kind + (p.multiple ? ' (several)' : ''),
        ...(p.options ? { options: p.options.map((o) => o.name) } : {}),
      })),
      sprints: b.sprints.map((s) => ({ name: s.name, starts_on: s.startsOn, ends_on: s.endsOn, phase: phase(s, today()) })),
      people: b.people.map((p) => p.name),
      notes: [
        'Epic and Story Pages get a WS id (WS-12). A Page is never both an Epic and a Story; a Story has at most one Epic (property "Epic"), which must be an Epic; an Epic has none. An Epic\'s points are the sum of its Stories\' and cannot be set.',
        'New Stories, Epics and Action items start "Not started".',
        'A Story with an empty Sprint is in the Backlog. Set Sprint to a Sprint name, "current", or "Backlog".',
        'Action items are ordered by "Eisenhower priority".',
        'The owner\'s running diary is the Page "Daily Work", newest day on top under a dd/mm/yyyy heading. Add to it with add_to_daily_work.',
        'In Markdown content, [[WS-12]] or [[Exact title]] links to another Page.',
      ],
    };
  }

  async search(query: string) {
    const b = await this.boot();
    return (await this.call<Page[]>('GET', `/api/search?q=${encodeURIComponent(query)}`)).map((p) => this.readable(b, p));
  }

  async getPage(ref: string) {
    const b = await this.boot();
    const p = await this.findPage(ref);
    const { backlinks, stories } = await this.call<{ backlinks: { id: string; number: number | null; title: string }[]; stories?: Page[] }>('GET', `/api/pages/${p.id}`);
    const labels = new Map<string, string>();
    const ctx: LinkCtx = {
      pageLabel: (id) => labels.get(id) ?? id,
      pagePath: (id) => `${this.base}/p/${id}`,
      imagePath: (url) => (url.startsWith('/') ? this.base + url : url),
      viewName: (id) => b.views.find((v) => v.id === id)?.name ?? null,
    };
    for (const m of JSON.stringify(p.body ?? '').matchAll(/"pageId":"([^"]+)"/g)) {
      try { labels.set(m[1], `[[${this.label(await this.pageById(m[1]))}]]`); } catch { labels.set(m[1], '(deleted page)'); }
    }
    return {
      ...(await this.withRelations(b, p)),
      content: blocksToMarkdown(p.body, ctx).replace(/\[(\[\[[^\]]+\]\])\]\([^)]+\)/g, '$1'),
      linked_from: backlinks.map((x) => `${x.number !== null ? visibleId(x.number) + ' ' : ''}${x.title}`),
      ...(stories ? { stories: stories.map(this.label) } : {}),
    };
  }

  /** The tables of a Section with their rows; for Sprints, each Sprint's Stories. */
  async listSection(name: string, includeDone = false) {
    const b = await this.boot();
    const sec = b.sections.find((s) => norm(s.title) === norm(name) || s.id === name);
    if (!sec) throw new WorkspaceError(`No Section "${name}". Sections: ${b.sections.map((s) => s.title).join(', ')}.`);
    const tables: { table: string; rows: ReturnType<Workspace['readable']>[] }[] = [];
    if (sec.id === 'sec-sprints') {
      for (const s of b.sprints) {
        const view = { id: `sprint-${s.id}`, sectionId: sec.id, name: s.name, columns: [], sort: [{ field: 'rank', dir: 'asc' as const }],
          filter: [{ field: 'type', op: 'contains' as const, value: 'story' }, { field: 'sprint', op: 'is' as const, value: s.id }] };
        const rows = await this.call<Page[]>('POST', '/api/rows', { view, done: includeDone });
        tables.push({ table: `${s.name} (${phase(s, today())}, ${s.startsOn} to ${s.endsOn})`, rows: rows.map((p) => this.readable(b, p)) });
      }
    } else {
      for (const v of b.views.filter((x) => x.sectionId === sec.id)) {
        const rows = await this.call<Page[]>('GET', `/api/views/${v.id}/rows${includeDone ? '?done=1' : ''}`);
        tables.push({ table: v.name, rows: rows.map((p) => this.readable(b, p)) });
      }
    }
    return { section: sec.title, tables };
  }

  // ---- what Claude changes ----

  async createPage(input: { title: string; type?: string | string[]; properties?: Record<string, unknown>; content?: string; parent?: string }) {
    const b = await this.boot();
    const types = (Array.isArray(input.type) ? input.type : input.type ? [input.type] : []).map((t) => this.typeId(b, t));
    const props = await this.toProps(b, input.properties ?? {});
    const parentId = input.parent ? (await this.findPage(input.parent)).id : undefined;
    let p = await this.call<Page>('POST', '/api/pages', { title: input.title, types, props, ...(parentId ? { parentId } : {}) });
    if (input.content) p = await this.call<Page>('PATCH', `/api/pages/${p.id}`, { body: await this.blocks(input.content) });
    return this.withRelations(await this.boot(), p);
  }

  async updatePage(input: { page: string; title?: string; add_types?: string[]; remove_types?: string[]; properties?: Record<string, unknown>; content?: string; content_mode?: 'replace' | 'append' }) {
    const b = await this.boot();
    const p = await this.findPage(input.page);
    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.add_types?.length || input.remove_types?.length) {
      const add = (input.add_types ?? []).map((t) => this.typeId(b, t));
      const remove = new Set((input.remove_types ?? []).map((t) => this.typeId(b, t)));
      patch.types = [...new Set([...p.types.filter((t) => !remove.has(t)), ...add])];
    }
    if (input.properties) patch.props = await this.toProps(b, input.properties);
    if (input.content !== undefined) {
      const blocks = await this.blocks(input.content);
      patch.body = input.content_mode === 'replace' || !Array.isArray(p.body) ? blocks : [...(p.body as unknown[]), ...blocks];
    }
    const next = await this.call<Page>('PATCH', `/api/pages/${p.id}`, patch);
    return this.withRelations(await this.boot(), next);
  }

  /** Text under today's dd/mm/yyyy heading at the top of Daily Work (the heading is added if today has none). */
  async addToDailyWork(content: string) {
    const p = await this.pageById(DAILY_WORK);
    const label = diaryDate();
    const body = addToToday(p.body, label, await this.blocks(content));
    await this.call<Page>('PATCH', `/api/pages/${DAILY_WORK}`, { body });
    return { added_under: label, page: p.title, url: `${this.base}/p/${DAILY_WORK}` };
  }

  async trash(ref: string) {
    const p = await this.findPage(ref);
    await this.call('DELETE', `/api/pages/${p.id}`);
    return { moved_to_trash: this.label(p), note: 'It can be restored from Trash in the app for 30 days.' };
  }

  async createSprint(input: { name: string; starts_on: string; ends_on?: string }) {
    const s = await this.call<Sprint>('POST', '/api/sprints', { name: input.name, startsOn: input.starts_on, ...(input.ends_on ? { endsOn: input.ends_on } : {}) });
    return { name: s.name, starts_on: s.startsOn, ends_on: s.endsOn, phase: phase(s, today()) };
  }
}
