import type { NoteScope } from "./noteScope";
import type { SpaceItem } from "../../types/electron";
import type { ContainerScope } from "../../types/chat";
import type { ToolDefinition, ToolExecutionContext, ToolResult } from "./ToolRegistry";
import { availableFolders, findFolder, folderLabels, resolveScopedSpace } from "./utils";
import { withoutAttendeesFence } from "../../utils/noteAttendees";
import { getValidatedAuthGeneration } from "../../lib/authRequestContext";

export const MAX_CONTENT_LENGTH = 500;

const MAX_SEARCH_LIMIT = 50;
const CANCELLED_SEARCH: ToolResult = { success: false, data: null, displayText: "" };

interface SearchToolOptions {
  preferNoteTitles?: boolean;
  protectNotes?: NoteScope["protectNotes"];
  /** Pins every search to this container; the LLM's space arg is dropped. */
  fixedScope?: ContainerScope;
  /**
   * The spaces search reads: the active workspace's Private and its teamspaces in scope. A note
   * anywhere else never reaches the model, whatever the space arg names.
   */
  scopeSpaceIds: readonly number[];
}

export function createSearchNotesTool(options: SearchToolOptions): ToolDefinition {
  const { fixedScope } = options;
  const scopeSpaceIds = new Set(options.scopeSpaceIds);

  const scopeParameters = fixedScope
    ? {}
    : {
        space: {
          type: "string",
          description: "Space name to search within. Omit to search all accessible spaces.",
        },
        folder: {
          type: "string",
          description:
            'Optional folder name or "Parent / Child" label to restrict the search to one folder.',
        },
      };

  return {
    name: "search_notes",
    description: fixedScope
      ? "Search the notes in the folder or space the user is currently viewing, using semantic search. Understands meaning and context, not just keywords. Returns matching notes with title, date, relevance score, space, and a preview of content."
      : "Search the user's notes using semantic search. Understands meaning and context, not just keywords. Searches every space the user can access by default; pass space or folder to narrow the search. Returns matching notes with title, date, relevance score, space, folder, and a preview of content.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: options.preferNoteTitles
            ? "Only words from the requested title. Check the returned titles before answering. If no title matches, say so and ask for a distinguishing word."
            : "A few topic keywords, not the full question. For questions about plan costs or prices, search for pricing.",
        },
        limit: {
          type: "number",
          description: "Maximum number of results to return (default 5)",
        },
        ...scopeParameters,
      },
      required: ["query"],
      additionalProperties: false,
    },
    readOnly: true,

    async execute(
      args: Record<string, unknown>,
      context?: ToolExecutionContext
    ): Promise<ToolResult> {
      // Capture before local reads: every search belongs to this sign-in.
      const authGeneration = getValidatedAuthGeneration();
      const isCurrent = (): boolean =>
        !context?.signal.aborted && getValidatedAuthGeneration() === authGeneration;
      if (!isCurrent()) return CANCELLED_SEARCH;
      const query = args.query as string;
      const limit =
        typeof args.limit === "number" && Number.isFinite(args.limit)
          ? Math.min(Math.max(Math.floor(args.limit), 1), MAX_SEARCH_LIMIT)
          : 5;
      const spaceName = fixedScope ? undefined : (args.space as string | undefined);
      const folderName = fixedScope
        ? undefined
        : typeof args.folder === "string" && args.folder.trim()
          ? args.folder.trim()
          : undefined;

      // Only spaces in scope can be named, listed or searched.
      const spaces = ((await window.electronAPI.getSpaces?.()) ?? []).filter((s) =>
        scopeSpaceIds.has(s.id)
      );
      if (!isCurrent()) return CANCELLED_SEARCH;
      let space: SpaceItem | undefined;
      if (fixedScope) {
        space = spaces.find((s) => s.id === fixedScope.spaceId);
      } else if (spaceName?.trim()) {
        const resolved = resolveScopedSpace(spaces, spaceName);
        if (resolved.error) return { success: false, data: null, displayText: resolved.error };
        space = resolved.space;
      }
      let searchSpaceIds = spacesToSearch(space, spaces, scopeSpaceIds, !!fixedScope);
      let folderId = fixedScope?.folderId ?? null;
      if (folderName) {
        const candidateFolders = ((await window.electronAPI.getFolders?.()) ?? []).filter((f) =>
          searchSpaceIds.includes(f.space_id)
        );
        if (!isCurrent()) return CANCELLED_SEARCH;
        const matchedFolder = findFolder(candidateFolders, folderName);
        if (!matchedFolder) {
          return {
            success: false,
            data: null,
            displayText: `Folder "${folderName}" not found. ${availableFolders(candidateFolders)}`,
          };
        }
        folderId = matchedFolder.id;
        searchSpaceIds = [matchedFolder.space_id];
        space = spaces.find((s) => s.id === matchedFolder.space_id) ?? space;
      }

      const local = (kind: LocalSearchKind) => () =>
        executeLocalSearch(
          query,
          limit,
          kind,
          space,
          spaces,
          searchSpaceIds,
          folderId,
          isCurrent,
          options.protectNotes
        );
      const strategies = [local("semantic"), local("keyword")];
      // An explicit title can be buried below body matches in the semantic ranking.
      if (options.preferNoteTitles) strategies.unshift(local("title"));

      for (let i = 0; i < strategies.length; i++) {
        if (!isCurrent()) return CANCELLED_SEARCH;
        try {
          const result = await strategies[i]();
          if (!isCurrent()) return CANCELLED_SEARCH;
          if (Array.isArray(result.data) && result.data.length === 0 && i < strategies.length - 1)
            continue;
          return result;
        } catch (error) {
          if (!isCurrent()) return CANCELLED_SEARCH;
          if (i === strategies.length - 1) {
            return {
              success: false,
              data: null,
              displayText: `Failed to search notes: ${(error as Error).message}`,
            };
          }
        }
      }

      return { success: false, data: null, displayText: "No search strategies available" };
    },
  };
}

