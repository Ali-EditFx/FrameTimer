/**
 * عميل الخادم المحلي companion_hub — مصدر واحد لكل ما يخص الخادم في الواجهة:
 *  - الصوت: transcribeAndParse / parseText (مع Fallback محلي تلقائي).
 *  - الهاتف: معلومات الاتصال (رابط QR + الرمز)، ملفات الصندوق (قائمة/حذف/رابط العرض).
 *  - WebSocket /ws/events: اتصال تلقائي مع إعادة اتصال هادئة (بدون إزعاج المستخدم).
 *  - useCompanionStore: حالة الاتصال، CUDA/Whisper، اتصال الهاتف، تشغيل الخادم.
 *
 * العنوان ونموذج Whisper من useSettingsStore. مفتاح Claude الاختياري يُقرأ مشفّراً من main
 * ويُرسل فقط لخادم على نفس الجهاز (127.0.0.1/localhost).
 */
import { create } from 'zustand';
import type {
  CompanionConnectionInfo,
  CompanionEvent,
  CompanionHealth,
  CompanionStatus,
  ID,
  InboxFile,
  InboxFileType,
  OutboxFile,
  ParsedVoiceTask,
  PhoneRemoteState,
  TranscribeResult,
  WhisperModel,
  WhisperStatus,
} from '@/types/app';
import { isEditingStage } from '@/data/editorPresets';
import { parseTasksFromText } from '@/lib/taskTextParser';
import { ft } from '@/lib/bridge';
import { useMoneyStore } from '@/store/useMoneyStore';
import { useProjectStore } from '@/store/useProjectStore';
import { DEFAULT_COMPANION_URL, isLoopbackUrl, useSettingsStore } from '@/store/useSettingsStore';
import { tr } from '@/lib/i18n';

export { DEFAULT_COMPANION_URL };

/* ============================================================
 * الطلبات
 * ============================================================ */

/** الخادم غير متاح (مغلق أو لا يستجيب) */
export class CompanionOfflineError extends Error {
  constructor(message = tr('الخادم المحلي غير متاح')) {
    super(message);
    this.name = 'CompanionOfflineError';
  }
}

export function getCompanionUrl(): string {
  return (useSettingsStore.getState().companion.serverUrl || DEFAULT_COMPANION_URL).replace(/\/+$/, '');
}

/** ترويسات الإعدادات: نموذج Whisper + مفتاح Claude (للخادم المحلي فقط) */
async function settingsHeaders(withSecrets: boolean): Promise<Record<string, string>> {
  const { companion, hasLlmKey } = useSettingsStore.getState();
  const headers: Record<string, string> = { 'X-FrameTimer-Whisper-Model': companion.whisperModel };
  if (withSecrets && hasLlmKey && ft && isLoopbackUrl(getCompanionUrl())) {
    const key = await ft.secrets.get('llmApiKey');
    if (key.ok && key.data) headers['X-FrameTimer-LLM-Key'] = key.data;
  }
  return headers;
}

