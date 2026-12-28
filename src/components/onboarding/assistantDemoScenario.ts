/** Picks the assistant demo's email from the active capabilities. */
export type AssistantDemoEmailKey = "email" | "followupEmail";

export function resolveAssistantDemoEmailKey(calendarConnected: boolean): AssistantDemoEmailKey {
  return calendarConnected ? "email" : "followupEmail";
}
