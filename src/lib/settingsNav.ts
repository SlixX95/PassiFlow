export type SettingsSectionType =
  "general" | "toneStyle" | "hotkeys" | "speechToText" | "llms" | "privacyData" | "system";

export type SettingsNavGroup = "aiModels" | "system";

export interface SettingsNavEntry {
  id: SettingsSectionType;
  /** Absent for the preference pages, which lead the list without a heading. */
  group?: SettingsNavGroup;
}

export const DEFAULT_SETTINGS_SECTION: SettingsSectionType = "general";

export const SETTINGS_NAV: readonly SettingsNavEntry[] = [
  { id: "general" },
  { id: "toneStyle" },
  { id: "hotkeys" },
  { id: "speechToText", group: "aiModels" },
  { id: "llms", group: "aiModels" },
  { id: "privacyData", group: "system" },
  { id: "system", group: "system" },
];

// The old AI Models sidebar had four items (transcription, meetings,
// intelligence, agentMode) — they now collapse into two: speechToText + llms.
// Legacy deep-links land on the matching sub-tab via LEGACY_SUB_TAB.
// "dictationAgent" (the Home GPU banner) and "noteFormatting" (a note action's
// error toast) are live deep-links, not legacy aliases.
const SECTION_ALIASES: Readonly<Record<string, SettingsSectionType>> = {
  aiModels: "llms",
  agentConfig: "llms",
  agentMode: "llms",
  dictationAgent: "llms",
  dictationCleanup: "llms",
  intelligence: "llms",
  meetings: "llms",
  noteFormatting: "llms",
  prompts: "llms",
  transcription: "speechToText",
  uploadTranscription: "speechToText",
  noteRecording: "speechToText",
  softwareUpdates: "system",
  privacy: "privacyData",
  permissions: "privacyData",
  developer: "system",
};

export const LEGACY_SUB_TAB: Readonly<Record<string, string>> = {
  transcription: "dictation",
  uploadTranscription: "upload",
  noteRecording: "noteRecording",
  dictationAgent: "dictationAgent",
  dictationCleanup: "dictationCleanup",
  meetings: "noteFormatting",
  noteFormatting: "noteFormatting",
  intelligence: "dictationCleanup",
  agentMode: "chatIntelligence",
  agentConfig: "chatIntelligence",
  aiModels: "dictationCleanup",
  prompts: "dictationCleanup",
  permissions: "permissions",
};

const SECTION_IDS: ReadonlySet<string> = new Set(SETTINGS_NAV.map((entry) => entry.id));

/** The page a request opens; one that names no existing page opens Preferences. */
export function resolveSettingsSection(request: string | undefined): SettingsSectionType {
  if (!request) return DEFAULT_SETTINGS_SECTION;
  if (Object.hasOwn(SECTION_ALIASES, request)) return SECTION_ALIASES[request];
  return SECTION_IDS.has(request) ? (request as SettingsSectionType) : DEFAULT_SETTINGS_SECTION;
}
