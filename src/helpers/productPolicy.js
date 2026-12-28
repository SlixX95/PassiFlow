const rules = require("../stores/policyRules.ts");
const { isDesktopControlReleaseEnabled } = require("../config/desktopControlRelease");
const { HOSTED_STT_PROVIDER } = require("./hostedSttProtocol");

// These authenticate with saved credentials whatever the mode says.
const SAVED_KEY_PROVIDERS = new Set([
  "corti-realtime",
  "tinfoil-realtime",
  "elevenlabs-realtime",
  "zoom-realtime",
]);

// A verdict still on its way for an identity nothing says is managed (no
// device policy, no server calling the policy unresolvable) restricts no
// channel; new remote work waits for it all the same (mayStart in ipcHandlers).
function productPolicyState(snapshot, appVersion) {
  return {
    status: snapshot.success
      ? snapshot.managed
        ? "managed"
        : "unmanaged"
      : snapshot.status === "loading" && snapshot.deviceReady && !snapshot.managed
        ? "unmanaged"
        : "error",
    policy: snapshot.policy ?? null,
    appVersion,
    workspaceManaged: snapshot.workspaceManaged,
  };
}

// The words for a refusal: the device's own state when it decides, a settled
// restriction, or a verdict not in yet (still loading, or a failed lookup).
function policyRefusalKey(snapshot) {
  if (snapshot?.code === "POLICY_SIGN_IN_REQUIRED") return "common.deviceSignInRequired";
  if (snapshot?.code === "DEVICE_POLICY_INVALID") return "common.devicePolicyInvalid";
  return snapshot?.success || snapshot?.localOnly
    ? "common.policyBlocked"
    : "common.policyUnresolved";
}

function realtimeSelection(options = {}, provider = options.provider ?? "openai-realtime") {
  if (provider === "local") return { mode: "local", provider };
  if (provider === "self-hosted") return { mode: "self-hosted", provider: "self-hosted" };
  if (provider === "enterprise-realtime")
    return { mode: "enterprise", provider: options.managedContext?.provider };
  const byok = options.mode === "byok" || SAVED_KEY_PROVIDERS.has(provider);
  return {
    mode: byok ? "providers" : "openwhispr",
    provider: provider === HOSTED_STT_PROVIDER ? "custom" : provider.replace(/-realtime$/, ""),
  };
}

