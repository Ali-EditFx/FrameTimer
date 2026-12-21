/** صفحة الإعدادات: أقسام جانبية، كل تغيير ينحفظ وحده. */
import { useEffect, useState } from 'react';
import { AlarmClock, Brain, Info, Palette, Coffee, Database, ExternalLink, Keyboard, Plus, Save, Server, Settings2, ShieldCheck, Timer, Trash2 } from 'lucide-react';
import { PageHeader, Pills } from '@/components/ui';
import { useUiStore } from '@/store/useUiStore';
import { useLifeStore } from '@/store/useLifeStore';
import { Switch } from '@/components/FocusLockMenu';
import {
  AlarmSection,
  DataSection,
  NumberField,
  RemindersSection,
  Row,
  ServerSection,
  SettingsCard as Card,
  ShortcutsSection,
  TimerSection,
} from '@/components/SettingsPanel';
import { FocusLockSettings } from '@/components/FocusLockMenu';
import { DEFAULT_ACTIVITIES, type BreakActivity } from '@/data/breakActivities';
import { lang, tr, type Lang } from '@/lib/i18n';
import { switchLang } from '@/lib/switchLang';
import { useAppStore, type SettingsSection } from '@/store/useAppStore';
import { useGamificationStore } from '@/store/useGamificationStore';
import { selectSpace, useProjectStore } from '@/store/useProjectStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';
import { useAssistantStore } from '@/store/useAssistantStore';
import { ModelPicker } from '@/components/ModelDownload';
import { AboutSection, AutoBackupCard, LifeReminders, LookSection } from '@/components/LookAndAbout';
import { ft } from '@/lib/bridge';
import type { AiStatus } from '@/types/app';
import type { SpaceKind } from '@/types/app';

const SECTIONS: Array<{ id: SettingsSection; label: string; Icon: typeof Timer }> = [
  { id: 'general', label: tr('عام'), Icon: Settings2 },
  { id: 'look', label: tr('الشكل والتخصيص'), Icon: Palette },
  { id: 'assistant', label: tr('المساعد'), Icon: Brain },
  { id: 'timer', label: tr('المؤقت'), Icon: Timer },
  { id: 'breaks', label: tr('تمارين الاستراحة'), Icon: Coffee },
  { id: 'alarm', label: tr('المنبه'), Icon: AlarmClock },
  { id: 'lock', label: tr('القفل الصارم'), Icon: ShieldCheck },
  { id: 'reminders', label: tr('التذكيرات'), Icon: Save },
  { id: 'server', label: tr('الخادم المحلي'), Icon: Server },
  { id: 'shortcuts', label: tr('الاختصارات'), Icon: Keyboard },
  { id: 'data', label: tr('البيانات والنسخ'), Icon: Database },
  { id: 'about', label: tr('حول البرنامج'), Icon: Info },
];

