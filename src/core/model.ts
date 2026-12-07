// Domain types. Terms follow GLOSSARY.md.

export type PropertyKind =
  | 'text'
  | 'number'
  | 'date' // ISO date, no time: "2026-12-05"
  | 'select' // config.multiple decides one option or several
  | 'status' // options each belong to a StatusGroup
  | 'person' // values are Person ids, several allowed
  | 'relation' // values are Page ids
  | 'checkbox'
  | 'url'
  | 'sprint'; // value is a Sprint id; built in, one per Story

export type StatusGroup = 'not_started' | 'in_progress' | 'done';

export interface SelectOption {
  id: string;
  name: string;
  color?: string;
  group?: StatusGroup; // only for kind 'status'
}

export interface Property {
  id: string;
  name: string;
  kind: PropertyKind;
  options?: SelectOption[]; // select and status
  multiple?: boolean; // select
  builtin?: boolean; // used by app logic (Type, Status, Points, Sprint, Epic, Eisenhower priority)
}

/** Automatic, read-only columns every View may show. */
export type AutoColumn = 'id' | 'title' | 'type' | 'created' | 'last_edited' | 'branches' | 'linked_from';

export type PropertyValue = string | number | boolean | string[] | null;

export interface Page {
  id: string; // internal id
  number: number | null; // visible WS-n, Epics and Stories only
  title: string;
  types: string[]; // Type ids
  props: Record<string, PropertyValue>; // keyed by Property id
  body: unknown; // BlockNote document (JSON)
  parentId: string | null; // the Page whose body holds this Sub-page
  rank: string; // fractional index; order among Stories
  sidebar: number | null; // position in the sidebar when the Page is a Section
  createdAt: string; // ISO timestamp
  updatedAt: string;
  deletedAt: string | null; // in Trash when set
}

export interface Type {
  id: string;
  name: string;
  icon?: string;
  builtin?: 'epic' | 'story';
}

export type FilterOp =
  | 'is'
  | 'is_not'
  | 'contains' // text contains; multi-valued contains value
  | 'not_contains'
  | 'is_empty'
  | 'is_not_empty'
  | 'before'
  | 'after'
  | 'on_or_before'
  | 'on_or_after'
  | 'in_group'; // status option in a StatusGroup

export interface FilterCondition {
  field: string; // Property id, or 'type' | 'title' | 'created' | 'last_edited'
  op: FilterOp;
  value?: PropertyValue;
}

export interface Sort {
  field: string; // Property id, auto column, or 'rank'
  dir: 'asc' | 'desc';
}

export interface ViewColumn {
  field: string; // Property id or AutoColumn
  width?: number;
  hidden?: boolean;
}

export interface View {
  id: string;
  sectionId: string; // the Section Page whose body holds it
  name: string;
  filter: FilterCondition[]; // AND
  sort: Sort[];
  columns: ViewColumn[];
  groupBy?: string | null; // a select or status Property id
  hideDone?: boolean; // the "show done" toggle, off = hide
}

export interface Person {
  id: string;
  name: string;
}

export interface Sprint {
  id: string;
  name: string;
  startsOn: string; // ISO date
  endsOn: string; // ISO date, inclusive
}

export const PREFIX = 'WS';

/** The Sections the app starts with. They can be renamed and reordered, not moved to Trash. */
export const BUILT_IN_SECTIONS = ['sec-docs', 'sec-meetings', 'sec-manuals', 'sec-actions', 'sec-backlog', 'sec-sprints'];

/** The one running diary Page, linked from the sidebar and Home. Like a built-in Section, it stays out of Trash. */
export const DAILY_WORK = 'daily-work';
