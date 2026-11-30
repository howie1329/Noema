# Note body is Markdown; Tiptap is the editor

Noema notes store **Markdown in `body`** and keep **`title` as its own field**. The in-app **note editor** uses **Tiptap** (ProseMirror in memory) but Convex never stores editor JSON—only the serialized Markdown after save.

v0.1 editor scope: **StarterKit-class blocks** (headings, lists, code, etc.) with **Markdown round-trip**, debounced autosave unchanged. Slash menu, properties block, `@@agent`, and in-note edit review come later without changing the persistence rule.

Considered storing ProseMirror JSON or YAML frontmatter in `body`; rejected to keep search, export, link capture, and agent tooling aligned with the product brief’s “Markdown is source of truth” rule and to avoid title/body duplication.