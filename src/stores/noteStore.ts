import { forgetHeldSpaces, isSpaceHeld } from "../lib/heldSpaceDeletes";
import { forgetHeldTeams } from "../lib/heldTeamDeletes";
import {
  dropUnsavedNoteWrites,
  notifyLocalNoteDeleted,
  resetUnsavedNoteWrites,
} from "../lib/unsavedNoteWrites";
import { create } from "zustand";
import logger from "../utils/logger";
import {
  createClearedAccountNoteState,
  invalidateKeyedLoadGenerations,
  removeNoteFromLists,
  teardownNoteContainers,
} from "./noteListOps";
import {
  addNoteConflict,
  clearNoteConflicts,
  readNoteConflicts,
  removeNoteConflictId,
} from "../lib/noteConflictRegistry";
import { findDefaultFolder } from "../components/notes/shared";
import { activePrivateSpace, isSpaceInWorkspaceScope } from "../lib/workspaceSelection";
import type { CloudNote } from "../services/NotesService.js";
import type {
  FolderItem,
  MoveRefusalCode,
  NoteAccessState,
  NoteItem,
  NoteShareInvitation,
  ShareSettings,
  SpaceItem,
  FolderNameClash,
} from "../types/electron";

export interface NoteShareCacheEntry {
  share: ShareSettings;
  invitations: NoteShareInvitation[];
  access?: NoteAccessState;
  // Raw token is returned by the API exactly once (on generate or rotate)
  // and is only kept in memory for the active dialog session.
  rawToken: string | null;
}

export interface ActiveContext {
  spaceId: number;
  folderId: number | null;
}

interface NoteState {
  notes: NoteItem[];
  spaces: SpaceItem[];
  folders: FolderItem[];
  folderCounts: Record<number, number>;
  // Notes sitting at a space root (folder_id NULL), keyed by space id — the
  // tree's space rows show true totals without loading containers.
  spaceRootCounts: Record<number, number>;
  notesByContainer: Record<string, NoteItem[]>;
  expandedContainers: Set<string>;
  activeContext: ActiveContext | null;
  activeNoteId: number | null;
  isTreeLoading: boolean;
  shareByCloudId: Map<string, NoteShareCacheEntry>;
  // Cloud versions that arrived while the local row had unpushed edits,
  // keyed by client_note_id. Consumed by the editor's conflict banner.
  noteConflicts: Record<string, CloudNote>;
}

const EXPANDED_STORAGE_KEY = "notesTree.expanded";

