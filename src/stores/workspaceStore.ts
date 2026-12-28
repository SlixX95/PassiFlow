import { create } from "zustand";
import type { Workspace } from "../types/electron";

// Keep the signed-out scope. An upstream workspace id in localStorage is
// neither proof of access nor a destination for newly created local notes.
interface LocalScope {
  activeWorkspaceId: null;
  defaultWorkspaceId: null;
  workspaces: Workspace[];
}

export const useWorkspaceStore = create<LocalScope>(() => ({
  activeWorkspaceId: null,
  defaultWorkspaceId: null,
  workspaces: [],
}));

export function readActiveWorkspaceId(): string | null {
  return null;
}

export function readCachedDefaultWorkspaceId(): string | null {
  return null;
}
