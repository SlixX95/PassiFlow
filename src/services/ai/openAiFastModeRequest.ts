import { getFastModePriceMultiplier, isFastModeEnabled } from "../../models/openAiFastMode";
import { getSettings } from "../../stores/settingsStore";
import logger from "../../utils/logger";
import type { ReasoningConfig } from "../BaseReasoningService";
import { createFastModeFetch } from "./openAiFastModeFetch";

/**
 * The fetch for a request whose scope has Fast mode on for this model, else
 * undefined: the request then goes out exactly as before. `model` must be the one
 * sent, after any retired-model replacement, so a choice never moves to a model
 * the user didn't make it for.
 */
export function resolveFastModeFetch(
  provider: string,
  model: string,
  config: ReasoningConfig
): typeof fetch | undefined {
  if (getFastModePriceMultiplier(provider, model) === null) return undefined;
  const enabled =
    config.fastMode ??
    isFastModeEnabled(getSettings().openAiFastModels, config.inferenceScope, provider, model);
  if (!enabled) return undefined;
  return createFastModeFetch(model, (details) =>
    logger.logReasoning("OPENAI_FAST_MODE_FALLBACK", { model, ...details })
  );
}
