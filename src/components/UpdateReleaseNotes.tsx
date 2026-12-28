import { useId } from "react";
import { useTranslation } from "react-i18next";
import { BIDI_VALUE_TOKEN, BidiInterpolatedText } from "./ui/BidiInterpolatedText";
import { releaseNotesText } from "../utils/releaseNotes";
import type { UpdateInfoResult } from "../types/electron";

export function DownloadUpdateLabel({ version }: { version?: string }) {
  const { t } = useTranslation();
  return (
    <span>
      <BidiInterpolatedText
        text={t("settingsPage.general.updates.downloadUpdate", {
          version: version ? BIDI_VALUE_TOKEN : "",
        })}
        value={version}
      />
    </span>
  );
}

export function UpdateReleaseNotes({ info }: { info: UpdateInfoResult | null }) {
  const { t } = useTranslation();
  const headingId = useId();
  const notes = releaseNotesText(info?.releaseNotes);

  return (
    <div className="min-w-0">
      {info?.version && (
        <p id={headingId} className="mb-2 text-xs font-medium text-primary">
          <BidiInterpolatedText
            text={t("settingsPage.general.updates.whatsNew", { version: BIDI_VALUE_TOKEN })}
            value={info.version}
          />
        </p>
      )}
      {notes ? (
        <div
          role="region"
          aria-labelledby={info?.version ? headingId : undefined}
          tabIndex={0}
          dir="auto"
          className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-default/70 bg-surface-secondary/60 px-3 py-2.5 text-xs leading-relaxed text-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/40"
        >
          {notes}
        </div>
      ) : (
        <p className="text-xs text-secondary">{t("updateFeed:noReleaseNotes")}</p>
      )}
    </div>
  );
}
