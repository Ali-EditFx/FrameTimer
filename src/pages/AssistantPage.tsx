/** المساعد المحلي: تسولف وياه، يسوي مشاريع ومهام وديدلاين، ويتذكرك. */
import { useState } from 'react';
import { Brain, ListTodo, Settings2 } from 'lucide-react';
import { ChatPanel } from '@/components/ChatPanel';
import { DictateButton, joinText } from '@/components/DictateButton';
import { Card, Modal, PageHeader } from '@/components/ui';
import { sendChat } from '@/lib/aiClient';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useAssistantStore } from '@/store/useAssistantStore';

const STARTERS = [
  tr('آني على شنو مشروع هسه وشكد باقي؟'),
  tr('رايح أسبح ساعة، عدّل يومي'),
  tr('شنو باقي عليّ اليوم؟ وهل ألحق؟'),
  tr('أنا محتار ومأجل، ساعدني أبدأ بخطوة صغيرة'),
];

export function AssistantPage() {
  const memory = useAssistantStore((s) => s.memory);
  const busy = useAssistantStore((s) => s.busy);
  const go = useAppStore((s) => s.go);
  const [dump, setDump] = useState<string | null>(null);

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 p-4">
      <PageHeader title={tr('المساعد')} subtitle={tr('ذكاء محلي على حاسبتك — كلامك ما يطلع لأي مكان')}>
        <button type="button" className="ft-btn ft-btn-primary" disabled={!!busy} onClick={() => setDump('')}>
          <ListTodo size={15} />
          {tr('فرّغ راسك')}
        </button>
        <button type="button" className="ft-btn" onClick={() => go('settings', 'assistant')}>
          <Settings2 size={15} />
          {tr('إعدادات المساعد')}
        </button>
      </PageHeader>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px] gap-4">
        <section className="ft-glass flex min-h-0 flex-col p-4" aria-label={tr('المحادثة')}>
          <ChatPanel
            thread="main"
            placeholder={tr('احجيلي… مثلاً: عندي فيديو لازم يخلص الخميس')}
            empty={
              <div className="m-auto flex max-w-md flex-col items-center gap-3 text-center">
                <Brain size={30} className="text-accent" />
                <p className="text-muted text-[13.5px]">{tr('كلي عن مشروعك ومهامك وكم جلسة تحتاج كل وحدة، وأنا أرتبها بالبرنامج. تكدر تعدّل كلشي بعدين.')}</p>
                <div className="flex flex-col gap-1.5">
                  {STARTERS.map((s) => (
                    <button key={s} type="button" className="ft-chip hover:bg-hover hover:text-fg h-auto! px-3! py-1.5! text-[13px]!" disabled={!!busy} onClick={() => void sendChat('main', s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            }
          />
        </section>
        <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto">
          <Card>
            <span className="ft-section-title">{tr('شنو يكدر يسوي')}</span>
            <ul className="text-muted flex list-disc flex-col gap-1 ps-4 text-[12.5px] leading-relaxed">
              <li>{tr('يعرف مشاريعك ومهامك وخطتك ويرتب يومك')}</li>
              <li>{tr('يتحكم بالمؤقت والقفل والمي والعادات والجوائز')}</li>
              <li>{tr('يرجّع أي شي سواه إذا ما عجبك')}</li>
              <li>{tr('يسوي مشروع ومهام بعدد جلساتها، ويحط الديدلاين')}</li>
              <li>{tr('يكلك شنو باقي وهل الوقت يكفي')}</li>
              <li>{tr('يشوف الصور والملفات النصية اللي تسحبها هنا')}</li>
              <li>{tr('يقرا من المجلدات اللي تسمحله بيها بس')}</li>
              <li>{tr('يبدأ المؤقت إذا تريد')}</li>
            </ul>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <span className="ft-section-title">{tr('شنو يتذكر عنك')}</span>
              <button type="button" className="text-accent text-[12px] hover:underline" onClick={() => go('settings', 'assistant')}>
                {tr('تعديل')}
              </button>
            </div>
            {memory.length ? (
              <ul className="flex flex-col gap-1 text-[12.5px]">
                {memory.slice(-8).map((m) => (
                  <li key={m} className="truncate" dir="auto">
                    • {m}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-faint text-[12.5px]">{tr('لسه ما يعرف شي. كله عن قناتك ومشاريعك.')}</p>
            )}
          </Card>
        </aside>
      </div>
      {dump !== null && (
        <Modal label={tr('فرّغ راسك')} onClose={() => setDump(null)} width="max-w-2xl">
          <p className="text-muted text-[13.5px] leading-relaxed">{tr('احجي أو اكتب كلشي ببالك بدون ترتيب، لحد ربع ساعة. المساعد يطلع المهام ويرتب يومك، والباقي يخليه.')}</p>
          <textarea className="ft-input min-h-60 resize-none py-3! text-[15px]! leading-relaxed" dir="auto" autoFocus value={dump} aria-label={tr('فرّغ راسك')} onChange={(e) => setDump(e.target.value)} />
          <div className="flex items-center gap-2">
            <DictateButton label={tr('بالصوت')} onText={(t) => setDump((old) => joinText(old ?? '', t, '\n'))} />
            <span className="flex-1" />
            <button type="button" className="ft-btn ft-btn-primary" disabled={!dump.trim() || !!busy} onClick={() => (void sendChat('main', `${tr('هذا كل اللي ببالي، طلع المهام ورتبلي يومي:')}\n${dump}`), setDump(null))}>
              {tr('رتبها')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
