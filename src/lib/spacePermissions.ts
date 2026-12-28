import type { NoteItem, SpaceItem } from "../types/electron";

export type SpaceTransfer = "move" | "copy";

type TransferSpace = Pick<SpaceItem, "id" | "kind" | "account_id">;

/**
 * What taking a note from one space to another does:
 * - Private → another of the same owner's Privates: a move.
 * - A space kept from an earlier version → Private: a copy. The original stays, so a note never
 *   becomes private while it keeps the identity it was synced under.
 *
 * Anything else is null: a space to itself (a folder move inside it), and every move into a kept
 * space, which would be one-way.
 */
export function spaceTransferAction(from: TransferSpace, to: TransferSpace): SpaceTransfer | null {
  if (from.id === to.id || to.kind !== "private") return null;
  if (from.kind === "team") return "copy";
  return (from.account_id ?? null) === (to.account_id ?? null) ? "move" : null;
}

type NoteOwnership = Pick<NoteItem, "cloud_id" | "owner_user_id">;

// Whether the current user owns the note. Rows without a cloud copy were
// created on this device, so they belong to the current user; cloud-backed
// rows fail closed while their owner is still unknown (owner_user_id NULL,
// pending the ownership backfill). owner_user_id is the creator — never
// inferred from updated_by_user_id, which only names the last editor.
export function ownsNote(note: NoteOwnership, currentUserId: string | null | undefined): boolean {
  if (!note.cloud_id) return true;
  return note.owner_user_id != null && note.owner_user_id === currentUserId;
}
