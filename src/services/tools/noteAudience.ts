import type { NoteItem, SpaceItem } from "../../types/electron";

export type NoteAudience =
  | { kind: "private" }
  | { kind: "team"; spaceName: string }
  | { kind: "shared"; remoteShared?: true }
  | { kind: "unknown" };

type AudienceNote = Pick<NoteItem, "is_shared" | "share_token" | "cloud_id"> & {
  left_team?: number | boolean | null;
};

// Keep the approval boundary for previously shared or unclassified records,
// without querying a remote audience or reactivating a share.
export function noteAudience(
  space: Pick<SpaceItem, "kind" | "name"> | undefined,
  note?: AudienceNote
): NoteAudience {
  if (space?.kind === "team") return { kind: "team", spaceName: space.name };
  if (note && (note.is_shared || note.share_token || (note.left_team && note.cloud_id))) {
    return { kind: "shared" };
  }
  if (space?.kind === "private") return { kind: "private" };
  return { kind: "unknown" };
}

export const othersCanRead = (audience: NoteAudience): boolean => audience.kind !== "private";
