/**
 * SettingsPanel — لوحة الإعدادات الشاملة (عربية، تبويبات جانبية):
 *  المؤقت · المنبه · القفل الصارم · التذكيرات · الخادم المحلي · الاختصارات · البيانات والنسخ الاحتياطي.
 * كل تغيير يُحفظ تلقائياً (storage.ts — Debounce 500ms)؛ لا يوجد زر «حفظ».
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Download,
  FolderOpen,
  KeyRound,
  Lock,
  Play,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { AlarmToneId, ShortcutStatus, SmpteFps, TimerStyleId, WhisperModel } from '@/types/app';
import { ft } from '@/lib/bridge';
import { formatDateTime, pointsText } from '@/lib/format';
import { ALARM_CEILING, ALARM_TONES, previewAlarm, stopAlarm } from '@/audio/alarmEngine';
import { itemByValue, itemsOf } from '@/data/shopItems';
import { Switch } from '@/components/FocusLockMenu';
import { checkCompanionHealth } from '@/services/companionClient';
import { lastDaysTotals, exportBackup, importBackup, statsForDay, useFocusStatsStore, useStorageMeta } from '@/store/storage';
import { useAppStore } from '@/store/useAppStore';
import { isSoundUnlocked, useAudioStore } from '@/store/useAudioStore';
import { useEditorStore } from '@/store/useEditorStore';
import { useFocusLockStore } from '@/store/useFocusLockStore';
import { useGamificationStore } from '@/store/useGamificationStore';
import { useProjectStore } from '@/store/useProjectStore';
import { WHISPER_MODELS, normalizeServerUrl, useSettingsStore } from '@/store/useSettingsStore';
import { CUSTOM_MAX_MINUTES, CUSTOM_MIN_MINUTES, PRESET_ORDER, TIMER_PRESETS, useTimerStore } from '@/store/useTimerStore';
import { SAVE_REMINDER_DEFAULT_MIN, useWellbeingStore } from '@/store/useWellbeingStore';
import { tr } from '@/lib/i18n';


/* ============================================================
 * عناصر مشتركة
 * ============================================================ */