function GeneralSection() {
  const skin = useGamificationStore((s) => s.equipped.skin);
  const equip = useGamificationStore((s) => s.equip);
  const space = useProjectStore(selectSpace);
  const setSpace = useProjectStore((s) => s.setSpace);
  const workHours = useProjectStore((s) => s.workHoursPerDay);
  const setWorkHours = useProjectStore((s) => s.setWorkHours);
  const askEnergy = useWellbeingStore((s) => s.askEnergyDaily);
  const setAskEnergy = useWellbeingStore((s) => s.setAskEnergyDaily);
  const askSleep = useWellbeingStore((s) => s.askSleep);
  const setAskSleep = useWellbeingStore((s) => s.setAskSleep);
  const light = skin === 'paper';
  return (
    <div className="flex flex-col gap-3">
      <Card title={tr('الشكل واللغة')}>
        <Row title={tr('اللغة')} hint={tr('الواجهة تنعاد تحميلها والمؤقت يكمل من نفس الثانية')}>
          <Pills<Lang>
            label={tr('اللغة')}
            value={lang}
            onChange={(v) => void switchLang(v)}
            options={[
              { id: 'ar', label: 'عربي' },
              { id: 'en', label: 'English' },
            ]}
          />
        </Row>
        <Row title={tr('الألوان')}>
          <Pills<'dark' | 'light'>
            label={tr('الألوان')}
            value={light ? 'light' : 'dark'}
            onChange={(v) => equip(v === 'light' ? 'skin_paper' : 'skin_ember')}
            options={[
              { id: 'dark', label: tr('داكن') },
              { id: 'light', label: tr('فاتح') },
            ]}
          />
        </Row>
        <Row title={tr('أسئلة البداية')} hint={tr('تُعيد عرض أسئلة البداية (العمر والوزن والطول والنوم…). مهامك وخططك تبقى كما هي.')}>
          <button type="button" className="ft-btn" onClick={() => useLifeStore.setState({ onboarded: false })}>
            {tr('اعرضها مرة أخرى')}
          </button>
        </Row>
        <Row title={tr('جولة في البرنامج')} hint={tr('تمرّ على أقسام البرنامج وتشرح كل قسم باختصار.')}>
          <button type="button" className="ft-btn" onClick={() => useUiStore.getState().set({ touring: true })}>
            {tr('ابدأ الجولة')}
          </button>
        </Row>
      </Card>
      <Card title={tr('الشغل')}>
        <Row title={tr('نوع الشغل الحالي')} hint={tr('مونتاج = مراحل المونتاج. يومي = مهام عادية للحياة والدراسة.')}>
          <Pills<SpaceKind>
            label={tr('نوع الشغل')}
            value={space}
            onChange={setSpace}
            options={[
              { id: 'edit', label: tr('مونتاج') },
              { id: 'life', label: tr('يومي') },
            ]}
          />
        </Row>
        <Row title={tr('كم ساعة تشتغل باليوم عادةً؟')} hint={tr('حتى نحسب إذا الوقت يكفي لين الديدلاين')}>
          <NumberField value={workHours} min={1} max={16} suffix={tr('ساعة')} label={tr('ساعات الشغل باليوم')} onCommit={setWorkHours} />
        </Row>
        <Row title={tr('اسألني عن طاقتي كل يوم')} hint={tr('سؤال واحد أول ما تفتح البرنامج')}>
          <Switch checked={askEnergy} onChange={setAskEnergy} label={tr('اسألني عن طاقتي كل يوم')} />
        </Row>
        <Row title={tr('اسألني شوكت نمت وكعدت')} hint={tr('حتى نحسب يومك من كعدتك، حتى لو نومك متلخبط')}>
          <Switch checked={askSleep} onChange={setAskSleep} label={tr('اسألني شوكت نمت وكعدت')} />
        </Row>
      </Card>
    </div>
  );
}

