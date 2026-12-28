import {
  getEffectiveCleanupModel,
  getSettings,
  selectResolvedLLMConfig,
  useSettingsStore,
} from "../../stores/settingsStore";
import { getManagedScopeResolution } from "../../stores/enterpriseIdentityStore";
import { isLlmSelectionAllowed, localModelRefusal } from "../../stores/policyRules";
import { usePolicyStore } from "../../stores/policyStore";
import { VENDOR_CLOUD_REMOVED_KEY } from "../../services/ai/vendorCloudRemoved";
import { runsOnlyDictationCleanup } from "../../config/cleanupPromptProfiles";
import { resolveModeProvider, resolveModeReachability } from "../../helpers/dictationRouting.js";

// Tone & Style only changes what cleanup writes, so its entry points turn
// cleanup on and check that it can run.
export function turnOnDictationCleanup() {
  useSettingsStore.getState().updateCleanupSettings({ useCleanupModel: true });
}

// Turning cleanup on doesn't give it a model, and a saved Cloud selection has none.
export function dictationCleanupHasModel() {
  return getSettings().cleanupMode !== "openwhispr" && !!getEffectiveCleanupModel();
}

/** Why transforms can't run on the Dictation Cleanup model, as a message key; null when they can. */
export function getTransformModelIssue(): string | null {
  const settings = getSettings();
  const managed = getManagedScopeResolution("dictationCleanup", settings.enterpriseSetupMode);
  if (managed.kind === "error") return managed.messageKey;
  const { mode, provider, model, cloudBaseUrl, remoteUrl } = selectResolvedLLMConfig(
    settings,
    "dictationCleanup"
  );
  const effectiveMode = managed.kind === "managed" ? "enterprise" : mode;
  const effectiveProvider =
    managed.kind === "managed"
      ? managed.provider
      : resolveModeProvider({ isCloud: false, mode, provider });
  const effectiveModel = managed.kind === "managed" ? managed.model : model?.trim() || "";
  const policyState = usePolicyStore.getState();
  if (
    policyState.status !== "loading" &&
    !isLlmSelectionAllowed(policyState, {
      mode: effectiveMode,
      provider: effectiveProvider || provider,
      model: effectiveModel || undefined,
    })
  ) {
    if (effectiveMode === "local") {
      return localModelRefusal(policyState, "llm").messageKey;
    }
    return "common.policyAiProcessingRestricted";
  }
  if (mode === "openwhispr") return VENDOR_CLOUD_REMOVED_KEY;
  if (settings.policyBlockedLocalScopes?.includes("dictationCleanup")) {
    return "models.policy.modelBlocked";
  }
  if (mode === "local" && runsOnlyDictationCleanup(model)) {
    return "transforms.errors.cleanupOnlyModel";
  }
  const isSelfHosted = mode === "self-hosted" && !!remoteUrl?.trim();
  const hasEndpoint = mode !== "providers" || provider !== "custom" || !!cloudBaseUrl?.trim();
  return hasEndpoint &&
    resolveModeReachability({ mode, provider, model, isCloud: false, isSelfHosted })
    ? null
    : "transforms.errors.noModel";
}

// Small local models often ignore a style in the user's words, and OpenWhispr's
// own are trained on the preset tones alone.
export function cleanupRunsOnLocalModel() {
  const settings = getSettings();
  const { mode, model } = selectResolvedLLMConfig(settings, "dictationCleanup");
  return settings.useCleanupModel && mode === "local" && !!model;
}