async function request(path: string, init: RequestInit, timeoutMs: number, withSecrets = false): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = { ...(await settingsHeaders(withSecrets)), ...((init.headers as Record<string, string>) ?? {}) };
    const res = await fetch(`${getCompanionUrl()}${path}`, { ...init, headers, signal: ctrl.signal });
    if (!res.ok) {
      // رسائل الخادم عربية وواضحة (detail) — نعرضها كما هي
      let detail = '';
      try {
        const body = (await res.json()) as { detail?: unknown };
        if (typeof body.detail === 'string') detail = body.detail;
      } catch {
        /* ليس JSON */
      }
      throw new Error(detail || tr('خطأ من الخادم ({0})', res.status));
    }
    return res;
  } catch (err) {
    if (err instanceof TypeError || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new CompanionOfflineError();
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/* ============================================================
 * الصوت وترتيب المهام
 * ============================================================ */

/** تنظيف رد الخادم — لا نثق بأي بيانات خارجية */
function sanitizeResult(raw: unknown, engine: TranscribeResult['engine']): TranscribeResult {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const tasks: ParsedVoiceTask[] = Array.isArray(obj.tasks)
    ? obj.tasks
        .map((t): ParsedVoiceTask | null => {
          const r = (t ?? {}) as Record<string, unknown>;
          const title = typeof r.title === 'string' ? r.title.trim().slice(0, 200) : '';
          if (!title) return null;
          const minutes = Number(r.estimatedMinutes ?? r.estimated_minutes);
          return {
            title,
            stage: isEditingStage(r.stage) ? r.stage : 'rough_cut',
            estimatedMinutes: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : undefined,
            confidence: typeof r.confidence === 'number' ? r.confidence : undefined,
          };
        })
        .filter((t): t is ParsedVoiceTask => t !== null)
        .slice(0, 40)
    : [];
  return {
    text: typeof obj.text === 'string' ? obj.text : '',
    language: typeof obj.language === 'string' ? obj.language : undefined,
    durationMs: typeof obj.durationMs === 'number' ? obj.durationMs : undefined,
    tasks,
    engine,
    parser: obj.parser === 'llm' ? 'llm' : 'local',
    device: typeof obj.device === 'string' ? obj.device : undefined,
    model: typeof obj.model === 'string' ? obj.model : undefined,
  };
}

export async function checkCompanionHealth(timeoutMs = 1500): Promise<boolean> {
  return (await getCompanionHealth(timeoutMs)) !== null;
}

/** كلمات تساعد الإملاء: قاموس المستخدم وأسماء مشاريعه وجهاته (تذهب للخادم على هذا الجهاز فقط) */
function myWords(): string {
  const names = [useSettingsStore.getState().companion.words ?? '', ...useProjectStore.getState().projects.slice(0, 40).map((p) => p.name), ...useMoneyStore.getState().clients.map((c) => c.name)];
  return [...new Set(names.join(' ').split(/[\s،,]+/).filter((w) => w.length > 2 && !/\d/.test(w)))].slice(0, 300).join(' ');
}

/** تفريغ صوت + ترتيب مهام. يرمي CompanionOfflineError إذا كان الخادم مغلقاً. */
export async function transcribeAndParse(audio: Blob): Promise<TranscribeResult> {
  const form = new FormData();
  const ext = audio.type.includes('ogg') ? 'ogg' : 'webm';
  form.append('audio', audio, `voice.${ext}`);
  form.append('words', myWords());
  const res = await request('/transcribe-and-parse', { method: 'POST', body: form }, 180_000, true);
  const result = sanitizeResult(await res.json(), 'whisper');
  // إذا رجع الخادم نصاً بدون مهام، نجرب المحلل المحلي على النص
  if (result.text && result.tasks.length === 0) result.tasks = parseTasksFromText(result.text);
  return result;
}

/** إملاء: كلام ← نص فقط (عربي أو إنجليزي) */
export async function transcribeText(audio: Blob): Promise<string> {
  const form = new FormData();
  form.append('audio', audio, `voice.${audio.type.includes('ogg') ? 'ogg' : 'webm'}`);
  form.append('words', myWords());
  const res = await request('/transcribe-and-parse?parse=false', { method: 'POST', body: form }, 180_000);
  return sanitizeResult(await res.json(), 'whisper').text.trim();
}

/** ترتيب نص مكتوب: الخادم أولاً (مع Claude إن وُجد مفتاح)، ثم المحلل المحلي (بدون أي خطأ للمستخدم) */
export async function parseText(text: string): Promise<TranscribeResult> {
  try {
    const res = await request(
      '/parse-text',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) },
      35_000,
      true,
    );
    // نص مكتوب: لا Whisper هنا — engine=local والخادم يحدد المحلل (local أو Claude)
    const result = sanitizeResult(await res.json(), 'local');
    if (result.tasks.length) return { ...result, text };
  } catch {
    /* Fallback محلي */
  }
  return { text, tasks: parseTasksFromText(text), engine: 'local', parser: 'local' };
}

/* ============================================================
 * الحالة ومعلومات الاتصال
 * ============================================================ */

function sanitizeWhisper(raw: unknown): WhisperStatus | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const w = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  return {
    available: w.available !== false,
    model: str(w.model),
    loaded: w.loaded === true,
    loading: str(w.loading),
    device: w.device === 'cuda' || w.device === 'cpu' ? w.device : null,
    computeType: str(w.computeType),
    error: str(w.error),
  };
}

