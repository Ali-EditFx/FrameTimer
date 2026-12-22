/** اختيار موديل المساعد: ثلاث خيارات ينزل منها المستخدم اللي يناسبه. ماكو شي ينزل وحده. */
import { useEffect, useState } from 'react';
import { Check, Download, Trash2 } from 'lucide-react';
import { AI_MODELS, visionId } from '@/data/aiModels';
import { ft } from '@/lib/bridge';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import type { AiStatus } from '@/types/app';

const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`;

type Device = 'pc' | 'laptop-gpu' | 'laptop';
const DEVICES: { id: Device; label: string; pick: string }[] = [
  { id: 'pc', label: 'حاسبة مكتبية', pick: 'light' },
  { id: 'laptop-gpu', label: 'لابتوب فيه كرت شاشة', pick: 'light' },
  { id: 'laptop', label: 'لابتوب بلا كرت شاشة أو رام 8 جيجا', pick: 'tiny' },
];
/** تخمين أولي فقط: المتصفح لا يذكر أكثر من 8 جيجا، فأقل من 8 = جهاز ضعيف أكيد، والباقي يختاره المستخدم */
const guess = (): Device => (((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 8 ? 'laptop' : 'pc');

export function ModelPicker({ status, refresh }: { status: AiStatus; refresh(): void }) {
  const notify = useAppStore((s) => s.notify);
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<Device>(guess);
  const [withVision, setWithVision] = useState(false);
  const best = DEVICES.find((x) => x.id === device)!.pick;
  const d = status.download;
  const active = !!d || busy;
  useEffect(() => {
    if (!active) return;
    const id = setInterval(refresh, 700);
    return () => clearInterval(id);
  }, [active]);

  if (!status.engine) return <span className="text-warn text-[13px]">{tr('محرك الذكاء (llama-server) مو موجود بهالنسخة.')}</span>;

  const start = async (id: string) => {
    setBusy(true);
    refresh();
    let res = await ft!.ai.download(id);
    if (res.ok && withVision && AI_MODELS.some((m) => m.id === id && m.vision)) res = await ft!.ai.download(visionId(id));
    setBusy(false);
    notify(res.ok ? tr('الموديل جاهز') : (res.error ?? tr('ما نزل الموديل')), res.ok ? 'ok' : 'warn');
    refresh();
  };

  return (
    <div className="flex w-full flex-col gap-3">
    <div className="flex flex-wrap items-center gap-2 text-[13px]">
      <span className="text-muted">{tr('ما نوع جهازك؟')}</span>
      <div className="ft-segmented" role="radiogroup" aria-label={tr('ما نوع جهازك؟')}>
        {DEVICES.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={device === x.id} data-active={device === x.id} className="px-2.5 text-[12.5px]" onClick={() => setDevice(x.id)}>
            {tr(x.label)}
          </button>
        ))}
      </div>
    </div>
    <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-3">
      {AI_MODELS.map((m) => ({ ...m, recommended: m.id === best })).map((m) => {
        const have = status.have.includes(m.id);
        const mine = d?.id === m.id || d?.id === visionId(m.id);
        const sees = status.have.includes(visionId(m.id));
        return (
          <article key={m.id} className={`ft-inset ft-lift flex flex-col gap-2 p-4 text-start ${m.recommended ? 'border-accent!' : ''}`}>
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold">{tr(m.tier)}</span>
              {m.recommended && <span className="bg-accent-soft text-accent rounded-full px-2 py-0.5 text-[11.5px]">{tr('ننصح بيه')}</span>}
            </div>
            <p className="text-muted min-h-14 text-[12.5px] leading-relaxed">{tr(m.about)}</p>
            <p className="text-faint text-[12px]">
              <span dir="ltr">{m.name}</span> · {m.by} · <span dir="ltr">{gb(m.size)}</span>
              <br />
              {tr('يحتاج حوالي {0} جيجا من ذاكرة كرت الشاشة أو الرام', m.needGb)}
            </p>
            {m.vision && !mine && !have && (
              <label className="flex cursor-pointer items-start gap-2 text-[12.5px]">
                <input type="checkbox" className="accent-accent mt-1" checked={withVision} disabled={active} onChange={(e) => setWithVision(e.target.checked)} />
                <span>{tr('مع قراءة الصور والورق')} <span dir="ltr">(+{gb(m.vision.size)})</span></span>
              </label>
            )}
            {m.vision && !mine && have && !sees && (
              <button type="button" className="ft-btn" disabled={active || !ft} onClick={() => void start(visionId(m.id))}>
                <Download size={14} />
                {tr('أضف قراءة الصور')} <span dir="ltr">(+{gb(m.vision.size)})</span>
              </button>
            )}
            {m.vision && <p className="text-faint text-[12px]">{sees ? tr('يقرأ الصور والورق على جهازك.') : ''} {tr('يقرأ خط اليد الإنجليزي جيداً، أما العربي فضعيف.')}</p>}
            {mine ? (
              <div className="mt-auto flex flex-col gap-1.5">
                <progress value={d.done} max={d.total} className="ft-progress" aria-label={tr('التنزيل')} />
                <span className="flex items-center justify-between text-[12px]">
                  <span className="ft-mono" dir="ltr">
                    {gb(d.done)} / {gb(d.total)}
                  </span>
                  <button type="button" className="text-accent hover:underline" onClick={() => ft?.ai.cancelDownload()}>
                    {tr('وقّف')}
                  </button>
                </span>
              </div>
            ) : have ? (
              <div className="mt-auto flex items-center gap-2">
                <span className="text-ok flex flex-1 items-center gap-1.5 text-[13px]">
                  <Check size={15} />
                  {tr('موجود')}
                </span>
                <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn h-8! w-8!" title={tr('احذف الموديل وفضّي مكانه')} aria-label={tr('احذف الموديل وفضّي مكانه')} onClick={async () => (await ft?.ai.removeModel(m.id), refresh())}>
                  <Trash2 size={14} />
                </button>
              </div>
            ) : (
              <button type="button" className={`ft-btn mt-auto ${m.recommended ? 'ft-btn-primary' : ''}`} disabled={active || !ft} onClick={() => void start(m.id)}>
                <Download size={14} />
                {tr('نزّله')}
              </button>
            )}
          </article>
        );
      })}
    </div>
    </div>
  );
}
