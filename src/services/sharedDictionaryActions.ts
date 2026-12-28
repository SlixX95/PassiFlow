// A space id, or null for the workspace-wide list.
export type ShareTarget = string | null;

// Shared lists mirrored before the cloud was removed stay readable. Nothing can
// write to them any more, so a change is refused rather than reported as done.
export async function setSharedWordsHidden(
  _workspaceId: string,
  entryIds: string[],
  _hidden: boolean
): Promise<void> {
  if (entryIds.length === 0) return;
  throw new Error("Shared dictionary lists are read-only on this device");
}