function readExpandedContainers(): Set<string> {
  try {
    const raw = localStorage.getItem(EXPANDED_STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function persistExpandedContainers(expanded: Set<string>): void {
  try {
    localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify([...expanded]));
  } catch {
    // localStorage unavailable — expansion just won't persist
  }
}

const useNoteStore = create<NoteState>()(() => ({
  notes: [],
  spaces: [],
  folders: [],
  folderCounts: {},
  spaceRootCounts: {},
  notesByContainer: {},
  expandedContainers: readExpandedContainers(),
  activeContext: null,
  activeNoteId: null,
  isTreeLoading: true,
  shareByCloudId: new Map<string, NoteShareCacheEntry>(),
  noteConflicts: readNoteConflicts(),
}));

// This build has no workspaces to switch to: teamspace rows and the Private of the
// signed-out user (or the one marked default) show, and a Private bound to another
// workspace stays stored but hidden, never merged into the visible one.
const isSpaceVisible = (space: SpaceItem): boolean =>
  isSpaceInWorkspaceScope(space, null, [], null);

// Leaving a hidden note takes two writes, so reconciling pauses while they apply.
let applyingScope = false;
// Set while the view has no container and waits for a Private that isn't in the store
// yet. Whichever read brings it lands the view there, unless the user opened a
// container first.
let landOnPrivate = false;

/** Still called by the editors; a note needs no claim now that no workspace switch can close it. */
export function markNoteEdited(_id: number): void {}

/** Closes an open note or container of a hidden Private. */
function reconcileScope(): void {
  if (applyingScope) return;
  const state = useNoteStore.getState();
  const spaceById = (id: number): SpaceItem | null =>
    state.spaces.find((space) => space.id === id) ?? null;
  const activeNote = state.activeNoteId != null ? findNoteInState(state, state.activeNoteId) : null;
  const noteSpace = activeNote ? spaceById(activeNote.space_id) : null;
  const contextSpace = state.activeContext ? spaceById(state.activeContext.spaceId) : null;
  const noteHidden = noteSpace != null && !isSpaceVisible(noteSpace);
  const contextHidden = contextSpace != null && !isSpaceVisible(contextSpace);
  if (!noteHidden && !contextHidden) return;
  applyingScope = true;
  try {
    if (noteHidden) setActiveNoteId(null);
    if (!contextHidden) return;
    const context =
      activeNote && noteSpace && !noteHidden
        ? { spaceId: activeNote.space_id, folderId: activeNote.folder_id ?? null }
        : defaultContext(state.spaces, state.folders);
    if (context) {
      setActiveContext(context.spaceId, context.folderId);
      revealContainer(context.spaceId, context.folderId);
    } else {
      clearActiveContext();
    }
  } finally {
    applyingScope = false;
  }
}

/** Lands the view on the Private once it's in the store, if it's still waiting. */
function landOnArrivedPrivate(): void {
  if (!landOnPrivate || applyingScope) return;
  const state = useNoteStore.getState();
  // Until the tree has loaded, initializeNotesTree picks the context itself.
  if (state.isTreeLoading) return;
  if (state.activeContext != null) {
    landOnPrivate = false;
    return;
  }
  const context = defaultContext(state.spaces, state.folders);
  if (!context) return;
  applyingScope = true;
  try {
    setActiveContext(context.spaceId, context.folderId);
    revealContainer(context.spaceId, context.folderId);
  } finally {
    applyingScope = false;
  }
}

useNoteStore.subscribe((state, previous) => {
  if (
    state.activeContext !== previous.activeContext ||
    state.activeNoteId !== previous.activeNoteId ||
    state.spaces !== previous.spaces ||
    state.notesByContainer !== previous.notesByContainer
  ) {
    reconcileScope();
  }
  if (state.spaces !== previous.spaces || state.folders !== previous.folders) {
    landOnArrivedPrivate();
  }
});

let hasBoundIpcListeners = false;
const DEFAULT_LIMIT = 50;
let currentLimit = DEFAULT_LIMIT;
let loadGeneration = 0;
let treeLoadGeneration = 0;
let spacesLoadGeneration = 0;
let foldersLoadGeneration = 0;
let accountGeneration = 0;
// Folder navigation requested before folders load; consumed once by initializeNotesTree.
let pendingFolderPreset: number | null = null;

export function folderContainerKey(folderId: number): string {
  return `f:${folderId}`;
}

export function spaceContainerKey(spaceId: number): string {
  return `s:${spaceId}`;
}

export function contextContainerKey(context: ActiveContext): string {
  return context.folderId != null
    ? folderContainerKey(context.folderId)
    : spaceContainerKey(context.spaceId);
}

// Deleting or moving a folder takes its subfolders with it.
function folderAndSubfolderKeys(folders: FolderItem[], folderId: number): string[] {
  const subfolderIds = folders.filter((f) => f.parent_folder_id === folderId).map((f) => f.id);
  return [folderId, ...subfolderIds].map(folderContainerKey);
}

function noteContainerKey(note: NoteItem): string {
  return note.folder_id != null
    ? folderContainerKey(note.folder_id)
    : spaceContainerKey(note.space_id);
}

function findNoteInState(state: NoteState, id: number): NoteItem | null {
  for (const items of Object.values(state.notesByContainer)) {
    const note = items.find((n) => n.id === id);
    if (note) return note;
  }
  return state.notes.find((n) => n.id === id) ?? null;
}

/** Apply a notesByContainer replacement, mirroring the active container into the flat `notes` list. */
function applyContainers(
  notesByContainer: Record<string, NoteItem[]>,
  extra: Partial<NoteState> = {}
): void {
  const state = useNoteStore.getState();
  const context = state.activeContext;
  const activeKey = context ? contextContainerKey(context) : null;
  const update: Partial<NoteState> = { notesByContainer, ...extra };
  if (activeKey && notesByContainer[activeKey] && notesByContainer[activeKey] !== state.notes) {
    update.notes = notesByContainer[activeKey];
  }
  useNoteStore.setState(update);
}

function ensureIpcListeners() {
  if (hasBoundIpcListeners || typeof window === "undefined") {
    return;
  }

  const disposers: Array<() => void> = [];

  if (window.electronAPI.onNoteAdded) {
    const dispose = window.electronAPI.onNoteAdded((note) => {
      if (note) {
        addNote(note);
        loadFolders();
      }
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  for (const subscribe of [
    window.electronAPI.onFolderCreated,
    window.electronAPI.onFolderRenamed,
  ]) {
    if (!subscribe) continue;
    const dispose = subscribe((folder) => {
      if (!folder) return;
      void loadFolders();
    });
    if (typeof dispose === "function") disposers.push(dispose);
  }

  if (window.electronAPI.onNoteUpdated) {
    const dispose = window.electronAPI.onNoteUpdated((note) => {
      if (note) {
        const previous = findNoteInState(useNoteStore.getState(), note.id);
        updateNoteInStore(note);
        if (previous && noteContainerKey(previous) !== noteContainerKey(note)) {
          loadFolders();
        }
      }
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  if (window.electronAPI.onNoteDeleted) {
    const dispose = window.electronAPI.onNoteDeleted(({ id, deletedHere }) => {
      if (deletedHere) rememberNotesDeletedHere([id]);
      removeNote(id);
      loadFolders();
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  // Rows main rewrote or relocated. Routing through updateNoteInStore also
  // refreshes an open clean editor
  // (PersonalNotesView's external-update resync); a dirty editor keeps its
  // buffer and the conflict-banner path covers it.
  if (window.electronAPI.onNoteSynced) {
    const dispose = window.electronAPI.onNoteSynced((note) => {
      if (!note) return;
      const state = useNoteStore.getState();
      // Backfilled team content can reference a space the store hasn't seen.
      if (!state.spaces.some((s) => s.id === note.space_id)) void loadSpaces();
      const previous = findNoteInState(state, note.id);
      if (previous) {
        updateNoteInStore(note);
        if (noteContainerKey(previous) !== noteContainerKey(note)) void loadFolders();
      } else {
        addNote(note);
        void loadFolders();
      }
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  if (window.electronAPI.onFolderSynced) {
    const dispose = window.electronAPI.onFolderSynced((folder) => {
      if (!folder) return;
      void loadFolders();
      void loadSpaces();
      // A pulled folder change (rename, space move, revocation relocation)
      // can invalidate its cached container — re-read it if loaded.
      const key = folderContainerKey(folder.id);
      if (useNoteStore.getState().notesByContainer[key]) void loadContainerNotes(key);
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  // Folder hard-deletes (pulled tombstones, revocation cascades, and the
  // echo of local deletes) — drop the container and refresh counts. The
  // UI-originated deleteFolder already cleaned up by the time the echo
  // arrives, so every step here is idempotent.
  if (window.electronAPI.onFolderDeleted) {
    const dispose = window.electronAPI.onFolderDeleted(({ id, noteIds, deletedHere }) => {
      if (deletedHere) rememberNotesDeletedHere(noteIds ?? []);
      if (id == null) return;
      const state = useNoteStore.getState();
      // Main sends one event per folder it deletes; a parent's subfolders
      // that survive it (a delete pulled from the cloud) stay loaded.
      const teardown = teardownNoteContainers(state, [folderContainerKey(id)]);
      persistExpandedContainers(teardown.expandedContainers);
      // Dropped now, so the next event of a parent-then-subfolder delete
      // doesn't fall back to the parent.
      const extra: Partial<NoteState> = {
        folders: state.folders.filter((f) => f.id !== id),
        expandedContainers: teardown.expandedContainers,
        activeNoteId: teardown.activeNoteId,
      };
      let fallbackContext: ActiveContext | null = null;
      if (state.activeContext?.folderId === id) {
        // The active folder vanished under us — degrade to the deleted
        // subfolder's parent, else to the space root.
        const deleted = state.folders.find((f) => f.id === id);
        const parent = state.folders.find((f) => f.id === deleted?.parent_folder_id);
        fallbackContext = { spaceId: state.activeContext.spaceId, folderId: parent?.id ?? null };
        extra.activeContext = fallbackContext;
        extra.notes = teardown.notesByContainer[contextContainerKey(fallbackContext)] ?? [];
      }
      useNoteStore.setState({ notesByContainer: teardown.notesByContainer, ...extra });
      if (fallbackContext) void ensureContainerLoaded(contextContainerKey(fallbackContext));
      void loadFolders();
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  // Conflict signals rebroadcast through the main process because the sync
  // pull usually runs in the overlay window, not the one showing the editor.
  // Broadcasts echo to the emitting window; both setters are idempotent.
  if (window.electronAPI.onSyncEvent) {
    const dispose = window.electronAPI.onSyncEvent(({ name, payload }) => {
      if (name === "note-conflict") {
        const data = payload as { clientNoteId?: string; cloudNote?: CloudNote } | undefined;
        if (data?.clientNoteId && data.cloudNote) {
          setNoteConflict(data.clientNoteId, data.cloudNote);
        }
      } else if (name === "note-conflict-clear") {
        const data = payload as { clientNoteId?: string } | undefined;
        if (data?.clientNoteId) clearNoteConflict(data.clientNoteId);
      }
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  if (window.electronAPI.onSpacePurged) {
    const dispose = window.electronAPI.onSpacePurged(({ spaceId }) => {
      handleSpacePurged(spaceId);
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  // Space rows written by a sync pull or membership mutation.
  if (window.electronAPI.onSpaceSynced) {
    const dispose = window.electronAPI.onSpaceSynced((space) => {
      if (!space) return;
      if (space.kind !== "private") {
        void loadSpaces();
        return;
      }
      // Binding and relocation change local containers without note sync events.
      const generation = accountGeneration;
      const selectedId = useNoteStore.getState().activeNoteId;
      void (async (): Promise<void> => {
        if (selectedId != null) {
          const note = await window.electronAPI.getNote(selectedId);
          if (generation !== accountGeneration) return;
          if (note && useNoteStore.getState().activeNoteId === selectedId) {
            await ensureContainerLoaded(noteContainerKey(note));
            if (generation !== accountGeneration) return;
            if (useNoteStore.getState().activeNoteId === selectedId) updateNoteInStore(note);
          }
        }
        await loadFolders();
        if (generation !== accountGeneration) return;
        await loadSpaces();
        if (generation !== accountGeneration) return;
        const state = useNoteStore.getState();
        const validKeys = new Set([
          ...state.spaces.map((item) => spaceContainerKey(item.id)),
          ...state.folders.map((item) => folderContainerKey(item.id)),
        ]);
        const notesByContainer = Object.fromEntries(
          Object.entries(state.notesByContainer).filter(([key]) => validKeys.has(key))
        );
        applyContainers(notesByContainer);
        const current = useNoteStore.getState();
        const context = current.activeContext;
        if (
          context &&
          (!current.spaces.some((item) => item.id === context.spaceId) ||
            (context.folderId != null &&
              !current.folders.some((item) => item.id === context.folderId)))
        ) {
          const note =
            current.activeNoteId != null ? findNoteInState(current, current.activeNoteId) : null;
          const target = note
            ? { spaceId: note.space_id, folderId: note.folder_id }
            : defaultContext(current.spaces, current.folders);
          if (target) setActiveContext(target.spaceId, target.folderId);
        }
        await Promise.all(Object.keys(notesByContainer).map((key) => loadContainerNotes(key)));
      })().catch((error: unknown) =>
        logger.warn(
          "Failed to refresh relocated private notes",
          { error: (error as Error).message },
          "notes"
        )
      );
    });
    if (typeof dispose === "function") {
      disposers.push(dispose);
    }
  }

  hasBoundIpcListeners = true;

  window.addEventListener("beforeunload", () => {
    disposers.forEach((dispose) => dispose());
  });
}

export async function loadSpaces(): Promise<SpaceItem[]> {
  const gen = ++spacesLoadGeneration;
  const items = (await window.electronAPI.getSpaces?.()) ?? [];
  // A newer load may have resolved first.
  if (gen !== spacesLoadGeneration) return items;
  const visible = items.filter((space) => !isSpaceHeld(space.id));
  useNoteStore.setState({ spaces: visible });
  return visible;
}

export async function loadFolders(): Promise<FolderItem[]> {
  const gen = ++foldersLoadGeneration;
  const [items, counts] = await Promise.all([
    window.electronAPI.getFolders(),
    window.electronAPI.getFolderNoteCounts(),
  ]);
  if (gen !== foldersLoadGeneration) return items;
  const folderCounts: Record<number, number> = {};
  const spaceRootCounts: Record<number, number> = {};
  counts.forEach((c) => {
    if (c.folder_id != null) folderCounts[c.folder_id] = c.count;
    else if (c.space_id != null) spaceRootCounts[c.space_id] = c.count;
  });
  useNoteStore.setState({
    folders: items.filter((folder) => !isSpaceHeld(folder.space_id)),
    folderCounts,
    spaceRootCounts,
  });
  return items;
}

export function subscribeMeetingNotificationFolders(): (() => void) | undefined {
  return window.electronAPI.onMeetingNotificationFolderCreated?.(async () => {
    try {
      await loadFolders();
    } catch {
      /* Startup loading and pending SQLite rows recover a lost hint. */
    }
  });
}

const containerLoadGenerations = new Map<string, number>();
const containerLoadsInFlight = new Map<string, Promise<NoteItem[]>>();

/**
 * Synchronously remove account-scoped renderer state and invalidate every
 * async load that could otherwise repopulate it after the database purge.
 * IPC listeners stay bound; the next mounted notes view reloads clean state.
 */
export function resetForAccountChange(): void {
  currentLimit = DEFAULT_LIMIT;
  loadGeneration += 1;
  treeLoadGeneration += 1;
  spacesLoadGeneration += 1;
  foldersLoadGeneration += 1;
  accountGeneration += 1;
  pendingFolderPreset = null;
  purgeDisplacedNote = null;
  landOnPrivate = false;
  notesDeletedHere.clear();
  resetUnsavedNoteWrites();
  hiddenSpaces.clear();
  forgetHeldSpaces();
  forgetHeldTeams();

  invalidateKeyedLoadGenerations(containerLoadGenerations);
  containerLoadsInFlight.clear();

  try {
    localStorage.removeItem(EXPANDED_STORAGE_KEY);
  } catch {
    // In-memory state is still cleared below.
  }
  clearNoteConflicts();
  useNoteStore.setState(
    createClearedAccountNoteState<SpaceItem, FolderItem, NoteShareCacheEntry, CloudNote>()
  );
}

export async function loadContainerNotes(
  key: string,
  noteType: string | null = null,
  limit = DEFAULT_LIMIT
): Promise<NoteItem[]> {
  const gen = (containerLoadGenerations.get(key) ?? 0) + 1;
  containerLoadGenerations.set(key, gen);
  const load = (async (): Promise<NoteItem[]> => {
    const [kind, idStr] = key.split(":");
    const id = Number(idStr);
    const items =
      kind === "f"
        ? ((await window.electronAPI.getNotes(noteType, limit, id)) ?? [])
        : ((await window.electronAPI.getNotes(noteType, limit, null, id)) ?? []);
    // Refreshing an older open note adds another async boundary; a newer
    // load or account reset must supersede the entire result.
    if (containerLoadGenerations.get(key) !== gen) return items;
    const withOpen = await withOpenNote(key, items);
    if (containerLoadGenerations.get(key) === gen) {
      applyContainers({
        ...useNoteStore.getState().notesByContainer,
        [key]: withOpen,
      });
    }
    return items;
  })();
  containerLoadsInFlight.set(key, load);
  try {
    return await load;
  } finally {
    if (containerLoadsInFlight.get(key) === load) containerLoadsInFlight.delete(key);
  }
}

// The open note can sit past its container's loaded page (ensureNoteLoaded, or
// newer notes pushing it down); a reload must not close it.
async function withOpenNote(key: string, items: NoteItem[]): Promise<NoteItem[]> {
  const { activeNoteId, notesByContainer } = useNoteStore.getState();
  if (activeNoteId == null || items.some((note) => note.id === activeNoteId)) return items;
  const open = notesByContainer[key]?.find((note) => note.id === activeNoteId);
  if (!open) return items;
  const refreshed = await window.electronAPI.getNote(activeNoteId);
  const state = useNoteStore.getState();
  if (state.activeNoteId !== activeNoteId) return items;
  const current = state.notesByContainer[key]?.find((note) => note.id === activeNoteId);
  // IPC updates and deletions arriving during the lookup are newer than its snapshot.
  const note = current === open ? refreshed : current;
  return note && !note.deleted_at && noteContainerKey(note) === key ? [...items, note] : items;
}

/**
 * Jump navigation opens a note by id, but the notes view only shows notes in
 * the store, and containers load their newest page. A note past it is fetched
 * and added to its container.
 */
export async function ensureNoteLoaded(id: number): Promise<void> {
  if (getNoteFromStore(id)) return;
  const accountGen = accountGeneration;
  const note = await window.electronAPI.getNote(id);
  if (accountGen !== accountGeneration || !note || note.deleted_at) return;
  const key = noteContainerKey(note);
  await ensureContainerLoaded(key);
  if (accountGen !== accountGeneration) return;
  const refreshed = await window.electronAPI.getNote(id);
  if (
    accountGen !== accountGeneration ||
    !refreshed ||
    refreshed.deleted_at ||
    noteContainerKey(refreshed) !== key
  )
    return;
  const state = useNoteStore.getState();
  if (findNoteInState(state, id)) return;
  applyContainers({
    ...state.notesByContainer,
    [key]: [...(state.notesByContainer[key] ?? []), refreshed],
  });
}

export async function ensureContainerLoaded(key: string): Promise<NoteItem[]> {
  const cached = useNoteStore.getState().notesByContainer[key];
  if (cached) return cached;
  return containerLoadsInFlight.get(key) ?? loadContainerNotes(key);
}

export function setContainerExpanded(key: string, expanded: boolean): void {
  const current = useNoteStore.getState().expandedContainers;
  if (current.has(key) !== expanded) {
    const next = new Set(current);
    if (expanded) next.add(key);
    else next.delete(key);
    useNoteStore.setState({ expandedContainers: next });
    persistExpandedContainers(next);
  }
  if (expanded) void ensureContainerLoaded(key);
}

export function toggleContainerExpanded(key: string): void {
  setContainerExpanded(key, !useNoteStore.getState().expandedContainers.has(key));
}

/** Expand the containers that make a space/folder (and its notes) visible in the tree. */
export function revealContainer(spaceId: number, folderId: number | null): void {
  setContainerExpanded(spaceContainerKey(spaceId), true);
  if (folderId == null) return;
  const parentId = useNoteStore.getState().folders.find((f) => f.id === folderId)?.parent_folder_id;
  if (parentId != null) setContainerExpanded(folderContainerKey(parentId), true);
  setContainerExpanded(folderContainerKey(folderId), true);
}

export function setActiveContext(spaceId: number, folderId: number | null): void {
  const state = useNoteStore.getState();
  const key = folderId != null ? folderContainerKey(folderId) : spaceContainerKey(spaceId);
  useNoteStore.setState({
    activeContext: { spaceId, folderId },
    notes: state.notesByContainer[key] ?? [],
  });
  void ensureContainerLoaded(key);
}

// Nothing open in the tree: the pane shows whatever replaces it (the device note view).
export function clearActiveContext(): void {
  useNoteStore.setState({ activeContext: null, notes: [] });
}

// The visible Private, on its default folder.
function activePrivateContext(spaces: SpaceItem[], folders: FolderItem[]): ActiveContext | null {
  const privateSpace = activePrivateSpace(spaces.filter(isSpaceVisible));
  if (!privateSpace) return null;
  const privateFolders = folders.filter((f) => f.space_id === privateSpace.id);
  const initialFolder = findDefaultFolder(privateFolders) ?? privateFolders[0];
  return { spaceId: privateSpace.id, folderId: initialFolder?.id ?? null };
}

// Where the notes view lands with nothing else to show: the visible Private. Not in
// the store yet, the view waits for it (see landOnPrivate).
function defaultContext(spaces: SpaceItem[], folders: FolderItem[]): ActiveContext | null {
  const context = activePrivateContext(spaces, folders);
  landOnPrivate = context == null;
  return context;
}

/**
 * Loads spaces, folders and counts, resolves the initial active context
 * (honoring a pending folder preset or a prior activeContext, e.g. navigating
 * from search), loads the active container and auto-selects its first note
 * when none is pre-set.
 */
export async function initializeNotesTree(): Promise<void> {
  const gen = ++treeLoadGeneration;
  ensureIpcListeners();
  useNoteStore.setState({ isTreeLoading: true });
  try {
    const [spaces, folders] = await Promise.all([loadSpaces(), loadFolders()]);
    if (gen !== treeLoadGeneration) return;

    const presetFolderId = pendingFolderPreset;
    pendingFolderPreset = null;
    const presetFolder =
      presetFolderId != null ? folders.find((f) => f.id === presetFolderId) : undefined;
    const preset = useNoteStore.getState().activeContext;
    const presetContext =
      preset &&
      spaces.some((s) => s.id === preset.spaceId) &&
      (preset.folderId == null || folders.some((f) => f.id === preset.folderId))
        ? preset
        : null;
    let context: ActiveContext | null = null;
    if (presetFolder) {
      context = { spaceId: presetFolder.space_id, folderId: presetFolder.id };
    } else if (presetContext) {
      context = presetContext;
    } else {
      context = defaultContext(spaces, folders);
    }
    if (!context) return;

    revealContainer(context.spaceId, context.folderId);
    useNoteStore.setState({ activeContext: context });
    // The store stays IPC-maintained across mounts, so an existing container
    // entry is current — reuse it (or revealContainer's in-flight load)
    // instead of fetching the same container twice on every init.
    const notes = await ensureContainerLoaded(contextContainerKey(context));
    if (gen !== treeLoadGeneration) return;
    // Containers restored as expanded from a previous session must load their
    // notes too, or they render expanded-but-empty until re-toggled.
    const validKeys = new Set<string>([
      ...spaces.map((s) => spaceContainerKey(s.id)),
      ...folders.map((f) => folderContainerKey(f.id)),
    ]);
    useNoteStore.getState().expandedContainers.forEach((key) => {
      if (validKeys.has(key)) void ensureContainerLoaded(key);
    });
    if (getActiveNoteIdValue() == null && notes.length > 0) {
      setActiveNoteId(notes[0].id);
    }
  } finally {
    if (gen === treeLoadGeneration) {
      useNoteStore.setState({ isTreeLoading: false });
      // A read during the load may have brought the Private this load lacked.
      landOnArrivedPrivate();
    }
  }
}

/**
 * Invalidate cached per-container note lists after a bulk DB import and reload
 * the tree once so newly imported notes appear immediately even inside folders
 * that were already opened earlier in the session.
 */
export async function reloadNotesAfterImport() {
  const accountGen = accountGeneration;
  invalidateKeyedLoadGenerations(containerLoadGenerations);
  containerLoadsInFlight.clear();
  const [spaces, folders] = await Promise.all([loadSpaces(), loadFolders()]);
  if (accountGen !== accountGeneration) return;
  const validKeys = new Set<string>([
    ...spaces.map((s) => spaceContainerKey(s.id)),
    ...folders.map((f) => folderContainerKey(f.id)),
  ]);
  const state = useNoteStore.getState();
  const keysToReload = new Set<string>();
  if (state.activeContext) {
    const activeKey = contextContainerKey(state.activeContext);
    if (validKeys.has(activeKey)) keysToReload.add(activeKey);
  }
  for (const key of state.expandedContainers) {
    if (validKeys.has(key)) keysToReload.add(key);
  }
  for (const key of Object.keys(state.notesByContainer)) {
    if (validKeys.has(key)) keysToReload.add(key);
  }
  if (keysToReload.size === 0) {
    return initializeNotesTree();
  }
  await Promise.all([...keysToReload].map((key) => loadContainerNotes(key)));
}

export async function initializeNotes(
  noteType?: string | null,
  limit = DEFAULT_LIMIT,
  folderId?: number | null
): Promise<NoteItem[]> {
  currentLimit = limit;
  ensureIpcListeners();
  if (folderId != null) {
    return loadContainerNotes(folderContainerKey(folderId), noteType ?? null, limit);
  }

  const gen = ++loadGeneration;
  const items = (await window.electronAPI.getNotes(noteType, limit, folderId)) ?? [];
  if (gen !== loadGeneration) return items;
  useNoteStore.setState({ notes: items });
  return items;
}

export function addNote(note: NoteItem): void {
  if (!note) return;
  const state = useNoteStore.getState();
  const key = noteContainerKey(note);
  const items = state.notesByContainer[key];
  // Not-yet-loaded containers pick the note up on their lazy load.
  if (!items) return;
  const next = [note, ...items.filter((existing) => existing.id !== note.id)].filter(
    (existing, index) => index < currentLimit || existing.id === state.activeNoteId
  );
  applyContainers({ ...state.notesByContainer, [key]: next });
}

export function updateNoteInStore(note: NoteItem): void {
  if (!note) return;
  const state = useNoteStore.getState();
  const targetKey = noteContainerKey(note);
  const notesByContainer = { ...state.notesByContainer };
  let changed = false;
  for (const [key, items] of Object.entries(state.notesByContainer)) {
    const idx = items.findIndex((existing) => existing.id === note.id);
    if (idx === -1) continue;
    changed = true;
    if (key === targetKey) {
      const next = items.slice();
      next[idx] = note;
      notesByContainer[key] = next;
    } else {
      // The note moved container (folder/space change) — relocate it.
      notesByContainer[key] = items.filter((existing) => existing.id !== note.id);
    }
  }
  const target = notesByContainer[targetKey];
  if (target && !target.some((existing) => existing.id === note.id)) {
    notesByContainer[targetKey] = [note, ...target].filter(
      (existing, index) => index < currentLimit || existing.id === state.activeNoteId
    );
    changed = true;
  }
  if (changed) applyContainers(notesByContainer);
}

export function removeNote(id: number): void {
  if (id == null) return;
  const state = useNoteStore.getState();
  const result = removeNoteFromLists(state, id);
  if (!result.changed) return;
  // applyContainers only mirrors the active container into `notes`; pass the
  // filtered flat list explicitly so flat-only notes disappear too.
  const extra: Partial<NoteState> = { notes: result.notes };
  if (result.activeNoteId !== state.activeNoteId) {
    extra.activeNoteId = result.activeNoteId;
  }
  applyContainers(result.notesByContainer, extra);
}

// The note the user was reading when its space's purge cleared activeNoteId.
// The space-revoked toast (raised afterwards, from whichever window ran the
// sync pass) names it; consume-once and short-lived so a stale memo can't
// attach to a later, unrelated revocation.
let purgeDisplacedNote: { spaceId: number; title: string | null; at: number } | null = null;
const PURGE_DISPLACED_NOTE_TTL_MS = 30_000;

// What a held delete took out of state, for the real purge that follows: by then the store no
// longer lists the space, and its cleanup still has to find everything that belonged to it.
const hiddenSpaces = new Map<number, { cloudSpaceId: string | null; folderIds: number[] }>();

export function getAccountGeneration(): number {
  return accountGeneration;
}

export function readPurgeDisplacedNote(spaceId: number): { title: string | null } | null {
  const memo = purgeDisplacedNote;
  if (!memo || memo.spaceId !== spaceId || Date.now() - memo.at > PURGE_DISPLACED_NOTE_TTL_MS) {
    return null;
  }
  purgeDisplacedNote = null;
  return { title: memo.title };
}

// `holding`: a held delete, which may yet be undone. Only the view goes, so what isn't the view's
// (unresolved conflicts, which gate the next push) stays until the purge is real.
function handleSpacePurged(spaceId: number, { holding = false } = {}): void {
  const state = useNoteStore.getState();
  const hidden = hiddenSpaces.get(spaceId);
  if (!holding) hiddenSpaces.delete(spaceId);
  const purgedCloudSpaceId =
    state.spaces.find((s) => s.id === spaceId)?.cloud_space_id ?? hidden?.cloudSpaceId ?? null;
  const removedKeys = new Set<string>([spaceContainerKey(spaceId)]);
  state.folders.forEach((f) => {
    if (f.space_id === spaceId) removedKeys.add(folderContainerKey(f.id));
  });
  hidden?.folderIds.forEach((id) => removedKeys.add(folderContainerKey(id)));

  const teardown = teardownNoteContainers(state, removedKeys);
  const folderCounts = { ...state.folderCounts };
  state.folders.forEach((f) => {
    if (f.space_id === spaceId) delete folderCounts[f.id];
  });
  const spaceRootCounts = { ...state.spaceRootCounts };
  delete spaceRootCounts[spaceId];
  persistExpandedContainers(teardown.expandedContainers);

  // Purge completeness (plan §5.4): purged notes' share-cache entries (which
  // can hold raw link tokens) and conflict banners (which hold full cloud
  // copies) must not outlive the space in renderer memory. Conflicts are
  // matched by the team's cloud id too, since their notes' containers may
  // never have been loaded.
  const purgedCloudIds = new Set<string>();
  const purgedClientIds = new Set<string>();
  teardown.removedNotes.forEach((note) => {
    if (note.cloud_id) purgedCloudIds.add(note.cloud_id);
    purgedClientIds.add(note.client_note_id);
  });
  const shareByCloudId = new Map(state.shareByCloudId);
  purgedCloudIds.forEach((id) => shareByCloudId.delete(id));
  const noteConflicts = holding
    ? state.noteConflicts
    : Object.fromEntries(
        Object.entries(state.noteConflicts).filter(
          ([clientId, cloudNote]) =>
            !purgedClientIds.has(clientId) &&
            (purgedCloudSpaceId == null || cloudNote.space_id !== purgedCloudSpaceId)
        )
      );
  Object.keys(state.noteConflicts).forEach((clientId) => {
    if (!(clientId in noteConflicts)) removeNoteConflictId(clientId);
  });

  const extra: Partial<NoteState> = {
    spaces: state.spaces.filter((s) => s.id !== spaceId),
    folders: state.folders.filter((f) => f.space_id !== spaceId),
    folderCounts,
    spaceRootCounts,
    expandedContainers: teardown.expandedContainers,
    activeNoteId: teardown.activeNoteId,
    shareByCloudId,
    noteConflicts,
  };
  const activeNote = state.activeNoteId != null ? findNoteInState(state, state.activeNoteId) : null;
  if (activeNote?.space_id === spaceId) {
    extra.activeNoteId = null;
    // Only synced rows are deleted by the purge; dirty rows relocate to
    // Personal and already announce themselves with a titled toast.
    if (!holding && activeNote.sync_status === "synced" && activeNote.cloud_id) {
      purgeDisplacedNote = { spaceId, title: activeNote.title, at: Date.now() };
    }
  }

  let fallbackContext: ActiveContext | null = null;
  if (state.activeContext?.spaceId === spaceId) {
    fallbackContext = defaultContext(extra.spaces ?? [], state.folders);
    extra.activeContext = fallbackContext;
    extra.notes = fallbackContext
      ? (teardown.notesByContainer[contextContainerKey(fallbackContext)] ?? [])
      : [];
  }
  useNoteStore.setState({ notesByContainer: teardown.notesByContainer, ...extra });
  if (fallbackContext) void ensureContainerLoaded(contextContainerKey(fallbackContext));
  // The purge relocates never-synced notes to a Private's root (the space's
  // workspace's or the default's) — refresh counts, and those roots already cached.
  void loadFolders();
  for (const space of state.spaces) {
    if (space.kind !== "private" || space.id === spaceId) continue;
    const privateRootKey = spaceContainerKey(space.id);
    if (useNoteStore.getState().notesByContainer[privateRootKey]) {
      void loadContainerNotes(privateRootKey);
    }
  }
}

/**
 * Takes a space whose delete is being held out of the view, as its purge would, while its rows stay
 * on this device. The result brings it back; `reopen` also returns to where the person was, unless
 * they have since gone elsewhere.
 */
export function hideSpaceInView(spaceId: number): (reopen: boolean) => Promise<void> {
  const before = useNoteStore.getState();
  const { activeContext, expandedContainers } = before;
  const openNote =
    before.activeNoteId != null ? findNoteInState(before, before.activeNoteId) : null;
  const noteToReopen = openNote?.space_id === spaceId ? openNote : null;
  const contextToReopen = activeContext?.spaceId === spaceId ? activeContext : null;
  hiddenSpaces.set(spaceId, {
    cloudSpaceId: before.spaces.find((s) => s.id === spaceId)?.cloud_space_id ?? null,
    folderIds: before.folders.filter((f) => f.space_id === spaceId).map((f) => f.id),
  });
  handleSpacePurged(spaceId, { holding: true });
  const hiddenState = useNoteStore.getState();
  const fallback = hiddenState.activeContext;
  const expandedHere = [...expandedContainers].filter(
    (key) => !hiddenState.expandedContainers.has(key)
  );

  return async (reopen) => {
    hiddenSpaces.delete(spaceId);
    await Promise.all([loadSpaces(), loadFolders()]);
    if (!reopen) return;
    const now = useNoteStore.getState();
    const expanded = new Set([...now.expandedContainers, ...expandedHere]);
    persistExpandedContainers(expanded);
    useNoteStore.setState({ expandedContainers: expanded });
    if (now.activeContext !== fallback) return;
    if (contextToReopen) setActiveContext(contextToReopen.spaceId, contextToReopen.folderId);
    if (noteToReopen && now.activeNoteId == null) {
      await ensureContainerLoaded(
        noteToReopen.folder_id != null
          ? folderContainerKey(noteToReopen.folder_id)
          : spaceContainerKey(spaceId)
      );
      setActiveNoteId(noteToReopen.id);
    }
  };
}

export async function createFolder(
  name: string,
  spaceId: number,
  parentFolderId: number | null = null
): Promise<{ success: boolean; folder?: FolderItem; error?: string } & FolderNameClash> {
  // Main reads its third argument as a write guard; the UI's folder writes
  // carry none, as on main, and an explicit null would read as a stale write.
  const result = await window.electronAPI.createFolder(name, spaceId, undefined, parentFolderId);
  if (result.success && result.folder) {
    await loadFolders();
  }
  return result;
}

export async function renameFolder(
  id: number,
  name: string
): Promise<{ success: boolean; folder?: FolderItem; error?: string } & FolderNameClash> {
  const result = await window.electronAPI.renameFolder(id, name);
  if (result.success) {
    await loadFolders();
  }
  return result;
}

export async function setFolderParent(
  id: number,
  parentFolderId: number | null
): Promise<{ success: boolean; folder?: FolderItem; error?: string } & FolderNameClash> {
  // No write guard, like the UI's other folder writes (createFolder above).
  const result = await window.electronAPI.setFolderParent(id, parentFolderId);
  if (result.success) {
    await loadFolders();
  }
  return result;
}

// Notes the user deleted here, alone or with their folder. A save that the delete refused is
// then dropped as the delete intended, not rescued like a note deleted elsewhere (see
// PersonalNotesView). Kept briefly: that save is sent as the view closes the note.
const NOTE_DELETED_HERE_TTL_MS = 60_000;
const notesDeletedHere = new Map<number, number>();

function rememberNotesDeletedHere(ids: Iterable<number>): void {
  const now = Date.now();
  for (const [id, at] of notesDeletedHere) {
    if (now - at >= NOTE_DELETED_HERE_TTL_MS) notesDeletedHere.delete(id);
  }
  for (const id of ids) notesDeletedHere.set(id, now);
}

export function markNoteDeletedHere(id: number): () => void {
  const previous = notesDeletedHere.get(id);
  rememberNotesDeletedHere([id]);
  return () => {
    if (previous === undefined) notesDeletedHere.delete(id);
    else notesDeletedHere.set(id, previous);
  };
}

export function wasNoteDeletedHere(id: number): boolean {
  const at = notesDeletedHere.get(id);
  return at != null && Date.now() - at < NOTE_DELETED_HERE_TTL_MS;
}

export async function deleteFolder(id: number): Promise<{ success: boolean; error?: string }> {
  const result = await window.electronAPI.deleteFolder(id);
  if (!result.success) return result;

  const state = useNoteStore.getState();
  const folder = state.folders.find((f) => f.id === id);
  const keys = folderAndSubfolderKeys(state.folders, id);
  const teardown = teardownNoteContainers(state, keys);
  // Before the teardown closes an open note in the folder, which sends its pending save.
  const deletedIds = [...(result.noteIds ?? []), ...teardown.removedNotes.map((note) => note.id)];
  rememberNotesDeletedHere(deletedIds);
  for (const noteId of deletedIds) {
    dropUnsavedNoteWrites(noteId);
    notifyLocalNoteDeleted(noteId);
  }
  persistExpandedContainers(teardown.expandedContainers);
  useNoteStore.setState({
    notesByContainer: teardown.notesByContainer,
    expandedContainers: teardown.expandedContainers,
    activeNoteId: teardown.activeNoteId,
  });

  // Before the reload: main's folder-deleted echo lands during it and would
  // otherwise move the view with the listener's own fallback.
  const activeFolderId = getActiveFolderIdValue();
  if (folder && activeFolderId != null && keys.includes(folderContainerKey(activeFolderId))) {
    const spaceFolders = state.folders.filter(
      (f) => f.space_id === folder.space_id && !keys.includes(folderContainerKey(f.id))
    );
    const fallback =
      state.folders.find((f) => f.id === folder.parent_folder_id) ??
      findDefaultFolder(spaceFolders) ??
      spaceFolders[0];
    setActiveContext(folder.space_id, fallback?.id ?? null);
    if (getActiveNoteIdValue() == null) {
      const notes = await ensureContainerLoaded(
        fallback ? folderContainerKey(fallback.id) : spaceContainerKey(folder.space_id)
      );
      if (notes.length > 0) setActiveNoteId(notes[0].id);
    }
  }
  await loadFolders();
  return result;
}

export async function moveFolderToSpace(
  folderId: number,
  spaceId: number
): Promise<
  {
    success: boolean;
    folder?: FolderItem;
    error?: string;
    code?: MoveRefusalCode;
  } & FolderNameClash
> {
  const result = await window.electronAPI.moveFolderToSpace(folderId, spaceId);
  if (!result.success) return result;

  await loadFolders();
  const { folders, notesByContainer } = useNoteStore.getState();
  const keys = folderAndSubfolderKeys(folders, folderId);
  // Refresh the loaded containers so their notes carry the new space_id.
  await Promise.all(
    keys.filter((key) => notesByContainer[key]).map((key) => loadContainerNotes(key))
  );
  const { activeContext } = useNoteStore.getState();
  if (
    activeContext &&
    activeContext.spaceId !== spaceId &&
    keys.includes(contextContainerKey(activeContext))
  ) {
    useNoteStore.setState({ activeContext: { spaceId, folderId: activeContext.folderId } });
  }
  return result;
}

export async function updateSpaceMeta(
  id: number,
  updates: { name?: string; emoji?: string | null }
): Promise<{ success: boolean; space?: SpaceItem; error?: string }> {
  const result = (await window.electronAPI.updateSpace?.(id, updates)) ?? { success: false };
  if (result.success && result.space) {
    const updated = result.space;
    const { spaces } = useNoteStore.getState();
    useNoteStore.setState({ spaces: spaces.map((s) => (s.id === id ? updated : s)) });
  }
  return result;
}

/** Local purge (dev override); store cleanup happens via the space-purged broadcast. */
export async function purgeSpace(
  id: number
): Promise<{ success: boolean; error?: string; relocatedCount?: number }> {
  return (await window.electronAPI.purgeSpace?.(id)) ?? { success: false };
}

export function setActiveNoteId(id: number | null): void {
  if (useNoteStore.getState().activeNoteId === id) return;
  useNoteStore.setState({ activeNoteId: id });
}

type NoteView = Pick<NoteState, "activeNoteId" | "activeContext">;

/** Calls `listener` whenever the open note or container changes. */
export function subscribeNoteView(
  listener: (view: NoteView, previous: NoteView) => void
): () => void {
  return useNoteStore.subscribe((state, previous) => {
    if (
      state.activeNoteId !== previous.activeNoteId ||
      state.activeContext !== previous.activeContext
    ) {
      listener(state, previous);
    }
  });
}

/**
 * Jump navigation (CommandSearch/ControlPanel): activate and reveal a
 * space/folder. Works both with a mounted tree and as a preset that
 * initializeNotesTree resolves on mount.
 */
export function navigateToContainer(spaceId: number, folderId: number | null): void {
  // Container jumps land on the overview; flows that open a note afterwards
  // (e.g. CommandSearch note select) re-set activeNoteId themselves.
  setActiveNoteId(null);
  if (folderId != null) {
    setActiveFolderId(folderId);
    return;
  }
  setActiveContext(spaceId, null);
  revealContainer(spaceId, null);
}

let onOpenNoteRequested: (() => void) | null = null;

/** Registers the shell callback that shows the Notes view when `openNote` runs. */
export function registerOpenNoteHandler(handler: (() => void) | null): () => void {
  onOpenNoteRequested = handler;
  return () => {
    if (onOpenNoteRequested === handler) onOpenNoteRequested = null;
  };
}

/**
 * Opens a note the user asked for by name (a toast's Open): its container, then the note.
 */
export function openNote(note: Pick<NoteItem, "id" | "space_id" | "folder_id">): void {
  navigateToContainer(note.space_id, note.folder_id);
  setActiveNoteId(note.id);
  void ensureNoteLoaded(note.id);
  onOpenNoteRequested?.();
}

export function setActiveFolderId(id: number | null): void {
  const folder = id != null ? useNoteStore.getState().folders.find((f) => f.id === id) : undefined;
  if (folder) {
    pendingFolderPreset = null;
    setActiveContext(folder.space_id, folder.id);
    revealContainer(folder.space_id, folder.id);
    return;
  }
  // Folder unknown (tree not initialized yet) or id cleared.
  pendingFolderPreset = id;
}

export function getActiveNoteIdValue(): number | null {
  return useNoteStore.getState().activeNoteId;
}

export function getNoteFromStore(id: number): NoteItem | null {
  return findNoteInState(useNoteStore.getState(), id);
}

export function getActiveFolderIdValue(): number | null {
  return useNoteStore.getState().activeContext?.folderId ?? null;
}

/** Live (non-hook) reads for deferred callbacks like undo toasts. */
export function getFoldersValue(): FolderItem[] {
  return useNoteStore.getState().folders;
}

export function getSpacesValue(): SpaceItem[] {
  return useNoteStore.getState().spaces;
}

export function useNotes(): NoteItem[] {
  return useNoteStore((state) => state.notes);
}

export function useSpaces(): SpaceItem[] {
  return useNoteStore((state) => state.spaces);
}

export function useFolders(): FolderItem[] {
  return useNoteStore((state) => state.folders);
}

export function useFolderCounts(): Record<number, number> {
  return useNoteStore((state) => state.folderCounts);
}

export function useSpaceRootCounts(): Record<number, number> {
  return useNoteStore((state) => state.spaceRootCounts);
}

export function useNotesByContainer(): Record<string, NoteItem[]> {
  return useNoteStore((state) => state.notesByContainer);
}

export function useExpandedContainers(): Set<string> {
  return useNoteStore((state) => state.expandedContainers);
}

export function useActiveContext(): ActiveContext | null {
  return useNoteStore((state) => state.activeContext);
}

export function useIsTreeLoading(): boolean {
  return useNoteStore((state) => state.isTreeLoading);
}

export function useActiveNoteId(): number | null {
  return useNoteStore((state) => state.activeNoteId);
}

export function useActiveFolderId(): number | null {
  return useNoteStore((state) => state.activeContext?.folderId ?? null);
}

export function useActiveNote(): NoteItem | null {
  return useNoteStore((state) =>
    state.activeNoteId != null ? findNoteInState(state, state.activeNoteId) : null
  );
}

export function setNoteConflict(clientNoteId: string, cloudNote: CloudNote): void {
  addNoteConflict(clientNoteId, cloudNote);
  const { noteConflicts } = useNoteStore.getState();
  useNoteStore.setState({ noteConflicts: { ...noteConflicts, [clientNoteId]: cloudNote } });
}

export function clearNoteConflict(clientNoteId: string): void {
  // Unblock the push gate even when the in-memory banner state is gone
  // (e.g. cleared in another window or dropped by a restart).
  removeNoteConflictId(clientNoteId);
  const { noteConflicts } = useNoteStore.getState();
  if (!(clientNoteId in noteConflicts)) return;
  const next = { ...noteConflicts };
  delete next[clientNoteId];
  useNoteStore.setState({ noteConflicts: next });
}

export function useNoteConflict(clientNoteId: string | null): CloudNote | null {
  return useNoteStore((state) =>
    clientNoteId ? (state.noteConflicts[clientNoteId] ?? null) : null
  );
}

export async function persistNoteShareState(
  noteId: number,
  updates: { is_shared: number; share_token?: string | null }
): Promise<void> {
  await window.electronAPI.updateNoteShareState(noteId, updates);
}

export function getShareCacheEntry(cloudId: string): NoteShareCacheEntry | null {
  return useNoteStore.getState().shareByCloudId.get(cloudId) ?? null;
}

export function updateShareCache(
  cloudId: string,
  updater: (current: NoteShareCacheEntry | undefined) => Partial<NoteShareCacheEntry>
): void {
  const { shareByCloudId } = useNoteStore.getState();
  const next = new Map(shareByCloudId);
  const current = next.get(cloudId);
  const updated = { ...current, ...updater(current) };
  if (
    updated.share === undefined ||
    updated.invitations === undefined ||
    updated.rawToken === undefined
  ) {
    throw new Error("A new share cache entry requires share, invitations, and rawToken");
  }
  next.set(cloudId, updated);
  useNoteStore.setState({ shareByCloudId: next });
}

export function useShareCacheEntry(cloudId: string | null): NoteShareCacheEntry | null {
  return useNoteStore((state) => (cloudId ? (state.shareByCloudId.get(cloudId) ?? null) : null));
}

// Whole-map subscription for list surfaces (the tree gates per-note actions
// on loaded ACLs); per-note consumers should prefer useShareCacheEntry.
export function useShareCache(): Map<string, NoteShareCacheEntry> {
  return useNoteStore((state) => state.shareByCloudId);
}
