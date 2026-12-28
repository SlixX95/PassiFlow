import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  Info,
  Loader2,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "../icons";
import { FolderNotesPopover } from "./FolderNotesPopover";
import { sidebarFolderNotes } from "./sidebarFolderNotes";
import { Button } from "../ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import { ConfirmDialog } from "../ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { useDialogs } from "../../hooks/useDialogs";
import { useToast } from "../ui/useToast";
import { useNoteDragAndDrop, type NoteMoveTarget } from "../../hooks/useNoteDragAndDrop";
import {
  folderRowTree,
  privateSectionDropTarget,
  privateSectionFolders,
  privateSectionSpaces,
  privateSectionTarget,
  spaceFolderRows,
  type PrivateFolderGroup,
} from "../../lib/privateSection";
import { spaceTransferAction, type SpaceTransfer } from "../../lib/spacePermissions";
import { localMutationErrorKey } from "../../lib/localMutationError";
import { useSettingsStore } from "../../stores/settingsStore";
import { cn } from "../lib/utils";
import { getCachedPlatform } from "../../utils/platform";
import { treeHorizontalIntent, treeRowActionClearanceStyle } from "./treeDirection";
import {
  defaultFolderDisplayName,
  folderMatchesQuery,
  folderPathLabel,
  folderTree,
  folderMutationErrorDescription,
  joinFolderPath,
} from "./shared";
import type {
  DeviceNoteFolder,
  DeviceNoteSummary,
  FolderItem,
  FolderNameClash,
  MoveRefusalCode,
  NoteItem,
  NoteMutationResult,
  SpaceItem,
} from "../../types/electron";
import {
  folderContainerKey,
  spaceContainerKey,
  useSpaces,
  useFolders,
  useFolderCounts,
  useSpaceRootCounts,
  useNotesByContainer,
  useExpandedContainers,
  useActiveContext,
  useActiveNoteId,
  useActiveNote,
  useIsTreeLoading,
  setActiveContext,
  setActiveNoteId,
  setContainerExpanded,
  toggleContainerExpanded,
  revealContainer,
  createFolder,
  renameFolder,
  deleteFolder,
  setFolderParent,
  getNoteFromStore,
  getFoldersValue,
  getSpacesValue,
  openNote,
} from "../../stores/noteStore";
import { useDeviceNotesStore, type DeviceNotesMoveRequest } from "../../stores/deviceNotesStore";
import { recordingNoteInFolders } from "../../stores/meetingRecordingStore";

// A folder row's notes: those of every folder it stands for (one, except in the
// Private section; see privateSectionFolders).
function folderRowNotes(
  members: FolderItem[],
  notesByContainer: Record<string, NoteItem[]>,
  folderCounts: Record<number, number>,
  activeNote: NoteItem | null
): { notes: NoteItem[]; hiddenCount: number; total: number; count: number } {
  const loaded = (folder: FolderItem): NoteItem[] | undefined =>
    notesByContainer[folderContainerKey(folder.id)];
  const notes = members.flatMap((folder) => loaded(folder) ?? []);
  const total = members.reduce(
    (sum, folder) => sum + (folderCounts[folder.id] ?? loaded(folder)?.length ?? 0),
    0
  );
  const count = members.reduce((sum, folder) => sum + (folderCounts[folder.id] ?? 0), 0);
  const activeFolderId =
    members.find((folder) => folder.id === activeNote?.folder_id)?.id ?? members[0].id;
  return { ...sidebarFolderNotes(notes, activeNote, activeFolderId, total), total, count };
}

const FOLDER_INPUT_CLASS =
  "w-full h-6 bg-text-primary/5 rounded px-2 text-xs text-primary outline-none border border-brand-solid/30 focus:border-brand-solid/50";

const ROW_BASE_CLASS =
  "group relative flex items-center gap-2 rounded-md cursor-pointer select-none " +
  "transition-colors duration-150 outline-none focus-visible:ring-1 focus-visible:ring-focus/30";

// Button forces svg children to 16px; these 20px controls want the 12px icon they pass.
const KEBAB_BUTTON_CLASS =
  "h-5 w-5 rounded-sm [&_svg]:size-3! opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 " +
  "transition-opacity text-secondary/70 " +
  "hover:text-primary/60 hover:bg-text-primary/5 active:bg-text-primary/8";

const KEBAB_TRIGGER_CLASS = cn(KEBAB_BUTTON_CLASS, "absolute end-1.5");

const HOVER_REVEAL_BUTTON_CLASS =
  "h-5 w-5 rounded-sm [&_svg]:size-3! opacity-0 focus-visible:opacity-100 transition-opacity " +
  "text-secondary/70 hover:text-primary/60 " +
  "hover:bg-text-primary/5 active:bg-text-primary/8";

const MENU_ITEM_CLASS = "text-xs gap-2 rounded-md px-2 py-1";

const SUB_CONTENT_CLASS = "min-w-36 rounded-xl border border-default p-1";

const DROP_TARGET_CLASS = "bg-brand-solid/12 dark:bg-brand-solid/15 ring-1 ring-brand-solid/25";
const DROP_SUCCESS_CLASS = "bg-green-surface ring-1 ring-green-border";
const SUB_TRIGGER_CLASS = cn(
  MENU_ITEM_CLASS,
  "cursor-pointer focus:bg-text-primary/5 data-[state=open]:bg-text-primary/5"
);

type TFn = (key: string, options?: Record<string, unknown>) => string;

export type TreeLevel = 1 | 2 | 3 | 4;

// Inline-start indent by row kind and depth inside its space (0 = directly in
// the space). A subfolder sits with its parent's notes, and its own rows sit
// 24px further in. Inline folder inputs take the folder indent.
const ROW_INDENT: Record<
  "personal" | "team",
  Record<"folder" | "note" | "more", Record<number, string>>
> = {
  personal: {
    folder: { 0: "ps-2", 1: "ps-8" },
    note: { 0: "ps-[30px]", 1: "ps-8", 2: "ps-14" },
    more: { 1: "ps-8", 2: "ps-14" },
  },
  team: {
    folder: { 0: "ps-[14px]", 1: "ps-10" },
    note: { 0: "ps-[14px]", 1: "ps-10", 2: "ps-16" },
    more: { 1: "ps-[42px]", 2: "ps-16" },
  },
};

type TreeRow =
  | { type: "more"; key: string; folder: FolderItem; parentKey: string; level: TreeLevel }
  | { type: "space"; key: string; space: SpaceItem; parentKey?: undefined }
  | { type: "folder"; key: string; folder: FolderItem; parentKey?: string; level: TreeLevel }
  | { type: "note"; key: string; note: NoteItem; parentKey?: string; level: TreeLevel };