// The spaces one search reads. Private stands for every Private in scope, as the tree's section
// does (the pending one too, until main binds it). A pinned container outside the scope reads
// nothing.
function spacesToSearch(
  space: SpaceItem | undefined,
  spaces: SpaceItem[],
  scopeSpaceIds: ReadonlySet<number>,
  pinned: boolean
): number[] {
  if (!space) return pinned ? [] : [...scopeSpaceIds];
  if (space.kind === "private" && !pinned) {
    return spaces.filter((s) => s.kind === "private").map((s) => s.id);
  }
  return [space.id];
}

function summaryText(
  count: number,
  query: string,
  space: SpaceItem | undefined,
  semantic: boolean
): string {
  const scope = space ? ` in ${space.name}` : "";
  if (count === 0) return `No notes found for "${query}"${scope}`;
  return `Found ${count} note${count === 1 ? "" : "s"} for "${query}"${scope}${semantic ? " (semantic search)" : ""}`;
}

type LocalSearchKind = "semantic" | "keyword" | "title";

async function executeLocalSearch(
  query: string,
  limit: number,
  kind: LocalSearchKind,
  space: SpaceItem | undefined,
  spaces: SpaceItem[],
  spaceIds: number[],
  folderId: number | null,
  isCurrent: () => boolean,
  protectNotes?: NoteScope["protectNotes"]
): Promise<ToolResult> {
  const notes =
    kind === "semantic"
      ? await window.electronAPI.semanticSearchNotes(query, limit, null, folderId, spaceIds)
      : kind === "title"
        ? await window.electronAPI.searchNotes(query, limit, null, folderId, spaceIds, true)
        : await window.electronAPI.searchNotes(query, limit, null, folderId, spaceIds);

  if (!isCurrent()) return CANCELLED_SEARCH;
  const spaceNameById = new Map(spaces.map((s) => [s.id, s.name]));
  // Main already searched these spaces only; a note it returns from anywhere else is dropped.
  const inScope = notes.filter((note) => spaceIds.includes(note.space_id));
  await protectNotes?.(inScope);
  if (!isCurrent()) return CANCELLED_SEARCH;
  const rawFolders = window.electronAPI.getFolders
    ? await window.electronAPI.getFolders().catch(() => null)
    : null;
  if (!isCurrent()) return CANCELLED_SEARCH;
  const labelByFolderId = rawFolders
    ? new Map(
        folderLabels(rawFolders.filter((f) => spaceIds.includes(f.space_id))).map(
          ({ folder, label }) => [folder.id, label]
        )
      )
    : null;
  const results = inScope.map((note) => ({
    id: note.id,
    title: withoutAttendeesFence(note.title),
    date: note.created_at,
    type: note.note_type,
    space: spaceNameById.get(note.space_id) ?? null,
    ...(labelByFolderId
      ? { folder: note.folder_id == null ? null : (labelByFolderId.get(note.folder_id) ?? null) }
      : {}),
    content: withoutAttendeesFence(
      (note.enhanced_content || note.content).slice(0, MAX_CONTENT_LENGTH)
    ),
  }));

  return {
    success: true,
    data: results,
    displayText: summaryText(results.length, query, space, kind === "semantic"),
  };
}
