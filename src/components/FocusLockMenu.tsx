/**
 * FocusLockMenu — زر القفل في الشريط العلوي + قائمة إعداداته:
 *  - تفعيل القفل الصارم (يعمل تلقائياً مع كل جلسة تركيز وينتهي بنهايتها).
 *  - ستارة الشاشة الثانية: تشغيل/إيقاف + الوضع (قفل كامل / برامج المونتاج فقط).
 *  - القوائم: المسموح دائماً، الحظر الفوري، كلمات المتصفح المحظورة (مع الإضافة والحذف).
 * أثناء جلسة مقفلة: كل ما يُضعف القفل معطّل (إلغاء التفعيل، الستارة، السماح، الحذف)،
 * وتبقى إضافة محظورات جديدة متاحة، والفك فقط عبر «مخرج الطوارئ».
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AppWindow, DoorOpen, KeyRound, Lock, LockOpen, MonitorX, Plus, RotateCcw, ShieldCheck, X } from 'lucide-react';
import type { OpenApp, SecondScreenMode } from '@/types/app';
import { ft } from '@/lib/bridge';
import { IconButton } from '@/components/common/IconButton';
import { useAppStore } from '@/store/useAppStore';
import { selectLocked, useFocusLockStore, type FocusList, type LockScope } from '@/store/useFocusLockStore';
import { tr } from '@/lib/i18n';

const LISTS: { id: FocusList; label: string; placeholder: string; hint: string }[] = [
  { id: 'blockedApps', label: tr('حظر فوري'), placeholder: tr('مثال: EpicGamesLauncher'), hint: tr('اسم ملف البرنامج (.exe يُضاف تلقائياً)') },
  { id: 'blockedKeywords', label: tr('مواقع المتصفح'), placeholder: tr('مثال: Shahid'), hint: tr('كلمة من عنوان تبويب المتصفح') },
  { id: 'allowedApps', label: tr('مسموح دائماً'), placeholder: tr('مثال: Photoshop'), hint: tr('برامج Adobe والمونتاج مسموحة تلقائياً') },
];

const MODES: { id: SecondScreenMode; label: string }[] = [
  { id: 'editors_only', label: tr('برامج المونتاج فقط') },
  { id: 'full_lock', label: tr('قفل كامل') },
];

const SCOPES: { id: LockScope; label: string }[] = [
  { id: 'session', label: tr('مع جلسة التركيز') },
  { id: 'always', label: tr('طول ما البرنامج مفتوح') },
];

export function Switch({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange(v: boolean): void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative h-5 w-9 shrink-0 rounded-full border transition-colors disabled:opacity-45"
      style={{
        background: checked ? 'var(--ft-accent)' : 'var(--ft-bg-well)',
        borderColor: checked ? 'transparent' : 'var(--ft-border-strong)',
      }}
    >
      <span
        className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-white transition-all"
        style={{ insetInlineStart: checked ? 'calc(100% - 17px)' : '2px' }}
      />
    </button>
  );
}

export function FocusLockMenu() {
  const armed = useFocusLockStore((s) => s.armed);
  const sessionActive = useFocusLockStore((s) => s.sessionActive);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const label = sessionActive ? tr('جلسة مقفلة الآن') : armed ? tr('القفل الصارم مفعّل') : tr('القفل الصارم');

  return (
    <div ref={ref} className="ft-no-drag relative">
      <IconButton label={label} active={armed} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {armed ? <Lock size={16} strokeWidth={1.6} className={sessionActive ? 'text-warn' : ''} /> : <LockOpen size={16} strokeWidth={1.6} />}
      </IconButton>
      {open && <LockPanel onClose={() => setOpen(false)} />}
    </div>
  );
}

function LockPanel({ onClose }: { onClose(): void }) {
  const locked = useFocusLockStore((st) => st.sessionActive);
  const inSession = useFocusLockStore(selectLocked);
  const openExit = useFocusLockStore((st) => st.openExit);
  const setNeedOpen = useFocusLockStore((st) => st.setNeedOpen);
  return (
    <div
      className="ft-glass absolute top-[calc(100%+6px)] end-0 z-40 flex max-h-[calc(100vh-70px)] w-[380px] flex-col gap-3 overflow-y-auto p-3"
      style={{ background: 'var(--ft-bg-elevated)' }}
      role="dialog"
      aria-label={tr('إعدادات القفل الصارم')}
    >
      <FocusLockSettings />
      {locked && (
        <button
          type="button"
          className="ft-btn h-9!"
          onClick={() => {
            onClose();
            setNeedOpen(true);
          }}
        >
          <KeyRound size={15} strokeWidth={1.7} />
          {tr('أحتاج شي ضروري')}
        </button>
      )}
      {inSession && (
        <button
          type="button"
          className="ft-btn ft-btn-ghost ft-btn-danger h-9!"
          onClick={() => {
            onClose();
            openExit();
          }}
        >
          <DoorOpen size={15} strokeWidth={1.7} />
          {tr('الجلسة مقفلة — مخرج الطوارئ')}
        </button>
      )}
    </div>
  );
}

/** إعدادات القفل الكاملة (التفعيل، الستارة، القوائم) — في قائمة الشريط العلوي وفي لوحة الإعدادات */
export function FocusLockSettings({ listHeight = 'max-h-32' }: { listHeight?: string }) {
  const s = useFocusLockStore();
  const notify = useAppStore((st) => st.notify);
  const [listId, setListId] = useState<FocusList>('allowedApps');
  const [openApps, setOpenApps] = useState<OpenApp[] | null>(null);
  const [draft, setDraft] = useState('');
  const locked = selectLocked(s);
  const list = LISTS.find((l) => l.id === listId)!;
  const items = s[listId];
  // داخل الجلسة: يمكن فقط تشديد القفل
  const canAdd = !locked || listId !== 'allowedApps';

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (s.addToList(listId, draft)) setDraft('');
    else notify(tr('موجود مسبقاً أو القائمة ممتلئة'), 'info');
  };

  const toggleArmed = (v: boolean) => {
    s.setArmed(v);
    notify(v ? (s.lockScope === 'always' ? tr('القفل شغّال طول ما البرنامج مفتوح') : tr('القفل الصارم سيعمل مع كل جلسة تركيز')) : tr('تم إلغاء القفل الصارم'), v ? 'warn' : 'info');
  };

  return (
    <div className="flex flex-col gap-3">
      {/* التفعيل */}
      <div className="flex items-start gap-3">
        <ShieldCheck size={18} strokeWidth={1.6} className={`mt-0.5 shrink-0 ${s.armed ? 'text-accent' : 'text-muted'}`} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[13.5px] font-semibold">{tr('القفل الصارم')}</span>
          <span className="text-faint text-[11.5px] leading-relaxed">
            {tr('يبدأ مع جلسة التركيز وينتهي بنهايتها. البرامج والمواقع المشتتة تُحظر فوراً، والخروج فقط عبر مخرج الطوارئ.')}
          </span>
        </div>
        <Switch checked={s.armed} disabled={locked} onChange={toggleArmed} label={tr('تفعيل القفل الصارم')} />
      </div>

      {/* القفل العام ووقته */}
      <div className="ft-inset flex flex-col gap-2 p-2.5">
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-[12.5px]">{tr('قفل عام')}</span>
            <span className="text-faint text-[11px] leading-relaxed">{tr('بس برامج Adobe والمونتاج ومدير الملفات والقائمة المسموحة تنفتح. غيرها يتصغّر.')}</span>
          </div>
          <Switch checked={s.strict} disabled={locked} onChange={s.setStrict} label={tr('قفل عام')} />
        </div>
        <div className="ft-segmented" role="radiogroup" aria-label={tr('وقت القفل')}>
          {SCOPES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={s.lockScope === m.id}
              data-active={s.lockScope === m.id}
              disabled={locked}
              onClick={() => s.setLockScope(m.id)}
              className="text-[12px]! disabled:opacity-45"
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* الشاشة الثانية */}
      <div className="ft-inset flex flex-col gap-2 p-2.5">
        <div className="flex items-center gap-2">
          <MonitorX size={15} strokeWidth={1.6} className="text-muted" />
          <span className="flex-1 text-[12.5px]">{tr('ستارة الشاشة الثانية')}</span>
          {locked && s.curtainDisplays > 0 && <span className="ft-chip h-5! text-[11px]!">{s.curtainDisplays} {tr('مغطاة')}</span>}
          <Switch
            checked={s.secondScreenEnabled}
            disabled={locked}
            onChange={(v) => s.setSecondScreen(v)}
            label={tr('تفعيل ستارة الشاشة الثانية')}
          />
        </div>
        <div className="ft-segmented" role="radiogroup" aria-label={tr('وضع الستارة')}>
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={s.secondScreenMode === m.id}
              data-active={s.secondScreenMode === m.id}
              disabled={locked || !s.secondScreenEnabled}
              onClick={() => s.setSecondScreen(true, m.id)}
              className="text-[12px]! disabled:opacity-45"
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* القوائم */}
      <div className="flex flex-col gap-2">
        <div className="ft-segmented" role="tablist">
          {LISTS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={listId === l.id}
              data-active={listId === l.id}
              onClick={() => setListId(l.id)}
              className="text-[12px]!"
            >
              {l.label}
              <span className="text-faint ft-mono text-[10.5px]">{s[l.id].length}</span>
            </button>
          ))}
        </div>

        <ul className={`flex ${listHeight} flex-wrap content-start gap-1.5 overflow-y-auto`} aria-label={list.label}>
          {items.map((item) => (
            <li key={item} className="ft-chip h-6! gap-1! pe-1!" dir="ltr">
              <span className="max-w-40 truncate">{item}</span>
              <button
                type="button"
                className="text-faint hover:text-fg grid h-4 w-4 place-items-center rounded disabled:hidden"
                aria-label={tr('حذف {0}', item)}
                disabled={locked}
                onClick={() => s.removeFromList(listId, item)}
              >
                <X size={11} strokeWidth={2} />
              </button>
            </li>
          ))}
          {items.length === 0 && <li className="text-faint text-[12px]">{tr('القائمة فارغة')}</li>}
        </ul>

        <form className="flex gap-1.5" onSubmit={add}>
          <input
            className="ft-input h-8! flex-1"
            placeholder={list.placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!canAdd}
            aria-label={tr('إضافة إلى {0}', list.label)}
          />
          <button type="submit" className="ft-btn ft-icon-btn" aria-label={tr('إضافة')} disabled={!canAdd || !draft.trim()}>
            <Plus size={15} strokeWidth={1.7} />
          </button>
          <button
            type="button"
            className="ft-btn ft-icon-btn text-muted"
            title={tr('استعادة القوائم الافتراضية')}
            aria-label={tr('استعادة القوائم الافتراضية')}
            disabled={locked}
            onClick={() => {
              s.resetLists();
              notify(tr('أعيدت القوائم الافتراضية'), 'info');
            }}
          >
            <RotateCcw size={14} strokeWidth={1.6} />
          </button>
        </form>
        {listId === 'allowedApps' && canAdd && ft && (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              className="ft-btn ft-btn-ghost h-8! self-start text-[12px]!"
              onClick={async () => setOpenApps(openApps ? null : ((await ft?.focusGuard.listApps()) ?? []))}
            >
              <AppWindow size={14} strokeWidth={1.7} />
              {openApps ? tr('إخفاء') : tr('اختر من البرامج المفتوحة')}
            </button>
            {openApps && (
              <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {openApps
                  .filter((a) => !items.some((x) => x.toLowerCase() === a.exe.toLowerCase()))
                  .map((a) => (
                    <li key={a.exe} className="flex items-center gap-2 text-[12px]">
                      <button type="button" className="ft-btn ft-icon-btn h-7! w-7!" aria-label={tr('اسمح لـ {0}', a.exe)} onClick={() => s.addToList('allowedApps', a.exe)}>
                        <Plus size={13} />
                      </button>
                      <span className="ft-mono shrink-0" dir="ltr">
                        {a.exe}
                      </span>
                      <span className="text-faint truncate" dir="auto">
                        {a.title}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}
        <span className="text-faint text-[11px]">{locked && !canAdd ? tr('لا يمكن السماح بجديد أثناء جلسة مقفلة') : list.hint}</span>
      </div>

    </div>
  );
}