interface DropHandlers {
  onDragOver: (e: React.DragEvent) => void;
  onDragEnter: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

export interface RowA11yProps {
  tabIndex: number;
  rowRef: (el: HTMLDivElement | null) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onFocus: () => void;
}

interface SpacesTreeProps {
  onFlushPendingSaves?: (noteId: number) => Promise<void>;
  onDeleteNote: (id: number) => void;
  /** Moves the note; a result with `success: false` is a move main refused. */
  onMoveNote: (noteId: number, target: NoteMoveTarget) => Promise<NoteMutationResult | void>;
  onCreateFolderAndMove: (noteId: number, folderName: string) => void;
  onNewNote: (spaceId: number, folderId: number | null) => void;
}

function spaceDisplayName(space: SpaceItem, t: TFn): string {
  return space.kind === "private" ? t("notes.spaces.personal") : space.name;
}

function getFileManagerName(): string {
  const platform = getCachedPlatform();
  return platform === "darwin" ? "Finder" : platform === "win32" ? "Explorer" : "Files";
}

function SectionHeader({
  label,
  icon,
  action,
  className,
  expanded,
  onToggle,
  toggleRef,
  dropHandlers,
  isDragOver,
  isDropSuccess,
}: {
  label: string;
  /** Resting icon shown in the chevron slot; the chevron appears on hover. */
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  expanded?: boolean;
  onToggle?: () => void;
  toggleRef?: React.Ref<HTMLButtonElement>;
  dropHandlers?: DropHandlers;
  isDragOver?: boolean;
  isDropSuccess?: boolean;
}) {
  // All-caps has no descenders, so its optical centre sits ~1px above the line box.
  const labelClassName =
    "translate-y-px text-[11px] font-medium uppercase tracking-[0.08em] text-primary/65 select-none";

  return (
    <div
      role="none"
      {...dropHandlers}
      className={cn(
        "group flex items-center justify-between h-7 px-2 rounded-md",
        isDragOver && DROP_TARGET_CLASS,
        isDropSuccess && DROP_SUCCESS_CLASS,
        className
      )}
    >
      {onToggle ? (
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
          className="flex h-full min-w-0 items-center gap-2 rounded-sm outline-none hover:text-primary focus-visible:ring-1 focus-visible:ring-focus/30"
        >
          <span
            aria-hidden="true"
            className="relative h-4 w-4 flex items-center justify-center shrink-0"
          >
            {icon && (
              <span className="absolute inset-0 flex items-center justify-center transition-opacity duration-150 group-hover:opacity-0">
                {icon}
              </span>
            )}
            <ChevronRight
              size={12}
              className={cn(
                "text-primary/60 transition-all duration-150",
                expanded ? "rotate-90" : "rtl:rotate-180",
                icon && "opacity-0 group-hover:opacity-100"
              )}
            />
          </span>
          <span className={labelClassName}>{label}</span>
        </button>
      ) : (
        <span className={labelClassName}>{label}</span>
      )}
      {action}
    </div>
  );
}

function TreeChildren({
  open,
  children,
  grouped = true,
}: {
  open: boolean;
  children: React.ReactNode;
  grouped?: boolean;
}) {
  return (
    <div
      role="none"
      className={cn(
        "grid transition-[grid-template-rows] duration-[160ms] ease-out",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      )}
    >
      <div
        role={grouped ? "group" : "none"}
        className={cn(
          "min-h-0 overflow-hidden transition-opacity duration-[80ms]",
          open ? "opacity-100" : "opacity-0"
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Expand/collapse toggle. With `icon`, the icon is the resting state and the
 * chevron fades in when the row (a `group`) is hovered.
 */
function RowToggle({
  isExpanded,
  onToggle,
  icon,
}: {
  isExpanded: boolean;
  onToggle: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="relative h-4 w-4 flex items-center justify-center shrink-0 rounded-sm text-primary/65 hover:text-primary/80 transition-colors duration-150"
    >
      {icon && (
        <span className="absolute inset-0 flex items-center justify-center transition-opacity duration-150 group-hover:opacity-0">
          {icon}
        </span>
      )}
      <ChevronRight
        size={12}
        className={cn(
          "transition-all duration-150",
          isExpanded ? "rotate-90" : "rtl:rotate-180",
          icon && "opacity-0 group-hover:opacity-100"
        )}
      />
    </span>
  );
}

function DropSuccessCheck({ isDropSuccess }: { isDropSuccess: boolean }) {
  if (!isDropSuccess) return null;
  return (
    <Check size={10} className="text-green-solid shrink-0 animate-[scale-in_200ms_ease-out]" />
  );
}

function SearchableMoveSubmenu({
  icon,
  label,
  itemCount,
  search,
  onSearchChange,
  searchPlaceholder,
  children,
  footer,
}: {
  icon: React.ReactNode;
  label: string;
  itemCount: number;
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={SUB_TRIGGER_CLASS}>
        {icon}
        {label}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent sideOffset={4} className={SUB_CONTENT_CLASS}>
        {itemCount > 5 && (
          <>
            <div className="relative px-1.5 py-0.5">
              <Search
                size={12}
                className="absolute start-3 top-1/2 -translate-y-1/2 text-primary/65 pointer-events-none"
              />
              <input
                dir="auto"
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                onKeyDown={(event) => event.stopPropagation()}
                placeholder={searchPlaceholder}
                className="input-inline w-full ps-8 pe-1 py-1 text-xs text-primary placeholder:text-primary/65 outline-none border-none appearance-none"
              />
            </div>
            <DropdownMenuSeparator />
          </>
        )}
        <div className="overflow-y-auto max-h-40">{children}</div>
        {footer && (
          <>
            <DropdownMenuSeparator />
            {footer}
          </>
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** A folder picker's New folder row: asks for the name in place, then hands it on. */
function NewFolderMenuFooter({ onCreate }: { onCreate: (name: string) => void }) {
  const { t } = useTranslation();
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  if (!isCreating) {
    return (
      <DropdownMenuItem
        onSelect={(e) => {
          e.preventDefault();
          setIsCreating(true);
        }}
        className={cn(MENU_ITEM_CLASS, "text-primary/70")}
      >
        <Plus size={10} />
        {t("notes.context.newFolder")}
      </DropdownMenuItem>
    );
  }
  return (
    <div className="px-1">
      <input
        dir="auto"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && name.trim()) {
            onCreate(name.trim());
            setName("");
            setIsCreating(false);
          }
          if (e.key === "Escape") {
            setIsCreating(false);
            setName("");
          }
        }}
        placeholder={t("notes.folders.folderName")}
        className="input-inline w-full px-2 py-1.5 rounded-md bg-transparent text-xs text-primary placeholder:text-primary/65 outline-none border-none appearance-none"
      />
    </div>
  );
}

function SpaceRow({
  space,
  displayName,
  isExpanded,
  isActive,
  count,
  isDragOver,
  isDropSuccess,
  dropHandlers,
  onActivate,
  onToggle,
  onNewFolder,
  a11y,
  t,
}: {
  space: SpaceItem;
  displayName: string;
  isExpanded: boolean;
  isActive: boolean;
  count: number;
  isDragOver: boolean;
  isDropSuccess: boolean;
  dropHandlers: DropHandlers;
  onActivate: () => void;
  onToggle: () => void;
  onNewFolder: () => void;
  a11y: RowA11yProps;
  t: TFn;
}) {
  const isPrivate = space.kind === "private";
  return (
    <div
      role="treeitem"
      aria-level={1}
      aria-expanded={isExpanded}
      aria-selected={isActive}
      aria-label={
        count > 0 ? `${displayName}, ${t("notes.spaces.noteCount", { count })}` : displayName
      }
      tabIndex={a11y.tabIndex}
      ref={a11y.rowRef}
      onKeyDown={a11y.onKeyDown}
      onFocus={a11y.onFocus}
      onClick={onActivate}
      title={isPrivate ? t("notes.spaces.privateTooltip") : displayName}
      {...dropHandlers}
      style={treeRowActionClearanceStyle()}
      className={cn(
        ROW_BASE_CLASS,
        "h-7 px-2",
        isActive ? "bg-brand-solid/8 dark:bg-brand-solid/10" : "hover:bg-text-primary/4",
        isDragOver && DROP_TARGET_CLASS,
        isDropSuccess && DROP_SUCCESS_CLASS
      )}
    >
      <RowToggle
        isExpanded={isExpanded}
        onToggle={onToggle}
        icon={
          isPrivate ? (
            <Lock
              size={14}
              className={cn(
                "transition-colors duration-150",
                isActive ? "text-brand-solid" : "text-primary/65"
              )}
            />
          ) : space.emoji ? (
            <span className="text-[12px] leading-none" aria-hidden="true">
              {space.emoji}
            </span>
          ) : (
            <Users
              size={14}
              className={cn(
                "transition-colors duration-150",
                isDragOver || isActive ? "text-brand-solid" : "text-primary/65"
              )}
            />
          )
        }
      />
      <span
        dir="auto"
        className={cn(
          "text-[13px] truncate flex-1 transition-colors duration-150",
          isDragOver || isActive ? "text-primary font-medium" : "text-primary/85"
        )}
      >
        {displayName}
      </span>
      <DropSuccessCheck isDropSuccess={isDropSuccess} />
      <span className="absolute end-1.5 flex items-center gap-px">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("notes.context.newFolder")}
          onClick={(e) => {
            e.stopPropagation();
            onNewFolder();
          }}
          className={KEBAB_BUTTON_CLASS}
        >
          <Plus size={12} />
        </Button>
      </span>
    </div>
  );
}

function FolderRow({
  folder,
  level,
  indentClassName,
  folders,
  isExpanded,
  isActive,
  count,
  isDragOver,
  isDropSuccess,
  dropHandlers,
  noteFilesEnabled,
  fileManagerName,
  onActivate,
  onToggle,
  onNewNote,
  onNewSubfolder,
  onRename,
  onMoveToFolder,
  onDelete,
  a11y,
  t,
}: {
  folder: FolderItem;
  level: TreeLevel;
  indentClassName: string;
  folders: FolderItem[];
  isExpanded: boolean;
  isActive: boolean;
  count: number;
  isDragOver: boolean;
  isDropSuccess: boolean;
  dropHandlers: DropHandlers;
  noteFilesEnabled: boolean;
  fileManagerName: string;
  onActivate: () => void;
  onToggle: () => void;
  onNewNote: () => void;
  onNewSubfolder: () => void;
  onRename: () => void;
  onMoveToFolder: (parentFolderId: number | null) => void;
  onDelete: () => void;
  a11y: RowA11yProps;
  t: TFn;
}) {
  const [folderSearch, setFolderSearch] = useState("");
  // The new subfolder's input mounts once the menu has closed, so the menu's
  // focus handling can't take focus back from it.
  const newSubfolderPicked = useRef(false);
  const displayName = defaultFolderDisplayName(folder, t);
  const isSubfolder = folder.parent_folder_id != null;
  // A subfolder keeps its current parent listed, as the disabled current row.
  const parentOptions = useMemo(
    () =>
      folders.filter(
        (f) => f.space_id === folder.space_id && f.id !== folder.id && f.parent_folder_id == null
      ),
    [folder, folders]
  );
  const canMoveToFolder =
    !folders.some((f) => f.parent_folder_id === folder.id) &&
    (isSubfolder || parentOptions.length > 0);
  const filteredParents = useMemo(
    () =>
      folderSearch
        ? parentOptions.filter((f) => folderMatchesQuery(f, t, folderSearch))
        : parentOptions,
    [parentOptions, folderSearch, t]
  );

  return (
    <div
      role="treeitem"
      aria-level={level}
      aria-expanded={isExpanded}
      aria-selected={isActive}
      aria-label={
        count > 0 ? `${displayName}, ${t("notes.spaces.noteCount", { count })}` : displayName
      }
      tabIndex={a11y.tabIndex}
      ref={a11y.rowRef}
      onKeyDown={a11y.onKeyDown}
      onFocus={a11y.onFocus}
      onClick={onActivate}
      title={displayName}
      {...dropHandlers}
      style={treeRowActionClearanceStyle()}
      className={cn(
        ROW_BASE_CLASS,
        "h-7 pe-2",
        indentClassName,
        isActive ? "bg-brand-solid/8 dark:bg-brand-solid/10" : "hover:bg-text-primary/4",
        isDragOver && DROP_TARGET_CLASS,
        isDropSuccess && DROP_SUCCESS_CLASS
      )}
    >
      <RowToggle
        isExpanded={isExpanded}
        onToggle={onToggle}
        icon={
          <Folder
            size={14}
            className={cn(
              "transition-colors duration-150",
              isDragOver || isActive ? "text-brand-solid" : "text-primary/65"
            )}
          />
        }
      />
      <span
        dir="auto"
        className={cn(
          "text-[13px] truncate flex-1 transition-colors duration-150",
          isDragOver || isActive
            ? "text-primary font-medium"
            : "text-primary/85 group-hover:text-primary"
        )}
      >
        {displayName}
      </span>
      <DropSuccessCheck isDropSuccess={isDropSuccess} />
      <span className="absolute end-1.5 flex items-center gap-px">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("notes.list.newNote")}
          onClick={(e) => {
            e.stopPropagation();
            onNewNote();
          }}
          className={KEBAB_BUTTON_CLASS}
        >
          <Plus size={12} />
        </Button>
        <DropdownMenu
          onOpenChange={(open) => {
            if (!open) setFolderSearch("");
          }}
        >
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("common.actions")}
              onClick={(e) => e.stopPropagation()}
              className={KEBAB_BUTTON_CLASS}
            >
              <MoreHorizontal size={12} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={4}
            className="min-w-32"
            onCloseAutoFocus={(event) => {
              if (!newSubfolderPicked.current) return;
              newSubfolderPicked.current = false;
              event.preventDefault();
              onNewSubfolder();
            }}
          >
            {!isSubfolder && (
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  newSubfolderPicked.current = true;
                }}
                className={MENU_ITEM_CLASS}
              >
                <Plus size={11} className="text-secondary/70" />
                {t("notes.context.newSubfolder")}
              </DropdownMenuItem>
            )}
            {noteFilesEnabled && (
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  window.electronAPI?.showFolderInExplorer?.(folder.id);
                }}
                className={MENU_ITEM_CLASS}
              >
                <ExternalLink size={11} className="text-secondary/70" />
                {t("notes.context.showInFileManager", { manager: fileManagerName })}
              </DropdownMenuItem>
            )}
            {!folder.is_default && (
              <>
                {(!isSubfolder || noteFilesEnabled) && <DropdownMenuSeparator />}
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onRename();
                  }}
                  className={MENU_ITEM_CLASS}
                >
                  <Pencil size={11} className="text-secondary/70" />
                  {t("notes.context.rename")}
                </DropdownMenuItem>
                {canMoveToFolder && (
                  <SearchableMoveSubmenu
                    icon={<FolderOpen size={11} className="text-secondary/70" />}
                    label={t("notes.context.moveToFolder")}
                    itemCount={parentOptions.length + (isSubfolder ? 1 : 0)}
                    search={folderSearch}
                    onSearchChange={setFolderSearch}
                    searchPlaceholder={t("notes.context.searchFolders")}
                  >
                    {isSubfolder && (
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveToFolder(null);
                        }}
                        className={MENU_ITEM_CLASS}
                      >
                        <span className="truncate flex-1">{t("notes.folders.topLevel")}</span>
                      </DropdownMenuItem>
                    )}
                    {filteredParents.map((parent) => {
                      const isCurrent = parent.id === folder.parent_folder_id;
                      return (
                        <DropdownMenuItem
                          key={parent.id}
                          disabled={isCurrent}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveToFolder(parent.id);
                          }}
                          className={MENU_ITEM_CLASS}
                        >
                          <span dir="auto" className="truncate flex-1">
                            {defaultFolderDisplayName(parent, t)}
                          </span>
                          {isCurrent && <Check size={9} className="text-brand-solid shrink-0" />}
                        </DropdownMenuItem>
                      );
                    })}
                    {folderSearch && !isSubfolder && filteredParents.length === 0 && (
                      <p className="text-xs text-primary/65 text-center py-1.5">
                        {t("notes.context.noResults")}
                      </p>
                    )}
                  </SearchableMoveSubmenu>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                  }}
                  className={cn(MENU_ITEM_CLASS, "text-red focus:text-red focus:bg-red-solid/10")}
                >
                  <Trash2 size={11} />
                  {t("notes.context.delete")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </div>
  );
}