function productOperationAllowed(snapshot, appVersion, channel, args = []) {
  const state = productPolicyState(snapshot, appVersion);
  if (!rules.isPolicyActionAllowed(state)) return false;
  // OpenWhispr Cloud is gone, so nothing may name it.
  if (channel.startsWith("cloud-")) return false;
  // Calendars aren't connectors: only a policy that blocks every action stops them.
  if (/^(gcal|mcal)-/.test(channel)) return true;
  const requiresAgent =
    channel === "enterprise-stream-start" ||
    (channel === "process-enterprise-reasoning" &&
      args[3]?.provider === "anthropic" &&
      ["dictationAgent", "chatIntelligence"].includes(args[3].managedContext?.inferenceScope)) ||
    ([
      "process-local-reasoning",
      "process-anthropic-reasoning",
      "process-enterprise-reasoning",
    ].includes(channel) &&
      args[3]?.requiresAgent === true);
  if (requiresAgent && !rules.isAgentAllowed(state)) return false;
  // No model rides on these operations: the local model gate checks a local model.
  const transcription = (selection) =>
    selection.mode === "local"
      ? rules.isModeAllowedByPolicy(state, "transcription", "local")
      : rules.isTranscriptionSelectionAllowed(state, selection);
  const llm = (mode, provider = "") =>
    mode === "local"
      ? rules.isModeAllowedByPolicy(state, "llm", "local")
      : rules.isLlmSelectionAllowed(state, { mode, provider });
  if (channel === "desktop-agent:start-live-session")
    return (
      isDesktopControlReleaseEnabled() &&
      rules.isDesktopControlAllowed(state) &&
      transcription({ mode: "providers", provider: "gemini" }) &&
      llm("providers", "gemini")
    );
  if (channel === "batch-transcription") return transcription(args[0]);
  if (
    [
      "transcribe-local-whisper",
      "transcribe-local-parakeet",
      "transcribe-audio-file",
      "start-dictation-preview",
    ].includes(channel)
  )
    return transcription({ mode: "local", provider: "" });
  if (channel === "proxy-assemblyai-transcription") {
    return (
      transcription({ mode: "providers", provider: "assemblyai" }) &&
      rules.isAssemblyAiRewriteAllowedByPolicy(state)
    );
  }
  if (channel === "proxy-gemini-transcription") {
    const payload = args[0] ?? {};
    return (
      transcription({ mode: "providers", provider: "gemini" }) &&
      (payload.geminiMode !== "smart" || rules.isGeminiSmartCleanupAllowedByPolicy(state))
    );
  }
  if (channel === "proxy-zoom-scribe-transcription")
    return transcription({ mode: "providers", provider: "zoom" });
  const proxy = /^proxy-(xai|mistral|corti|tinfoil|elevenlabs|sarvam|cohere)-transcription$/.exec(
    channel
  );
  if (proxy) return transcription({ mode: "providers", provider: proxy[1] });
  if (channel === "process-local-reasoning") return llm("local");
  if (channel === "process-anthropic-reasoning") return llm("providers", "anthropic");
  if (channel === "process-enterprise-reasoning") {
    const config = args[3];
    if (
      config?.provider === "anthropic" &&
      config.screenContext &&
      !rules.isScreenContextAllowed(state)
    )
      return false;
    return llm("enterprise", config?.provider);
  }
  if (channel === "enterprise-stream-start") {
    const payload = args[0];
    if (payload?.provider === "anthropic" && !rules.isScreenContextAllowed(state)) {
      const prompt = payload.options?.prompt;
      if (
        Array.isArray(prompt) &&
        prompt.some(
          (message) =>
            Array.isArray(message?.content) && message.content.some((part) => part?.type === "file")
        )
      )
        return false;
    }
    return llm("enterprise", payload?.provider);
  }
  if (channel === "test-enterprise-connection") return llm("enterprise", args[0]);
  if (channel === "bedrock-list-models") return llm("enterprise", "bedrock");
  if (channel === "get-tinfoil-chat-models") return llm("providers", "tinfoil");
  if (channel === "meeting-transcription") return transcription(realtimeSelection(args[0]));
  if (channel.startsWith("dictation-realtime-")) return transcription(realtimeSelection(args[0]));
  const stream = /^(assemblyai|deepgram|gemini|corti)-streaming-(start|warmup)$/.exec(channel);
  if (stream) {
    const options = args[0] ?? {};
    if (
      stream[1] === "gemini" &&
      options.mode === "byok" &&
      options.geminiMode === "smart" &&
      !rules.isGeminiSmartCleanupAllowedByPolicy(state)
    ) {
      return false;
    }
    return transcription(realtimeSelection(options, `${stream[1]}-realtime`));
  }
  return true;
}

// A pending workspace verdict doesn't revoke work, but the device can already
// name restrictions. The manager intersects those with the account's held policy.
function runningOperationAllowed(snapshot, accountId, appVersion, channel, args) {
  if (snapshot.accountId !== accountId) return false;
  if (snapshot.status !== "loading")
    return productOperationAllowed(snapshot, appVersion, channel, args);
  return (
    !snapshot.policy ||
    productOperationAllowed({ ...snapshot, success: true }, appVersion, channel, args)
  );
}

module.exports = {
  SAVED_KEY_PROVIDERS,
  policyRefusalKey,
  productOperationAllowed,
  productPolicyState,
  realtimeSelection,
  runningOperationAllowed,
};
