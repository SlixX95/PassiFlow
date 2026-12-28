import type { PermissionGuideId } from "../../types/permissionGuide";

export const ONBOARDING_SESSION_KEY = "onboardingSessionV2";
export const LEGACY_ONBOARDING_STEP_KEY = "onboardingCurrentStep";
export const ONBOARDING_FLOW_VERSION = 2;

/**
 * Resume drafts hold typed fields, and every write persists the whole session, so
 * the steps that own a text input write once per pause rather than per keystroke.
 */
export const RESUME_DRAFT_PERSIST_DELAY_MS = 400;

export type OnboardingStepId =
  | "permissions"
  | "languages"
  | "dictation-hotkey"
  | "setup-choice"
  | "byok-dictation"
  | "byok-assistant"
  | "local-setup";

export type OnboardingSetupMode = "byok" | "local" | null;
export type OnboardingByokStepId = "byok-dictation" | "byok-assistant";

export interface OnboardingByokDraft {
  selectedProvider: string;
  selectedModel: string;
  baseUrl: string;
  customModel: string;
}

export interface OnboardingResumeState {
  dictationHotkeyConfirmed: boolean;
  byok: Partial<Record<OnboardingByokStepId, OnboardingByokDraft>>;
}

export interface OnboardingSession {
  version: typeof ONBOARDING_FLOW_VERSION;
  currentStepId: OnboardingStepId;
  history: OnboardingStepId[];
  setupMode: OnboardingSetupMode;
  selfHostedRequested: boolean;
  /**
   * The permissions step's screen-context Enable was clicked and the grant has
   * not landed yet. Persisted so the opt-in completes across the quit-and-reopen
   * macOS asks for after granting Screen Recording; cleared once consumed and
   * dropped with the session at finalization.
   */
  screenContextRequested: boolean;
  permissionGuide: PermissionGuideId | null;
  resume: OnboardingResumeState;
}

export interface OnboardingRouteContext {
  setupMode: OnboardingSetupMode;
  agentAllowed: boolean;
}

// Languages come before setup-choice: the local setup picks its speech model by them.
const BASE_ROUTE: OnboardingStepId[] = [
  "permissions",
  "languages",
  "dictation-hotkey",
  "setup-choice",
];

const SETUP_ROUTES: Record<Exclude<OnboardingSetupMode, null>, OnboardingStepId[]> = {
  byok: ["byok-dictation", "byok-assistant"],
  local: ["local-setup"],
};

// Canonical flow order, independent of any one route. reconcileStepWithRoute uses
// it to clamp backwards instead of jumping to the end of the route.
const STEP_ORDER: OnboardingStepId[] = [...BASE_ROUTE, ...SETUP_ROUTES.byok, ...SETUP_ROUTES.local];

const KNOWN_STEPS = new Set<string>(STEP_ORDER);

// Steps an earlier build could save a session on, and where that session picks up.
const RETIRED_STEPS: ReadonlyMap<string, OnboardingStepId> = new Map([
  ["auth", "permissions"],
  ["required-models", "permissions"],
  ["use-cases", "dictation-hotkey"],
  ["activation-mode", "dictation-hotkey"],
  ["dictation-demo", "setup-choice"],
  ["notes", "setup-choice"],
  ["assistant-hotkey", "setup-choice"],
  ["assistant-demo", "setup-choice"],
  ["local-dictation", "local-setup"],
  ["local-assistant", "local-setup"],
]);

/** The current step for a saved id, or null for one no build ever had. */
function resolveSavedStep(value: unknown): OnboardingStepId | null {
  if (typeof value !== "string") return null;
  return isOnboardingStepId(value) ? value : (RETIRED_STEPS.get(value) ?? null);
}

/**
 * Steps that render in the compact frame. That frame has no footer, so these
 * steps show no progress row and are left out of the count entirely — landing on
 * `languages` reads as "1 of N".
 */
export const COMPACT_STEPS: ReadonlySet<OnboardingStepId> = new Set<OnboardingStepId>([
  "permissions",
]);

export type OnboardingWindowMode = "compact" | "expanded" | "local-setup";

