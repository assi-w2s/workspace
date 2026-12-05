// What the app creates on first run (GOALS.md, "First run creates..."). All of it can be edited or deleted.
import type { FilterCondition, Property, Type, View, ViewColumn } from '../core/model.ts';

export const TYPES: Type[] = [
  { id: 'doc', name: 'Document', icon: 'file' },
  { id: 'meeting', name: 'Meeting', icon: 'calendar' },
  { id: 'manual', name: 'Manual', icon: 'book' },
  { id: 'action', name: 'Action item', icon: 'check-square' },
  { id: 'epic', name: 'Epic', icon: 'stack', builtin: 'epic' },
  { id: 'story', name: 'Story', icon: 'list', builtin: 'story' },
];

const statusOptions = [
  { id: 'not_started', name: 'Not started', group: 'not_started' as const },
  { id: 'in_progress', name: 'In progress', group: 'in_progress' as const },
  { id: 'done', name: 'Done', group: 'done' as const },
];

export const PROPERTIES: Property[] = [
  { id: 'status', name: 'Status', kind: 'status', options: statusOptions, builtin: true },
  {
    id: 'doc_status', name: 'Doc status', kind: 'status',
    options: [
      { id: 'draft', name: 'Draft', group: 'in_progress' },
      { id: 'published', name: 'Published', group: 'done' },
    ],
  },
  { id: 'tags', name: 'Tags', kind: 'select', multiple: true, options: [] },
  { id: 'date', name: 'Date', kind: 'date' },
  { id: 'attendees', name: 'Attendees', kind: 'person' },
  { id: 'note_type', name: 'Note type', kind: 'select', options: [] },
  {
    id: 'priority', name: 'Eisenhower priority', kind: 'select', builtin: true,
    options: [
      { id: 'iu', name: 'Important & urgent' },
      { id: 'in', name: 'Important & not urgent' },
      { id: 'nu', name: 'Urgent & not important' },
      { id: 'nn', name: 'Not important & not urgent' },
    ],
  },
  { id: 'due', name: 'Due date', kind: 'date' },
  { id: 'from', name: 'From', kind: 'relation' },
  { id: 'points', name: 'Points', kind: 'number', builtin: true },
  { id: 'sprint', name: 'Sprint', kind: 'sprint', builtin: true },
  { id: 'epic', name: 'Epic', kind: 'relation', builtin: true },
  { id: 'assigned', name: 'Assigned to', kind: 'person' },
];

export interface SeedSection {
  id: string;
  title: string;
  icon: string;
  intro?: string; // a paragraph above the Views; the owner can edit it
  views: Omit<View, 'sectionId'>[];
}

const cols = (...fields: string[]): ViewColumn[] => fields.map((field) => ({ field }));
const ofType = (t: string): FilterCondition => ({ field: 'type', op: 'contains', value: t });

const quadrant = (id: string, name: string, cond: FilterCondition): Omit<View, 'sectionId'> => ({
  id, name, filter: [ofType('action'), cond], sort: [{ field: 'due', dir: 'asc' }],
  columns: cols('title', 'status', 'due', 'from'), hideDone: true,
});

export const SECTIONS: SeedSection[] = [
  {
    id: 'sec-docs', title: 'Documentation', icon: 'file',
    views: [{ id: 'v-docs', name: 'Documents', filter: [ofType('doc')], sort: [{ field: 'last_edited', dir: 'desc' }], columns: cols('title', 'type', 'tags', 'doc_status', 'created') }],
  },
  {
    id: 'sec-meetings', title: 'Meetings', icon: 'calendar',
    views: [{ id: 'v-meetings', name: 'Meetings', filter: [ofType('meeting')], sort: [{ field: 'date', dir: 'desc' }], columns: cols('title', 'date', 'attendees', 'note_type') }],
  },
  {
    id: 'sec-manuals', title: 'Manuals', icon: 'book',
    views: [{ id: 'v-manuals', name: 'Manuals', filter: [ofType('manual')], sort: [{ field: 'title', dir: 'asc' }], columns: cols('title', 'tags', 'doc_status', 'last_edited') }],
  },
  {
    id: 'sec-actions', title: 'Action items', icon: 'check-square', intro: 'Everything with Type Action item, by Eisenhower priority.',
    views: [
      quadrant('v-iu', 'Important & urgent', { field: 'priority', op: 'is', value: 'iu' }),
      quadrant('v-in', 'Important & not urgent', { field: 'priority', op: 'is', value: 'in' }),
      quadrant('v-nu', 'Urgent & not important', { field: 'priority', op: 'is', value: 'nu' }),
      quadrant('v-nn', 'Not important & not urgent', { field: 'priority', op: 'is', value: 'nn' }),
      quadrant('v-np', 'No priority', { field: 'priority', op: 'is_empty' }),
    ],
  },
  {
    id: 'sec-backlog', title: 'Backlog', icon: 'list', intro: 'Stories in no Sprint, in Rank order. Drag to reorder.',
    views: [
      { id: 'v-epics', name: 'Epics', filter: [ofType('epic')], sort: [{ field: 'rank', dir: 'asc' }], columns: cols('id', 'title', 'status', 'points') },
      {
        id: 'v-stories', name: 'Stories', filter: [ofType('story'), { field: 'sprint', op: 'is_empty' }], sort: [{ field: 'rank', dir: 'asc' }],
        columns: cols('id', 'title', 'epic', 'status', 'points', 'assigned', 'sprint', 'created', 'branches'),
      },
    ],
  },
  // The Sprints Section lists Sprints itself; it holds no Views until Sprints exist.
  { id: 'sec-sprints', title: 'Sprints', icon: 'pulse', views: [] },
];

export const DEFAULT_SETTINGS = {
  repos: ['~/Projects/dinner-table', '~/Projects/workspace'],
  theme: 'dark',
};
