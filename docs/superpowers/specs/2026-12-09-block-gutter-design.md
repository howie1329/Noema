# Block gutter — design

Date: 2026-12-09  
Status: accepted  
Source: product conversation 2026-12-09

## Goal

Give the note editor a Notion-style block gutter: plus, grip, drag to reorder, and a menu to turn a block into another type, duplicate it, or delete it. The saved note stays a Markdown string.

## Decisions

| Decision | Choice |
| --- | --- |
| Storage | Unchanged. `notes.body` is Markdown. Autosave still writes `getMarkdown()`. |
| Scope | Top-level blocks only. A list or a quote moves as one block. |
| Placement | A lane inside the note card. The article’s left padding grows so the title and the body share a new left edge. The plus and grip draw in that padding. |
| Surfaces | The open note and a draft note share one gutter. |
| Plus | On an empty paragraph, insert `/` so the existing slash menu opens. On any other block, insert an empty paragraph after it and put `/` there. |
| Grip drag | Moves that top-level block. One undo restores the order. |
| Grip click | Turn into the current slash types, duplicate after the block, or delete it. Deleting the only content block leaves one empty paragraph. |
| `@noema` chip | No gutter. It cannot be dragged. It still serializes to nothing. |
| Proposals | A drag is an edit. If it changes text a proposal matched, accept goes stale the same way typing does. The gutter does not apply a proposal. |

## Out of scope

Block ids, storing JSON, nested handles, colors, columns, toggles, and new slash items.