/**
 * The window size a step asks main for. Local setup gets a taller window than the
 * other expanded steps: its card, with three 96px rows, would otherwise scroll its
 * heading and button out of view. The card's placeholder renders on the same step,
 * so the window doesn't move when the plan lands.
 */
export function getOnboardingWindowMode(stepId: OnboardingStepId): OnboardingWindowMode {
  if (COMPACT_STEPS.has(stepId)) return "compact";
  return stepId === "local-setup" ? "local-setup" : "expanded";
}

const LEGACY_STEP_MAP: OnboardingStepId[] = [
  // The old flow put permissions after its first three indexes, so a save there
  // means the grants were never shown.
  "permissions",
  "permissions",
  "permissions",
  "permissions",
  "dictation-hotkey",
  "setup-choice",
];

export function createOnboardingResumeState(): OnboardingResumeState {
  return { dictationHotkeyConfirmed: false, byok: {} };
}

export function createOnboardingSession(): OnboardingSession {
  return {
    version: ONBOARDING_FLOW_VERSION,
    currentStepId: "permissions",
    history: [],
    setupMode: null,
    selfHostedRequested: false,
    screenContextRequested: false,
    permissionGuide: null,
    resume: createOnboardingResumeState(),
  };
}

export function getOnboardingRoute(context: OnboardingRouteContext): OnboardingStepId[] {
  if (!context.setupMode) return [...BASE_ROUTE];
  return [
    ...BASE_ROUTE,
    ...SETUP_ROUTES[context.setupMode].filter(
      (stepId) => context.agentAllowed || stepId !== "byok-assistant"
    ),
  ];
}

export function isOnboardingStepId(value: unknown): value is OnboardingStepId {
  return typeof value === "string" && KNOWN_STEPS.has(value);
}

function isPermissionGuideId(value: unknown): value is PermissionGuideId {
  return (
    typeof value === "string" &&
    ["microphone", "accessibility", "system-audio", "screen-context"].includes(value)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readDraftString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parseByokDraft(value: unknown): OnboardingByokDraft | undefined {
  if (!isRecord(value)) return undefined;
  return {
    selectedProvider: readDraftString(value.selectedProvider),
    selectedModel: readDraftString(value.selectedModel),
    baseUrl: readDraftString(value.baseUrl),
    customModel: readDraftString(value.customModel),
  };
}

/**
 * Sessions written before `resume` existed carry no confirmation flag, and
 * reading it as "never confirmed" is not safe: it decides whether onboarding may
 * replace a registered chord with the platform's onboarding one, and
 * finalizeOnboarding re-registers that. Having moved past the step is the
 * evidence those builds left — their Continue was gated on confirming.
 */
function inferResumeFlagsFromStep(currentStepId: OnboardingStepId): OnboardingResumeState {
  return {
    ...createOnboardingResumeState(),
    dictationHotkeyConfirmed:
      STEP_ORDER.indexOf(currentStepId) > STEP_ORDER.indexOf("dictation-hotkey"),
  };
}

function parseOnboardingResumeState(
  value: unknown,
  currentStepId: OnboardingStepId
): OnboardingResumeState {
  if (value === undefined) return inferResumeFlagsFromStep(currentStepId);
  if (!isRecord(value)) return createOnboardingResumeState();

  const byokValue = isRecord(value.byok) ? value.byok : {};
  const byokDictation = parseByokDraft(byokValue["byok-dictation"]);
  const byokAssistant = parseByokDraft(byokValue["byok-assistant"]);

  return {
    dictationHotkeyConfirmed: value.dictationHotkeyConfirmed === true,
    byok: {
      ...(byokDictation ? { "byok-dictation": byokDictation } : {}),
      ...(byokAssistant ? { "byok-assistant": byokAssistant } : {}),
    },
  };
}

export function parseOnboardingSession(value: string | null): OnboardingSession | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as Partial<
      Omit<OnboardingSession, "currentStepId" | "setupMode">
    > & { currentStepId?: unknown; setupMode?: unknown };
    const currentStepId = resolveSavedStep(parsed.currentStepId);
    if (
      parsed.version !== ONBOARDING_FLOW_VERSION ||
      !currentStepId ||
      !Array.isArray(parsed.history)
    ) {
      return null;
    }

    const setupMode = parsed.setupMode;
    // "cloud" was the vendor's service; the user chooses again.
    if (![null, "byok", "local", "cloud"].includes(setupMode as string | null)) return null;
    if (
      parsed.selfHostedRequested !== undefined &&
      typeof parsed.selfHostedRequested !== "boolean"
    ) {
      return null;
    }
    if (
      parsed.screenContextRequested !== undefined &&
      typeof parsed.screenContextRequested !== "boolean"
    ) {
      return null;
    }

    return {
      version: ONBOARDING_FLOW_VERSION,
      currentStepId,
      history: parsed.history.filter(isOnboardingStepId),
      setupMode: setupMode === "byok" || setupMode === "local" ? setupMode : null,
      selfHostedRequested: parsed.selfHostedRequested ?? false,
      screenContextRequested: parsed.screenContextRequested ?? false,
      permissionGuide: isPermissionGuideId(parsed.permissionGuide) ? parsed.permissionGuide : null,
      resume: parseOnboardingResumeState(parsed.resume, currentStepId),
    };
  } catch {
    return null;
  }
}

