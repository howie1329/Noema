/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as aiEdits from "../aiEdits.js";
import type * as chats from "../chats.js";
import type * as embedQuery from "../embedQuery.js";
import type * as embeddings from "../embeddings.js";
import type * as generateEmbedding from "../generateEmbedding.js";
import type * as health from "../health.js";
import type * as learn from "../learn.js";
import type * as learning from "../learning.js";
import type * as lib_apply_note_span from "../lib/apply_note_span.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_embedding_config from "../lib/embedding_config.js";
import type * as lib_embedding_jobs from "../lib/embedding_jobs.js";
import type * as lib_embedding_model from "../lib/embedding_model.js";
import type * as lib_embedding_provider from "../lib/embedding_provider.js";
import type * as lib_learning from "../lib/learning.js";
import type * as lib_learning_fields from "../lib/learning_fields.js";
import type * as lib_memory_sections from "../lib/memory_sections.js";
import type * as lib_mentions from "../lib/mentions.js";
import type * as lib_merge_search from "../lib/merge_search.js";
import type * as lib_note_links from "../lib/note_links.js";
import type * as lib_note_properties from "../lib/note_properties.js";
import type * as lib_note_versions from "../lib/note_versions.js";
import type * as lib_note_writes from "../lib/note_writes.js";
import type * as lib_project_assign from "../lib/project_assign.js";
import type * as lib_search_revision from "../lib/search_revision.js";
import type * as lib_sidebar_order from "../lib/sidebar_order.js";
import type * as lib_sync_note_project_chats from "../lib/sync_note_project_chats.js";
import type * as lib_workspace from "../lib/workspace.js";
import type * as memory from "../memory.js";
import type * as memoryIndex from "../memoryIndex.js";
import type * as memoryRetrieval from "../memoryRetrieval.js";
import type * as messages from "../messages.js";
import type * as noteEditProposals from "../noteEditProposals.js";
import type * as noteLinks from "../noteLinks.js";
import type * as noteVersions from "../noteVersions.js";
import type * as notes from "../notes.js";
import type * as projects from "../projects.js";
import type * as search from "../search.js";
import type * as sidebar from "../sidebar.js";
import type * as users from "../users.js";
import type * as workspaceItems from "../workspaceItems.js";
import type * as workspaces from "../workspaces.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  aiEdits: typeof aiEdits;
  chats: typeof chats;
  embedQuery: typeof embedQuery;
  embeddings: typeof embeddings;
  generateEmbedding: typeof generateEmbedding;
  health: typeof health;
  learn: typeof learn;
  learning: typeof learning;
  "lib/apply_note_span": typeof lib_apply_note_span;
  "lib/auth": typeof lib_auth;
  "lib/embedding_config": typeof lib_embedding_config;
  "lib/embedding_jobs": typeof lib_embedding_jobs;
  "lib/embedding_model": typeof lib_embedding_model;
  "lib/embedding_provider": typeof lib_embedding_provider;
  "lib/learning": typeof lib_learning;
  "lib/learning_fields": typeof lib_learning_fields;
  "lib/memory_sections": typeof lib_memory_sections;
  "lib/mentions": typeof lib_mentions;
  "lib/merge_search": typeof lib_merge_search;
  "lib/note_links": typeof lib_note_links;
  "lib/note_properties": typeof lib_note_properties;
  "lib/note_versions": typeof lib_note_versions;
  "lib/note_writes": typeof lib_note_writes;
  "lib/project_assign": typeof lib_project_assign;
  "lib/search_revision": typeof lib_search_revision;
  "lib/sidebar_order": typeof lib_sidebar_order;
  "lib/sync_note_project_chats": typeof lib_sync_note_project_chats;
  "lib/workspace": typeof lib_workspace;
  memory: typeof memory;
  memoryIndex: typeof memoryIndex;
  memoryRetrieval: typeof memoryRetrieval;
  messages: typeof messages;
  noteEditProposals: typeof noteEditProposals;
  noteLinks: typeof noteLinks;
  noteVersions: typeof noteVersions;
  notes: typeof notes;
  projects: typeof projects;
  search: typeof search;
  sidebar: typeof sidebar;
  users: typeof users;
  workspaceItems: typeof workspaceItems;
  workspaces: typeof workspaces;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