interface MoveOption {
  key: string;
  label: string;
  target: NoteMoveTarget;
  isCurrent: boolean;
}

// A folder row and every folder it stands for (one, except in the Private section).
type FolderRowGroup = PrivateFolderGroup<FolderItem>;

// What a move under another folder answers.
type FolderMoveResult = {
  success: boolean;
  error?: string;
  code?: MoveRefusalCode;
} & FolderNameClash;

// A folder row's name: "Parent / Child" for a subfolder row.
function folderRowLabel(row: FolderRowGroup, t: TFn): string {
  const name = defaultFolderDisplayName(row.folder, t);
  return row.parent ? joinFolderPath(defaultFolderDisplayName(row.parent.folder, t), name) : name;
}

function NoteLeaf({
  note,
  level,
  indentClassName,
  isActive,
  isDragging,
  dragHandlers,
  keptSpace,
  folderRows,
  noteFilesEnabled,
  fileManagerName,
  onOpen,
  onMove,
  onCopyToPrivate,
  onCreateFolderAndMove,
  onDelete,
  a11y,
  t,
}: {
  note: NoteItem;
  level: TreeLevel;
  indentClassName: string;
  isActive: boolean;
  isDragging: boolean;
  dragHandlers: {
    draggable: true;
    onDragStart: (e: React.DragEvent) => void;
    onDragEnd: () => void;
  };
  /** The note's space, when it isn't Private: its root is a destination of its own. */
  keptSpace: SpaceItem | null;
  /** The folder rows of the note's space. */
  folderRows: FolderRowGroup[];
  noteFilesEnabled: boolean;
  fileManagerName: string;
  onOpen: () => void;
  onMove: (target: NoteMoveTarget) => void;
  /** For a note in another space: copies it to Private. */
  onCopyToPrivate?: () => void;
  onCreateFolderAndMove: (noteId: number, folderName: string) => void;
  onDelete: (id: number) => void;
  a11y: RowA11yProps;
  t: TFn;
}) {
  const [moveSearch, setMoveSearch] = useState("");

  const moveOptions = useMemo<MoveOption[]>(() => {
    const options: MoveOption[] = folderRows.map((row) => ({
      key: folderContainerKey(row.folder.id),
      label: folderRowLabel(row, t),
      target: { spaceId: row.folder.space_id, folderId: row.folder.id },
      isCurrent: row.members.some((member) => member.id === note.folder_id),
    }));
    if (keptSpace) {
      options.unshift({
        key: spaceContainerKey(keptSpace.id),
        label: t("notes.spaces.spaceRoot"),
        target: { spaceId: keptSpace.id, folderId: null },
        isCurrent: note.folder_id == null,
      });
    }
    return options;
  }, [keptSpace, folderRows, note.folder_id, t]);

  const filteredOptions = useMemo(() => {
    if (!moveSearch) return moveOptions;
    const query = moveSearch.toLowerCase();
    return moveOptions.filter((option) => option.label.toLowerCase().includes(query));
  }, [moveOptions, moveSearch]);

  const renderOption = (option: MoveOption) => (
    <DropdownMenuItem
      key={option.key}
      disabled={option.isCurrent}
      onClick={(e) => {
        e.stopPropagation();
        onMove(option.target);
      }}
      className={MENU_ITEM_CLASS}
    >
      <span dir="auto" className="truncate flex-1">
        {option.label}
      </span>
      {option.isCurrent && <Check size={9} className="text-brand-solid shrink-0" />}
    </DropdownMenuItem>
  );

  const title = note.title || t("notes.list.untitled");

  return (
    <div
      role="treeitem"
      aria-level={level}
      aria-selected={isActive}
      tabIndex={a11y.tabIndex}
      ref={a11y.rowRef}
      onKeyDown={a11y.onKeyDown}
      onFocus={a11y.onFocus}
      onClick={onOpen}
      title={title}
      {...dragHandlers}
      style={treeRowActionClearanceStyle(1)}
      className={cn(
        ROW_BASE_CLASS,
        "h-7 pe-2",
        indentClassName,
        isActive ? "bg-brand-solid/8 dark:bg-brand-solid/10" : "hover:bg-text-primary/4",
        isDragging && "opacity-40"
      )}
    >
      <FileText
        size={14}
        className={cn(
          "shrink-0 transition-colors duration-150",
          isActive
            ? "text-brand-solid"
            : "text-primary/65 group-hover:text-primary/70 dark:group-hover:text-primary/65"
        )}
      />
      <span
        dir="auto"
        className={cn(
          "text-[13px] truncate flex-1 transition-colors duration-150",
          isActive ? "text-primary font-medium" : "text-primary/85 group-hover:text-primary"
        )}
      >
        {title}
      </span>
      <DropdownMenu
        onOpenChange={(open) => {
          if (!open) setMoveSearch("");
        }}
      >
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("common.actions")}
            onClick={(e) => e.stopPropagation()}
            className={KEBAB_TRIGGER_CLASS}
          >
            <MoreHorizontal size={12} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={4} className="min-w-40">
          {noteFilesEnabled && (
            <>
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  window.electronAPI?.showNoteFile?.(note.id);
                }}
                className={MENU_ITEM_CLASS}
              >
                <ExternalLink size={11} className="text-secondary/70" />
                {t("notes.context.showInFileManager", { manager: fileManagerName })}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <SearchableMoveSubmenu
            icon={<FolderOpen size={11} className="text-secondary/70" />}
            label={t("notes.context.moveToFolder")}
            itemCount={moveOptions.length}
            search={moveSearch}
            onSearchChange={setMoveSearch}
            searchPlaceholder={t("notes.context.searchFolders")}
            footer={
              <NewFolderMenuFooter onCreate={(name) => onCreateFolderAndMove(note.id, name)} />
            }
          >
            {filteredOptions.map(renderOption)}
            {moveSearch && filteredOptions.length === 0 && (
              <p className="text-xs text-primary/65 text-center py-1.5">
                {t("notes.context.noResults")}
              </p>
            )}
          </SearchableMoveSubmenu>
          {onCopyToPrivate && (
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                onCopyToPrivate();
              }}
              className={MENU_ITEM_CLASS}
            >
              <Copy size={11} className="text-secondary/70" />
              {t("notes.spaces.copyToPrivate")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onDelete(note.id);
            }}
            className={cn(MENU_ITEM_CLASS, "text-red focus:text-red focus:bg-red-solid/10")}
          >
            <Trash2 size={11} />
            {t("notes.context.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function DeviceNoteRow({
  level,
  label,
  icon,
  isActive,
  isExpanded,
  ariaLabel,
  menuLabel,
  indentClassName,
  onActivate,
  onMove,
}: {
  level: 1 | 2;
  label: string;
  icon: React.ReactNode;
  isActive: boolean;
  isExpanded?: boolean;
  ariaLabel?: string;
  menuLabel: string;
  indentClassName: string;
  onActivate: () => void;
  onMove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="treeitem"
      aria-level={level}
      aria-expanded={isExpanded}
      aria-selected={isActive}
      aria-label={ariaLabel}
      tabIndex={0}
      title={label}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        onActivate();
      }}
      style={treeRowActionClearanceStyle(1)}
      className={cn(
        ROW_BASE_CLASS,
        "h-7 pe-2",
        indentClassName,
        isActive ? "bg-brand-solid/8 dark:bg-brand-solid/10" : "hover:bg-text-primary/4"
      )}
    >
      {icon}
      <span
        dir="auto"
        className={cn(
          "text-[13px] truncate flex-1 transition-colors duration-150",
          isActive ? "text-primary font-medium" : "text-primary/85 group-hover:text-primary"
        )}
      >
        {label}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("common.actions")}
            onClick={(e) => e.stopPropagation()}
            className={KEBAB_TRIGGER_CLASS}
          >
            <MoreHorizontal size={12} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={4} className="min-w-40">
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onMove();
            }}
            className={MENU_ITEM_CLASS}
          >
            <Lock size={11} className="text-secondary/70" />
            {menuLabel}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** The section's menu: every listed note into the on-screen Private, by folder or into one. */
