# Design

Approved by the owner on 2026-12-05 from the mockups on the design canvas (https://claude.ai/artifact/FpLBpD3npuUwDmPJAJdfy9; copies in `mockups/`). Calm and dense like Notion; dark olive is the default theme. Livened up on 2026-12-05 at the owner's request ("less bleak, a bit more fun"): a brighter lime accent, a hue per Section, a lime-to-teal gradient for the brand and highlights, and a soft glow at the top of each page in its Section's hue.

## Layout
- Left sidebar (220–240 px): Home at the top, then the Sections (Documentation, Meetings, Manuals, Action items, Backlog, Sprints) in the owner's order (drag, or ⌥↑ ⌥↓), then "New section", Settings and Trash.
- Home: the date and a greeting, a card per Section in sidebar order (its hue, what it holds, how many open items in big numbers, Action items flags urgent ones, Sprints shows the current Sprint's days left and progress), then the six most recently edited Pages. A fresh start and closing the last tab land on Home.
- Back and Forward arrows at the left of the tab bar, as in Slack; they stay in the current tab.
- Every choice opens a floating list under its control, never the browser's own menu: search at the top, options as coloured tags (a stable colour per option), a check on the chosen ones, arrows and Enter to pick, Escape or a click outside to close, and "Create …" where new options are allowed. View settings is one such panel, with tabs for Columns, Filter, Sort and Group; on/off settings are switches.
- Anything that deletes asks first in a small centred dialog: an icon (bin for Trash, warning when it can't be undone), the question naming the item, one line on what happens, Cancel (focused) and the action in the urgent colour. Esc or a click outside cancels.
- Typing shows an accent-coloured caret; the row being added to a table is tinted with an accent bar.
- Tabs across the top for open Pages; ⌘⇧W closes the current tab (closing the last one opens Home); ⌘O search button at the right of the tab bar.
- Content column max 1000 px (860 px for an open Page), padding 40/48 px.
- Tables: header 13 px muted, rows 14 px, 1 px row rules, 8 px radius frame, "+ New" as the last row, "+" to add a column.
- Status as pills (12 px, radius 10 px). Eisenhower Views: headed by an uppercase 13 px label with a colour dot and a count.

## Type
The Mac system font (San Francisco, via `-apple-system, system-ui`), weights 400/500/600/700. No bundled font: the owner chose it over adding a font package (2026-12-05). Page title 32 px / 700 / -0.02em; section heads 15 px / 700; body 14 px (tables), 16 px / 1.6 (page bodies).

## Colours (dark, default)
| Token | Hex | Use |
|---|---|---|
| bg | `#12150F` | page background |
| surface | `#171C13` | sidebar, tab bar, quiet panels |
| active | `#242C1D` | selected sidebar item |
| border | `#2B3424` | frames, dividers |
| rule | `#20271B` | table row rules |
| ink | `#ECEFE4` | primary text |
| ink-2 | `#C9CFBD` | secondary text |
| muted | `#A6AE98` | labels, column heads |
| faint | `#8E9682` | hints, counts |
| accent | `#B5E061` | primary buttons (text `#10150A`, gradient in dark), active tab line, progress |
| link | `#C3E57E` / hover `#DDF2AE` | links |
| urgent | `#FF8A5C` | Important & urgent, overdue dates |
| amber | `#F2C14E` | Urgent & not important |
| pill not started | bg `#2A3026` / fg `#C2C7B8` | |
| pill in progress | bg `#2F3B22` / fg `#C5D98C` | |
| pill done | bg `#22392A` / fg `#9FD4A8` | |
| pill type | bg `#2B2F45` / fg `#C3C8F0` | |
| mention / drag row | `#263020` | |
| tags t1–t8 | gray, brown, orange, yellow, green, blue, purple, pink tints (see `theme.css`) | option tags |
| pop | `#1C2217` | floating lists and panels |
| gradient | `#D4F57A` → `#7FD67A` → `#22B3A6` | brand, active tab line, primary buttons, counts |
| Section hues | blue `#6CB4FF`, violet `#B79CFF`, amber `#F2C14E`, coral `#FF8A5C`, lime `#B5E061`, teal `#4FD1C5` | sidebar chips, Section headings, page glow |

A light theme is a setting, derived from the first mockup round (white ground, ink `#1C2017`, accent `#0E8A7A`), with darker versions of the same Section hues.

## Icons
Inline stroke icons (1.8 px), Phosphor in the app. No emoji. Each Section icon sits in a rounded chip tinted with its hue: Documentation blue, Meetings violet, Manuals amber, Action items coral, Backlog lime, Sprints teal (new Sections: blue).

App icon (`src/web/public/icon.svg`, PNGs rendered from it): a lime-to-teal gradient tile with a dark page of three tasks (two done, one open) and an orange spark at the corner: docs + tasks + a spark of something new.

## Daily Work
One diary Page (pink, NotePencil) under Home in the sidebar and the first card on Home (newest line, when written). Home cards, 3 a row: Daily Work, Action items, Meetings, then Backlog, Sprints, Manuals; other Sections after. Newest day on top: "Today" adds the date (dd/mm/yyyy) as an H2 at the top, once a day; it opens with the cursor at the end of the newest day. Claude adds to it with the add_to_daily_work tool. Editor shortcuts: `> ` toggle list, `" ` quote, ⌘⌥Q quote.

## Selecting several rows
Every table has a checkbox column at the left (shown on hover, always once something is ticked); the header box selects all, Shift-click a range. A bar at the bottom: "N selected · Set… · Open · Move to Trash · ×". Set… offers the table's columns plus what it filters or groups on (Eisenhower priority, Sprint), and sets one value on every row in one step. Move to Trash asks first, then offers Undo for 8 s. Esc or × clears. Ticking in another table clears the first.

## Editor
Headings: H1 2.6em, H2 2.1em, H3 1.45em. "/" opens the menu only at the start of a line or after a space (dates like 30/07/2025 stay text); with no match, Enter closes the menu and starts a new line.

## Epics
The Epic picker (cell, Page, Set…) lists only Epics and holds one: a pick replaces it. An Epic's Page shows Points (sum of its Stories), a Stories row (WS id, title, status, points; × takes one out; "+ Add a Story" lists Stories only, hinting if one is in another Epic) and Epic greyed out ("Not for an Epic"). With an Epic selected, Set… offers neither Points nor Epic.

## Width
Pages of tables (Sections, Sprints) are wide (up to 1680px); documents and Home keep their reading width. A table's Title column defaults to 32%.
