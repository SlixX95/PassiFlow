import { useTranslation } from "react-i18next";
import type { HelpEvidenceData } from "./helpEvidence";
import { helpFactLabel, helpFactValue } from "./helpEvidenceText";

export function HelpEvidence({ evidence }: { evidence: HelpEvidenceData }) {
  const { t, i18n } = useTranslation();
  const reasons = [...new Set(evidence.sources.flatMap((source) => source.reason ?? []))];

  return (
    <div className="select-none mt-3 border-t border-default/70 pt-2 text-xs" data-help-evidence>
      <p className="text-secondary">{t("productHelp.guidance")}</p>
      {reasons.map((reason) => (
        <p key={reason} className="mt-1 text-secondary">
          {t(`productHelp.reason.${reason}`)}
        </p>
      ))}
      {evidence.facts.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer font-medium">{t("productHelp.settings")}</summary>
          <p className="mt-1 text-secondary">{t("productHelp.settingsNote")}</p>
          {evidence.readAt && (
            <p className="mt-1 text-secondary">
              {t("productHelp.readAt", { time: new Date(evidence.readAt).toLocaleString() })}
            </p>
          )}
          <dl className="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-1">
            {evidence.facts.map((fact, index) => (
              <div key={`${fact.key}-${index}`} className="contents">
                <dt className="text-secondary break-words">{helpFactLabel(fact.key, t)}</dt>
                <dd dir="auto" className="break-words">
                  {helpFactValue(fact.value, t, fact.key, i18n?.resolvedLanguage)}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {evidence.sources.length > 0 && (
        <div className="mt-2">
          <p className="font-medium">{t("productHelp.sources")}</p>
          <ul className="mt-1 space-y-1">
            {evidence.sources.map((source) => (
              <li key={source.url}>
                {t(`productHelp.topicsList.${source.title}`, { defaultValue: source.title })}
                <span className="ms-1 text-secondary">
                  ({t(`productHelp.sourceStatus.${source.source}`)})
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
