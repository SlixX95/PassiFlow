import React, { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { useDialogs } from "../../hooks/useDialogs";
import type { useUpdateFeedToken } from "../../hooks/useUpdateFeedToken";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { SettingsPanelRow, SettingsRow } from "../ui/SettingsSection";

interface UpdateFeedTokenRowProps {
  feedToken: ReturnType<typeof useUpdateFeedToken>;
  showConfirmDialog: ReturnType<typeof useDialogs>["showConfirmDialog"];
  onSaved: () => void;
}

export function UpdateFeedTokenRow({
  feedToken,
  showConfirmDialog,
  onSaved,
}: UpdateFeedTokenRowProps) {
  const { t } = useTranslation("updateFeed");
  const { status, save, clear } = feedToken;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Uncontrolled, so the token is never in React state or the value attribute.
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  if (!status) return null;

  const stored = status.state !== "missing";

  const startEditing = () => {
    setEditing(true);
    setError(null);
  };

  const stopEditing = () => {
    setEditing(false);
    setError(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const input = inputRef.current;
    if (!input || busy) return;
    const token = input.value;
    input.value = "";
    setBusy(true);
    const result = await save(token);
    setBusy(false);
    if (!result.success) {
      setError(t(result.code === "INVALID_TOKEN" ? "invalidToken" : "saveFailed"));
      return;
    }
    stopEditing();
    onSaved();
  };

  const confirmRemove = () =>
    showConfirmDialog({
      title: t("removeTitle"),
      description: t("removeDescription"),
      confirmText: t("remove"),
      variant: "destructive",
      onConfirm: async () => {
        const result = await clear();
        setError(result.success ? null : t("removeFailed"));
      },
    });

  return (
    <SettingsPanelRow>
      <SettingsRow
        label={t("label")}
        htmlFor={editing ? inputId : undefined}
        description={t(status.available ? status.state : "unavailable")}
      >
        {!editing && (
          <div className="flex items-center gap-2">
            {stored && (
              <Button variant="ghost" size="sm" onClick={confirmRemove}>
                {t("remove")}
              </Button>
            )}
            {status.available && (
              <Button variant="outline" size="sm" onClick={startEditing}>
                {t(stored ? "replace" : "add")}
              </Button>
            )}
          </div>
        )}
      </SettingsRow>
      {editing && (
        <form
          onSubmit={submit}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            stopEditing();
          }}
          className="mt-2 flex items-center gap-2"
        >
          <Input
            id={inputId}
            ref={inputRef}
            type="password"
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            placeholder={t("placeholder")}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="h-8 flex-1 font-mono"
          />
          <Button type="submit" size="sm" disabled={busy}>
            {t("save")}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={stopEditing} disabled={busy}>
            {t("cancel")}
          </Button>
        </form>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-red">
          {error}
        </p>
      )}
    </SettingsPanelRow>
  );
}
