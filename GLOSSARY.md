# Workspace

A personal app for documentation and task planning: a Notion-like docs side and a Jira-like tasks side built on one store of **Pages**. One user, for now.

## Pages

**Page**:
The one kind of object in the app, and one row of the **Database**: an id, a **Title**, **Property** values shown at its top, and a free-form body below. Every doc, meeting note, manual, action item, epic and story is a Page.
_Avoid_: Item, row, note, ticket, document (as the general term)

**Title**:
The text that names a **Page**; the cell that opens the Page from a **View**.
_Avoid_: Name, heading

**Type**:
A label that says what kind of thing a **Page** is: Document, Meeting, Manual, Action item, Epic, Story. A Page may have several Types, but never both Epic and Story. The user creates and edits Types; Epic and Story are built in because **Sprints** depend on them.
_Avoid_: Kind, category, note_type (as the general term)

**Sub-page**:
A **Page** placed inside another Page's body, where it shows as a clickable link rather than its content. It is in the **Database** like any Page, and has no **Type** until given one.
_Avoid_: Child, nested page

**Section**:
A Page in the sidebar whose body holds one or more **Views**, gathering Pages for one purpose: Documentation, Meetings, Manuals, Action items, Backlog, Sprints. A Section never shows as a row in a View. The six the app starts with are built in: they can be renamed and reordered but not moved to Trash; Sections the owner adds can be.
_Avoid_: Area, space, workspace

**Database**:
The single collection that holds every **Page**, including untyped **Sub-pages**. There is only one.
_Avoid_: Table (as an object), items DB

**View**:
A display of the **Database** filtered (at least by **Type**), sorted, and showing chosen **Properties** as columns. A Page added in a View takes that View's filter values.
_Avoid_: Linked database, table, database view

**Person**:
A name from a list the user keeps, used to say who a **Page** is assigned to. Not an account: only the user signs in.
_Avoid_: User, member, assignee (as the object)

## Properties

**Property**:
A named, typed field of the **Database**, such as Due date or Tags. A **View** decides whether it shows as a column. A property's value in a cell is a value, not a **Page**.
_Avoid_: Column (as the object), field, attribute

**Select**:
A **Property** kind with options the user defines and adds to on the spot; each Select either allows one option or several.
_Avoid_: Multi-select (as a separate kind), tag field

**Status**:
A property kind whose options the user defines, each option falling into one of three fixed groups: not started, in progress, done. The groups let the app know when a **Page** is finished.
_Avoid_: State, stage

## Action items

**Action item**:
A **Page** of Type Action item. It should have an **Eisenhower priority**, but the app doesn't force it.
_Avoid_: Todo, task

**Eisenhower priority**:
One of four values: Important & urgent, Important & not urgent, Urgent & not important, Not important & not urgent.
_Avoid_: Priority (alone, which on the tasks side means **Rank**), quadrant

## Tasks

**Epic**:
A **Page** of Type Epic that groups **Stories**; its story points are the sum of its Stories' points and cannot be set. Its Page lists its Stories (add, take out). An Epic has no Epic.
_Avoid_: Project, initiative

**Story**:
A **Page** of Type Story: a piece of planned work, related to at most one **Epic** (which must be an Epic) and placed in at most one **Sprint**. A new Story, Epic or Action item starts "Not started".
_Avoid_: Ticket, issue, task

**Sprint**:
A named period with a start and end date that **Stories** are planned into. Sprints don't overlap; the current Sprint is the one containing today. Sprints are optional: until the user creates one, Stories live only in the **Backlog**.
_Avoid_: Cycle, iteration

**Backlog**:
The **Stories** that are in no **Sprint**.

**Rank**:
A Story's position relative to other Stories, set by dragging; there is no absolute priority on the tasks side.
_Avoid_: Priority, order

**Prefix**:
The short text before a Story's or Epic's number in its visible id, such as WS-12. One fixed prefix (WS) for the MVP.
_Avoid_: Project key

**Daily Work**: the one running diary Page, linked under Home in the sidebar and shown as a card on Home. It is not a Section and never a row in a View; newest day on top, each under a dd/mm/yyyy heading. It can be renamed but not moved to Trash.
