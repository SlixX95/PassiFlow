import { useTranslation } from "react-i18next";
import { useToast } from "../ui/useToast";
import { parseDictionaryImportText } from "../../helpers/dictionaryImport";
import { dictionaryWordKey } from "../../utils/snippets";
import type { DictionaryRow } from "./dictionaryViewModel";

interface DictionaryActionsInput {
  customDictionary: string[];
  // The words minus the agent name, as the list shows them.
  userWords: string[];
  agentName: string;
  updateCustomDictionary: (changes: { add?: string[]; remove?: string[] }) => void;
}

export interface DictionaryActions {
  isInDictionary: (word: string) => boolean;
  addWords: (text: string) => void;
  // Why the edit was refused, to show in the open editor, or null to close it.
  editRow: (row: DictionaryRow, word: string) => string | null;
  // Several words at once come with an Undo toast.
  deleteWords: (words: string[]) => void;
  exportWords: () => Promise<void>;
  clearWords: () => void;
}

// As long as the app's other Undo toasts stay up.
const UNDO_TOAST_MS = 6000;

export function useDictionaryActions({
  customDictionary,
  userWords,
  agentName,
  updateCustomDictionary,
}: DictionaryActionsInput): DictionaryActions {
  const { t } = useTranslation();
  const { toast } = useToast();

  const existingKeys = (except?: string): Set<string> =>
    new Set([...userWords.filter((word) => word !== except), agentName].map(dictionaryWordKey));

  const addWords = (text: string): void => {
    const existing = existingKeys();
    const words = parseDictionaryImportText(text).filter((word) => {
      const key = dictionaryWordKey(word);
      if (existing.has(key)) return false;
      existing.add(key);
      return true;
    });
    if (words.length > 0) updateCustomDictionary({ add: words });
  };

  const editRow = (row: DictionaryRow, word: string): string | null => {
    if (word === row.word) return null;
    if (existingKeys(row.word).has(dictionaryWordKey(word))) {
      return t("dictionary.shared.alreadyIn", { list: t("dictionary.shared.personal") });
    }
    updateCustomDictionary({ add: [word], remove: [row.word] });
    return null;
  };

  const deleteWords = (words: string[]): void => {
    if (words.length === 0) return;
    updateCustomDictionary({ remove: words });
    if (words.length < 2) return;
    toast({
      title: t("dictionary.shared.deletedPersonalMany", { count: words.length }),
      duration: UNDO_TOAST_MS,
      actions: [
        {
          label: t("dictionary.shared.undo"),
          onClick: () => updateCustomDictionary({ add: words }),
        },
      ],
    });
  };

  const exportWords = async (): Promise<void> => {
    // The export keeps the agent name, as it always has.
    const result = await window.electronAPI?.exportDictionary?.(customDictionary);
    if (result?.error) {
      toast({
        title: t("dictionary.exportFailed"),
        description: result.error,
        variant: "destructive",
      });
    }
  };

  return {
    isInDictionary: (word) => existingKeys().has(dictionaryWordKey(word)),
    addWords,
    editRow,
    deleteWords,
    exportWords,
    clearWords: () => updateCustomDictionary({ remove: userWords }),
  };
}
