import {
  INFERENCE_SCOPES,
  type InferenceScope,
  type InferenceScopeDefinition,
} from "../../config/inferenceScopes";
import { selectResolvedLLMConfig, type SettingsState } from "../../stores/settingsStore";

export const VENDOR_CLOUD_REMOVED_KEY = "common.vendorCloudRemoved";

/**
 * This build has no OpenWhispr Cloud. A saved Cloud selection is kept as it is
 * and refused where it would run, so a request never moves to a provider the
 * user didn't choose. Mirrored for main in helpers/vendorCloudRemoved.js.
 */
export function vendorCloudRemovedError(settingsTarget: "llms" | "speechToText") {
  return Object.assign(
    new Error("OpenWhispr Cloud isn't available in this build. Choose another provider."),
    { code: "VENDOR_CLOUD_REMOVED", messageKey: VENDOR_CLOUD_REMOVED_KEY, settingsTarget }
  );
}

/**
 * Whether a scope is left without a provider by its saved Cloud mode. Cloud is
 * also the stored default of a scope nobody set up, and one with a fallback
 * (Notes on Dictation Cleanup) keeps running on that while it has a provider.
 */
export function isOnRemovedCloud(settings: SettingsState, scope: InferenceScope): boolean {
  if (selectResolvedLLMConfig(settings, scope).mode !== "openwhispr") return false;
  const { fallbackScope }: InferenceScopeDefinition = INFERENCE_SCOPES[scope];
  return !fallbackScope || isOnRemovedCloud(settings, fallbackScope as InferenceScope);
}
