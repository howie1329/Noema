# Note project change syncs note-scoped chats

When a note’s `projectId` changes, all chats with that `noteId` get the same `projectId` (including cleared → loose).

**Rationale:** Note-scoped chat is opened from the note; the person expects chat and note to live in the same project. Letting them diverge creates confusing context and bad defaults for new messages.

**Rejected:** Chats keep their own `projectId` independently — only needed for multi-project chat experiments; not v1.

**Scope:** Convex `notes.update` (or a dedicated `assignNoteProject` mutation) patches matching `chats` in the same transaction batch. Does not change `noteId` on chats.