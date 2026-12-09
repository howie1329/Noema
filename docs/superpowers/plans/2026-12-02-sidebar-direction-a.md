# Sidebar Direction A Implementation Plan

Status: implemented. Historical plan, not a description of the current app.

> **For agentic workers:** Use superpowers:executing-plans task-by-task.

**Goal:** Nested notes under projects on Home, with UI SDK `createTreeReorder` for assign/reorder. Project home stays in main.

**Spec:** [../specs/2026-12-02-sidebar-project-backbone-design.md](../specs/2026-12-02-sidebar-project-backbone-design.md)

**Tech Stack:** Convex (`sidebarOrder`, `moveInSidebar`), `@ui-sdk/core` + `@ui-sdk/react` in `apps/web`, existing shadcn sidebar chrome.

## Sequence

1. Branch + UI SDK install (done on `cursor/sidebar-direction-a-f2d0`)
2. Data + tests: `sidebarOrder`, `countsByProject`, `moveInSidebar`, sort/move helpers
3. Tree without drag
4. Drag kernel + row menu
5. Create inheritance
6. typecheck / lint / spec status