function MoveAllDeviceNotesMenu({
  folderRows,
  onMoveAll,
  onMoveAllTo,
  onCreateFolderAndMoveAll,
}: {
  folderRows: FolderRowGroup[];
  onMoveAll: () => void;
  onMoveAllTo: (folderId: number) => void;
  /** Absent while the on-screen Private has no row to make a folder in. */
  onCreateFolderAndMoveAll?: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const options = folderRows.map((row) => ({
    id: row.folder.id,
    label: folderRowLabel(row, t),
  }));
  const query = search.toLowerCase();
  const shown = query
    ? options.filter((option) => option.label.toLowerCase().includes(query))
    : options;

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open) setSearch("");
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("common.actions")}
          className={cn(
            HOVER_REVEAL_BUTTON_CLASS,
            "group-hover/section:opacity-100 data-[state=open]:opacity-100"
          )}
        >
          <MoreHorizontal size={11} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={4} className="min-w-44">
        <DropdownMenuItem onClick={onMoveAll} className={MENU_ITEM_CLASS}>
          <Lock size={11} className="text-secondary/70" />
          {t("notes.deviceNotes.moveAll")}
        </DropdownMenuItem>
        <SearchableMoveSubmenu
          icon={<FolderOpen size={11} className="text-secondary/70" />}
          label={t("notes.deviceNotes.moveAllTo")}
          itemCount={options.length}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("notes.context.searchFolders")}
          footer={
            onCreateFolderAndMoveAll && <NewFolderMenuFooter onCreate={onCreateFolderAndMoveAll} />
          }
        >
          {shown.map((option) => (
            <DropdownMenuItem
              key={option.id}
              onClick={() => onMoveAllTo(option.id)}
              className={MENU_ITEM_CLASS}
            >
              <span dir="auto" className="truncate flex-1">
                {option.label}
              </span>
            </DropdownMenuItem>
          ))}
          {query && shown.length === 0 && (
            <p className="text-xs text-primary/65 text-center py-1.5">
              {t("notes.context.noResults")}
            </p>
          )}
        </SearchableMoveSubmenu>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Notes no account owns on a device other accounts have used: view-only until moved into the
 * on-screen Private (`workspaceId` is its workspace; `folderRows` its folders, which "Move all
 * to" offers, and `privateSpaceId` where a new one goes). Kept out of the tree's arrow-key rows.
 */
function DeviceNotesSection({
  workspaceId,
  folderRows,
  privateSpaceId,
}: {
  workspaceId: string | null;
  folderRows: FolderRowGroup[];
  privateSpaceId: number | null;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const folders = useDeviceNotesStore((s) => s.folders);
  const notes = useDeviceNotesStore((s) => s.notes);
  const viewNoteId = useDeviceNotesStore((s) => s.viewNoteId);
  const [expandedFolderIds, setExpandedFolderIds] = useState<ReadonlySet<number>>(new Set());
  const [openMoreFolderId, setOpenMoreFolderId] = useState<number | null>(null);

  if (folders.length === 0 && notes.length === 0) return null;

  // A note whose folder isn't listed (deleted since) sits at the root.
  const folderIds = new Set(folders.map((folder) => folder.id));
  const rootNotes = notes.filter(
    (note) => note.folder_id == null || !folderIds.has(note.folder_id)
  );
  const viewedNote = notes.find((note) => note.id === viewNoteId) ?? null;

  const move = async (request: DeviceNotesMoveRequest) => {
    const single = request.folderId == null && request.noteIds?.length === 1;
    const result = await useDeviceNotesStore.getState().move(request, { workspaceId });
    if ("error" in result) {
      toast({
        title: t(single ? "notes.deviceNotes.moveFailed" : "notes.deviceNotes.moveFolderFailed"),
        variant: "destructive",
      });
      return;
    }
    // Nothing moved: another window moved them first, and the refreshed list no longer shows them.
    if (result.moved.length === 0) return;
    toast({
      title: single
        ? t("notes.deviceNotes.moved")
        : t("notes.deviceNotes.movedCount", { count: result.moved.length }),
    });
  };

  // Every listed note, those behind "N more" included; main moves only those still unowned.
  const moveAll = (targetFolderId?: number) => {
    const noteIds = notes.map((note) => note.id);
    void move(targetFolderId == null ? { noteIds } : { noteIds, targetFolderId });
  };

  const createFolderAndMoveAll = async (spaceId: number, name: string) => {
    const created = await createFolder(name, spaceId);
    if (created.success && created.folder) {
      moveAll(created.folder.id);
    } else if (created.error) {
      toast({
        title: t("notes.folders.couldNotCreate"),
        description: t(localMutationErrorKey(created.error)),
        variant: "destructive",
      });
    }
  };

  const toggleFolder = (id: number) =>
    setExpandedFolderIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // The "N more" row is outside the tree's roving focus, like the section's other rows.
  const moreRowA11y = (folderId: number): RowA11yProps => ({
    tabIndex: 0,
    rowRef: () => {},
    onFocus: () => {},
    onKeyDown: (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      setOpenMoreFolderId(folderId);
    },
  });

  const renderNote = (note: DeviceNoteSummary, level: 1 | 2) => (
    <DeviceNoteRow
      key={note.id}
      level={level}
      label={note.title || t("notes.list.untitled")}
      icon={
        <FileText
          size={14}
          className={cn(
            "shrink-0 transition-colors duration-150",
            note.id === viewNoteId ? "text-brand-solid" : "text-primary/65"
          )}
        />
      }
      isActive={note.id === viewNoteId}
      menuLabel={t("notes.deviceNotes.moveNote")}
      indentClassName={level === 1 ? "ps-[30px]" : "ps-8"}
      onActivate={() => useDeviceNotesStore.getState().openView(note.id)}
      onMove={() => void move({ noteIds: [note.id] })}
    />
  );

  const renderFolder = (folder: DeviceNoteFolder) => {
    const isExpanded = expandedFolderIds.has(folder.id);
    const name = defaultFolderDisplayName(folder, t);
    const folderNotes = notes.filter((note) => note.folder_id === folder.id);
    const { notes: shownNotes, hiddenCount } = sidebarFolderNotes(
      folderNotes,
      viewedNote,
      folder.id,
      folderNotes.length
    );
    return (
      <div key={folder.id} role="none">
        <DeviceNoteRow
          level={1}
          label={name}
          icon={
            <RowToggle
              isExpanded={isExpanded}
              onToggle={() => toggleFolder(folder.id)}
              icon={<Folder size={14} className="text-primary/65" />}
            />
          }
          isActive={false}
          isExpanded={isExpanded}
          ariaLabel={`${name}, ${t("notes.spaces.noteCount", { count: folder.noteCount })}`}
          menuLabel={t("notes.deviceNotes.moveFolder")}
          indentClassName="ps-2"
          onActivate={() => toggleFolder(folder.id)}
          onMove={() => void move({ folderId: folder.id })}
        />
        <TreeChildren open={isExpanded}>
          {/* Collapsed rows stay mounted for the animation, out of Tab order and screen readers. */}
          <div className="space-y-px" inert={!isExpanded}>
            {shownNotes.map((note) => renderNote(note, 2))}
            {hiddenCount > 0 && (
              <FolderNotesPopover
                folder={folder}
                notes={folderNotes}
                total={folderNotes.length}
                hiddenCount={hiddenCount}
                activeNoteId={viewNoteId}
                level={2}
                indentClassName="ps-8"
                open={openMoreFolderId === folder.id}
                onOpenChange={(open) => setOpenMoreFolderId(open ? folder.id : null)}
                a11y={moreRowA11y(folder.id)}
                onPick={(note) => useDeviceNotesStore.getState().openView(note.id)}
              />
            )}
          </div>
        </TreeChildren>
      </div>
    );
  };

  return (
    <div role="none" className="group/section">
      <SectionHeader
        label={t("notes.deviceNotes.title")}
        className="mt-4"
        action={
          <div className="flex items-center gap-px">
            <Popover>
              <PopoverTrigger asChild>
                {/* Always shown: it is the only place the section explains itself. */}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("notes.deviceNotes.infoLabel")}
                  className={cn(HOVER_REVEAL_BUTTON_CLASS, "opacity-100")}
                >
                  <Info size={11} />
                </Button>
              </PopoverTrigger>
              <PopoverContent side="bottom" align="end" className="max-w-64 p-3">
                <p className="text-xs leading-relaxed text-secondary">
                  {t("notes.deviceNotes.info")}
                </p>
              </PopoverContent>
            </Popover>
            <MoveAllDeviceNotesMenu
              folderRows={folderRows}
              onMoveAll={() => moveAll()}
              onMoveAllTo={moveAll}
              onCreateFolderAndMoveAll={
                privateSpaceId == null
                  ? undefined
                  : (name) => void createFolderAndMoveAll(privateSpaceId, name)
              }
            />
          </div>
        }
      />
      <div role="group" aria-label={t("notes.deviceNotes.title")} className="space-y-px">
        {folders.map(renderFolder)}
        {rootNotes.map((note) => renderNote(note, 1))}
      </div>
    </div>
  );
}

export default function SpacesTree({
  onFlushPendingSaves,
  onDeleteNote,
  onMoveNote,
  onCreateFolderAndMove,
  onNewNote,
}: SpacesTreeProps) {
  const { t, i18n } = useTranslation();
  const { toast, dismiss } = useToast();
  const fileManagerName = getFileManagerName();

  const spaces = useSpaces();
  const folders = useFolders();
  const folderCounts = useFolderCounts();
  const spaceRootCounts = useSpaceRootCounts();
  const notesByContainer = useNotesByContainer();
  const [openFolderId, setOpenFolderId] = useState<number | null>(null);
  const expanded = useExpandedContainers();
  const activeContext = useActiveContext();
  const activeNoteId = useActiveNoteId();
  const activeNote = useActiveNote();

  const isTreeLoading = useIsTreeLoading();
  const noteFilesEnabled = useSettingsStore((s) => s.noteFilesEnabled);

  const [creatingFolder, setCreatingFolder] = useState<{
    spaceId: number;
    parentFolderId: number | null;
  } | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolderId, setRenamingFolderId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const privateSectionToggleRef = useRef<HTMLButtonElement>(null);
  const undoToastIdRef = useRef<string | null>(null);

  const { confirmDialog, showConfirmDialog, hideConfirmDialog } = useDialogs();

  // One Private section stands for every Private on this device: earlier
  // versions kept one per workspace. Its header, expansion and drops are the
  // first's; folders of one name are one row.
  const privateSpaces = useMemo(() => privateSectionSpaces(spaces), [spaces]);
  const privateSpace: SpaceItem | undefined = privateSpaces[0];
  const privateFolderGroups = useMemo(
    () => privateSectionFolders(privateSpaces, folders),
    [privateSpaces, folders]
  );
  const privateRootNotes = useMemo(
    () => privateSpaces.flatMap((space) => notesByContainer[spaceContainerKey(space.id)] ?? []),
    [privateSpaces, notesByContainer]
  );
  const privateSectionExpanded = privateSpace
    ? expanded.has(spaceContainerKey(privateSpace.id))
    : false;
  // Spaces earlier versions kept on this device beside Private. Nothing makes
  // or moves into them, but what they hold stays reachable here.
  const teamSpaces = useMemo(() => spaces.filter((s) => s.kind === "team"), [spaces]);

  useEffect(() => {
    const { startListening, load } = useDeviceNotesStore.getState();
    const stopListening = startListening();
    void load();
    return stopListening;
  }, []);

  // The rows show the other Private's notes and those of the folders it shares
  // by name, but open with their own keys: load those containers with them.
  useEffect(() => {
    if (!privateSectionExpanded) return;
    for (const space of privateSpaces.slice(1)) {
      setContainerExpanded(spaceContainerKey(space.id), true);
    }
    for (const { folder, members } of privateFolderGroups) {
      if (!expanded.has(folderContainerKey(folder.id))) continue;
      for (const member of members.slice(1)) {
        setContainerExpanded(folderContainerKey(member.id), true);
      }
    }
  }, [privateSectionExpanded, privateSpaces, privateFolderGroups, expanded]);
  const keptSpaceOf = (note: NoteItem): SpaceItem | null =>
    teamSpaces.find((space) => space.id === note.space_id) ?? null;
  const folderNodes = useMemo(() => folderTree(folders), [folders]);
  // The folder rows a note of each space can move to, the Private section's merged ones for all
  // its Privates.
  const folderRowsBySpace = useMemo(() => {
    const rows = new Map<number, FolderRowGroup[]>();
    for (const space of spaces) {
      rows.set(
        space.id,
        space.kind === "private" ? privateFolderGroups : spaceFolderRows(space, folders)
      );
    }
    return rows;
  }, [spaces, privateFolderGroups, folders]);

  // What taking something from one space to another does, for spaces the store holds.
  const transferBetween = (
    fromSpaceId: number,
    toSpaceId: number
  ): { action: SpaceTransfer; from: SpaceItem } | null => {
    const all = getSpacesValue();
    const from = all.find((space) => space.id === fromSpaceId);
    const to = all.find((space) => space.id === toSpaceId);
    const action = from && to ? spaceTransferAction(from, to) : null;
    return from && action ? { action, from } : null;
  };

  // A move main refused, and why (D30): a note or folder synced by an earlier version stays in
  // its space, and Copy to Private keeps a private copy instead.
  const toastMoveRefusal = (
    kind: "note" | "folder",
    name: string,
    fromSpaceId: number | null,
    refusal: { code?: MoveRefusalCode | "AUTH_CONTEXT_CHANGED"; error?: string } & FolderNameClash
  ): void => {
    const space = getSpacesValue().find((s) => s.id === fromSpaceId);
    if (refusal.code === "team_row_synced" && space) {
      toast({
        title:
          kind === "note"
            ? t("notes.spaces.noteAlreadyInTeam", { title: name, space: space.name })
            : t("notes.spaces.folderAlreadyInTeam", { name, space: space.name }),
        duration: 8000,
      });
      return;
    }
    toast({
      title: t(kind === "note" ? "notes.spaces.couldNotMoveNote" : "notes.spaces.couldNotMove"),
      description:
        kind === "folder"
          ? folderMutationErrorDescription(refusal, folders, t, { name, nested: false })
          : t(localMutationErrorKey(refusal.error)),
      variant: "destructive",
    });
  };

  const targetLabel = (target: NoteMoveTarget): string => {
    if (target.folderId != null) {
      const folder = folders.find((f) => f.id === target.folderId);
      return folder ? folderPathLabel(folder, folders, t) : "";
    }
    const space = spaces.find((s) => s.id === target.spaceId);
    return space ? spaceDisplayName(space, t) : "";
  };

  const showUndoToast = (title: string, target: string, onUndo: () => void): void => {
    if (undoToastIdRef.current) dismiss(undoToastIdRef.current);
    undoToastIdRef.current = toast({
      title: t("notes.spaces.moved", { title, target }),
      duration: 8000,
      actions: [
        {
          label: t("notes.spaces.undo"),
          onClick: () => {
            undoToastIdRef.current = null;
            onUndo();
          },
        },
      ],
    });
  };

  // What a folder takes with it when it's deleted: only subfolders in
  // its own space, and DB-backed counts, since a large folder's notes are only
  // partly loaded.
  const folderContents = (folder: FolderItem): { subfolderCount: number; noteCount: number } => {
    const subfolders = folderNodes.find((node) => node.folder.id === folder.id)?.subfolders ?? [];
    return {
      subfolderCount: subfolders.length,
      noteCount: [folder, ...subfolders].reduce((sum, f) => sum + (folderCounts[f.id] ?? 0), 0),
    };
  };
  const folderContentsLabels = (contents: {
    subfolderCount: number;
    noteCount: number;
  }): { subfolders: string; notes: string } => ({
    subfolders: t("notes.folders.subfolderCount", { count: contents.subfolderCount }),
    notes: t("notes.spaces.noteCount", { count: contents.noteCount }),
  });

  // Asks before a drop copies a note into Private; a move inside Private asks nothing.
  const confirmTransfer = (fromSpaceId: number, toSpaceId: number, onConfirm: () => void): void => {
    const transfer = transferBetween(fromSpaceId, toSpaceId);
    if (!transfer) return;
    if (transfer.action === "move") {
      onConfirm();
      return;
    }
    showConfirmDialog({
      title: t("notes.spaces.confirmCopyTitle"),
      description: t("notes.spaces.confirmCopy", { space: transfer.from.name }),
      confirmText: t("common.copy"),
      onConfirm,
    });
  };

  const moveNoteSafely = async (noteId: number, target: NoteMoveTarget): Promise<boolean> => {
    const note = getNoteFromStore(noteId);
    let result: NoteMutationResult | null;
    try {
      result = (await onMoveNote(noteId, target)) || null;
    } catch (err: unknown) {
      result = { success: false, error: err instanceof Error ? err.message : undefined };
    }
    if (!result || result.success !== false) return true;
    const title = note?.title || t("notes.list.untitled");
    toastMoveRefusal("note", title, note?.space_id ?? null, result);
    return false;
  };

  // The 8s undo window outlives the tree snapshot: the restore target may
  // have been deleted (folder) or purged (space) meanwhile. Never restore a
  // note into a container nothing renders — degrade to the space root.
  const undoMoveNote = async (
    noteId: number,
    title: string,
    prev: NoteMoveTarget
  ): Promise<void> => {
    const prevSpace = getSpacesValue().find((s) => s.id === prev.spaceId);
    if (!prevSpace) {
      toast({ title: t("notes.spaces.couldNotMoveNote"), variant: "destructive" });
      return;
    }
    const folderGone =
      prev.folderId != null && !getFoldersValue().some((f) => f.id === prev.folderId);
    const restore = folderGone ? { spaceId: prev.spaceId, folderId: null } : prev;
    const moved = await moveNoteSafely(noteId, restore);
    if (moved && folderGone) {
      toast({ title: t("notes.spaces.moved", { title, target: spaceDisplayName(prevSpace, t) }) });
    }
  };

  const commitMoveNote = async (noteId: number, target: NoteMoveTarget): Promise<void> => {
    const note = getNoteFromStore(noteId);
    const prev: NoteMoveTarget | null = note
      ? { spaceId: note.space_id, folderId: note.folder_id }
      : null;
    const moved = await moveNoteSafely(noteId, target);
    if (moved && prev) {
      const title = note?.title || t("notes.list.untitled");
      // Undo silently restores the previous space/folder — no confirm, no new toast.
      showUndoToast(title, targetLabel(target), () => void undoMoveNote(noteId, title, prev));
    }
  };

  // Copy to Private (D8): a new private note, while the original stays. It goes to Private's root,
  // or where a drop put it there.
  const copyNoteToPrivate = async (
    note: NoteItem,
    target: NoteMoveTarget | null = null
  ): Promise<void> => {
    const api = window.electronAPI;
    let copy: NoteItem | null = null;
    try {
      await onFlushPendingSaves?.(note.id);
      const spaceId = target?.spaceId ?? (await api.getPrivateSpaceId?.()) ?? null;
      if (spaceId != null) {
        copy = (await api.copyNoteToSpace?.(note.id, spaceId, target?.folderId ?? null)) ?? null;
      }
    } catch {
      copy = null;
    }
    if (!copy) {
      toast({ title: t("notes.spaces.couldNotCopyNote"), variant: "destructive" });
      return;
    }
    const copied = copy;
    toast({
      title: t("notes.spaces.copiedToPrivate"),
      duration: 8000,
      actions: [{ label: t("notes.spaces.openCopy"), onClick: () => openNote(copied) }],
    });
  };

  // A drop that was confirmed, or one inside a space: a copy where that's what going there means.
  const commitTransfer = async (noteId: number, target: NoteMoveTarget): Promise<void> => {
    const note = getNoteFromStore(noteId);
    if (note && transferBetween(note.space_id, target.spaceId)?.action === "copy") {
      await copyNoteToPrivate(note, target);
      return;
    }
    await commitMoveNote(noteId, target);
  };

  // A move picked from a note's menu. A Private section row stands for the note's own Private.
  const requestMoveNote = (noteId: number, picked: NoteMoveTarget): void => {
    const note = getNoteFromStore(noteId);
    if (!note) return;
    const target = privateSectionTarget(privateSpaces, folders, note.space_id, picked);
    if (note.space_id === target.spaceId && note.folder_id === target.folderId) return;
    void commitMoveNote(noteId, target);
  };

  // Runs a move of the folder under another folder and says why when main refuses.
  const moveFolderSafely = async (
    folder: FolderItem,
    move: () => Promise<FolderMoveResult>
  ): Promise<FolderMoveResult> => {
    const result = await move().catch((err: unknown): FolderMoveResult => ({
      success: false,
      error: (err as Error).message,
    }));
    if (!result.success) toastMoveRefusal("folder", folder.name, folder.space_id, result);
    return result;
  };

  const commitMoveFolderToParent = async (
    folder: FolderItem,
    parentFolderId: number | null
  ): Promise<void> => {
    const prevParentId = folder.parent_folder_id;
    const result = await moveFolderSafely(folder, () => setFolderParent(folder.id, parentFolderId));
    if (!result.success) return;
    revealContainer(folder.space_id, parentFolderId);
    const parent = folders.find((f) => f.id === parentFolderId);
    const target = parent ? defaultFolderDisplayName(parent, t) : t("notes.folders.topLevel");
    showUndoToast(folder.name, target, () => {
      void moveFolderSafely(folder, () => setFolderParent(folder.id, prevParentId));
    });
  };

  const { dragState, noteDragHandlers, dropTargetHandlers } = useNoteDragAndDrop({
    untitledLabel: t("notes.list.untitled"),
    onMoveToTarget: commitTransfer,
    onCrossSpaceDrop: (note, target, commit) => {
      confirmTransfer(note.spaceId, target.spaceId, commit);
    },
    canCrossSpaceDrop: (note, target) => transferBetween(note.spaceId, target.spaceId) != null,
    onCrossSpaceVeto: () => {
      toast({ title: t("notes.spaces.couldNotMoveNote"), duration: 4000 });
    },
    // The Private section's rows stand for the dragged note's own Private (D22).
    resolveDropTarget: (note, target) =>
      privateSectionDropTarget(privateSpaces, folders, note.spaceId, target),
    onHoverTarget: (key) => setContainerExpanded(key, true),
  });

  const visibleRows = useMemo<TreeRow[]>(() => {
    const rows: TreeRow[] = [];
    const pushFolder = (
      row: FolderRowGroup,
      subfolders: FolderRowGroup[],
      level: TreeLevel,
      parentKey?: string
    ) => {
      const { folder, members } = row;
      const folderKey = folderContainerKey(folder.id);
      rows.push({ type: "folder", key: folderKey, folder, parentKey, level });
      if (!expanded.has(folderKey)) return;
      const childLevel = (level + 1) as TreeLevel;
      subfolders.forEach((subfolder) => pushFolder(subfolder, [], childLevel, folderKey));
      const { notes: shownNotes, hiddenCount } = folderRowNotes(
        members,
        notesByContainer,
        folderCounts,
        activeNote
      );
      shownNotes.forEach((note) => {
        rows.push({
          type: "note",
          key: `n:${note.id}`,
          note,
          parentKey: folderKey,
          level: childLevel,
        });
      });
      if (hiddenCount > 0) {
        rows.push({
          type: "more",
          key: `more:${folder.id}`,
          folder,
          parentKey: folderKey,
          level: childLevel,
        });
      }
    };
    const pushFolderRows = (folderRows: FolderRowGroup[], level: TreeLevel, parentKey?: string) => {
      folderRowTree(folderRows).forEach(({ group, subfolders }) =>
        pushFolder(group, subfolders, level, parentKey)
      );
    };
    if (privateSpace && expanded.has(spaceContainerKey(privateSpace.id))) {
      pushFolderRows(privateFolderGroups, 1);
      privateRootNotes.forEach((note) => {
        rows.push({ type: "note", key: `n:${note.id}`, note, level: 1 });
      });
    }
    teamSpaces.forEach((space) => {
      const spaceKey = spaceContainerKey(space.id);
      rows.push({ type: "space", key: spaceKey, space });
      if (!expanded.has(spaceKey)) return;
      pushFolderRows(folderRowsBySpace.get(space.id) ?? [], 2, spaceKey);
      (notesByContainer[spaceKey] ?? []).forEach((note) => {
        rows.push({ type: "note", key: `n:${note.id}`, note, parentKey: spaceKey, level: 2 });
      });
    });
    return rows;
  }, [
    privateSpace,
    privateFolderGroups,
    privateRootNotes,
    teamSpaces,
    folderRowsBySpace,
    notesByContainer,
    expanded,
    activeNote,
    folderCounts,
  ]);

  const effectiveFocusKey =
    focusedKey && visibleRows.some((r) => r.key === focusedKey)
      ? focusedKey
      : (visibleRows[0]?.key ?? null);

  const focusRow = (key: string | undefined) => {
    if (!key) return;
    setFocusedKey(key);
    rowRefs.current.get(key)?.focus();
  };

  /** Restore focus to a row after an inline input closes (keyboard paths only). */
  const focusRowSoon = (key: string) => {
    setFocusedKey(key);
    requestAnimationFrame(() => rowRefs.current.get(key)?.focus());
  };

  const activateRow = (row: TreeRow) => {
    if (row.type === "more") {
      setOpenFolderId(row.folder.id);
    } else if (row.type === "space") {
      // Deselect the note so the main pane shows the container overview.
      setActiveNoteId(null);
      setActiveContext(row.space.id, null);
      toggleContainerExpanded(row.key);
    } else if (row.type === "folder") {
      setActiveNoteId(null);
      setActiveContext(row.folder.space_id, row.folder.id);
      toggleContainerExpanded(row.key);
    } else {
      setActiveNoteId(row.note.id);
    }
  };

  const startRenameFolder = (folder: FolderItem) => {
    setRenamingFolderId(folder.id);
    setRenameValue(folder.name);
  };

  // A folder holding the note being recorded isn't deleted: the recording would go on writing
  // into a deleted note, and its transcript would go with the folder. The user stops it first.
  const refuseDeleteWhileRecording = (recording: NoteItem): void => {
    toast({
      title: t("notes.folders.couldNotDelete"),
      description: t("notes.folders.recordingInFolder", {
        title: recording.title || t("notes.list.untitled"),
      }),
      variant: "destructive",
    });
  };

  const requestDeleteFolder = (folder: FolderItem) => {
    // Main deletes the subfolders and all their notes along with the folder.
    const subfolders = folderNodes.find((node) => node.folder.id === folder.id)?.subfolders ?? [];
    const folderIds = new Set([folder.id, ...subfolders.map((subfolder) => subfolder.id)]);
    const recordingCheck = recordingNoteInFolders(folderIds);
    if (recordingCheck) {
      void recordingCheck.then((recording) => {
        if (recording) refuseDeleteWhileRecording(recording);
        else confirmDeleteFolder(folder, folderIds);
      });
      return;
    }
    confirmDeleteFolder(folder, folderIds);
  };

  const confirmDeleteFolder = (folder: FolderItem, folderIds: ReadonlySet<number>): void => {
    const contents = folderContents(folder);
    showConfirmDialog({
      title: t("notes.folders.deleteTitle"),
      description:
        contents.subfolderCount > 0
          ? t("notes.folders.deleteDescriptionSubfolders", {
              name: folder.name,
              ...folderContentsLabels(contents),
            })
          : contents.noteCount > 0
            ? t("notes.folders.deleteDescription", {
                name: folder.name,
                count: contents.noteCount,
              })
            : t("notes.folders.deleteDescriptionEmpty", { name: folder.name }),
      confirmText: t("notes.folders.deleteConfirm"),
      variant: "destructive",
      onConfirm: async () => {
        // A recording may have started in the folder while the dialog was open.
        const recording = await recordingNoteInFolders(folderIds);
        if (recording) {
          refuseDeleteWhileRecording(recording);
          return;
        }
        const result = await deleteFolder(folder.id);
        if (!result.success && result.error) {
          toast({
            title: t("notes.folders.couldNotDelete"),
            description: t(localMutationErrorKey(result.error)),
            variant: "destructive",
          });
        }
      },
    });
  };

  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, row: TreeRow) => {
    if (e.target !== e.currentTarget) return;
    const idx = visibleRows.findIndex((r) => r.key === row.key);
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
      e.preventDefault();
      if (activeContext) onNewNote(activeContext.spaceId, activeContext.folderId);
      return;
    }
    const horizontalIntent = treeHorizontalIntent(e.key, i18n.dir());
    if (horizontalIntent === "inward") {
      e.preventDefault();
      if (row.type === "note" || row.type === "more") return;
      if (!expanded.has(row.key)) {
        setContainerExpanded(row.key, true);
      } else if (visibleRows[idx + 1]?.parentKey === row.key) {
        focusRow(visibleRows[idx + 1]?.key);
      }
      return;
    }
    if (horizontalIntent === "outward") {
      e.preventDefault();
      if (row.type !== "note" && row.type !== "more" && expanded.has(row.key)) {
        setContainerExpanded(row.key, false);
      } else if (row.parentKey) {
        focusRow(row.parentKey);
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        focusRow(visibleRows[idx + 1]?.key);
        break;
      case "ArrowUp":
        e.preventDefault();
        focusRow(visibleRows[idx - 1]?.key);
        break;
      case "F2":
        e.preventDefault();
        if (row.type === "folder" && !row.folder.is_default) {
          startRenameFolder(row.folder);
        }
        break;
      case "Delete":
      case "Backspace":
        // Bare Backspace stays inert; Cmd/Ctrl+Backspace matches the native delete gesture.
        if (e.key === "Backspace" && !(e.metaKey || e.ctrlKey)) break;
        e.preventDefault();
        if (row.type === "note") {
          focusRow(visibleRows[idx + 1]?.key ?? visibleRows[idx - 1]?.key);
          onDeleteNote(row.note.id);
        } else if (row.type === "folder" && !row.folder.is_default) {
          requestDeleteFolder(row.folder);
        }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        activateRow(row);
        break;
    }
  };

  const a11yFor = (key: string): RowA11yProps => ({
    tabIndex: key === effectiveFocusKey ? 0 : -1,
    rowRef: (el) => {
      if (el) rowRefs.current.set(key, el);
      else rowRefs.current.delete(key);
    },
    onKeyDown: (e) => {
      const row = visibleRows.find((r) => r.key === key);
      if (row) handleRowKeyDown(e, row);
    },
    onFocus: () => setFocusedKey(key),
  });

  const startCreateFolder = (spaceId: number, parentFolderId: number | null = null) => {
    revealContainer(spaceId, parentFolderId);
    setCreatingFolder({ spaceId, parentFolderId });
    setNewFolderName("");
  };

  const confirmCreateFolder = async (): Promise<string | null> => {
    const target = creatingFolder;
    const trimmed = newFolderName.trim();
    setCreatingFolder(null);
    setNewFolderName("");
    if (!target || !trimmed) return null;
    const result = await createFolder(trimmed, target.spaceId, target.parentFolderId);
    if (result.success && result.folder) {
      setActiveContext(target.spaceId, result.folder.id);
      return folderContainerKey(result.folder.id);
    }
    if (result.error) {
      toast({
        title: t("notes.folders.couldNotCreate"),
        description: folderMutationErrorDescription(result, folders, t, {
          name: trimmed,
          nested: target.parentFolderId != null,
        }),
        variant: "destructive",
      });
    }
    return null;
  };

  const confirmRename = async () => {
    const folderId = renamingFolderId;
    const trimmed = renameValue.trim();
    setRenamingFolderId(null);
    setRenameValue("");
    if (folderId == null || !trimmed) return;
    const result = await renameFolder(folderId, trimmed);
    if (!result.success && result.error) {
      toast({
        title: t("notes.folders.couldNotRename"),
        description: folderMutationErrorDescription(result, folders, t, {
          name: trimmed,
          nested: folders.find((folder) => folder.id === folderId)?.parent_folder_id != null,
        }),
        variant: "destructive",
      });
    }
  };

  const renderNote = (
    note: NoteItem,
    level: TreeLevel,
    parentKey: string | undefined,
    indentClassName: string
  ) => (
    <NoteLeaf
      key={note.id}
      note={note}
      level={level}
      indentClassName={indentClassName}
      isActive={note.id === activeNoteId}
      isDragging={dragState.draggingNoteId === note.id}
      dragHandlers={noteDragHandlers({
        id: note.id,
        title: note.title,
        folderId: note.folder_id,
        spaceId: note.space_id,
      })}
      keptSpace={keptSpaceOf(note)}
      folderRows={folderRowsBySpace.get(note.space_id) ?? []}
      noteFilesEnabled={noteFilesEnabled}
      fileManagerName={fileManagerName}
      onOpen={() => activateRow({ type: "note", key: `n:${note.id}`, note, parentKey, level })}
      onMove={(target) => requestMoveNote(note.id, target)}
      onCopyToPrivate={keptSpaceOf(note) ? () => void copyNoteToPrivate(note) : undefined}
      onCreateFolderAndMove={onCreateFolderAndMove}
      onDelete={onDeleteNote}
      a11y={a11yFor(`n:${note.id}`)}
      t={t}
    />
  );

  const renderNewFolderInput = (indentClassName: string, restoreFocus: () => void) => (
    <div className={cn(indentClassName, "pe-2")}>
      <input
        dir="auto"
        autoFocus
        value={newFolderName}
        onChange={(e) => setNewFolderName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            void confirmCreateFolder().then((key) => key && focusRowSoon(key));
          }
          if (e.key === "Escape") {
            setCreatingFolder(null);
            setNewFolderName("");
            restoreFocus();
          }
        }}
        onBlur={confirmCreateFolder}
        placeholder={t("notes.folders.folderName")}
        className={cn(FOLDER_INPUT_CLASS, "placeholder:text-primary/65")}
      />
    </div>
  );

  const renderFolder = (
    row: FolderRowGroup,
    subfolders: FolderRowGroup[],
    flattened: boolean,
    depth: 0 | 1,
    parentKey?: string
  ) => {
    const { folder, members } = row;
    const folderKey = folderContainerKey(folder.id);
    const indent = ROW_INDENT[flattened ? "personal" : "team"];
    const level = (depth + (flattened ? 1 : 2)) as TreeLevel;
    const childLevel = (level + 1) as TreeLevel;
    const isExpanded = expanded.has(folderKey);
    const isRenaming = renamingFolderId === folder.id;
    const {
      notes: shownNotes,
      hiddenCount,
      total,
      count,
    } = folderRowNotes(members, notesByContainer, folderCounts, activeNote);

    if (isRenaming) {
      return (
        <div key={folder.id} role="none" className={cn(indent.folder[depth], "pe-2")}>
          <input
            dir="auto"
            autoFocus
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                confirmRename();
                focusRowSoon(folderKey);
              }
              if (e.key === "Escape") {
                setRenamingFolderId(null);
                setRenameValue("");
                focusRowSoon(folderKey);
              }
            }}
            onBlur={confirmRename}
            className={FOLDER_INPUT_CLASS}
          />
        </div>
      );
    }

    return (
      <div key={folder.id} role="none">
        <FolderRow
          folder={folder}
          level={level}
          indentClassName={indent.folder[depth]}
          folders={folders}
          isExpanded={isExpanded}
          isActive={
            activeNoteId == null && members.some((member) => member.id === activeContext?.folderId)
          }
          count={count}
          isDragOver={dragState.dragOverKey === folderKey}
          isDropSuccess={dragState.dropSuccessKey === folderKey}
          dropHandlers={dropTargetHandlers({
            spaceId: folder.space_id,
            folderId: folder.id,
            folderName: folder.name,
            isDefaultFolder: Boolean(folder.is_default),
          })}
          noteFilesEnabled={noteFilesEnabled}
          fileManagerName={fileManagerName}
          onActivate={() =>
            activateRow({ type: "folder", key: folderKey, folder, parentKey, level })
          }
          onToggle={() => toggleContainerExpanded(folderKey)}
          onNewNote={() => onNewNote(folder.space_id, folder.id)}
          onNewSubfolder={() => startCreateFolder(folder.space_id, folder.id)}
          onRename={() => startRenameFolder(folder)}
          onMoveToFolder={(parentFolderId) => void commitMoveFolderToParent(folder, parentFolderId)}
          onDelete={() => requestDeleteFolder(folder)}
          a11y={a11yFor(folderKey)}
          t={t}
        />
        <TreeChildren open={isExpanded}>
          <div className="space-y-px">
            {subfolders.map((subfolder) => renderFolder(subfolder, [], flattened, 1, folderKey))}
            {creatingFolder?.parentFolderId === folder.id &&
              renderNewFolderInput(indent.folder[depth + 1], () => focusRowSoon(folderKey))}
            {shownNotes.map((note) =>
              renderNote(note, childLevel, folderKey, indent.note[depth + 1])
            )}
            {hiddenCount > 0 && (
              <FolderNotesPopover
                folder={folder}
                folderIds={members.map((member) => member.id)}
                total={total}
                hiddenCount={hiddenCount}
                activeNoteId={activeNoteId}
                level={childLevel}
                indentClassName={indent.more[depth + 1]}
                open={openFolderId === folder.id}
                onOpenChange={(open) => setOpenFolderId(open ? folder.id : null)}
                a11y={a11yFor(`more:${folder.id}`)}
                onPick={(note, keyboard) => {
                  setActiveNoteId(note.id);
                  if (keyboard) focusRowSoon(`n:${note.id}`);
                  else setFocusedKey(`n:${note.id}`);
                }}
                onOpenFolder={() => {
                  setActiveNoteId(null);
                  setActiveContext(folder.space_id, folder.id);
                }}
              />
            )}
          </div>
        </TreeChildren>
      </div>
    );
  };

  const renderSpaceContents = (space: SpaceItem, flattened = false) => {
    const spaceKey = spaceContainerKey(space.id);
    const rootNotes = notesByContainer[spaceKey];
    const indent = ROW_INDENT[flattened ? "personal" : "team"];
    const parentKey = flattened ? undefined : spaceKey;
    // Flattened, this is the Private section: every Private it stands for.
    const folderRows = flattened
      ? privateFolderGroups
      : (folderRowsBySpace.get(space.id) ?? spaceFolderRows(space, folders));
    const shownRootNotes = flattened ? privateRootNotes : (rootNotes ?? []);

    return (
      <div className="space-y-px">
        {folderRowTree(folderRows).map(({ group, subfolders }) =>
          renderFolder(group, subfolders, flattened, 0, parentKey)
        )}
        {creatingFolder?.spaceId === space.id &&
          creatingFolder.parentFolderId == null &&
          renderNewFolderInput(indent.folder[0], () =>
            flattened ? privateSectionToggleRef.current?.focus() : focusRowSoon(spaceKey)
          )}
        {shownRootNotes.map((note) =>
          renderNote(note, flattened ? 1 : 2, parentKey, indent.note[0])
        )}
      </div>
    );
  };

  const renderSpace = (space: SpaceItem) => {
    const spaceKey = spaceContainerKey(space.id);
    const isExpanded = expanded.has(spaceKey);
    const spaceFolders = folders.filter((f) => f.space_id === space.id);
    const displayName = spaceDisplayName(space, t);
    // DB-backed counts: space-root notes count before their container loads,
    // and the root contribution isn't capped at the container's page size.
    const noteCount =
      spaceFolders.reduce((sum, f) => sum + (folderCounts[f.id] ?? 0), 0) +
      (spaceRootCounts[space.id] ?? 0);
    return (
      <div key={space.id} role="none">
        <SpaceRow
          space={space}
          displayName={displayName}
          isExpanded={isExpanded}
          isActive={
            activeNoteId == null &&
            activeContext?.spaceId === space.id &&
            activeContext.folderId == null
          }
          count={noteCount}
          isDragOver={dragState.dragOverKey === spaceKey}
          isDropSuccess={dragState.dropSuccessKey === spaceKey}
          dropHandlers={dropTargetHandlers({ spaceId: space.id, folderId: null })}
          onActivate={() => activateRow({ type: "space", key: spaceKey, space })}
          onToggle={() => toggleContainerExpanded(spaceKey)}
          onNewFolder={() => startCreateFolder(space.id)}
          a11y={a11yFor(spaceKey)}
          t={t}
        />
        <TreeChildren open={isExpanded}>{renderSpaceContents(space)}</TreeChildren>
      </div>
    );
  };

  if (isTreeLoading && spaces.length === 0) {
    return (
      <div className="flex-1 flex items-start justify-center py-8">
        <Loader2 size={12} className="animate-spin text-primary/65" />
      </div>
    );
  }

  return (
    <>
      <div
        role="tree"
        aria-label={t("notes.list.title")}
        className="scrollbar-hidden flex-1 overflow-y-auto px-1.5 pb-2 space-y-px"
      >
        <div role="none" className="group/section">
          <SectionHeader
            label={t("notes.spaces.privateSpaces")}
            icon={<Lock size={12} className="text-primary/65" />}
            expanded={privateSectionExpanded}
            onToggle={() => {
              if (privateSpace) toggleContainerExpanded(spaceContainerKey(privateSpace.id));
            }}
            toggleRef={privateSectionToggleRef}
            dropHandlers={
              privateSpace
                ? dropTargetHandlers({ spaceId: privateSpace.id, folderId: null })
                : undefined
            }
            isDragOver={
              privateSpace && dragState.dragOverKey === spaceContainerKey(privateSpace.id)
            }
            isDropSuccess={
              privateSpace && dragState.dropSuccessKey === spaceContainerKey(privateSpace.id)
            }
            action={
              privateSpace ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("notes.context.newFolder")}
                  onClick={() => startCreateFolder(privateSpace.id)}
                  className={cn(HOVER_REVEAL_BUTTON_CLASS, "group-hover/section:opacity-100")}
                >
                  <Plus size={12} />
                </Button>
              ) : undefined
            }
          />
          {privateSpace && (
            <TreeChildren open={privateSectionExpanded} grouped={false}>
              {/* The private space remains the storage boundary but is flattened in the UI. */}
              {renderSpaceContents(privateSpace, true)}
            </TreeChildren>
          )}
        </div>
        <DeviceNotesSection
          workspaceId={privateSpace?.workspace_id ?? null}
          folderRows={privateFolderGroups}
          privateSpaceId={privateSpace?.id ?? null}
        />
        {teamSpaces.length > 0 && (
          <div role="none" className="group/section">
            <SectionHeader label={t("notes.spaces.teamSpaces")} className="mt-4" />
            {teamSpaces.map(renderSpace)}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && hideConfirmDialog()}
        title={confirmDialog.title}
        description={confirmDialog.description}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        onConfirm={confirmDialog.onConfirm}
        variant={confirmDialog.variant}
      />
    </>
  );
}
