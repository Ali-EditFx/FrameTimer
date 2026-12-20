/** اختيار موديل المساعد: ثلاث خيارات ينزل منها المستخدم اللي يناسبه. ماكو شي ينزل وحده. */
import { useEffect, useState } from 'react';
import { Check, Download, Trash2 } from 'lucide-react';
import { AI_MODELS } from '@/data/aiModels';
import { ft } from '@/lib/bridge';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import type { AiStatus } from '@/types/app';

const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`;

export function ModelPicker({ status, refresh }: { status: AiStatus; refresh(): void }) {
  const notify = useAppStore((s) => s.notify);
  const [busy, setBusy] = useState(false);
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
    const res = await ft!.ai.download(id);
    setBusy(false);
    notify(res.ok ? tr('الموديل جاهز') : (res.error ?? tr('ما نزل الموديل')), res.ok ? 'ok' : 'warn');
    refresh();
  };

  return (
    <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-3">
      {AI_MODELS.map((m) => {
        const have = status.have.includes(m.id);
        const mine = d?.id === m.id;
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
              {tr('يحتاج حوالي {0} جيجا من ذاكرة كرت الشاشة', m.needGb)}
            </p>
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
  );
}
