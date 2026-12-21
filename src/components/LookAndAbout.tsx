/** قسمين بالإعدادات: الشكل والتخصيص، وحول البرنامج (التحديث، الأعطال، الخصوصية، الحقوق). */
import { useEffect, useState } from 'react';
import { Check, ExternalLink, FolderOpen, Mail, Star } from 'lucide-react';
import { Pills } from '@/components/ui';
import { Switch } from '@/components/FocusLockMenu';
import { Row, SettingsCard as Card } from '@/components/SettingsPanel';
import { NAV } from '@/components/layout/SideNav';
import { AppLogo } from '@/components/brand/AppLogo';
import { CONTACT, CRASH_ENDPOINT, CREDIT_AR, CREDIT_EN, REPO } from '@/data/project';
import { ft } from '@/lib/bridge';
import { k, lang, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useFaithStore } from '@/store/useFaithStore';
import { useLifeStore, type ReminderId } from '@/store/useLifeStore';
import { useSystemStore } from '@/store/useSystemStore';
import { useUiStore, type Motion } from '@/store/useUiStore';

const ACCENTS = ['#ff7a45', '#f2b33d', '#5fb98a', '#2bb3a3', '#4a9eed', '#6f7dff', '#a978f0', '#e8679b', '#e05252'];

export function LookSection() {
  const ui = useUiStore();
  const go = useAppStore((s) => s.go);
  const notify = useAppStore((s) => s.notify);
  return (
    <div className="flex flex-col gap-3">
      <Card title={tr('اللون والحجم')}>
        <Row title={tr('لون التمييز')} hint={tr('فوق أي سكين تختاره')}>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" aria-pressed={!ui.accent} className={`ft-btn h-8! ${ui.accent ? '' : 'border-accent!'}`} onClick={() => ui.set({ accent: '' })}>
              {tr('لون السكين')}
            </button>
            {ACCENTS.map((c) => (
              <button key={c} type="button" aria-label={c} aria-pressed={ui.accent === c} className="grid h-8 w-8 place-items-center rounded-full transition-transform hover:scale-110" style={{ background: c }} onClick={() => ui.set({ accent: c })}>
                {ui.accent === c && <Check size={15} color="#fff" strokeWidth={3} />}
              </button>
            ))}
            <input type="color" className="h-8 w-9 cursor-pointer bg-transparent" value={ui.accent || '#ff7a45'} aria-label={tr('لون من عندك')} onChange={(e) => ui.set({ accent: e.target.value })} />
          </div>
        </Row>
        <Row title={tr('حجم الواجهة')}>
          <Pills label={tr('حجم الواجهة')} value={String(ui.zoom)} onChange={(v) => ui.set({ zoom: +v })} options={[{ id: '0.9', label: tr('صغير') }, { id: '1', label: tr('عادي') }, { id: '1.1', label: tr('كبير') }, { id: '1.2', label: tr('أكبر') }]} />
        </Row>
        <Row title={tr('الزوايا')}>
          <Pills label={tr('الزوايا')} value={String(ui.radius)} onChange={(v) => ui.set({ radius: +v })} options={[{ id: '4', label: tr('حادة') }, { id: '10', label: tr('خفيفة') }, { id: '16', label: tr('عادية') }, { id: '24', label: tr('دائرية') }]} />
        </Row>
        <Row title={tr('واجهة مرصوصة')} hint={tr('مسافات أقل ومحتوى أكثر')}>
          <Switch checked={ui.compact} onChange={(compact) => ui.set({ compact })} label={tr('واجهة مرصوصة')} />
        </Row>
        <Row title={tr('تأثير الزجاج')} hint={tr('اطفيه إذا حاسبتك ضعيفة')}>
          <Switch checked={ui.glass} onChange={(glass) => ui.set({ glass })} label={tr('تأثير الزجاج')} />
        </Row>
        <Row title={tr('الحركة')}>
          <Pills<Motion> label={tr('الحركة')} value={ui.motion} onChange={(motion) => ui.set({ motion })} options={[{ id: 'full', label: tr('كاملة') }, { id: 'calm', label: tr('هادئة') }, { id: 'off', label: tr('بدون') }]} />
        </Row>
      </Card>
      <Card title={tr('الصفحات اللي تطلع بالقائمة')}>
        <div className="flex flex-wrap gap-2 py-3">
          {NAV.map((n) => {
            const on = !ui.hidden.includes(n.id);
            return (
              <button key={n.id} type="button" aria-pressed={on} className={`ft-btn ${on ? 'border-accent! bg-accent-soft!' : 'opacity-60'}`} onClick={() => ui.togglePage(n.id)}>
                <n.Icon size={15} />
                {tr(n.label)}
              </button>
            );
          })}
        </div>
      </Card>
      <div className="flex gap-2">
        <button type="button" className="ft-btn" onClick={() => useAppStore.getState().openModal('shop')}>
          {tr('السكينات واللوغوات')}
        </button>
        <button
          type="button"
          className="ft-btn ft-btn-ghost"
          onClick={() => {
            const { set: _s, togglePage: _t, reset: _r, ...old } = useUiStore.getState();
            ui.reset();
            notify(tr('رجع الشكل الأصلي'), 'info', () => useUiStore.getState().set(old));
          }}
        >
          {tr('رجّع الشكل الأصلي')}
        </button>
        <button type="button" className="ft-btn ft-btn-ghost" onClick={() => go('settings', 'general')}>
          {tr('اللغة والألوان')}
        </button>
      </div>
    </div>
  );
}

