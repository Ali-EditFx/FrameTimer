/** محادثة المساعد المحلي — نفسها بصفحة المساعد وصفحة التهدئة (كل وحدة بخيط). */
import { useEffect, useRef, useState } from 'react';
import { Check, Cpu, ImagePlus, Loader2, Paperclip, Send, Square, Trash2, X } from 'lucide-react';
import { ft } from '@/lib/bridge';
import { sendChat, stopChat } from '@/lib/aiClient';
import { DictateButton, joinText } from '@/components/DictateButton';
import { ModelPicker } from '@/components/ModelDownload';
import { tr } from '@/lib/i18n';
import { useAssistantStore, type Thread } from '@/store/useAssistantStore';
import { useAppStore } from '@/store/useAppStore';
import type { AiStatus } from '@/types/app';

const MAX_TEXT_FILE = 100_000;

function useAiStatus(): [AiStatus | null, () => void] {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const busy = useAssistantStore((s) => s.busy);
  const refresh = () => void ft?.ai.status().then(setStatus);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 3000);
    return () => clearInterval(id);
  }, [busy]);
  return [status, refresh];
}

function StatusBar({ status, refresh }: { status: AiStatus | null; refresh(): void }) {
  const go = useAppStore((s) => s.go);
  const [starting, setStarting] = useState(false);
  if (!ft) return <p className="text-warn text-[12.5px]">{tr('المساعد يشتغل بس داخل البرنامج على الويندوز.')}</p>;
  if (!status) return null;
  if (!status.installed)
    return (
      <div className="flex flex-col gap-3">
        <span className="text-[16px] font-semibold">{tr('اختار عقل المساعد')}</span>
        <span className="text-muted text-[13px] leading-relaxed">{tr('ينزل مرة وحدة ويشتغل بدون إنترنت. تكدر تبدّله بعدين. لين ينزل، الأوامر المباشرة تشتغل: ضيف مهمة، ابدأ جلسة، شكد باقي.')}</span>
        <ModelPicker status={status} refresh={refresh} />
      </div>
    );
  return (
    <div className="text-muted flex items-center gap-2 text-[12px]">
      <Cpu size={13} className={status.ready ? 'text-ok' : ''} />
      <span className="truncate">
        {status.ready ? tr('{0} شغّال على حاسبتك — بدون إنترنت', status.model ?? '') : status.running || starting ? tr('دا يحمّل الموديل لكرت الشاشة…') : tr('الموديل طافي')}
      </span>
      {!status.running && !starting && (
        <button
          type="button"
          className="text-accent hover:underline"
          onClick={async () => {
            setStarting(true);
            await ft?.ai.start();
            setStarting(false);
            refresh();
          }}
        >
          {tr('شغّله')}
        </button>
      )}
      <button type="button" className="text-faint hover:text-accent shrink-0" onClick={() => go('settings', 'assistant')}>
        {tr('بدّل الموديل')}
      </button>
      {status.error && !status.running && <span className="text-danger truncate">{status.error}</span>}
    </div>
  );
}

