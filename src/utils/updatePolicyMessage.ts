// What the private update feed refuses (src/helpers/forgejoUpdateFeed.js).
const FEED_MESSAGE_KEYS: Record<string, string> = {
  UPDATE_FEED_AUTH_REQUIRED: "updateFeed:authRequired",
  UPDATE_FEED_AUTH_REJECTED: "updateFeed:authRejected",
  UPDATE_FEED_NOT_FOUND: "updateFeed:feedNotFound",
  UPDATE_FEED_URL_REFUSED: "updateFeed:urlRefused",
  UPDATE_SIGNATURE_UNCONFIGURED: "updateFeed:signatureUnconfigured",
};

export function updatePolicyMessageKey(error: unknown): string | null {
  if (!error || typeof error !== "object" || !("code" in error)) return null;
  if (error.code === "UPDATES_MANAGED_BY_ORG") {
    return "settingsPage.general.updates.itManaged";
  }
  if (error.code === "UPDATE_POLICY_UNAVAILABLE") {
    return "settingsPage.general.updates.policyUnavailable";
  }
  if (error.code === "UPDATE_POLICY_CHANGED") {
    return "settingsPage.general.updates.policyChanged";
  }
  return FEED_MESSAGE_KEYS[String(error.code)] ?? null;
}
