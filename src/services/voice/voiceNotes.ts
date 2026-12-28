import { findSentenceBoundaries } from "../../helpers/sentenceBoundaries.js";
import type { Message } from "../../components/chat/types";
import type { NoteScope } from "../tools/noteScope";
import type { VoiceHarnessNotes } from "./voiceToolPolicy";
import { withoutAttendeesFence } from "../../utils/noteAttendees";
import type { NoteItem } from "../../types/electron";

const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

// A small model can combine unrelated facts even within one note. Require
// the subject words missing from its title to occur in the same sentence.
function matchingPassages(content: string, required: string[], title: Set<string>): string {
  const matches: string[] = [];
  let matched = false;
  for (const line of content.split(/[\r\n]+|;\s+/)) {
    let start = 0;
    for (const end of [...findSentenceBoundaries(line), line.length]) {
      const sentence = line.slice(start, end).trim();
      start = end;
      if (!sentence) continue;
      // Preserve a correction ("It is now blue.") after a match, but never
      // use a second sentence to complete a partial subject.
      const continuation =
        matched &&
        /^(?:it|its|they|their|he|she|but|however|actually|correction)\b/i.test(sentence);
      const terms = new Set(words(sentence));
      const missing = required.filter((word) => !terms.has(word));
      matched = continuation || missing.length === 0;
      if (!matched && missing.every((word) => title.has(word))) {
        // A note about one building may say "The warehouse has a red roof."
        // Only fill gaps from the title if the sentence doesn't name another owner.
        const owner = /^(?:the|an?) (.+?) (?:has|had|owns|includes)\b/i.exec(sentence);
        matched = !owner || words(owner[1]).some((word) => required.includes(word));
      }
      if (matched) matches.push(sentence);
    }
  }
  return matches.join("\n");
}

export function selectSpokenNoteExcerpts(
  subject: string,
  excerpts: Pick<NoteItem, "id" | "title" | "content">[]
) {
  const required = words(subject.replace(/['’]s\b/gi, ""));
  return excerpts.flatMap((excerpt) => {
    const title = new Set(words(excerpt.title));
    if (required.every((word) => title.has(word))) return [excerpt];
    if (required.length === 1) return words(excerpt.content).includes(required[0]) ? [excerpt] : [];
    const content = matchingPassages(excerpt.content, required, title);
    return content ? [{ ...excerpt, content }] : [];
  });
}

// A spoken correction can refer to the preceding result even when the assistant
// only said "Done". The history deliberately omits note bodies and search results.
const NOTE_CORRECTION =
  /\b(?:add|append|change|update|edit|rename|rewrite|correct|replace|remove)\b[^.!?]*?\b(?:that|this|its|the) (?:note|title|summary)\b/iu;
const DIRECT_CORRECTION =
  /^(?:actually,? |please )?(?:make that|(?:change|move|rename|update) (?:it|that) to)\b/iu;

export async function previousVoiceNoteId(
  text: string,
  previous: Message | undefined,
  scope: NoteScope,
  dryRunNotes?: VoiceHarnessNotes
): Promise<number | undefined> {
  if (
    previous?.role !== "assistant" ||
    previous.turn?.status !== "complete" ||
    !(NOTE_CORRECTION.test(text) || DIRECT_CORRECTION.test(text.trim()))
  )
    return;
  const calls = previous.toolCalls?.filter((call) =>
    ["search_notes", "list_notes", "get_note", "create_note", "update_note"].includes(call.name)
  );
  if (!calls?.length) return;
  let candidate: Record<string, unknown> | undefined;
  for (const { metadata, status, failed } of calls) {
    if (status !== "completed" || failed || !metadata) return;
    if (Array.isArray(metadata) && metadata.length !== 1) return;
    const note = Array.isArray(metadata) ? metadata[0] : metadata;
    if (!note || (candidate && candidate.id !== note.id)) return;
    candidate = note;
  }
  if (typeof candidate?.title !== "string") return;
  const id = candidate.id;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) return;
  if (candidate.dryRun === true)
    return dryRunNotes?.get(id)?.title === candidate.title ? id : undefined;
  const note = await window.electronAPI.getNote(id).catch(() => null);
  if (
    note?.id !== id ||
    note.deleted_at ||
    !scope.spaceIds.includes(note.space_id) ||
    withoutAttendeesFence(note.title) !== candidate.title
  )
    return;
  await scope.protectNotes?.([note]);
  return id;
}