export function ChatPanel({ thread, placeholder, empty }: { thread: Thread; placeholder: string; empty?: React.ReactNode }) {
  const messages = useAssistantStore((s) => s.threads[thread]);
  const busy = useAssistantStore((s) => s.busy);
  const work = useAssistantStore((s) => s.work);
  const autoStart = useAssistantStore((s) => s.autoStart);
  const clear = useAssistantStore((s) => s.clear);
  const notify = useAppStore((s) => s.notify);
  const [status, refresh] = useAiStatus();
  const [text, setText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // يُحمّل عند أول حرف لا عند فتح الصفحة: التحميل يزاحم كرت الشاشة فتتقطع حركة الانتقال
  const typing = !!text;
  useEffect(() => {
    if (autoStart && typing) void ft?.ai.status().then(async (s) => {
        if (!s.installed) return;
        await ft?.ai.start();
        refresh();
      });
  }, [autoStart, typing]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const addFiles = async (files: FileList | File[]) => {
    for (const f of [...files]) {
      if (f.type.startsWith('image/')) {
        const url = await new Promise<string>((res) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.readAsDataURL(f);
        });
        setImages((a) => [...a, url].slice(-4));
      } else if (f.size <= MAX_TEXT_FILE) {
        const body = await f.text();
        setText((t) => `${t}\n\n[${f.name}]\n${body}`.trim());
      } else notify(tr('الملف كبير — أكدر أقرا نصوص لحد 100 كيلو'), 'warn');
    }
  };

  const send = () => {
    if (busy) return;
    void sendChat(thread, text, images);
    setText('');
    setImages([]);
  };

  const mine = busy === thread;

  return (
    <div
      className={`flex min-h-0 flex-1 flex-col gap-3 ${over ? 'ring-accent rounded-[var(--ft-radius-card)] ring-2' : ''}`}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void addFiles(e.dataTransfer.files);
      }}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <StatusBar status={status} refresh={refresh} />
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            className="text-faint hover:text-danger flex items-center gap-1 text-[12px]"
            onClick={() => {
              const old = messages;
              clear(thread);
              notify(tr('انمسحت المحادثة'), 'info', () => useAssistantStore.setState((s) => ({ threads: { ...s.threads, [thread]: old } })));
            }}
          >
            <Trash2 size={13} />
            {tr('محادثة جديدة')}
          </button>
        )}
      </div>

      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pe-1" aria-live="polite">
        {!messages.length && empty}
        {messages.map((m) =>
          m.role === 'action' ? (
            <div key={m.id} className={`${m.error ? 'text-danger' : 'text-ok bg-ok/10'} flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-[12.5px]`}>
              {m.error ? <X size={13} /> : <Check size={13} />}
              {m.text}
            </div>
          ) : (
            <div
              key={m.id}
              dir="auto"
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap ${
                m.role === 'user' ? 'bg-accent-soft self-end' : m.error ? 'text-danger bg-well self-start' : 'bg-well self-start'
              }`}
            >
              {m.images?.map((src, i) => <img key={i} src={src} alt="" className="mb-2 max-h-40 rounded-lg" />)}
              {m.text}
            </div>
          ),
        )}
      </div>

      {mine && (
        <div className="bg-well flex flex-col gap-1.5 rounded-xl px-3.5 py-2.5" role="status">
          <span className="text-muted flex items-center gap-2 text-[13px]">
            <Loader2 size={14} className="animate-spin" />
            <span className="flex-1">{work?.label ?? tr('يفكر…')}</span>
            {work?.pct != null && <span className="ft-mono text-[12px]" dir="ltr">{work.pct}%</span>}
          </span>
          <span className="bg-hover relative h-1.5 overflow-hidden rounded-full">
            <span className={`bg-accent absolute inset-y-0 start-0 rounded-full ${work?.pct == null ? 'ft-busy w-1/3' : 'transition-[width] duration-300'}`} style={work?.pct == null ? undefined : { width: `${work.pct}%` }} />
          </span>
        </div>
      )}

      {images.length > 0 && (
        <div className="flex gap-2">
          {images.map((src, i) => (
            <span key={i} className="relative">
              <img src={src} alt="" className="h-14 w-14 rounded-lg object-cover" />
              <button type="button" className="bg-elevated absolute -top-1.5 -end-1.5 grid h-5 w-5 place-items-center rounded-full border border-line" aria-label={tr('شيل')} onClick={() => setImages((a) => a.filter((_, j) => j !== i))}>
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2">
        <button type="button" className="ft-btn ft-icon-btn h-11! w-11!" title={tr('أرفق صورة أو ملف نصي')} aria-label={tr('أرفق صورة أو ملف نصي')} onClick={() => fileRef.current?.click()}>
          {images.length ? <ImagePlus size={17} /> : <Paperclip size={17} />}
        </button>
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => (e.target.files && void addFiles(e.target.files), (e.target.value = ''))} />
        <textarea
          className="ft-input max-h-40 min-h-11 flex-1 resize-none py-2.5! text-[14px]!"
          dir="auto"
          rows={1}
          value={text}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            if (files.length) {
              e.preventDefault();
              void addFiles(files);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <DictateButton className="h-11! w-11!" onText={(t) => setText((old) => joinText(old, t))} />
        {mine ? (
          <button type="button" className="ft-btn ft-icon-btn h-11! w-11!" aria-label={tr('وقّف')} onClick={stopChat}>
            <Square size={15} />
          </button>
        ) : (
          <button type="button" className="ft-btn ft-btn-primary ft-icon-btn h-11! w-11!" aria-label={tr('دز')} disabled={!!busy || (!text.trim() && !images.length)} onClick={send}>
            <Send size={16} className="ltr:rotate-0 rtl:-scale-x-100" />
          </button>
        )}
      </div>
    </div>
  );
}