export async function getCompanionHealth(timeoutMs = 2000): Promise<CompanionHealth | null> {
  try {
    const res = await request('/health', { method: 'GET' }, timeoutMs);
    const body = (await res.json()) as Record<string, unknown>;
    if (body.app !== 'companion_hub') return null;
    return {
      ok: true,
      version: typeof body.version === 'string' ? body.version : undefined,
      cuda: body.cuda === true,
      whisper: sanitizeWhisper(body.whisper),
      phoneOnline: body.phoneOnline === true,
      desktopClients: typeof body.desktopClients === 'number' ? body.desktopClients : undefined,
    };
  } catch {
    return null;
  }
}

/** رابط QR + الرمز + حالة الشبكة — يرمي CompanionOfflineError إذا كان الخادم مغلقاً */
export async function getConnectionInfo(): Promise<CompanionConnectionInfo> {
  const res = await request('/connection-info', { method: 'GET' }, 3000);
  const b = (await res.json()) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const phoneUrl = str(b.phoneUrl);
  if (!/^http:\/\/[^/]+\/phone\?t=/.test(phoneUrl)) throw new Error(tr('رد غير متوقع من الخادم'));
  const project = b.activeProject as { id?: unknown; name?: unknown } | null;
  return {
    ok: true,
    version: str(b.version) || undefined,
    cuda: b.cuda === true,
    whisper: sanitizeWhisper(b.whisper),
    phoneOnline: b.phoneOnline === true,
    lanIp: str(b.lanIp) || null,
    lanAvailable: b.lanAvailable === true,
    lanUrl: str(b.lanUrl),
    phoneUrl,
    token: str(b.token),
    port: Number(b.port) || 8765,
    uploadDir: str(b.uploadDir),
    phoneLastSeenAt: typeof b.phoneLastSeenAt === 'number' ? b.phoneLastSeenAt : null,
    activeProject: project && typeof project.id === 'string' ? { id: project.id, name: str(project.name) } : null,
  };
}

/** تحميل نموذج Whisper مسبقاً في الخلفية (أول مرة: تنزيل) */
export async function warmupWhisper(model: WhisperModel): Promise<void> {
  try {
    await request('/warmup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model }) }, 3000);
  } catch {
    /* غير مهم */
  }
}

/* ============================================================
 * ملفات صندوق الهاتف
 * ============================================================ */

const INBOX_TYPES: ReadonlySet<InboxFileType> = new Set(['image', 'video', 'audio', 'file']);

export function sanitizeInboxFile(raw: unknown): InboxFile | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.name !== 'string' || typeof r.url !== 'string') return null;
  if (!r.url.startsWith('/uploads/')) return null;
  return {
    id: r.id.slice(0, 64),
    name: r.name.slice(0, 200),
    type: INBOX_TYPES.has(r.type as InboxFileType) ? (r.type as InboxFileType) : 'file',
    localPath: typeof r.localPath === 'string' ? r.localPath : '',
    url: r.url,
    filename: typeof r.filename === 'string' ? r.filename : undefined,
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
    projectId: typeof r.projectId === 'string' ? r.projectId : undefined,
    sizeBytes: typeof r.sizeBytes === 'number' ? r.sizeBytes : undefined,
    mimeType: typeof r.mimeType === 'string' ? r.mimeType : undefined,
    note: typeof r.note === 'string' && r.note ? r.note.slice(0, 300) : undefined,
    source: r.source === 'phone_camera' ? 'phone_camera' : r.source === 'local' ? 'local' : 'phone_upload',
  };
}

/** رابط العرض الكامل (الخادم يرجع مساراً نسبياً حتى لا ينكسر إذا تغيّر المنفذ) */
export function resolveInboxUrl(file: Pick<InboxFile, 'url'>): string {
  return file.url.startsWith('/') ? `${getCompanionUrl()}${file.url}` : file.url;
}

/** كل الملفات المحفوظة في الخادم (لمزامنة ما وصل والبرنامج مغلق) */
export async function listInboxFiles(): Promise<InboxFile[]> {
  const res = await request('/files', { method: 'GET' }, 4000);
  const body = (await res.json()) as { files?: unknown[] };
  return (body.files ?? []).map(sanitizeInboxFile).filter((f): f is InboxFile => f !== null);
}

/** الملفات التي تعرضها الحاسبة على التلفون */
export async function listOutbox(): Promise<OutboxFile[]> {
  const res = await request('/outbox', { method: 'GET' }, 4000);
  return ((await res.json()) as { files: OutboxFile[] }).files;
}

/** إيقاف المشاركة (الملف الأصلي لا يُمس). all = الكل */
export async function unshareFile(id: ID | 'all'): Promise<void> {
  await request(`/outbox/${encodeURIComponent(id)}`, { method: 'DELETE' }, 4000);
}