/**
 * True while a persisted onboarding session sits on the step that owns its
 * downloads. The background download tray uses this to keep its hands off them:
 * a tray row would duplicate the step's own progress, and local-setup cancels
 * and resumes its queue itself.
 */
export function isDownloadOwningOnboardingStepActive(sessionValue: string | null): boolean {
  return parseOnboardingSession(sessionValue)?.currentStepId === "local-setup";
}

export function migrateLegacyOnboardingStep(value: string | null): OnboardingStepId {
  if (!value) return "permissions";
  const saved = resolveSavedStep(value);
  if (saved) return saved;

  const index = Number.parseInt(value, 10);
  if (!Number.isFinite(index) || index < 0) return "permissions";
  return LEGACY_STEP_MAP[Math.min(index, LEGACY_STEP_MAP.length - 1)] ?? "permissions";
}

/**
 * Map a step onto the caller's route, for when a saved session names a step the
 * current route no longer has (the assistant gets disallowed or setupMode changes).
 *
 * Clamps to the route step nearest in the canonical order, ties going to the
 * earlier one so nothing gets skipped.
 */
export function reconcileStepWithRoute(
  stepId: OnboardingStepId,
  route: OnboardingStepId[]
): OnboardingStepId {
  if (route.includes(stepId)) return stepId;
  const target = STEP_ORDER.indexOf(stepId);
  if (target === -1 || route.length === 0) return route[0] ?? "permissions";
  return route.reduce((best, candidate) => {
    const bestDistance = Math.abs(STEP_ORDER.indexOf(best) - target);
    const candidateDistance = Math.abs(STEP_ORDER.indexOf(candidate) - target);
    return candidateDistance < bestDistance ? candidate : best;
  }, route[0]);
}

export function getNextOnboardingStep(
  currentStepId: OnboardingStepId,
  route: OnboardingStepId[]
): OnboardingStepId | null {
  const index = route.indexOf(currentStepId);
  return index >= 0 ? (route[index + 1] ?? null) : (route[0] ?? null);
}

export interface OnboardingProgressState {
  /** Zero-based position among the counted steps. */
  index: number;
  /** Number of counted steps in the current route. */
  total: number;
}

/**
 * Progress across the live route: one dot per step the user will actually see a
 * counter on, filled up to the current one.
 *
 * The total comes from the route rather than a constant because the route itself
 * is conditional — the setup steps only exist once a setup mode is picked.
 * Choosing BYOK on setup-choice appends two steps and Local appends one, so the
 * row grows by that many dots at that moment, which is the flow honestly getting
 * longer.
 *
 * Returns null when there is nothing worth drawing: a compact step, an off-route
 * step, or a route with fewer than two counted steps, where a one-dot row would
 * read as decoration.
 */
export function getOnboardingProgress(
  stepId: OnboardingStepId,
  route: OnboardingStepId[]
): OnboardingProgressState | null {
  if (COMPACT_STEPS.has(stepId)) return null;

  const counted = route.filter((candidate) => !COMPACT_STEPS.has(candidate));
  const index = counted.indexOf(stepId);
  if (index === -1 || counted.length < 2) return null;

  return { index, total: counted.length };
}