function AssistantSection() {
  const autoStart = useAssistantStore((s) => s.autoStart);
  const folders = useAssistantStore((s) => s.folders);
  const memory = useAssistantStore((s) => s.memory);
  const modelPath = useAssistantStore((s) => s.modelPath);
  const { setAutoStart, setFolders, setMemory, setModelPath } = useAssistantStore.getState();
  const [models, setModels] = useState<Array<{ path: string; name: string; sizeGb: number }>>([]);
  useEffect(() => void ft?.ai.listModels().then(setModels), []);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const refresh = () => void ft?.ai.status().then(setStatus);
  useEffect(refresh, []);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted text-[13px] leading-relaxed">
        {tr('المساعد يشتغل بالكامل على حاسبتك (llama.cpp + موديل مفتوح المصدر). كلامك وملفاتك ما تطلع للإنترنت.')}
      </p>
      <Card title={tr('الموديل')}>
        <Row title={status?.model ?? tr('ماكو موديل')} hint={status?.ready ? tr('شغّال') : status?.installed ? tr('طافي — يشتغل أول ما تسولف وياه') : tr('اختار واحد من جوه')}>
          {status?.running ? (
            <button type="button" className="ft-btn" onClick={async () => (await ft?.ai.stop(), refresh())}>
              {tr('طفّيه وفضّي كرت الشاشة')}
            </button>
          ) : (
            <button type="button" className="ft-btn" disabled={!status?.installed || busy} onClick={async () => (setBusy(true), await ft?.ai.start(), setBusy(false), refresh())}>
              {busy ? tr('دا يحمّل…') : tr('شغّله')}
            </button>
          )}
        </Row>
        {status && (
          <div className="border-line border-b py-3">
            <ModelPicker status={status} refresh={() => (refresh(), void ft?.ai.listModels().then(setModels))} />
          </div>
        )}
        <Row title={tr('أي موديل؟')} hint={tr('التلقائي ياخذ أقوى واحد نزّلته. وتكدر تختار أي موديل GGUF عندك (LM Studio مثلاً).')}>
          <select className="ft-input w-72!" value={modelPath} aria-label={tr('أي موديل؟')} onChange={(e) => (setModelPath(e.target.value), setTimeout(refresh, 300))}>
            <option value="">{tr('تلقائي (الأقوى)')}</option>
            {models.map((m) => (
              <option key={m.path} value={m.path}>
                {m.name} · {m.sizeGb} GB
              </option>
            ))}
          </select>
          <button type="button" className="ft-btn" disabled={!ft} onClick={async () => {
            const p = await ft?.ai.pickModel();
            if (!p) return;
            setModels((await ft?.ai.listModels()) ?? []);
            setModelPath(p);
            setTimeout(refresh, 300);
          }}>
            {tr('موديل من جهازي…')}
          </button>
        </Row>
        <p className="text-faint py-2 text-[12px] leading-relaxed">{tr('تنبيه: الموديلات التي تضيفها بنفسك غير مجرّبة مع البرنامج، وقد لا تفهم الأوامر أو تعطي إجابات غير مناسبة. نحن غير مسؤولين عن أي نتيجة من موديل لم نوفّره.')}</p>
        <Row title={tr('شغّله تلقائياً')} hint={tr('أول ما تفتح المساعد أو التهدئة. يطفى وحده وقت اللعب.')}>
          <Switch checked={autoStart} onChange={setAutoStart} label={tr('شغّله تلقائياً')} />
        </Row>
      </Card>
      <Card title={tr('المجلدات اللي يكدر يقراها')}>
        {folders.map((f) => (
          <Row key={f} title={<span className="ft-mono text-[12px]" dir="ltr">{f}</span>}>
            <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('حذف')} onClick={() => setFolders(folders.filter((x) => x !== f))}>
              <Trash2 size={14} />
            </button>
          </Row>
        ))}
        <div className="flex items-center gap-2 py-2.5">
          <span className="text-faint flex-1 text-[12px]">{tr('يقرا بس — ما يمسح ولا يغيّر ولا يشغّل شي.')}</span>
          <button
            type="button"
            className="ft-btn"
            disabled={!ft}
            onClick={async () => {
              const dir = await ft?.ai.pickFolder();
              if (dir && !folders.includes(dir)) setFolders([...folders, dir]);
            }}
          >
            <Plus size={15} />
            {tr('ضيف مجلد')}
          </button>
        </div>
      </Card>
      <Card title={tr('شنو يتذكر عنك')}>
        {memory.map((m, i) => (
          <div key={i} className="flex items-center gap-2 border-b border-line py-2 last:border-b-0">
            <input className="ft-input h-8! flex-1" dir="auto" value={m} aria-label={tr('ذكرى')} onChange={(e) => setMemory(memory.map((x, j) => (j === i ? e.target.value : x)))} />
            <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('حذف')} onClick={() => setMemory(memory.filter((_, j) => j !== i))}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <div className="flex gap-2 py-2.5">
          <input className="ft-input flex-1" dir="auto" value={note} placeholder={tr('مثلاً: أشتغل أحسن بالليل')} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && note.trim() && (setMemory([...memory, note]), setNote(''))} />
          <button type="button" className="ft-btn" disabled={!note.trim()} onClick={() => (setMemory([...memory, note]), setNote(''))}>
            <Plus size={15} />
            {tr('إضافة')}
          </button>
        </div>
      </Card>
    </div>
  );
}

