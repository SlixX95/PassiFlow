import type { ReleaseNotes } from "../types/electron";

/** The notes as plain text, to be rendered as a text node and never as markup. */
export function releaseNotesText(notes: ReleaseNotes | undefined): string {
  if (typeof notes === "string") return notes.trim();
  if (!Array.isArray(notes)) return "";
  const entries = notes.flatMap((entry) => {
    const note = typeof entry?.note === "string" ? entry.note.trim() : "";
    return note ? [{ version: entry.version, note }] : [];
  });
  if (entries.length === 1) return entries[0].note;
  return entries.map(({ version, note }) => (version ? `${version}\n${note}` : note)).join("\n\n");
}