function Row({ title, hint, children }: { title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-line py-3 last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[13px]">{title}</span>
        {hint && <span className="text-faint text-[11.5px] leading-relaxed">{hint}</span>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="ft-inset flex flex-col px-4 py-1.5">
      {title && <div className="ft-section-title pt-2.5">{title}</div>}
      {children}
    </section>
  );
}

function NumberField({
  value,
  min,
  max,
  onCommit,
  label,
  suffix = tr('د'),
}: {
  value: number;
  min: number;
  max: number;
  onCommit(v: number): void;
  label: string;
  suffix?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = Number(draft);
    if (!Number.isFinite(n)) return setDraft(String(value));
    onCommit(Math.min(max, Math.max(min, Math.round(n))));
  };
  return (
    <label className="flex items-center gap-1.5">
      <input
        className="ft-input ft-mono h-8! w-20 text-center"
        inputMode="numeric"
        value={draft}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      <span className="text-faint text-[12px]">{suffix}</span>
    </label>
  );
}

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  value: T;
  options: Array<{ id: T; label: ReactNode; disabled?: boolean; title?: string }>;
  onChange(v: T): void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="ft-segmented min-w-56" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          data-active={value === o.id}
          disabled={disabled || o.disabled}
          title={o.title}
          onClick={() => onChange(o.id)}
          className="px-2 text-[12px]! disabled:opacity-45"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ============================================================
 * الأقسام
 * ============================================================ */

const STYLE_SHORT: Record<TimerStyleId, string> = { classic: tr('كلاسيكي'), smpte: 'SMPTE', playhead: 'Playhead', digits: tr('أرقام كبيرة'), film: tr('شريط الفلم') };

function LongBreakCard() {
  const minutes = useTimerStore((s) => s.longBreakMinutes);
  const every = useTimerStore((s) => s.sessionsBeforeLong);
  const set = useTimerStore((s) => s.setLongBreak);
  return (
    <Card title={tr('الراحة الطويلة')}>
      <Row title={tr('بعد كم جلسة؟')} hint={tr('العادة 4 جلسات (طريقة بومودورو). غيّرها حسب راحتك.')}>
        <NumberField value={every} min={2} max={10} label={tr('عدد الجلسات قبل الراحة الطويلة')} suffix={tr('جلسات')} onCommit={(v) => set(minutes, v)} />
      </Row>
      <Row title={tr('مدة الراحة الطويلة')}>
        <NumberField value={minutes} min={5} max={60} label={tr('مدة الراحة الطويلة')} onCommit={(v) => set(v, every)} />
      </Row>
    </Card>
  );
}

function TimerSection() {
  const presetId = useTimerStore((s) => s.presetId);
  const status = useTimerStore((s) => s.status);
  const customFocus = useTimerStore((s) => s.customFocusMinutes);
  const customBreak = useTimerStore((s) => s.customBreakMinutes);
  const fps = useTimerStore((s) => s.smpteFps);
  const setFps = useTimerStore((s) => s.setSmpteFps);
  const selectPreset = useTimerStore((s) => s.selectPreset);
  const setCustom = useTimerStore((s) => s.setCustomDurations);
  const timerStyle = useGamificationStore((s) => s.equipped.timerStyle);
  const unlocked = useGamificationStore((s) => s.unlockedItemIds);
  const equip = useGamificationStore((s) => s.equip);
  const autoShow = useEditorStore((s) => s.autoShowOverlay);
  const setAutoShow = useEditorStore((s) => s.setAutoShowOverlay);
  const openModal = useAppStore((s) => s.openModal);

  return (
    <div className="flex flex-col gap-3">
      <Card title={tr('الوضع الافتراضي')}>
        <div className="grid grid-cols-2 gap-2 py-2.5">
          {PRESET_ORDER.map((id) => {
            const p = TIMER_PRESETS[id];
            return (
              <button
                key={id}
                type="button"
                className={`ft-inset flex flex-col items-start gap-0.5 px-3 py-2 text-start ${presetId === id ? 'border-accent!' : 'hover:bg-hover'}`}
                onClick={() => selectPreset(id)}
                disabled={status === 'running'}
                aria-pressed={presetId === id}
              >
                <span className="text-[13px]">{p.label}</span>
                <span className="text-faint text-[11.5px]">{p.description}</span>
              </button>
            );
          })}
        </div>
        {status === 'running' && <p className="text-faint pb-2 text-[11.5px]">{tr('لا يمكن تغيير الوضع أثناء تشغيل المؤقت.')}</p>}
      </Card>

      <Card title={tr('الوضع المخصص')}>
        <Row title={tr('مدة التركيز')} hint={tr('من {0} إلى {1} دقيقة', CUSTOM_MIN_MINUTES, CUSTOM_MAX_MINUTES)}>
          <NumberField value={customFocus} min={CUSTOM_MIN_MINUTES} max={CUSTOM_MAX_MINUTES} label={tr('مدة التركيز المخصصة')} onCommit={(v) => setCustom(v, customBreak)} />
        </Row>
        <Row title={tr('مدة الراحة')}>
          <NumberField value={customBreak} min={CUSTOM_MIN_MINUTES} max={CUSTOM_MAX_MINUTES} label={tr('مدة الراحة المخصصة')} onCommit={(v) => setCustom(customFocus, v)} />
        </Row>
      </Card>

      <LongBreakCard />

      <Card title={tr('العرض')}>
        <Row title={tr('شكل المؤقت')} hint={tr('الأشكال المقفلة تُفتح من متجر المكافآت')}>
          <Segmented<TimerStyleId>
            label={tr('شكل المؤقت')}
            value={timerStyle}
            onChange={(v) => {
              const item = itemByValue('timer_style', v);
              if (item) equip(item.id);
            }}
            options={itemsOf('timer_style').map((i) => {
              const owned = i.price === 0 || unlocked.includes(i.id);
              return {
                id: i.value as TimerStyleId,
                label: owned ? STYLE_SHORT[i.value as TimerStyleId] : (
                  <span className="flex items-center gap-1">
                    <Lock size={11} /> {i.price}
                  </span>
                ),
                disabled: !owned,
                title: owned ? i.name : tr('{0} — {1} من المتجر', i.name, pointsText(i.price)),
              };
            })}
          />
          <button type="button" className="ft-btn h-8! text-[12px]!" onClick={() => openModal('shop')}>
            {tr('المتجر')}
          </button>
        </Row>
        <Row title={tr('إطارات التايم كود SMPTE')} hint={tr('عدد الإطارات في الثانية لعرض HH:MM:SS:FF')}>
          <Segmented<SmpteFps>
            label={tr('إطارات SMPTE')}
            value={fps}
            onChange={setFps}
            options={([24, 25, 30, 60] as SmpteFps[]).map((f) => ({ id: f, label: <span className="ft-mono">{f}</span> }))}
          />
        </Row>
        <Row title={tr('إظهار النافذة المصغرة تلقائياً')} hint={tr('عند فتح After Effects أو Premiere أو Resolve أو CapCut')}>
          <Switch checked={autoShow} onChange={setAutoShow} label={tr('إظهار النافذة المصغرة تلقائياً')} />
        </Row>
      </Card>
    </div>
  );
}

function AlarmSection() {
  const tone = useAudioStore((s) => s.alarmTone);
  const volume = useAudioStore((s) => s.alarmVolume);
  const repeat = useAudioStore((s) => s.alarmRepeat);
  const unlockedPremium = useAudioStore((s) => s.unlockedPremium);
  const setTone = useAudioStore((s) => s.setAlarmTone);
  const setVolume = useAudioStore((s) => s.setAlarmVolume);
  const setRepeat = useAudioStore((s) => s.setAlarmRepeat);
  const pct = Math.round(volume * 100);

  useEffect(() => () => stopAlarm(), []);

  return (
    <div className="flex flex-col gap-3">
      <Card title={tr('نغمة المنبه')}>
        <div className="flex flex-col gap-1.5 py-2.5" role="radiogroup" aria-label={tr('نغمة المنبه')}>
          {ALARM_TONES.map((t) => {
            const owned = isSoundUnlocked(t.id, unlockedPremium);
            const price = itemByValue('alarm', t.id)?.price;
            return (
              <div key={t.id} className={`ft-inset flex items-center gap-3 px-3 py-2 ${tone === t.id ? 'border-accent!' : ''}`}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={tone === t.id}
                  disabled={!owned}
                  onClick={() => setTone(t.id as AlarmToneId)}
                  className="flex min-w-0 flex-1 flex-col items-start text-start disabled:opacity-50"
                >
                  <span className="flex items-center gap-1.5 text-[13px]">
                    {!owned && <Lock size={12} className="text-faint" />}
                    {t.label}
                  </span>
                  <span className="text-faint text-[11.5px]">{owned ? t.description : tr('{0} — {1} من المتجر', t.description, pointsText(price ?? 0))}</span>
                </button>
                <button type="button" className="ft-btn ft-icon-btn h-8!" aria-label={tr('استمع إلى {0}', t.label)} onClick={() => previewAlarm(t.id as AlarmToneId)}>
                  <Play size={13} strokeWidth={1.8} />
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title={tr('المستوى الآمن')}>
        <Row
          title={tr('مستوى المنبه')}
          hint={tr('محمي بضاغط وسقف ثابت ({0}% من أقصى الخرج) — لا تشويه ولا صدمة للأذن حتى على 100%', Math.round(ALARM_CEILING * 100))}
        >
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={pct}
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
            className="ft-range w-44"
            aria-label={tr('مستوى المنبه')}
            aria-valuetext={`${pct}%`}
            style={{ '--fill': `${pct}%` } as CSSProperties}
          />
          <span className="ft-mono text-muted w-10 text-[12px]">{pct}%</span>
        </Row>
        <Row title={tr('تكرار حتى الإيقاف')} hint={tr('يعيد التنبيه كل 10 ثوانٍ (بحد أقصى 10 دقائق) حتى تضغط إيقاف')}>
          <Switch checked={repeat} onChange={setRepeat} label={tr('تكرار المنبه حتى الإيقاف')} />
        </Row>
      </Card>
    </div>
  );
}

function RemindersSection() {
  const enabled = useWellbeingStore((s) => s.saveReminderEnabled);
  const interval = useWellbeingStore((s) => s.saveReminderIntervalMin ?? SAVE_REMINDER_DEFAULT_MIN);
  const setEnabled = useWellbeingStore((s) => s.setSaveReminderEnabled);
  const setInterval_ = useWellbeingStore((s) => s.setSaveReminderInterval);
  return (
    <Card>
      <Row
        title={
          <>
            {tr('تذكير الحفظ')} <span className="ft-mono" dir="ltr">Ctrl+S</span>
          </>
        }
        hint={tr('تذكير صامت لمدة 4 ثوانٍ فوق برنامج المونتاج — فقط أثناء جلسة تركيز تعمل')}
      >
        <Switch checked={enabled} onChange={setEnabled} label={tr('تذكير الحفظ')} />
      </Row>
      <Row title={tr('كل')} hint={tr('المدة بين تذكير وآخر')}>
        <Segmented<number>
          label={tr('فاصل تذكير الحفظ')}
          value={interval}
          disabled={!enabled}
          onChange={setInterval_}
          options={[10, 15, 20, 30].map((m) => ({ id: m, label: <span><span className="ft-mono">{m}</span> {tr('د')}</span> }))}
        />
      </Row>
    </Card>
  );
}

function ServerSection() {
  const companion = useSettingsStore((s) => s.companion);
  const hasKey = useSettingsStore((s) => s.hasLlmKey);
  const setCompanion = useSettingsStore((s) => s.setCompanion);
  const setHasKey = useSettingsStore((s) => s.setHasLlmKey);
  const notify = useAppStore((s) => s.notify);
  const [url, setUrl] = useState(companion.serverUrl);
  const [health, setHealth] = useState<'idle' | 'checking' | 'online' | 'offline'>('idle');
  const [keyDraft, setKeyDraft] = useState('');

  // مزامنة حالة المفتاح مع main (قد يُحذف الملف يدوياً)
  useEffect(() => {
    if (ft) void ft.secrets.has('llmApiKey').then(setHasKey);
  }, [setHasKey]);

  const saveUrl = () => {
    const normalized = normalizeServerUrl(url);
    if (!normalized) {
      notify(tr('العنوان يجب أن يكون على هذا الجهاز — مثال: http://127.0.0.1:48765'), 'warn');
      return setUrl(companion.serverUrl);
    }
    setCompanion({ serverUrl: normalized });
    setUrl(normalized);
    setHealth('idle');
  };

  const test = async () => {
    saveUrl();
    setHealth('checking');
    setHealth((await checkCompanionHealth(2500)) ? 'online' : 'offline');
  };

  const saveKey = async () => {
    const value = keyDraft.trim();
    if (!value) return;
    if (!value.startsWith('sk-ant-')) return notify(tr('هذا ليس مفتاح Claude API — المفتاح يبدأ بـ sk-ant-'), 'warn');
    if (!ft) return notify(tr('حفظ المفتاح متاح داخل تطبيق سطح المكتب فقط (مشفّر)'), 'warn');
    const res = await ft.secrets.set('llmApiKey', value);
    if (res.ok) {
      setHasKey(true);
      setKeyDraft('');
      notify(tr('حُفظ المفتاح مشفّراً على هذا الجهاز'), 'ok');
    } else notify(res.error ?? tr('تعذر حفظ المفتاح'), 'warn');
  };

  const deleteKey = async () => {
    if (ft) await ft.secrets.set('llmApiKey', null);
    setHasKey(false);
    notify(tr('حُذف مفتاح LLM'), 'info');
  };

  return (
    <div className="flex flex-col gap-3">
      <Card title={tr('الاتصال')}>
        <Row title={tr('عنوان الخادم')} hint={tr('خادم companion_hub على جهازك (Whisper المحلي + الهاتف)')}>
          <input
            className="ft-input ft-mono h-8! w-56"
            dir="ltr"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={saveUrl}
            onKeyDown={(e) => e.key === 'Enter' && saveUrl()}
            aria-label={tr('عنوان الخادم المحلي')}
          />
          <button type="button" className="ft-btn h-8! text-[12px]!" onClick={test} disabled={health === 'checking'}>
            {health === 'online' ? <Wifi size={13} className="text-ok" /> : health === 'offline' ? <WifiOff size={13} className="text-danger" /> : <Wifi size={13} />}
            {health === 'checking' ? tr('جارٍ الفحص…') : health === 'online' ? tr('متصل') : health === 'offline' ? tr('غير متاح') : tr('اختبار')}
          </button>
        </Row>
        <Row title={tr('تشغيل الخادم والاتصال تلقائياً')} hint={tr('يشغّل companion_hub في الخلفية عند فتح التطبيق (إن كانت بيئته مثبتة)')}>
          <Switch checked={companion.autoConnect} onChange={(v) => setCompanion({ autoConnect: v })} label={tr('تشغيل الخادم تلقائياً')} />
        </Row>
      </Card>

      <Card title={tr('تفريغ الصوت (Whisper)')}>
        <div className="flex flex-col gap-1.5 py-2.5" role="radiogroup" aria-label={tr('نموذج Whisper')}>
          {WHISPER_MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={companion.whisperModel === m.id}
              onClick={() => setCompanion({ whisperModel: m.id as WhisperModel })}
              className={`ft-inset flex items-center gap-3 px-3 py-2 text-start ${companion.whisperModel === m.id ? 'border-accent!' : 'hover:bg-hover'}`}
            >
              <span className="ft-mono w-32 text-[12.5px]" dir="ltr">
                {m.label}
              </span>
              <span className="text-faint text-[11.5px]">{m.hint}</span>
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5 py-2.5 text-[13px]">
          {tr('قاموسك')}
          <span className="text-faint text-[12px]">{tr('أسماء ومصطلحات يخطئ بها الإملاء. افصل بينها بمسافة، ويكتبها كما كتبتها أنت.')}</span>
          <textarea className="ft-input min-h-16 py-2!" dir="auto" maxLength={4000} value={companion.words ?? ''} onChange={(e) => setCompanion({ words: e.target.value })} aria-label={tr('قاموسك')} />
        </label>
      </Card>

      <Card title={tr('مفتاح Claude API (اختياري)')}>
        <Row
          title={tr('لتحسين ترتيب المهام من الكلام')}
          hint={tr('بدونه يعمل المحلل المحلي مجاناً. مع المفتاح يُرسل نص المهام فقط إلى Claude. يُحفظ مشفّراً بنظام Windows ولا يدخل النسخ الاحتياطية.')}
        >
          {hasKey ? (
            <>
              <span className="ft-chip text-ok!">
                <KeyRound size={12} /> {tr('محفوظ ومشفّر')}
              </span>
              <button type="button" className="ft-btn ft-btn-ghost ft-btn-danger h-8! text-[12px]!" onClick={deleteKey}>
                {tr('حذف')}
              </button>
            </>
          ) : (
            <>
              <input
                type="password"
                className="ft-input h-8! w-48"
                dir="ltr"
                placeholder="sk-ant-…"
                autoComplete="off"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void saveKey()}
                aria-label={tr('مفتاح LLM')}
              />
              <button type="button" className="ft-btn h-8! text-[12px]!" onClick={saveKey} disabled={!keyDraft.trim()}>
                {tr('حفظ')}
              </button>
            </>
          )}
        </Row>
      </Card>
    </div>
  );
}

function ShortcutsSection() {
  const enabled = useSettingsStore((s) => s.shortcutsEnabled);
  const setEnabled = useSettingsStore((s) => s.setShortcutsEnabled);
  const [status, setStatus] = useState<ShortcutStatus | null>(null);

  useEffect(() => {
    if (!ft) return;
    // الحالة بعد أن يطبّق useShortcutsBridge التغيير
    const t = setTimeout(() => void ft!.shortcuts.getStatus().then(setStatus), 150);
    return () => clearTimeout(t);
  }, [enabled]);

  const bindings = status?.bindings ?? [
    { action: 'toggle_timer', accelerator: 'Control+Alt+Shift+S', label: tr('تشغيل/إيقاف المؤقت') },
    { action: 'toggle_overlay', accelerator: 'Control+Alt+Shift+O', label: tr('إظهار/إخفاء النافذة المصغرة') },
    { action: 'open_voice', accelerator: 'Control+Alt+Shift+V', label: tr('فتح التسجيل الصوتي للمهام') },
    { action: 'move_overlay_display', accelerator: 'Control+Alt+Shift+M', label: tr('نقل النافذة المصغرة للشاشة الأخرى') },
    { action: 'open_phone_bridge', accelerator: 'Control+Alt+Shift+P', label: tr('ربط كاميرا وملفات الهاتف (QR)') },
  ];

  return (
    <Card>
      <Row title={tr('الاختصارات العالمية')} hint={tr('تعمل والتركيز داخل برنامج المونتاج. كلها على Ctrl+Alt+Shift حتى لا تتعارض مع After Effects أو Premiere.')}>
        <Switch checked={enabled} onChange={setEnabled} label={tr('تفعيل الاختصارات العالمية')} />
      </Row>
      {bindings.map((b) => {
        const failed = status?.failed.includes(b.accelerator);
        return (
          <Row key={b.action} title={b.label} hint={failed ? tr('محجوز لبرنامج آخر — لم يُسجَّل') : undefined}>
            <span className={`flex items-center gap-1 ${enabled ? '' : 'opacity-45'}`} dir="ltr">
              {b.accelerator.replace('Control', 'Ctrl').split('+').map((k) => (
                <kbd key={k} className={`ft-inset ft-mono px-1.5 py-0.5 text-[11.5px] ${failed ? 'text-danger' : ''}`}>
                  {k}
                </kbd>
              ))}
            </span>
          </Row>
        );
      })}
      {!ft && <p className="text-faint py-2 text-[11.5px]">{tr('الاختصارات العالمية تعمل داخل تطبيق سطح المكتب فقط.')}</p>}
    </Card>
  );
}

function DataSection() {
  const meta = useStorageMeta();
  const daily = useFocusStatsStore((s) => s.daily);
  const projects = useProjectStore((s) => s.projects);
  const sessionActive = useFocusLockStore((s) => s.sessionActive);
  const notify = useAppStore((s) => s.notify);
  const [busy, setBusy] = useState(false);
  const today = statsForDay(daily);
  const week = lastDaysTotals(daily, 7);
  const weekMax = Math.max(60, ...week.map((d) => d.minutes));
  const projectName = (id: string | null) => (id ? (projects.find((p) => p.id === id)?.name ?? tr('مشروع محذوف')) : tr('بدون مشروع'));
  const dayLabel = new Intl.DateTimeFormat('ar-u-nu-latn', { weekday: 'short' });

  const doExport = async () => {
    setBusy(true);
    const res = await exportBackup();
    setBusy(false);
    if (res.ok) notify(tr('صُدّرت النسخة الاحتياطية: {0}', res.path), 'ok');
    else if (res.error !== tr('أُلغي')) notify(res.error ?? tr('تعذر التصدير'), 'warn');
  };

  const doImport = async (file?: File) => {
    if (!window.confirm(tr('الاستيراد يستبدل كل بياناتك الحالية (المشاريع، المهام، النقاط، الإعدادات). هل تريد المتابعة؟'))) return;
    setBusy(true);
    const res = await importBackup(file);
    setBusy(false);
    if (!res.ok && res.error !== tr('أُلغي')) notify(res.error ?? tr('تعذر الاستيراد'), 'warn');
  };

  return (
    <div className="flex flex-col gap-3">
      <Card title={tr('تركيز اليوم لكل مشروع')}>
        {today.length === 0 ? (
          <p className="text-faint py-3 text-[12.5px]">{tr('لا جلسات مكتملة اليوم بعد.')}</p>
        ) : (
          today.map((s) => (
            <Row key={`${s.projectId}`} title={projectName(s.projectId)} hint={tr('{0} جلسة{1}', s.sessions, s.violations ? tr(' · {0} مخالفة', s.violations) : '')}>
              <span className="ft-mono text-[13px]">{Math.round(s.focusMinutes)}</span>
              <span className="text-faint text-[12px]">{tr('دقيقة')}</span>
            </Row>
          ))
        )}
        <div className="flex items-end gap-2 py-3" aria-label={tr('دقائق التركيز آخر 7 أيام')}>
          {week.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1" title={tr('{0}: {1} دقيقة', d.date, d.minutes)}>
              <span className="ft-mono text-faint text-[10.5px]">{d.minutes || ''}</span>
              <div className="bg-line relative h-16 w-full overflow-hidden rounded-sm">
                <div className="bg-accent absolute inset-x-0 bottom-0 rounded-sm" style={{ height: `${(d.minutes / weekMax) * 100}%` }} />
              </div>
              <span className="text-faint text-[10.5px]">{dayLabel.format(new Date(`${d.date}T12:00:00`))}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title={tr('الحفظ المحلي')}>
        <Row
          title={tr('ملف البيانات')}
          hint={
            meta.mode === 'file'
              ? tr('ملف JSON داخل userData — يُكتب بعد نصف ثانية من آخر تغيير، وبكتابة ذرّية مع نسخة .bak')
              : tr('معاينة المتصفح: الحفظ في localStorage')
          }
        >
          {meta.dataPath && (
            <button type="button" className="ft-btn h-8! text-[12px]!" onClick={() => void ft?.files.openPath(meta.dataPath!)} title={meta.dataPath}>
              <FolderOpen size={13} /> {tr('فتح المجلد')}
            </button>
          )}
        </Row>
        <Row title={tr('آخر حفظ')} hint={meta.error ?? undefined}>
          <span className={`text-[12px] ${meta.error ? 'text-danger' : 'text-muted'}`}>{meta.lastSavedAt ? formatDateTime(meta.lastSavedAt) : '—'}</span>
        </Row>
      </Card>

      <Card title={tr('النسخ الاحتياطي')}>
        <Row title={tr('تصدير نسخة احتياطية')} hint={tr('كل المشاريع والمهام والنقاط والإعدادات في ملف واحد (بدون مفتاح LLM)')}>
          <button type="button" className="ft-btn h-8! text-[12px]!" onClick={doExport} disabled={busy}>
            <Download size={13} /> {tr('تصدير')}
          </button>
        </Row>
        <Row title={tr('استيراد نسخة احتياطية')} hint={sessionActive ? tr('غير متاح أثناء جلسة مقفلة') : tr('يستبدل البيانات الحالية ثم يعيد تحميل الواجهة')}>
          {ft ? (
            <button type="button" className="ft-btn h-8! text-[12px]!" onClick={() => void doImport()} disabled={busy || sessionActive}>
              <Upload size={13} /> {tr('استيراد')}
            </button>
          ) : (
            <label className={`ft-btn h-8! text-[12px]! ${sessionActive ? 'pointer-events-none opacity-45' : ''}`}>
              <Upload size={13} /> {tr('استيراد')}
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void doImport(file);
                }}
              />
            </label>
          )}
        </Row>
      </Card>
    </div>
  );
}

export { TimerSection, AlarmSection, RemindersSection, ServerSection, ShortcutsSection, DataSection, Row, Card as SettingsCard, NumberField, Segmented };
