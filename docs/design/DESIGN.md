# Design

Approved by the owner on 2026-12-05 from the mockups on the design canvas (https://claude.ai/artifact/FpLBpD3npuUwDmPJAJdfy9; copies in `mockups/`). Calm and dense like Notion; dark olive is the default theme.

## Layout
- Left sidebar (220–240 px): Sections (Documentation, Meetings, Manuals, Action items, Backlog, Sprints) in the owner's order (drag, or ⌥↑ ⌥↓), then "New section", Settings and Trash.
- Back and Forward arrows at the left of the tab bar, as in Slack; they stay in the current tab.
- Every choice opens a floating list under its control, never the browser's own menu: search at the top, options as coloured tags (a stable colour per option), a check on the chosen ones, arrows and Enter to pick, Escape or a click outside to close, and "Create …" where new options are allowed. View settings is one such panel, with tabs for Columns, Filter, Sort and Group; on/off settings are switches.
- Typing shows an accent-coloured caret; the row being added to a table is tinted with an accent bar.
- Tabs across the top for open Pages; ⌘O search button at the right of the tab bar.
- Content column max 1000 px (860 px for an open Page), padding 40/48 px.
- Tables: header 13 px muted, rows 14 px, 1 px row rules, 8 px radius frame, "+ New" as the last row, "+" to add a column.
- Status as pills (12 px, radius 10 px). Eisenhower Views: headed by an uppercase 13 px label with a colour dot and a count.

## Type
The Mac system font (San Francisco, via `-apple-system, system-ui`), weights 400/500/600/700. No bundled font: the owner chose it over adding a font package (2026-12-05). Page title 32 px / 700 / -0.02em; section heads 15 px / 700; body 14 px (tables), 16 px / 1.6 (page bodies).

## Colours (dark, default)
| Token | Hex | Use |
|---|---|---|
| bg | `#161A14` | page background |
| surface | `#1B2018` | sidebar, tab bar, quiet panels |
| active | `#2A3225` | selected sidebar item |
| border | `#2E3629` | frames, dividers |
| rule | `#252B21` | table row rules |
| ink | `#E6E8DF` | primary text |
| ink-2 | `#C2C7B8` | secondary text |
| muted | `#A3A99A` | labels, column heads |
| faint | `#8C9283` | hints, counts |
| accent | `#9DB462` | primary buttons (text `#10140C`), active tab line, progress |
| link | `#B5C77E` / hover `#CFDD9E` | links |
| urgent | `#F08A4B` | Important & urgent, overdue dates |
| amber | `#D9B44A` | Urgent & not important |
| pill not started | bg `#2A3026` / fg `#C2C7B8` | |
| pill in progress | bg `#2F3B22` / fg `#C5D98C` | |
| pill done | bg `#22392A` / fg `#9FD4A8` | |
| pill type | bg `#2B2F45` / fg `#C3C8F0` | |
| mention / drag row | `#263020` | |
| tags t1–t8 | gray, brown, orange, yellow, green, blue, purple, pink tints (see `theme.css`) | option tags |
| pop | `#20261C` | floating lists and panels |

A light theme is a setting, derived from the first mockup round (white ground, ink `#1F1F1E`, accent `#0F766E`).

## Icons
Inline stroke icons (1.8 px), Phosphor in the app. No emoji.
