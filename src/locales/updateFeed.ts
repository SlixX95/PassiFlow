import type { UiLanguage } from "./uiLanguages";

export interface UpdateFeedStrings {
  channel: string;
  stable: string;
  beta: string;
  stableDescription: string;
  betaDescription: string;
  channelFailedTitle: string;
  channelFailedDescription: string;
  noReleaseNotes: string;
  feedNotFound: string;
  urlRefused: string;
  signatureUnconfigured: string;
}

/** Registered in i18n.ts as the "updateFeed" namespace, for every UI language. */
export const UPDATE_FEED_BY_LOCALE: Record<UiLanguage, UpdateFeedStrings> = {
  en: {
    channel: "Update channel",
    stable: "Stable",
    beta: "Beta",
    stableDescription:
      "Tested releases. If a beta is installed, it stays until a newer stable release is out.",
    betaDescription:
      "New features early, but they may still have bugs. Switching back to Stable never installs an older version.",
    channelFailedTitle: "Couldn't change the update channel",
    channelFailedDescription: "The previous channel is still in use. Please try again.",
    noReleaseNotes: "No release notes are available for this version.",
    feedNotFound: "No release was found on this update channel.",
    urlRefused: "The update was refused because it points outside the PassiFlow releases.",
    signatureUnconfigured:
      "This build isn't signed by a trusted publisher, so updates can't be verified.",
  },
  de: {
    channel: "Update-Kanal",
    stable: "Stabil",
    beta: "Beta",
    stableDescription:
      "Getestete Versionen. Eine installierte Beta bleibt, bis eine neuere stabile Version erscheint.",
    betaDescription:
      "Neue Funktionen früher, aber möglicherweise noch mit Fehlern. Beim Wechsel zurück zu „Stabil“ wird nie eine ältere Version installiert.",
    channelFailedTitle: "Update-Kanal konnte nicht geändert werden",
    channelFailedDescription:
      "Der bisherige Kanal wird weiter verwendet. Bitte versuchen Sie es erneut.",
    noReleaseNotes: "Für diese Version gibt es keine Versionshinweise.",
    feedNotFound: "In diesem Update-Kanal wurde keine Version gefunden.",
    urlRefused:
      "Das Update wurde abgelehnt, weil es auf eine Adresse außerhalb der PassiFlow-Releases verweist.",
    signatureUnconfigured:
      "Dieser Build ist nicht von einem vertrauenswürdigen Herausgeber signiert. Updates lassen sich deshalb nicht prüfen.",
  },
  es: {
    channel: "Canal de actualizaciones",
    stable: "Estable",
    beta: "Beta",
    stableDescription:
      "Versiones probadas. Si hay una beta instalada, se mantiene hasta que salga una versión estable más reciente.",
    betaDescription:
      "Funciones nuevas antes, aunque pueden tener errores. Volver a Estable nunca instala una versión anterior.",
    channelFailedTitle: "No se pudo cambiar el canal de actualizaciones",
    channelFailedDescription: "Se sigue usando el canal anterior. Inténtalo de nuevo.",
    noReleaseNotes: "No hay notas de la versión disponibles.",
    feedNotFound: "No se encontró ninguna versión en este canal de actualizaciones.",
    urlRefused:
      "Se rechazó la actualización porque apunta fuera de las versiones publicadas de PassiFlow.",
    signatureUnconfigured:
      "Esta compilación no está firmada por un editor de confianza, por lo que no se pueden verificar las actualizaciones.",
  },
  fr: {
    channel: "Canal de mise à jour",
    stable: "Stable",
    beta: "Bêta",
    stableDescription:
      "Versions testées. Si une bêta est installée, elle reste en place jusqu'à la sortie d'une version stable plus récente.",
    betaDescription:
      "Nouveautés en avant-première, avec parfois des bugs. Revenir au canal Stable n'installe jamais une version plus ancienne.",
    channelFailedTitle: "Impossible de changer de canal de mise à jour",
    channelFailedDescription: "Le canal précédent reste utilisé. Veuillez réessayer.",
    noReleaseNotes: "Aucune note de version n'est disponible pour cette version.",
    feedNotFound: "Aucune version trouvée sur ce canal de mise à jour.",
    urlRefused:
      "La mise à jour a été refusée car elle pointe hors des versions publiées de PassiFlow.",
    signatureUnconfigured:
      "Cette version n'est pas signée par un éditeur approuvé, les mises à jour ne peuvent donc pas être vérifiées.",
  },
  pt: {
    channel: "Canal de atualização",
    stable: "Estável",
    beta: "Beta",
    stableDescription:
      "Versões testadas. Se uma beta estiver instalada, ela permanece até sair uma versão estável mais recente.",
    betaDescription:
      "Novos recursos antes, mas ainda podem ter falhas. Voltar para Estável nunca instala uma versão mais antiga.",
    channelFailedTitle: "Não foi possível mudar o canal de atualização",
    channelFailedDescription: "O canal anterior continua em uso. Tente novamente.",
    noReleaseNotes: "Não há notas de versão disponíveis para esta versão.",
    feedNotFound: "Nenhuma versão encontrada neste canal de atualização.",
    urlRefused:
      "A atualização foi recusada porque aponta para fora das versões publicadas do PassiFlow.",
    signatureUnconfigured:
      "Esta compilação não é assinada por um editor confiável, por isso as atualizações não podem ser verificadas.",
  },
  it: {
    channel: "Canale di aggiornamento",
    stable: "Stabile",
    beta: "Beta",
    stableDescription:
      "Versioni collaudate. Se è installata una beta, resta fino all'uscita di una versione stabile più recente.",
    betaDescription:
      "Nuove funzioni in anticipo, ma con possibili errori. Tornare a Stabile non installa mai una versione precedente.",
    channelFailedTitle: "Impossibile cambiare il canale di aggiornamento",
    channelFailedDescription: "Resta in uso il canale precedente. Riprova.",
    noReleaseNotes: "Non sono disponibili note di rilascio per questa versione.",
    feedNotFound: "Nessuna versione trovata in questo canale di aggiornamento.",
    urlRefused:
      "L'aggiornamento è stato rifiutato perché punta fuori dalle versioni pubblicate di PassiFlow.",
    signatureUnconfigured:
      "Questa build non è firmata da un autore attendibile, quindi gli aggiornamenti non possono essere verificati.",
  },
  ru: {
    channel: "Канал обновлений",
    stable: "Стабильный",
    beta: "Бета",
    stableDescription:
      "Проверенные версии. Установленная бета-версия остаётся, пока не выйдет более новая стабильная.",
    betaDescription:
      "Новые функции раньше, но в них возможны ошибки. При возврате на стабильный канал более старая версия никогда не устанавливается.",
    channelFailedTitle: "Не удалось сменить канал обновлений",
    channelFailedDescription: "По-прежнему используется прежний канал. Повторите попытку.",
    noReleaseNotes: "Для этой версии нет описания изменений.",
    feedNotFound: "На этом канале обновлений релизов не найдено.",
    urlRefused: "Обновление отклонено: оно ведёт за пределы релизов PassiFlow.",
    signatureUnconfigured:
      "Эта сборка не подписана доверенным издателем, поэтому проверить обновления невозможно.",
  },
  uk: {
    channel: "Канал оновлень",
    stable: "Стабільний",
    beta: "Бета",
    stableDescription:
      "Перевірені версії. Установлена бета-версія залишається, доки не вийде новіша стабільна.",
    betaDescription:
      "Нові функції раніше, але в них можливі помилки. Після повернення на стабільний канал старіша версія ніколи не встановлюється.",
    channelFailedTitle: "Не вдалося змінити канал оновлень",
    channelFailedDescription: "Досі використовується попередній канал. Спробуйте ще раз.",
    noReleaseNotes: "Для цієї версії немає опису змін.",
    feedNotFound: "На цьому каналі оновлень релізів не знайдено.",
    urlRefused: "Оновлення відхилено: воно веде за межі релізів PassiFlow.",
    signatureUnconfigured:
      "Цю збірку не підписано довіреним видавцем, тому перевірити оновлення неможливо.",
  },
  ar: {
    channel: "قناة التحديث",
    stable: "مستقرة",
    beta: "تجريبية",
    stableDescription:
      "إصدارات مُختبَرة. إذا كان الإصدار المثبّت تجريبيًا، فسيبقى حتى صدور إصدار مستقر أحدث.",
    betaDescription:
      "ميزات جديدة في وقت مبكر، لكنها قد تحتوي على أخطاء. العودة إلى القناة المستقرة لا تثبّت أبدًا إصدارًا أقدم.",
    channelFailedTitle: "تعذّر تغيير قناة التحديث",
    channelFailedDescription: "لا تزال القناة السابقة مستخدمة. يُرجى المحاولة مرة أخرى.",
    noReleaseNotes: "لا تتوفر ملاحظات إصدار لهذه النسخة.",
    feedNotFound: "لم يُعثر على أي إصدار في قناة التحديث هذه.",
    urlRefused: "رُفض التحديث لأنه يشير إلى خارج إصدارات PassiFlow.",
    signatureUnconfigured: "هذه النسخة غير موقّعة من ناشر موثوق، لذا لا يمكن التحقق من التحديثات.",
  },
  ja: {
    channel: "アップデートチャンネル",
    stable: "安定版",
    beta: "ベータ版",
    stableDescription:
      "テスト済みのリリースです。ベータ版がインストールされている場合は、より新しい安定版が公開されるまでそのまま使用されます。",
    betaDescription:
      "新機能をいち早く試せますが、不具合が残っている場合があります。安定版に戻しても、古いバージョンがインストールされることはありません。",
    channelFailedTitle: "アップデートチャンネルを変更できませんでした",
    channelFailedDescription: "以前のチャンネルが引き続き使用されます。もう一度お試しください。",
    noReleaseNotes: "このバージョンのリリースノートはありません。",
    feedNotFound: "このアップデートチャンネルにはリリースが見つかりません。",
    urlRefused: "PassiFlow のリリース以外を参照しているため、アップデートを拒否しました。",
    signatureUnconfigured:
      "このビルドは信頼できる発行元によって署名されていないため、アップデートを検証できません。",
  },
  "zh-CN": {
    channel: "更新渠道",
    stable: "稳定版",
    beta: "测试版",
    stableDescription: "经过测试的版本。如果已安装测试版，则会保留到有更新的稳定版发布为止。",
    betaDescription: "抢先体验新功能，但可能仍有问题。切换回稳定版时绝不会安装旧版本。",
    channelFailedTitle: "无法更改更新渠道",
    channelFailedDescription: "仍在使用之前的渠道。请重试。",
    noReleaseNotes: "此版本没有可用的更新说明。",
    feedNotFound: "在此更新渠道中未找到发布版本。",
    urlRefused: "更新指向 PassiFlow 发布版本之外的地址，已被拒绝。",
    signatureUnconfigured: "此版本未经受信任的发布者签名，因此无法验证更新。",
  },
  "zh-TW": {
    channel: "更新頻道",
    stable: "穩定版",
    beta: "測試版",
    stableDescription: "經過測試的版本。如果已安裝測試版，會保留到有更新的穩定版推出為止。",
    betaDescription: "搶先體驗新功能，但可能仍有問題。切換回穩定版時絕不會安裝舊版本。",
    channelFailedTitle: "無法變更更新頻道",
    channelFailedDescription: "仍在使用先前的頻道。請再試一次。",
    noReleaseNotes: "此版本沒有可用的版本資訊。",
    feedNotFound: "在此更新頻道中找不到發行版本。",
    urlRefused: "更新指向 PassiFlow 發行版本以外的位址，已遭拒絕。",
    signatureUnconfigured: "此版本未經受信任的發行者簽署，因此無法驗證更新。",
  },
};
