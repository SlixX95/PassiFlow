import type { UiLanguage } from "./uiLanguages";

export interface UpdateFeedStrings {
  label: string;
  missing: string;
  stored: string;
  unreadable: string;
  unavailable: string;
  add: string;
  replace: string;
  remove: string;
  save: string;
  cancel: string;
  placeholder: string;
  invalidToken: string;
  saveFailed: string;
  removeTitle: string;
  removeDescription: string;
  removeFailed: string;
  notConnected: string;
  notConnectedBadge: string;
  authRequired: string;
  authRejected: string;
  feedNotFound: string;
  urlRefused: string;
  signatureUnconfigured: string;
}

/** Registered in i18n.ts as the "updateFeed" namespace, for every UI language. */
export const UPDATE_FEED_BY_LOCALE: Record<UiLanguage, UpdateFeedStrings> = {
  en: {
    label: "Update access",
    missing:
      "A read-only access token for the private release server is needed to check for updates.",
    stored: "The access token is stored encrypted on this device.",
    unreadable: "The stored access token can't be read. Enter it again.",
    unavailable:
      "This device can't encrypt the access token, so it can't be stored. Set up a system keyring first.",
    add: "Add token",
    replace: "Replace",
    remove: "Remove",
    save: "Save",
    cancel: "Cancel",
    placeholder: "Paste access token",
    invalidToken: "This isn't a valid access token.",
    saveFailed: "The access token couldn't be saved.",
    removeTitle: "Remove the access token?",
    removeDescription:
      "This device can't check for updates until you add a token again. The token itself stays valid on the server.",
    removeFailed: "The access token couldn't be removed.",
    notConnected: "Update server not connected",
    notConnectedBadge: "Not connected",
    authRequired: "Add an access token under Update access to check for updates.",
    authRejected: "The update server rejected the access token.",
    feedNotFound:
      "No release found. Check that one is published and that the token can read the repository.",
    urlRefused: "The update was refused because it points outside the private release server.",
    signatureUnconfigured:
      "This build isn't signed by a trusted publisher, so updates can't be verified.",
  },
  de: {
    label: "Update-Zugang",
    missing:
      "Für die Update-Suche ist ein Zugriffstoken mit Leserecht für den privaten Release-Server nötig.",
    stored: "Der Zugriffstoken ist auf diesem Gerät verschlüsselt gespeichert.",
    unreadable: "Der gespeicherte Zugriffstoken ist nicht lesbar. Gib ihn erneut ein.",
    unavailable:
      "Dieses Gerät kann den Zugriffstoken nicht verschlüsseln und deshalb nicht speichern. Richte zuerst einen System-Schlüsselbund ein.",
    add: "Token hinzufügen",
    replace: "Ersetzen",
    remove: "Entfernen",
    save: "Speichern",
    cancel: "Abbrechen",
    placeholder: "Zugriffstoken einfügen",
    invalidToken: "Das ist kein gültiger Zugriffstoken.",
    saveFailed: "Der Zugriffstoken konnte nicht gespeichert werden.",
    removeTitle: "Zugriffstoken entfernen?",
    removeDescription:
      "Dieses Gerät kann erst wieder nach Updates suchen, wenn du einen Token hinzufügst. Auf dem Server bleibt der Token gültig.",
    removeFailed: "Der Zugriffstoken konnte nicht entfernt werden.",
    notConnected: "Update-Server nicht verbunden",
    notConnectedBadge: "Nicht verbunden",
    authRequired:
      "Füge unter „Update-Zugang“ einen Zugriffstoken hinzu, um nach Updates zu suchen.",
    authRejected: "Der Update-Server hat den Zugriffstoken abgelehnt.",
    feedNotFound:
      "Kein Release gefunden. Prüfe, ob eines veröffentlicht ist und der Token das Repository lesen darf.",
    urlRefused:
      "Das Update wurde abgelehnt, weil es auf eine Adresse außerhalb des privaten Release-Servers verweist.",
    signatureUnconfigured:
      "Dieser Build ist nicht von einem vertrauenswürdigen Herausgeber signiert. Updates lassen sich deshalb nicht prüfen.",
  },
  es: {
    label: "Acceso a actualizaciones",
    missing:
      "Para buscar actualizaciones se necesita un token de acceso de solo lectura al servidor privado de versiones.",
    stored: "El token de acceso está guardado y cifrado en este dispositivo.",
    unreadable: "No se puede leer el token de acceso guardado. Introdúcelo de nuevo.",
    unavailable:
      "Este dispositivo no puede cifrar el token de acceso, así que no se puede guardar. Configura primero un llavero del sistema.",
    add: "Añadir token",
    replace: "Reemplazar",
    remove: "Eliminar",
    save: "Guardar",
    cancel: "Cancelar",
    placeholder: "Pega el token de acceso",
    invalidToken: "Este token de acceso no es válido.",
    saveFailed: "No se pudo guardar el token de acceso.",
    removeTitle: "¿Eliminar el token de acceso?",
    removeDescription:
      "Este dispositivo no podrá buscar actualizaciones hasta que añadas otro token. El token sigue siendo válido en el servidor.",
    removeFailed: "No se pudo eliminar el token de acceso.",
    notConnected: "Servidor de actualizaciones sin conectar",
    notConnectedBadge: "Sin conectar",
    authRequired: "Añade un token en «Acceso a actualizaciones» para buscar actualizaciones.",
    authRejected: "El servidor de actualizaciones rechazó el token de acceso.",
    feedNotFound:
      "No se encontró ninguna versión. Comprueba que haya una publicada y que el token pueda leer el repositorio.",
    urlRefused:
      "Se rechazó la actualización porque apunta fuera del servidor privado de versiones.",
    signatureUnconfigured:
      "Esta compilación no está firmada por un editor de confianza, por lo que no se pueden verificar las actualizaciones.",
  },
  fr: {
    label: "Accès aux mises à jour",
    missing:
      "Un jeton d'accès en lecture seule au serveur privé de versions est nécessaire pour rechercher des mises à jour.",
    stored: "Le jeton d'accès est enregistré et chiffré sur cet appareil.",
    unreadable: "Le jeton d'accès enregistré est illisible. Saisissez-le à nouveau.",
    unavailable:
      "Cet appareil ne peut pas chiffrer le jeton d'accès, il ne peut donc pas être enregistré. Configurez d'abord un trousseau système.",
    add: "Ajouter un jeton",
    replace: "Remplacer",
    remove: "Supprimer",
    save: "Enregistrer",
    cancel: "Annuler",
    placeholder: "Collez le jeton d'accès",
    invalidToken: "Ce jeton d'accès n'est pas valide.",
    saveFailed: "Impossible d'enregistrer le jeton d'accès.",
    removeTitle: "Supprimer le jeton d'accès ?",
    removeDescription:
      "Cet appareil ne pourra plus rechercher de mises à jour tant que vous n'aurez pas ajouté un jeton. Le jeton reste valide sur le serveur.",
    removeFailed: "Impossible de supprimer le jeton d'accès.",
    notConnected: "Serveur de mises à jour non connecté",
    notConnectedBadge: "Non connecté",
    authRequired:
      "Ajoutez un jeton sous « Accès aux mises à jour » pour rechercher des mises à jour.",
    authRejected: "Le serveur de mises à jour a refusé le jeton d'accès.",
    feedNotFound:
      "Aucune version trouvée. Vérifiez qu'une version est publiée et que le jeton peut lire le dépôt.",
    urlRefused: "La mise à jour a été refusée car elle pointe hors du serveur privé de versions.",
    signatureUnconfigured:
      "Cette version n'est pas signée par un éditeur approuvé, les mises à jour ne peuvent donc pas être vérifiées.",
  },
  pt: {
    label: "Acesso às atualizações",
    missing:
      "É necessário um token de acesso somente leitura ao servidor privado de versões para procurar atualizações.",
    stored: "O token de acesso está armazenado com criptografia neste dispositivo.",
    unreadable: "Não é possível ler o token de acesso armazenado. Insira-o novamente.",
    unavailable:
      "Este dispositivo não consegue criptografar o token de acesso, por isso ele não pode ser armazenado. Configure primeiro um chaveiro do sistema.",
    add: "Adicionar token",
    replace: "Substituir",
    remove: "Remover",
    save: "Salvar",
    cancel: "Cancelar",
    placeholder: "Cole o token de acesso",
    invalidToken: "Este token de acesso não é válido.",
    saveFailed: "Não foi possível salvar o token de acesso.",
    removeTitle: "Remover o token de acesso?",
    removeDescription:
      "Este dispositivo não poderá procurar atualizações até você adicionar um token novamente. O token continua válido no servidor.",
    removeFailed: "Não foi possível remover o token de acesso.",
    notConnected: "Servidor de atualizações não conectado",
    notConnectedBadge: "Não conectado",
    authRequired: "Adicione um token em “Acesso às atualizações” para procurar atualizações.",
    authRejected: "O servidor de atualizações rejeitou o token de acesso.",
    feedNotFound:
      "Nenhuma versão encontrada. Verifique se há uma publicada e se o token pode ler o repositório.",
    urlRefused:
      "A atualização foi recusada porque aponta para fora do servidor privado de versões.",
    signatureUnconfigured:
      "Esta compilação não é assinada por um editor confiável, por isso as atualizações não podem ser verificadas.",
  },
  it: {
    label: "Accesso agli aggiornamenti",
    missing:
      "Per cercare aggiornamenti serve un token di accesso in sola lettura al server privato delle versioni.",
    stored: "Il token di accesso è salvato in forma cifrata su questo dispositivo.",
    unreadable: "Il token di accesso salvato non è leggibile. Inseriscilo di nuovo.",
    unavailable:
      "Questo dispositivo non può cifrare il token di accesso, quindi non può essere salvato. Configura prima un portachiavi di sistema.",
    add: "Aggiungi token",
    replace: "Sostituisci",
    remove: "Rimuovi",
    save: "Salva",
    cancel: "Annulla",
    placeholder: "Incolla il token di accesso",
    invalidToken: "Questo token di accesso non è valido.",
    saveFailed: "Impossibile salvare il token di accesso.",
    removeTitle: "Rimuovere il token di accesso?",
    removeDescription:
      "Questo dispositivo non potrà cercare aggiornamenti finché non aggiungi di nuovo un token. Il token resta valido sul server.",
    removeFailed: "Impossibile rimuovere il token di accesso.",
    notConnected: "Server degli aggiornamenti non connesso",
    notConnectedBadge: "Non connesso",
    authRequired: 'Aggiungi un token in "Accesso agli aggiornamenti" per cercare aggiornamenti.',
    authRejected: "Il server degli aggiornamenti ha rifiutato il token di accesso.",
    feedNotFound:
      "Nessuna versione trovata. Verifica che ne sia pubblicata una e che il token possa leggere il repository.",
    urlRefused:
      "L'aggiornamento è stato rifiutato perché punta fuori dal server privato delle versioni.",
    signatureUnconfigured:
      "Questa build non è firmata da un autore attendibile, quindi gli aggiornamenti non possono essere verificati.",
  },
  ru: {
    label: "Доступ к обновлениям",
    missing:
      "Для проверки обновлений нужен токен доступа к закрытому серверу релизов с правом только на чтение.",
    stored: "Токен доступа хранится на этом устройстве в зашифрованном виде.",
    unreadable: "Не удаётся прочитать сохранённый токен доступа. Введите его снова.",
    unavailable:
      "Это устройство не может зашифровать токен доступа, поэтому сохранить его нельзя. Сначала настройте системное хранилище ключей.",
    add: "Добавить токен",
    replace: "Заменить",
    remove: "Удалить",
    save: "Сохранить",
    cancel: "Отмена",
    placeholder: "Вставьте токен доступа",
    invalidToken: "Это недействительный токен доступа.",
    saveFailed: "Не удалось сохранить токен доступа.",
    removeTitle: "Удалить токен доступа?",
    removeDescription:
      "Устройство не сможет проверять обновления, пока вы снова не добавите токен. На сервере токен останется действительным.",
    removeFailed: "Не удалось удалить токен доступа.",
    notConnected: "Сервер обновлений не подключён",
    notConnectedBadge: "Не подключено",
    authRequired: "Чтобы проверять обновления, добавьте токен в разделе «Доступ к обновлениям».",
    authRejected: "Сервер обновлений отклонил токен доступа.",
    feedNotFound:
      "Релиз не найден. Проверьте, что он опубликован и что токен может читать репозиторий.",
    urlRefused: "Обновление отклонено: оно ведёт за пределы закрытого сервера релизов.",
    signatureUnconfigured:
      "Эта сборка не подписана доверенным издателем, поэтому проверить обновления невозможно.",
  },
  uk: {
    label: "Доступ до оновлень",
    missing:
      "Щоб перевіряти оновлення, потрібен токен доступу до приватного сервера релізів із правом лише на читання.",
    stored: "Токен доступу зберігається на цьому пристрої в зашифрованому вигляді.",
    unreadable: "Не вдається прочитати збережений токен доступу. Введіть його ще раз.",
    unavailable:
      "Цей пристрій не може зашифрувати токен доступу, тому зберегти його не можна. Спершу налаштуйте системне сховище ключів.",
    add: "Додати токен",
    replace: "Замінити",
    remove: "Видалити",
    save: "Зберегти",
    cancel: "Скасувати",
    placeholder: "Вставте токен доступу",
    invalidToken: "Це недійсний токен доступу.",
    saveFailed: "Не вдалося зберегти токен доступу.",
    removeTitle: "Видалити токен доступу?",
    removeDescription:
      "Пристрій не зможе перевіряти оновлення, доки ви знову не додасте токен. На сервері токен залишиться дійсним.",
    removeFailed: "Не вдалося видалити токен доступу.",
    notConnected: "Сервер оновлень не підключено",
    notConnectedBadge: "Не підключено",
    authRequired: "Щоб перевіряти оновлення, додайте токен у розділі «Доступ до оновлень».",
    authRejected: "Сервер оновлень відхилив токен доступу.",
    feedNotFound:
      "Реліз не знайдено. Перевірте, що його опубліковано і що токен може читати репозиторій.",
    urlRefused: "Оновлення відхилено: воно веде за межі приватного сервера релізів.",
    signatureUnconfigured:
      "Цю збірку не підписано довіреним видавцем, тому перевірити оновлення неможливо.",
  },
  ar: {
    label: "الوصول إلى التحديثات",
    missing: "يلزم رمز وصول للقراءة فقط إلى خادم الإصدارات الخاص للبحث عن التحديثات.",
    stored: "رمز الوصول محفوظ ومشفّر على هذا الجهاز.",
    unreadable: "تتعذّر قراءة رمز الوصول المحفوظ. أدخله مرة أخرى.",
    unavailable:
      "لا يستطيع هذا الجهاز تشفير رمز الوصول، لذا لا يمكن حفظه. أعدّ سلسلة مفاتيح النظام أولاً.",
    add: "إضافة رمز",
    replace: "استبدال",
    remove: "إزالة",
    save: "حفظ",
    cancel: "إلغاء",
    placeholder: "الصق رمز الوصول",
    invalidToken: "رمز الوصول هذا غير صالح.",
    saveFailed: "تعذّر حفظ رمز الوصول.",
    removeTitle: "هل تريد إزالة رمز الوصول؟",
    removeDescription:
      "لن يتمكن هذا الجهاز من البحث عن التحديثات حتى تضيف رمزًا من جديد. يبقى الرمز صالحًا على الخادم.",
    removeFailed: "تعذّرت إزالة رمز الوصول.",
    notConnected: "خادم التحديثات غير متصل",
    notConnectedBadge: "غير متصل",
    authRequired: "أضف رمز وصول ضمن «الوصول إلى التحديثات» للبحث عن التحديثات.",
    authRejected: "رفض خادم التحديثات رمز الوصول.",
    feedNotFound: "لم يُعثر على أي إصدار. تأكد من نشر إصدار ومن أن الرمز يستطيع قراءة المستودع.",
    urlRefused: "رُفض التحديث لأنه يشير إلى خارج خادم الإصدارات الخاص.",
    signatureUnconfigured: "هذه النسخة غير موقّعة من ناشر موثوق، لذا لا يمكن التحقق من التحديثات.",
  },
  ja: {
    label: "アップデートへのアクセス",
    missing:
      "アップデートを確認するには、非公開リリースサーバーの読み取り専用アクセストークンが必要です。",
    stored: "アクセストークンはこのデバイスに暗号化して保存されています。",
    unreadable: "保存されたアクセストークンを読み取れません。もう一度入力してください。",
    unavailable:
      "このデバイスではアクセストークンを暗号化できないため、保存できません。先にシステムのキーリングを設定してください。",
    add: "トークンを追加",
    replace: "置き換え",
    remove: "削除",
    save: "保存",
    cancel: "キャンセル",
    placeholder: "アクセストークンを貼り付け",
    invalidToken: "有効なアクセストークンではありません。",
    saveFailed: "アクセストークンを保存できませんでした。",
    removeTitle: "アクセストークンを削除しますか?",
    removeDescription:
      "トークンを再び追加するまで、このデバイスではアップデートを確認できません。サーバー上のトークンは引き続き有効です。",
    removeFailed: "アクセストークンを削除できませんでした。",
    notConnected: "アップデートサーバーに未接続",
    notConnectedBadge: "未接続",
    authRequired:
      "アップデートを確認するには、「アップデートへのアクセス」でトークンを追加してください。",
    authRejected: "アップデートサーバーがアクセストークンを拒否しました。",
    feedNotFound:
      "リリースが見つかりません。公開済みのリリースがあるか、トークンでリポジトリを読み取れるかを確認してください。",
    urlRefused: "非公開リリースサーバーの外を参照しているため、アップデートを拒否しました。",
    signatureUnconfigured:
      "このビルドは信頼できる発行元によって署名されていないため、アップデートを検証できません。",
  },
  "zh-CN": {
    label: "更新访问权限",
    missing: "检查更新需要私有发布服务器的只读访问令牌。",
    stored: "访问令牌已加密存储在此设备上。",
    unreadable: "无法读取已存储的访问令牌。请重新输入。",
    unavailable: "此设备无法加密访问令牌，因此无法存储。请先设置系统密钥环。",
    add: "添加令牌",
    replace: "替换",
    remove: "移除",
    save: "保存",
    cancel: "取消",
    placeholder: "粘贴访问令牌",
    invalidToken: "这不是有效的访问令牌。",
    saveFailed: "无法保存访问令牌。",
    removeTitle: "要移除访问令牌吗？",
    removeDescription: "在重新添加令牌之前，此设备无法检查更新。该令牌在服务器上仍然有效。",
    removeFailed: "无法移除访问令牌。",
    notConnected: "未连接更新服务器",
    notConnectedBadge: "未连接",
    authRequired: "请在“更新访问权限”中添加访问令牌以检查更新。",
    authRejected: "更新服务器拒绝了访问令牌。",
    feedNotFound: "未找到发布版本。请确认已有发布版本，并且令牌可以读取该仓库。",
    urlRefused: "更新指向私有发布服务器之外的地址，已被拒绝。",
    signatureUnconfigured: "此版本未经受信任的发布者签名，因此无法验证更新。",
  },
  "zh-TW": {
    label: "更新存取權",
    missing: "檢查更新需要私人發行伺服器的唯讀存取權杖。",
    stored: "存取權杖已加密儲存在此裝置上。",
    unreadable: "無法讀取已儲存的存取權杖。請重新輸入。",
    unavailable: "此裝置無法加密存取權杖，因此無法儲存。請先設定系統金鑰圈。",
    add: "新增權杖",
    replace: "取代",
    remove: "移除",
    save: "儲存",
    cancel: "取消",
    placeholder: "貼上存取權杖",
    invalidToken: "這不是有效的存取權杖。",
    saveFailed: "無法儲存存取權杖。",
    removeTitle: "要移除存取權杖嗎？",
    removeDescription: "在重新新增權杖之前，此裝置無法檢查更新。該權杖在伺服器上仍然有效。",
    removeFailed: "無法移除存取權杖。",
    notConnected: "未連線至更新伺服器",
    notConnectedBadge: "未連線",
    authRequired: "請在「更新存取權」中新增存取權杖以檢查更新。",
    authRejected: "更新伺服器拒絕了存取權杖。",
    feedNotFound: "找不到發行版本。請確認已有發行版本，且權杖可以讀取該儲存庫。",
    urlRefused: "更新指向私人發行伺服器以外的位址，已遭拒絕。",
    signatureUnconfigured: "此版本未經受信任的發行者簽署，因此無法驗證更新。",
  },
};