/** حذف الملف من قرص الحاسبة عبر الخادم (الهاتف يحتفظ بنسخته الأصلية) */
export async function deleteInboxFile(file: InboxFile): Promise<void> {
  const match = /^\/uploads\/([^/]+)\/([^/?]+)/.exec(file.url);
  if (!match) throw new Error(tr('ملف غير معروف'));
  try {
    await request(`/uploads/${match[1]}/${match[2]}`, { method: 'DELETE' }, 5000);
  } catch (err) {
    if (err instanceof Error && /غير موجود/.test(err.message)) return; // محذوف مسبقاً
    throw err;
  }
}

/* ============================================================
 * حالة الخادم في الواجهة
 * ============================================================ */

interface CompanionStoreState {
  status: CompanionStatus;
  health: CompanionHealth | null;
  phoneOnline: boolean;
  phoneSeenAt: number | null;
  outbox: OutboxFile[];
  /** تشغيل الخادم من البرنامج */
  launch: { state: 'idle' | 'launching' | 'failed'; error?: string };
}

export const useCompanionStore = create<CompanionStoreState>(() => ({
  status: 'offline',
  health: null,
  phoneOnline: false,
  phoneSeenAt: null,
  outbox: [],
  launch: { state: 'idle' },
}));

/** وصف قصير لحالة Whisper (للعرض في نافذة الصوت والهاتف) */
export function describeWhisper(health: CompanionHealth | null): string | null {
  const w = health?.whisper;
  if (!health || !w) return null;
  if (!w.available) return tr('Whisper غير مثبت');
  if (w.loading) return tr('جاري تحميل نموذج {0}…', w.loading);
  if (w.error && !w.loaded) return tr('تعذر تحميل نموذج Whisper');
  if (!w.loaded) return tr('Whisper ينتظر');
  return `Whisper ${w.model} · ${w.device === 'cuda' ? tr('كرت الشاشة CUDA') : tr('المعالج CPU')}`;
}

/** تشغيل companion_hub من Electron (إن كانت بيئته مثبتة) */
export async function launchCompanionServer(): Promise<boolean> {
  if (!ft) return false;
  useCompanionStore.setState({ launch: { state: 'launching' } });
  const res = await ft.companion.launch(getCompanionUrl());
  if (res.ok) {
    useCompanionStore.setState({ launch: { state: 'idle' } });
    const actual = res.data?.url;
    if (actual && actual !== getCompanionUrl()) {
      // المنفذ المحفوظ مستخدم من برنامج آخر ⇒ الخادم اختار منفذاً بديلاً (يعيد الاتصال تلقائياً)
      useSettingsStore.getState().setCompanion({ serverUrl: actual });
    } else {
      companionSocket.reconnectNow();
    }
    return true;
  }
  useCompanionStore.setState({ launch: { state: 'failed', error: res.error } });
  return false;
}

/** يتأكد أن خادم فريم تايمر يعمل — ويشغّله من Electron إن كان مغلقاً. يرجع حالته أو null */
export async function ensureCompanion(): Promise<CompanionHealth | null> {
  const health = await getCompanionHealth(1500);
  if (health || !ft) return health;
  if (!(await launchCompanionServer())) return null;
  return getCompanionHealth(3000);
}

/**
 * ينتظر جاهزية نموذج Whisper (أول تشغيل: تنزيل/تحميل النموذج).
 * onStatus يستقبل وصفاً عربياً للحالة. يرجع true عند الجاهزية، false عند الإلغاء أو انتهاء المهلة.
 */
