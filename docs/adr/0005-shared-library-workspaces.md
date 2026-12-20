# 0005 — Personal workspaces share one library

Accepted December 19, 2026.

A workspace selects content from its owner's library. The existing account boundary continues to govern permissions, global search, embeddings, attachments and AI access. A workspace cannot restrict which account material the assistant may retrieve.

Store explicit membership and root order independently of content. Opening a folder includes its children dynamically. Opening an individual child also records its own membership, so it survives removal of the folder. Hide duplicate roots when the folder is present. Removing an inherited child records an exclusion that reopening clears.

The default view inherits existing folders, loose items and the original account shortcut record. A resumable migration stores its cursor with the workspace. Other views have separate shortcut records. Deleting an extra view removes its preferences and schedules membership cleanup. It never deletes library content.

Remember the active view and saved tab IDs locally. Keep draft text, attachments and session state in memory during view switches. Keep an in-flight reply attached to its original chat. Switching views does not change that chat's destination.