const REMINDER_LABEL: Record<ReminderId, string> = { water: k('المي'), move: k('الحركة'), eyes: k('العين (كل 20 دقيقة تركيز)'), food: k('الأكل'), sleep: k('النوم') };

export function LifeReminders() {
  const reminders = useLifeStore((s) => s.reminders);
  const setReminder = useLifeStore((s) => s.setReminder);
  const faith = useFaithStore();
  return (
    <>
      <Card title={tr('تذكيرات يومك')}>
        {(Object.keys(REMINDER_LABEL) as ReminderId[]).map((id) => (
          <Row key={id} title={tr(REMINDER_LABEL[id])}>
            <Switch checked={reminders[id]} onChange={(v) => setReminder(id, v)} label={tr(REMINDER_LABEL[id])} />
          </Row>
        ))}
      </Card>
      <Card title={tr('الدين')}>
        <Row title={tr('قسم الدين')} hint={tr('إطفاؤه يخفي الصفحة والتذكيرات، وسجلك يبقى محفوظ')}>
          <Switch checked={faith.enabled} onChange={(enabled) => faith.set({ enabled })} label={tr('قسم الدين')} />
        </Row>
        {faith.enabled && (
          <>
            <Row title={tr('مواقيت الصلاة والأذان')}>
              <Switch checked={faith.prayersOn} onChange={(prayersOn) => faith.set({ prayersOn })} label={tr('مواقيت الصلاة والأذان')} />
            </Row>
            <Row title={tr('تذكير أذكار الصباح والمساء')}>
              <Switch checked={faith.remindAdhkar} onChange={(remindAdhkar) => faith.set({ remindAdhkar })} label={tr('تذكير أذكار الصباح والمساء')} />
            </Row>
          </>
        )}
      </Card>
    </>
  );
}

export function AutoBackupCard() {
  const dir = useSystemStore((s) => s.backupDir);
  const set = useSystemStore((s) => s.set);
  return (
    <Card title={tr('نسخة تلقائية كل يوم')}>
      <Row title={dir ? <span className="ft-mono text-[12px]" dir="ltr">{dir}</span> : tr('مطفية')} hint={tr('اختار مجلد OneDrive أو Google Drive حتى ما تضيع بياناتك إذا خربت الحاسبة. تبقى آخر 7 نسخ.')}>
        <button type="button" className="ft-btn" disabled={!ft} onClick={async () => { const d = await ft?.ai.pickFolder(); if (d) set({ backupDir: d, backupDay: '' }); }}>
          {dir ? tr('غيّر المجلد') : tr('اختار مجلد')}
        </button>
        {dir && (
          <button type="button" className="ft-btn ft-btn-ghost" onClick={() => set({ backupDir: '' })}>
            {tr('اطفيها')}
          </button>
        )}
      </Row>
    </Card>
  );
}

