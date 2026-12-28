import type { UiLanguage } from "./uiLanguages";

export interface FastModeStrings {
  label: string;
  help: string;
  /** Interpolates {{multiplier}} (a localized number) and {{date}}. */
  priceWarning: string;
}

/** Registered in i18n.ts as the "fastMode" namespace, for every UI language. */
export const FAST_MODE_BY_LOCALE: Record<UiLanguage, FastModeStrings> = {
  en: {
    label: "Fast mode",
    help: "Asks OpenAI to process requests faster. Applies only to this model in this section and doesn't change the reasoning effort. If OpenAI refuses it, the request runs at normal speed.",
    priceWarning:
      "Costs more: OpenAI bills about {{multiplier}}× the standard token price to your API key (as of {{date}}).",
  },
  ar: {
    label: "الوضع السريع",
    help: "يطلب من OpenAI معالجة الطلبات بسرعة أكبر. ينطبق على هذا النموذج في هذا القسم فقط ولا يغيّر مستوى الاستدلال. إذا رفضته OpenAI، يُنفَّذ الطلب بالسرعة العادية.",
    priceWarning:
      "تكلفة أعلى: تحتسب OpenAI على مفتاح API الخاص بك نحو {{multiplier}}× من سعر الرموز القياسي (بتاريخ {{date}}).",
  },
  es: {
    label: "Modo rápido",
    help: "Pide a OpenAI que procese las solicitudes más rápido. Solo se aplica a este modelo en esta sección y no cambia el esfuerzo de razonamiento. Si OpenAI lo rechaza, la solicitud se ejecuta a velocidad normal.",
    priceWarning:
      "Cuesta más: OpenAI cobra a tu clave de API unas {{multiplier}}× el precio estándar por token (a fecha de {{date}}).",
  },
  fr: {
    label: "Mode rapide",
    help: "Demande à OpenAI de traiter les requêtes plus vite. S'applique uniquement à ce modèle dans cette section et ne modifie pas l'effort de raisonnement. Si OpenAI le refuse, la requête s'exécute à vitesse normale.",
    priceWarning:
      "Coûte plus cher : OpenAI facture à votre clé API environ {{multiplier}}× le prix standard par token (au {{date}}).",
  },
  de: {
    label: "Schnellmodus",
    help: "Bittet OpenAI, Anfragen schneller zu verarbeiten. Gilt nur für dieses Modell in diesem Bereich und ändert den Denkaufwand nicht. Lehnt OpenAI ihn ab, läuft die Anfrage mit normaler Geschwindigkeit.",
    priceWarning:
      "Kostet mehr: OpenAI berechnet deinem API-Schlüssel etwa das {{multiplier}}-Fache des normalen Tokenpreises (Stand: {{date}}).",
  },
  pt: {
    label: "Modo rápido",
    help: "Pede à OpenAI que processe as solicitações mais rápido. Vale apenas para este modelo nesta seção e não altera o esforço de raciocínio. Se a OpenAI recusar, a solicitação é executada na velocidade normal.",
    priceWarning:
      "Custa mais: a OpenAI cobra da sua chave de API cerca de {{multiplier}}× o preço padrão por token (em {{date}}).",
  },
  it: {
    label: "Modalità veloce",
    help: "Chiede a OpenAI di elaborare le richieste più velocemente. Vale solo per questo modello in questa sezione e non cambia il livello di ragionamento. Se OpenAI la rifiuta, la richiesta viene eseguita a velocità normale.",
    priceWarning:
      "Costa di più: OpenAI addebita alla tua chiave API circa {{multiplier}}× il prezzo standard per token (al {{date}}).",
  },
  ru: {
    label: "Быстрый режим",
    help: "Просит OpenAI обрабатывать запросы быстрее. Действует только для этой модели в этом разделе и не меняет глубину рассуждений. Если OpenAI откажет, запрос выполнится с обычной скоростью.",
    priceWarning:
      "Стоит дороже: OpenAI списывает по вашему ключу API примерно {{multiplier}}× от обычной цены за токен (по состоянию на {{date}}).",
  },
  uk: {
    label: "Швидкий режим",
    help: "Просить OpenAI обробляти запити швидше. Діє лише для цієї моделі в цьому розділі й не змінює рівень міркувань. Якщо OpenAI відмовить, запит виконається зі звичайною швидкістю.",
    priceWarning:
      "Коштує дорожче: OpenAI стягує за вашим ключем API приблизно {{multiplier}}× від звичайної ціни за токен (станом на {{date}}).",
  },
  ja: {
    label: "高速モード",
    help: "OpenAI にリクエストをより速く処理するよう求めます。このセクションのこのモデルにのみ適用され、推論の深さは変わりません。OpenAI に拒否された場合は通常の速度で実行されます。",
    priceWarning:
      "料金が高くなります。OpenAI は API キーに標準トークン料金の約 {{multiplier}} 倍を請求します（{{date}} 時点）。",
  },
  "zh-CN": {
    label: "快速模式",
    help: "请求 OpenAI 更快地处理请求。仅对本部分中的此模型生效，不会改变推理强度。如果 OpenAI 拒绝，请求将以正常速度运行。",
    priceWarning:
      "费用更高：OpenAI 会按标准 token 价格的约 {{multiplier}} 倍向你的 API 密钥计费（截至 {{date}}）。",
  },
  "zh-TW": {
    label: "快速模式",
    help: "要求 OpenAI 更快處理請求。僅適用於此區段中的這個模型，不會改變推理強度。如果 OpenAI 拒絕，請求會以正常速度執行。",
    priceWarning:
      "費用較高：OpenAI 會以標準 token 價格的約 {{multiplier}} 倍向你的 API 金鑰計費（截至 {{date}}）。",
  },
};
