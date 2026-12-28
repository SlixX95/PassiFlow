export const DEFAULT_AGENT_NAME = "PassiFlow";
const PRE_REBRAND_AGENT_NAME = "OpenWhispr";

/**
 * The agent name to store when none is saved. An install that finished
 * onboarding without naming its agent has been answering to the old default,
 * which is its wake word, so it keeps it.
 *
 * @param {string | null} storedName
 * @param {boolean} isExistingInstall
 * @returns {string | null} null when a name is already saved
 */
export function resolveMissingAgentName(storedName, isExistingInstall) {
  if (storedName?.trim()) return null;
  return isExistingInstall ? PRE_REBRAND_AGENT_NAME : DEFAULT_AGENT_NAME;
}