export function AboutSection() {
  const sys = useSystemStore();
  const notify = useAppStore((s) => s.notify);
  const [version, setVersion] = useState('');
  useEffect(() => void ft?.extras.version().then(setVersion), []);
  const open = (url: string) => window.open(url, '_blank');
  return (
    <div className="flex flex-col gap-3">
      <div className="ft-inset flex items-center gap-4 p-5">
        <AppLogo size={52} />
        <div className="flex flex-1 flex-col">
          <span className="text-[19px] font-semibold">{tr('فريم تايمر')} <span className="ft-mono text-muted text-[13px]" dir="ltr">{version && `v${version}`}</span></span>
          <span className="text-[14px]">{lang === 'ar' ? CREDIT_AR : CREDIT_EN}</span>
          <span className="text-muted text-[12.5px]">{tr('تصميم وتطوير بالتعاون مع الذكاء الصناعي Claude Opus 5.5. مجاني ومفتوح المصدر برخصة MIT.')}</span>
        </div>
        {REPO && (
          <button type="button" className="ft-btn ft-btn-primary" onClick={() => open(`https://github.com/${REPO}`)}>
            <Star size={15} />
            {tr('نجمة على GitHub')}
          </button>
        )}
      </div>
      <Card title={tr('التحديثات')}>
        <Row title={sys.update ? tr('نسخة {0} موجودة', sys.update.version) : REPO ? tr('عندك آخر نسخة معروفة') : tr('الفحص يشتغل بعد نشر البرنامج')} hint={sys.update?.notes.split('\n')[0]}>
          {sys.update ? (
            <>
              <button type="button" className="ft-btn ft-btn-primary" onClick={() => open(sys.update!.url)}>
                <ExternalLink size={14} />
                {tr('روح للتنزيل')}
              </button>
              <button type="button" className="ft-btn ft-btn-ghost" onClick={() => sys.set({ skipVersion: sys.update!.version, update: null })}>
                {tr('تخطى هالنسخة')}
              </button>
            </>
          ) : (
            <button type="button" className="ft-btn" disabled={!ft || !REPO} onClick={async () => {
              const update = await ft!.extras.checkUpdate();
              sys.set({ update });
              if (!update) notify(tr('ماكو نسخة أجدد'), 'ok');
            }}>
              {tr('افحص هسه')}
            </button>
          )}
        </Row>
      </Card>
      <Card title={tr('تواصل معي')}>
        <div className="flex flex-wrap gap-2 py-3">
          <button type="button" className="ft-btn" onClick={() => open(`mailto:${CONTACT.email}`)}>
            <Mail size={14} />
            {CONTACT.email}
          </button>
          <button type="button" className="ft-btn" onClick={() => open(CONTACT.x)}>
            <ExternalLink size={14} />X · @AliEditFX
          </button>
          <button type="button" className="ft-btn" onClick={() => open(CONTACT.instagram)}>
            <ExternalLink size={14} />Instagram · @ali15faris
          </button>
        </div>
      </Card>
      <Card title={tr('الأعطال')}>
        <Row title={tr('عدّاد الاستخدام المجهول')} hint={tr('مرة واحدة يومياً: رقم عشوائي ورقم الإصدار فقط، ليعرف المطوّر كم شخصاً يستخدم البرنامج.')}>
          <Switch checked={sys.usagePing} onChange={(usagePing) => sys.set({ usagePing })} label={tr('عدّاد الاستخدام المجهول')} />
        </Row>
        <Row title={tr('إرسال أعطال البرنامج')} hint={CRASH_ENDPOINT ? tr('نوع العطل ومكانه بالكود ورقم النسخة بس. بدون أسماء ولا ملفات ولا كلامك.') : tr('هالنسخة ما ترسل شي وحدها. العطل ينحفظ بمجلد وتكدر ترسله بيدك.')}>
          <Switch checked={sys.crashReports} onChange={(crashReports) => sys.set({ crashReports })} label={tr('إرسال أعطال البرنامج')} />
        </Row>
        <div className="flex gap-2 py-3">
          <button type="button" className="ft-btn" disabled={!ft} onClick={() => void ft?.extras.openCrashes()}>
            <FolderOpen size={14} />
            {tr('افتح مجلد الأعطال')}
          </button>
          <button type="button" className="ft-btn" disabled={!ft || !REPO} onClick={async () => { const r = await ft?.extras.draftCrash(); if (r && !r.ok) notify(r.error ?? '', 'info'); }}>
            {tr('أرسل آخر عطل بيدي')}
          </button>
        </div>
      </Card>
      <Card title={tr('خصوصيتك وحقوقك')}>
        <ul className="text-muted flex list-disc flex-col gap-1.5 py-3 ps-5 text-[13px] leading-relaxed">
          <li>{tr('مهامك وصورك ونقاطك وملفك وسوالفك كلها على حاسبتك بس. ماكو سيرفر ولا حساب.')}</li>
          <li>{tr('اللي يطلع للإنترنت: تنزيل موديل أو تلاوة إذا طلبته، فحص رقم آخر نسخة، وبلاغ العطل إذا مفعّل.')}</li>
          <li>{tr('التلفون يتصل بحاسبتك مباشرة على نفس الشبكة، والملفات ما تمر بالإنترنت.')}</li>
          <li>{tr('تكدر تصدّر بياناتك أو تمسحها بأي وقت من «البيانات والنسخ».')}</li>
          <li>{tr('الأرقام الصحية تقديرات عامة ومو بديل عن الطبيب.')}</li>
        </ul>
      </Card>
      <Card title={tr('شكراً لـ')}>
        <p className="text-muted py-3 text-[12.5px] leading-relaxed" dir="auto">
          {tr('نص المصحف: quran-json · الأذكار: حصن المسلم (Adhkar-json) · التلاوات: mp3quran.net · المواقيت: مكتبة adhan · الذكاء المحلي: llama.cpp و Qwen و Gemma · تفريغ الصوت: Whisper')}
        </p>
      </Card>
    </div>
  );
}
