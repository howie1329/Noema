# Note body is Markdown; Tiptap is the editor

Noema notes store **Markdown in `body`** and keep **`title` as its own field**. The in-app **note editor** uses **Tiptap** (ProseMirror in memory) but Convex never stores editor JSON—only the serialized Markdown after save.

The editor is **StarterKit-class blocks** (headings, lists, code, and so on) with **Markdown round-trip** and debounced autosave. The slash menu and the properties block have shipped. A requested change to the writing, from chat or from an in-note ask, is written through `editNote`. The persistence rule is unchanged.

A PDF, a download, and a file written to a repo are exports of that Markdown. Other `@Noema` requests (a reminder, research, an export) are model judgment from the prompt. They are not further editor modes, and they do not change this storage rule. See `docs/PRODUCT_BRIEF.md`.

Considered storing ProseMirror JSON or YAML frontmatter in `body`; rejected to keep search, export, link capture, and agent tooling aligned with the product brief’s “Markdown is source of truth” rule and to avoid title/body duplication.