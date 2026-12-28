import { useTranslation } from "react-i18next";
import type { InferenceScope } from "../../config/inferenceScopes";
import {
  FAST_MODE_PRICES_CHECKED_ON,
  getFastModePriceMultiplier,
  isFastModeEnabled,
} from "../../models/openAiFastMode";
import { useSettingsStore } from "../../stores/settingsStore";
import { Toggle } from "../ui/toggle";

interface FastModeToggleProps {
  scope: InferenceScope;
  provider: string;
  model: string;
}

/** OpenAI Fast mode for one scope's model; renders nothing where OpenAI doesn't offer it. */
export default function FastModeToggle({ scope, provider, model }: FastModeToggleProps) {
  const { t, i18n } = useTranslation("fastMode");
  const enabled = useSettingsStore((s) =>
    isFastModeEnabled(s.openAiFastModels, scope, provider, model)
  );
  const setOpenAiFastMode = useSettingsStore((s) => s.setOpenAiFastMode);
  const multiplier = getFastModePriceMultiplier(provider, model);
  if (multiplier === null) return null;

  return (
    <div className="flex items-start justify-between gap-3 pt-1">
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-medium text-primary">{t("label")}</h4>
        <p className="text-xs text-secondary">{t("help")}</p>
        <p className="mt-0.5 text-xs text-amber">
          {t("priceWarning", {
            multiplier: new Intl.NumberFormat(i18n.language).format(multiplier),
            date: new Intl.DateTimeFormat(i18n.language, {
              dateStyle: "medium",
              timeZone: "UTC",
            }).format(new Date(FAST_MODE_PRICES_CHECKED_ON)),
          })}
        </p>
      </div>
      <Toggle
        ariaLabel={t("label")}
        checked={enabled}
        onChange={(value) => setOpenAiFastMode(scope, model, value)}
      />
    </div>
  );
}
