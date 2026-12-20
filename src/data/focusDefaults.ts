/**
 * القيم الافتراضية والثوابت المشتركة للقفل الصارم — مصدر واحد للعملية الرئيسية (focusGuard.ts)
 * والواجهة (useFocusLockStore). بدون أي استيراد ⇒ آمن للطرفين.
 */

/** المسموح دائماً (برامج المونتاج تُسمح أيضاً بالتصنيف حتى لو حُذفت من هنا) */
export const DEFAULT_ALLOWED_APPS = [
  'AfterFX.exe',
  'Adobe Premiere Pro.exe',
  'Resolve.exe',
  'CapCut.exe',
  'explorer.exe',
  'claude.exe',
  'ChatGPT.exe',
  'FrameTimer.exe',
];

/** أجزاء ويندوز الأساسية — منعها يعلّق الحاسبة (قائمة ابدأ، شاشة القفل، إدارة المهام، نوافذ الصلاحيات) */
export const SYSTEM_APPS = [
  'explorer.exe',
  'searchhost.exe',
  'searchapp.exe',
  'startmenuexperiencehost.exe',
  'shellexperiencehost.exe',
  'shellhost.exe',
  'textinputhost.exe',
  'lockapp.exe',
  'logonui.exe',
  'consent.exe',
  'credentialuibroker.exe',
  'pickerhost.exe',
  'openwith.exe',
  'taskmgr.exe',
  'werfault.exe',
  'dwm.exe',
  'snippingtool.exe',
  'screenclippinghost.exe',
];

/** الحظر الفوري */
export const DEFAULT_BLOCKED_APPS = [
  'steam.exe',
  'EpicGamesLauncher.exe',
  'Discord.exe',
  'Playnite.DesktopApp.exe',
  'UbisoftConnect.exe',
  'RiotClientServices.exe',
];

/** كلمات عناوين المتصفح الترفيهية (Discord مضاف لأن نسخة الويب تتجاوز حظر Discord.exe) */
export const DEFAULT_BLOCKED_KEYWORDS = [
  'YouTube',
  'Netflix',
  'Twitch',
  'TikTok',
  'Instagram',
  'Reddit',
  'Kick',
  'X /',
  'Twitter',
  'Facebook',
  'Discord',
];

/** مهلة العودة لبرنامج المونتاج قبل الخصم */
export const RETURN_GRACE_MS = 5000;
export const RESEARCH_PASS_MS = 3 * 60_000;
export const RESEARCH_PASSES_PER_SESSION = 2;
/** خمول بلا أي إدخال (خارج وضع الرندر) يُعد مخالفة */
export const IDLE_LIMIT_SEC = 10 * 60;

/** خصم المخالفة المتجاهلة (بعد مهلة 5 ثوانٍ) — نفس خصم مخرج الطوارئ */
export const VIOLATION_PENALTY_POINTS = 15;
export const EMERGENCY_EXIT_PENALTY_POINTS = 15;
export const EMERGENCY_HOLD_MS = 5000;
export const EMERGENCY_REASON_MIN = 5;

/** «أحتاج شي ضروري»: انتظار قصير قبل الفتح، ومدد الفتح بالدقائق */
export const NEED_WAIT_SEC = 10;
export const NEED_MINUTES = [5, 10, 15] as const;
