// Read-only compatibility shape for saved conflicts from an upstream profile.
export interface CloudNote {
  revision?: number;
  content_state?: "set" | "clear" | null;
  enhanced_content_state?: "set" | "clear" | null;
  write_applied?: boolean;
  row_created?: boolean;
  id: string;
  client_note_id: string | null;
  title: string | null;
  content: string;
  enhanced_content: string | null;
  note_type: string;
  enhancement_prompt: string | null;
  enhancement_template_id?: string | null;
  source_file: string | null;
  audio_duration_seconds: number | null;
  folder_id: string | null;
  transcript: string | null;
  enhanced_at_content_hash: string | null;
  participants: string | null;
  calendar_event_id: string | null;
  diarization_enabled: number | null;
  expected_speaker_count: number | null;
  private_workspace_id?: string | null;
  workspace_id: string | null;
  space_id: string | null;
  user_id?: string | null;
  created_by_user_id?: string | null;
  updated_by_user_id: string | null;
  previous_space_id?: string | null;
  access_removed?: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}
