// Typed calls to the local API.
import type { Page, Person, Property, PropertyValue, Sprint, Type, View } from '../core/model.ts';

export interface Bootstrap {
  sections: Page[];
  views: View[];
  types: Type[];
  properties: Property[];
  people: Person[];
  sprints: Sprint[];
  settings: { repos: string[]; theme: 'dark' | 'light' };
}
export interface Backlink { id: string; number: number | null; title: string; types: string[]; snippet: string }
export interface BranchLink { repo: string; branch: string; url: string | null }

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const msg = await res.json().then((j: { error?: string }) => j.error).catch(() => null);
    throw new Error(msg ?? `${res.status} ${res.statusText}`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const api = {
  bootstrap: () => call<Bootstrap>('GET', '/api/bootstrap'),
  adhocRows: (view: View, done = false) => call<Page[]>('POST', '/api/rows', { view, done }),
  endedSprints: (today: string) => call<{ sprint: Sprint; unfinished: number; next: Sprint | null }[]>('GET', `/api/sprints/ended?today=${today}`),
  rows: (viewId: string, done = false) => call<Page[]>('GET', `/api/views/${viewId}/rows${done ? '?done=1' : ''}`),
  page: (id: string) => call<{ page: Page; backlinks: Backlink[]; stories?: Page[] }>('GET', `/api/pages/${id}`),
  create: (input: { title?: string; types?: string[]; props?: Record<string, PropertyValue>; viewId?: string; view?: View; parentId?: string; section?: boolean }) => call<Page>('POST', '/api/pages', input),
  update: (id: string, patch: { title?: string; types?: string[]; props?: Record<string, PropertyValue>; body?: unknown }) => call<Page>('PATCH', `/api/pages/${id}`, patch),
  move: (id: string, before: string | null, after: string | null) => call<Page>('POST', `/api/pages/${id}/move`, { before, after }),
  trash: (id: string) => call<void>('DELETE', `/api/pages/${id}`),
  bulk: (ids: string[], op: { action: 'trash' } | { action: 'restore' } | { action: 'set'; props: Record<string, PropertyValue> }) =>
    call<{ count: number }>('POST', '/api/pages/bulk', { ids, ...op }),
  restore: (id: string) => call<Page>('POST', `/api/pages/${id}/restore`),
  trashList: () => call<Page[]>('GET', '/api/trash'),
  home: (today: string) => call<Home>('GET', `/api/home?today=${today}`),
  orderSections: (ids: string[]) => call<Page[]>('PUT', '/api/sections/order', ids),
  search: (q: string, type?: string) => call<Page[]>('GET', `/api/search?q=${encodeURIComponent(q)}${type ? `&type=${encodeURIComponent(type)}` : ''}`),
  branches: (id: string) => call<{ name: string | null; branches: BranchLink[] }>('GET', `/api/pages/${id}/branches`),
  saveProperty: (p: Property) => call<Property>('PUT', `/api/properties/${p.id}`, p),
  newProperty: (p: Omit<Property, 'id'>) => call<Property>('POST', '/api/properties', p),
  saveType: (t: Type) => call<Type>('PUT', `/api/types/${t.id}`, t),
  newType: (t: Omit<Type, 'id'>) => call<Type>('POST', '/api/types', t),
  deleteType: (id: string) => call<void>('DELETE', `/api/types/${id}`),
  newView: (v: Omit<View, 'id'>) => call<View>('POST', '/api/views', v),
  saveView: (v: View) => call<View>('PUT', `/api/views/${v.id}`, v),
  addPerson: (name: string) => call<Person>('POST', '/api/people', { name }),
  newSprint: (s: { name: string; startsOn: string; endsOn?: string }) => call<Sprint>('POST', '/api/sprints', s),
  saveSprint: (s: Sprint) => call<Sprint>('PUT', `/api/sprints/${s.id}`, s),
  deleteSprint: (id: string) => call<void>('DELETE', `/api/sprints/${id}`),
  moveUnfinished: (id: string, to: string | null) => call<{ moved: number }>('POST', `/api/sprints/${id}/move-unfinished`, { to }),
  uploadImage: async (file: File): Promise<string> => {
    const res = await fetch('/api/images', { method: 'POST', headers: { 'content-type': file.type }, body: file });
    if (!res.ok) throw new Error(((await res.json()) as { error: string }).error);
    return ((await res.json()) as { url: string }).url;
  },
};

export interface Home {
  sections: { id: string; count: number }[];
  urgent: number;
  sprint: { id: string; name: string; startsOn: string; endsOn: string; daysLeft: number; stories: number; done: number; points: number; pointsDone: number } | null;
  daily: { updatedAt: string; last: string | null } | null;
  recent: Page[];
}