const SOURCES = [
  { label: tr('استراحات قصيرة ترفع النشاط وتقلل التعب (2022)'), url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9432722/' },
  { label: tr('الاستراحات الثابتة أحسن للتركيز والمزاج (2023)'), url: 'https://pubmed.ncbi.nlm.nih.gov/36859717/' },
  { label: tr('دراسة 2025 عن البومودورو والتعب'), url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12292963/' },
];

function BreaksSection() {
  const list = useWellbeingStore((s) => s.activities);
  const setList = useWellbeingStore((s) => s.setActivities);
  const patch = (id: string, p: Partial<BreakActivity>) => setList(list.map((a) => (a.id === id ? { ...a, ...p } : a)));
  const [draft, setDraft] = useState('');

  const add = () => {
    const title = draft.trim();
    if (!title) return;
    setList([...list, { id: `a_${Date.now().toString(36)}`, title, how: '', seconds: 60, when: 'short', enabled: true }]);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted text-[13px] leading-relaxed">
        {tr('بكل استراحة يطلعلك تمرين واحد من هذني. الاستراحات القصيرة (5–10 دقائق) ترفع النشاط وتقلل التعب، بس ما تزيد الإنتاج بحد ذاتها — فلا تحس بذنب إذا ارتحت.')}
      </p>
      <Card title={tr('التمارين')}>
        {list.map((a) => (
          <div key={a.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
            <Switch checked={a.enabled} onChange={(v) => patch(a.id, { enabled: v })} label={tr(a.title)} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <input className="ft-input h-8!" value={tr(a.title)} aria-label={tr('اسم التمرين')} onChange={(e) => patch(a.id, { title: e.target.value })} />
              <input className="ft-input h-8! text-[12px]!" value={tr(a.how)} placeholder={tr('شلون؟ (اختياري)')} aria-label={tr('طريقة التمرين')} onChange={(e) => patch(a.id, { how: e.target.value })} />
            </div>
            <select className="ft-input h-8! w-auto!" value={a.when} aria-label={tr('متى؟')} onChange={(e) => patch(a.id, { when: e.target.value as BreakActivity['when'] })}>
              <option value="short">{tr('قصيرة')}</option>
              <option value="long">{tr('طويلة')}</option>
            </select>
            <NumberField value={a.seconds} min={10} max={1800} suffix={tr('ث')} label={tr('المدة بالثواني')} onCommit={(v) => patch(a.id, { seconds: v })} />
            <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('حذف')} onClick={() => setList(list.filter((x) => x.id !== a.id))}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <div className="flex gap-2 py-2.5">
          <input className="ft-input flex-1" value={draft} placeholder={tr('تمرين جديد…')} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button type="button" className="ft-btn" onClick={add} disabled={!draft.trim()}>
            <Plus size={15} />
            {tr('إضافة')}
          </button>
          <button type="button" className="ft-btn ft-btn-ghost" onClick={() => setList(DEFAULT_ACTIVITIES)}>
            {tr('رجّع الأصلية')}
          </button>
        </div>
      </Card>
      <Card title={tr('المصادر')}>
        <ul className="flex flex-col gap-1.5 py-2.5 text-[12.5px]">
          {SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer" className="text-accent inline-flex items-center gap-1.5 hover:underline">
                <ExternalLink size={12} />
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const section = useAppStore((s) => s.settingsSection);
  const setSection = useAppStore((s) => s.setSettingsSection);
  const current = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0];

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 p-4">
      <PageHeader title={tr('الإعدادات')} subtitle={tr('تنحفظ التغييرات وحدها')} />
      <div className="flex min-h-0 flex-1 gap-4">
        <nav className="ft-glass flex w-52 shrink-0 flex-col gap-0.5 overflow-y-auto p-2" aria-label={tr('أقسام الإعدادات')}>
          {SECTIONS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={current.id === id ? 'page' : undefined}
              onClick={() => setSection(id)}
              className={`flex h-10 shrink-0 items-center gap-2.5 rounded-[var(--ft-radius-control)] px-3 text-[13.5px] ${
                current.id === id ? 'bg-accent-soft text-fg' : 'text-muted hover:bg-hover hover:text-fg'
              }`}
            >
              <Icon size={16} strokeWidth={1.6} className={current.id === id ? 'text-accent' : ''} />
              {label}
            </button>
          ))}
        </nav>
        <section className="ft-glass min-h-0 flex-1 overflow-y-auto p-5" aria-label={current.label}>
          <div className="mx-auto max-w-3xl">
            {current.id === 'general' && <GeneralSection />}
            {current.id === 'look' && <LookSection />}
            {current.id === 'about' && <AboutSection />}
            {current.id === 'assistant' && <AssistantSection />}
            {current.id === 'timer' && <TimerSection />}
            {current.id === 'breaks' && <BreaksSection />}
            {current.id === 'alarm' && <AlarmSection />}
            {current.id === 'lock' && <FocusLockSettings listHeight="max-h-56" />}
            {current.id === 'reminders' && (
              <div className="flex flex-col gap-3">
                <LifeReminders />
                <RemindersSection />
              </div>
            )}
            {current.id === 'server' && <ServerSection />}
            {current.id === 'shortcuts' && <ShortcutsSection />}
            {current.id === 'data' && (
              <div className="flex flex-col gap-3">
                <AutoBackupCard />
                <DataSection />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
