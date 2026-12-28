import { isOpenAiLiveTranscribeModel } from "../models/appTranscriptionProviders.js";

// Where a streaming session's batch fallback goes. "skip" keeps audio recorded under
// a saved Cloud selection from being diverted to a leftover BYOK provider.
export function resolveStreamingFallbackTarget({ useLocalWhisper, cloudTranscriptionMode }) {
  return !useLocalWhisper && cloudTranscriptionMode === "openwhispr" ? "skip" : "byok";
}

// Denials the user has to act on, which batch could not absorb either. An
// account switch mid-start is one too: the recording must not continue under
// a different account.
const USER_ACTIONABLE_START_FAILURES = new Set([
  "AUTH_EXPIRED",
  "AUTH_REQUIRED",
  "AUTH_CONTEXT_CHANGED",
  "TRANSCRIPTION_CANCELLED",
  "ACCOUNT_REQUIRED",
  "UPGRADE_REQUIRED",
  "LIMIT_REACHED",
]);

const SARVAM_ACCOUNT_FAILURES = new Set([
  "API_KEY_MISSING",
  "PROVIDER_CREDENTIAL_CHANGED",
  "PROVIDER_AUTH_FAILED",
  "PROVIDER_ACCESS_DENIED",
  "PROVIDER_QUOTA_EXHAUSTED",
]);

export function isSarvamAccountFailure(error) {
  return SARVAM_ACCOUNT_FAILURES.has(error?.code);
}

// A device policy's refusal is as final as a workspace's.
export function isTranscriptionPolicyRefusal(error) {
  return typeof error?.code === "string" && /^(DEVICE_)?POLICY_/.test(error.code);
}

// AssemblyAI with the user's own key, whose opening audio waits in the renderer.
export function isByokAssemblyAiStream({ providerName, cloudTranscriptionMode }) {
  return providerName === "assemblyai" && cloudTranscriptionMode === "byok";
}

// Scoped per capture so buffered audio commits on stop and ElevenLabs never
// runs an idle warm socket sending keep-alive silence between recordings.
export function isByokLiveCaptureStream({
  providerName,
  cloudTranscriptionMode,
  cloudTranscriptionModel,
}) {
  return (
    cloudTranscriptionMode === "byok" &&
    (providerName === "elevenlabs-realtime" ||
      (providerName === "openai-realtime" && isOpenAiLiveTranscribeModel(cloudTranscriptionModel)))
  );
}

// Routes that open a session per recording. The pill, start cue and Escape act while
// it connects, and the audio spoken meanwhile is held for it.
export function holdsAudioUntilConnected({
  providerName,
  cloudTranscriptionMode,
  cloudTranscriptionModel,
}) {
  return (
    providerName === "sarvam" ||
    providerName === "gemini" ||
    isByokLiveCaptureStream({ providerName, cloudTranscriptionMode, cloudTranscriptionModel })
  );
}

// Routes whose live capture has a batch fallback path when the socket drops
// mid-recording instead of cutting off the user's dictation.
export function failsOverStreamingSession({
  providerName,
  cloudTranscriptionMode,
  cloudTranscriptionModel,
}) {
  return (
    providerName === "sarvam" ||
    providerName === "gemini" ||
    isByokLiveCaptureStream({ providerName, cloudTranscriptionMode, cloudTranscriptionModel })
  );
}

// Sarvam can transcribe the whole recording over its batch API when the streaming
// endpoint is unavailable. Policy and account refusals still apply.
export function resolveStreamingStartFallback({ providerName, cloudTranscriptionMode, result }) {
  if (USER_ACTIONABLE_START_FAILURES.has(result.code) || isTranscriptionPolicyRefusal(result)) {
    return null;
  }
  if (providerName !== "sarvam" || cloudTranscriptionMode !== "byok") return null;
  // A missing or refused key, or a spent budget, would fail the batch upload too.
  return isSarvamAccountFailure(result) ? null : "session_unavailable";
}