export async function waitForWhisper(
  model: WhisperModel,
  onStatus: (text: string) => void,
  isCancelled: () => boolean,
  timeoutMs = 15 * 60_000,
): Promise<boolean> {
  const started = Date.now();
  while (!isCancelled() && Date.now() - started < timeoutMs) {
    const health = await getCompanionHealth(2500);
    if (!health) return false;
    useCompanionStore.setState({ health });
    const w = health.whisper;
    if (!w?.available) return false;
    if (w.loaded && w.model === model) return true;
    if (w.error && !w.loading && !w.loaded) return false;
    if (!w.loading) await warmupWhisper(model).catch(() => undefined); // النموذج المطلوب لم يبدأ تحميله بعد
    onStatus(describeWhisper(health) ?? tr('جاري تجهيز Whisper…'));
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

/* ============================================================
 * WebSocket /ws/events — إعادة اتصال هادئة
 * ============================================================ */

type EventListener = (event: CompanionEvent) => void;

const BACKOFF_MS = [1000, 2000, 4000, 8000, 15000, 30000];

class CompanionSocket {
  private ws: WebSocket | null = null;
  private listeners = new Set<EventListener>();
  private openListeners = new Set<() => void>();
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private activeProject: { id: ID; name: string } | null = null;

  start(): void {
    if (this.running) return;
    this.running = true;
    this.connect();
  }

  stop(): void {
    this.running = false;
    this.clearTimers();
    this.ws?.close();
    this.ws = null;
    useCompanionStore.setState({ status: 'offline' });
  }

  /** بعد تشغيل الخادم أو تغيير العنوان: محاولة فورية بدل انتظار مهلة الإعادة */
  reconnectNow(): void {
    if (!this.running) return this.start();
    this.retry = 0;
    if (this.timer) clearTimeout(this.timer);
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) this.ws.close();
    else this.connect();
  }

  onEvent(cb: EventListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onOpen(cb: () => void): () => void {
    this.openListeners.add(cb);
    return () => this.openListeners.delete(cb);
  }

  /** المشروع الذي تذهب إليه ملفات الهاتف */
  setActiveProject(project: { id: ID; name: string } | null): void {
    this.activeProject = project;
    this.send({ type: 'active_project', projectId: project?.id ?? null, projectName: project?.name ?? null });
  }

  /** null = التحكم من التلفون مطفي */
  setPhoneState(state: PhoneRemoteState | null): void {
    this.send({ type: 'phone_state', enabled: !!state, state });
  }

  private send(msg: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private clearTimers(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.healthTimer) clearInterval(this.healthTimer);
    this.timer = null;
    this.healthTimer = null;
  }

  private connect(): void {
    if (!this.running) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${getCompanionUrl().replace(/^http/, 'ws')}/ws/events`);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.ws = ws;
    if (useCompanionStore.getState().status !== 'online') useCompanionStore.setState({ status: 'connecting' });

    ws.onopen = () => {
      this.retry = 0;
      useCompanionStore.setState({ status: 'online' });
      this.setActiveProject(this.activeProject);
      void this.refreshHealth();
      if (this.healthTimer) clearInterval(this.healthTimer);
      this.healthTimer = setInterval(() => void this.refreshHealth(), 15_000);
      this.openListeners.forEach((cb) => cb());
    };

    ws.onmessage = (msg) => {
      let event: CompanionEvent;
      try {
        event = JSON.parse(String(msg.data)) as CompanionEvent;
      } catch {
        return;
      }
      if (!event || typeof event !== 'object' || typeof event.type !== 'string') return;
      if (event.type === 'hello' || event.type === 'ping') {
        const online = event.phoneOnline === true;
        useCompanionStore.setState((s) => ({ phoneOnline: online, phoneSeenAt: online ? Date.now() : s.phoneSeenAt }));
      } else if (event.type === 'phone_connected' || event.type === 'file_uploaded') {
        useCompanionStore.setState({ phoneOnline: true, phoneSeenAt: Date.now() });
      }
      this.listeners.forEach((cb) => cb(event));
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.healthTimer) clearInterval(this.healthTimer);
      this.healthTimer = null;
      useCompanionStore.setState({ status: this.running ? 'connecting' : 'offline', phoneOnline: false });
      this.scheduleRetry();
    };
    ws.onerror = () => {
      /* onclose يتكفل بالإعادة — بدون رسائل مزعجة */
    };
  }

  private scheduleRetry(): void {
    if (!this.running) return;
    const delay = BACKOFF_MS[Math.min(this.retry, BACKOFF_MS.length - 1)];
    this.retry++;
    // بعد عدة محاولات فاشلة نعتبره مغلقاً (مع الاستمرار بالمحاولة بهدوء)
    if (this.retry > 2) useCompanionStore.setState({ status: 'offline', health: null });
    this.timer = setTimeout(() => this.connect(), delay);
  }

  private async refreshHealth(): Promise<void> {
    const health = await getCompanionHealth();
    if (health) useCompanionStore.setState({ health, phoneOnline: health.phoneOnline ?? false });
  }
}

export const companionSocket = new CompanionSocket();
