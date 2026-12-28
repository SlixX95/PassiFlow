import { useId, useState, type ReactElement, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { CornerDownLeft } from "../icons";
import { Input } from "../ui/input";
import { cn } from "../lib/utils";

interface DictionaryAddFieldProps {
  onAdd: (text: string) => void;
  // Whether one typed word is already in the dictionary.
  isInDictionary: (word: string) => boolean;
  // Whether that word matches the hidden Voice Assistant wake-word name.
  isAgentName: (word: string) => boolean;
  importMenu: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
}

export function DictionaryAddField({
  onAdd,
  isInDictionary,
  isAgentName,
  importMenu,
  inputRef,
}: DictionaryAddFieldProps): ReactElement {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const noticeId = useId();

  const trimmed = text.trim();
  // A comma list adds whatever is new; only a single known word is refused.
  const alreadyAdded = trimmed !== "" && !trimmed.includes(",") && isInDictionary(trimmed);
  const notice = !alreadyAdded
    ? null
    : isAgentName(trimmed)
      ? t("dictionary.shared.alreadyIncludedAgent")
      : t("dictionary.shared.alreadyIn", { list: t("dictionary.shared.personal") });
  const canAdd = trimmed !== "" && notice === null;

  const submit = (): void => {
    if (!canAdd) return;
    onAdd(text);
    setText("");
  };

  return (
    <div className="flex h-9 items-center gap-2 rounded-lg border border-default/70 bg-surface-primary ps-3 pe-1.5 transition-colors focus-within:border-brand-solid focus-within:ring-2 focus-within:ring-brand-solid/10 dark:bg-surface-secondary">
      <Input
        dir="auto"
        ref={inputRef}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // Enter that commits an IME composition isn't a submit.
          if (event.key === "Enter" && !event.nativeEvent.isComposing) submit();
        }}
        placeholder={t("dictionary.shared.add.placeholder")}
        aria-invalid={notice !== null || undefined}
        aria-describedby={notice !== null ? noticeId : undefined}
        className="input-inline h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-xs shadow-none placeholder:text-primary/65 hover:border-0 focus-visible:ring-0"
      />
      {notice !== null ? (
        <span id={noticeId} title={notice} className="min-w-0 truncate text-[11px] text-primary/65">
          {notice}
        </span>
      ) : (
        <button
          type="button"
          onClick={submit}
          disabled={!canAdd}
          aria-label={t("dictionary.addWord")}
          className={cn(
            "flex h-6 shrink-0 items-center gap-1 rounded-[5px] px-2 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-solid/40",
            canAdd
              ? "bg-brand-solid text-on-solid shadow-xs hover:bg-brand-solid/90 active:scale-[0.98]"
              : "bg-text-primary/4 text-primary/35"
          )}
        >
          {t("dictionary.add")}
          <CornerDownLeft size={11} />
        </button>
      )}
      <div className="h-4 w-px bg-text-primary/10" />
      {importMenu}
    </div>
  );
}
