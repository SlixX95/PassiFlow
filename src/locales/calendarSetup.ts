import type { UiLanguage } from "./uiLanguages";

export interface CalendarSetupStrings {
  badge: string;
  unavailable: string;
  keptAccounts: string;
}

/** Registered in i18n.ts as the "calendarSetup" namespace, for every UI language. */
export const CALENDAR_SETUP_BY_LOCALE: Record<UiLanguage, CalendarSetupStrings> = {
  en: {
    badge: "Not set up",
    unavailable: "{{calendar}} isn't set up in this version, so it can't be connected.",
    keptAccounts:
      "{{calendar}} isn't set up in this version. Your saved accounts and meetings are kept, but they stop syncing once their access expires.",
  },
  ar: {
    badge: "غير مُعدّ",
    unavailable: "لم يتم إعداد {{calendar}} في هذا الإصدار، لذا لا يمكن ربطه.",
    keptAccounts:
      "لم يتم إعداد {{calendar}} في هذا الإصدار. تبقى حساباتك واجتماعاتك المحفوظة، لكن مزامنتها تتوقف عند انتهاء صلاحية الوصول.",
  },
  es: {
    badge: "Sin configurar",
    unavailable: "{{calendar}} no está configurado en esta versión, así que no se puede conectar.",
    keptAccounts:
      "{{calendar}} no está configurado en esta versión. Tus cuentas y reuniones guardadas se conservan, pero dejarán de sincronizarse cuando caduque su acceso.",
  },
  fr: {
    badge: "Non configuré",
    unavailable:
      "{{calendar}} n'est pas configuré dans cette version et ne peut donc pas être connecté.",
    keptAccounts:
      "{{calendar}} n'est pas configuré dans cette version. Vos comptes et réunions enregistrés sont conservés, mais ne se synchroniseront plus une fois leur accès expiré.",
  },
  de: {
    badge: "Nicht konfiguriert",
    unavailable:
      "{{calendar}} ist in dieser Version nicht konfiguriert und kann daher nicht verbunden werden.",
    keptAccounts:
      "{{calendar}} ist in dieser Version nicht konfiguriert. Deine gespeicherten Konten und Termine bleiben erhalten, werden aber nicht mehr synchronisiert, sobald ihr Zugriff abläuft.",
  },
  pt: {
    badge: "Não configurado",
    unavailable:
      "O {{calendar}} não está configurado nesta versão, por isso não pode ser conectado.",
    keptAccounts:
      "O {{calendar}} não está configurado nesta versão. Suas contas e reuniões salvas são mantidas, mas deixam de sincronizar quando o acesso expirar.",
  },
  it: {
    badge: "Non configurato",
    unavailable:
      "{{calendar}} non è configurato in questa versione, quindi non può essere collegato.",
    keptAccounts:
      "{{calendar}} non è configurato in questa versione. Gli account e le riunioni salvati restano, ma non si sincronizzeranno più quando l'accesso scadrà.",
  },
  ru: {
    badge: "Не настроено",
    unavailable: "{{calendar}} не настроен в этой сборке, поэтому его нельзя подключить.",
    keptAccounts:
      "{{calendar}} не настроен в этой сборке. Сохранённые аккаунты и встречи останутся, но перестанут синхронизироваться, когда истечёт срок доступа.",
  },
  uk: {
    badge: "Не налаштовано",
    unavailable: "{{calendar}} не налаштовано в цій збірці, тому його не можна підключити.",
    keptAccounts:
      "{{calendar}} не налаштовано в цій збірці. Збережені облікові записи й зустрічі залишаться, але перестануть синхронізуватися, коли сплине термін доступу.",
  },
  ja: {
    badge: "未設定",
    unavailable: "このビルドでは{{calendar}}が設定されていないため、接続できません。",
    keptAccounts:
      "このビルドでは{{calendar}}が設定されていません。保存済みのアカウントと会議は残りますが、アクセスの有効期限が切れると同期されなくなります。",
  },
  "zh-CN": {
    badge: "未配置",
    unavailable: "此版本未配置 {{calendar}}，因此无法连接。",
    keptAccounts:
      "此版本未配置 {{calendar}}。已保存的账户和会议会保留，但访问权限过期后将停止同步。",
  },
  "zh-TW": {
    badge: "未設定",
    unavailable: "此版本未設定 {{calendar}}，因此無法連接。",
    keptAccounts:
      "此版本未設定 {{calendar}}。已儲存的帳戶和會議會保留，但存取權限到期後將停止同步。",
  },
};
