/** زر مايك: تحجي عربي أو إنجليزي، والنص ينحط بالخانة حتى تعدله — ما ينحفظ شي وحده. */
import { useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import { tr } from '@/lib/i18n';
import { formatClock } from '@/lib/timeFormat';
import { CompanionOfflineError, transcribeText } from '@/services/companionClient';
import { useAppStore } from '@/store/useAppStore';

export function DictateButton({ onText, label, className = '' }: { onText(text: string): void; label?: string; className?: string }) {
  const notify = useAppStore((s) => s.notify);
  const [busy, setBusy] = useState(false);
  const recorder = useVoiceRecorder({ onAutoStop: (blob) => void write(blob) });
  const recording = recorder.status === 'recording';

  const toggle = async () => {
    if (!recording) return recorder.start();
    const blob = await recorder.stop();
    if (blob) await write(blob);
  };
  const write = async (blob: Blob) => {
    setBusy(true);
    try {
      const text = await transcribeText(blob);
      if (text) onText(text);
      else notify(tr('ما سمعت كلام واضح — قرّب المايك وجرّب مرة ثانية'), 'warn');
    } catch (err) {
      notify(err instanceof CompanionOfflineError ? tr('الصوت يحتاج الخادم المحلي — شغّله من الإعدادات') : tr('تعذر تفريغ الصوت'), 'warn');
    } finally {
      setBusy(false);
    }
  };

  const title = recorder.error ?? (busy ? tr('دا أكتب كلامك…') : recording ? tr('وقّف واكتب') : tr('احجي بدل ما تكتب'));
  return (
    <button type="button" className={`ft-btn ${label ? '' : 'ft-icon-btn'} ${recording || recorder.error ? 'text-danger!' : ''} ${className}`} title={title} aria-label={title} aria-pressed={recording} disabled={busy || recorder.status === 'requesting'} onClick={() => void toggle()}>
      {busy ? <Loader2 size={15} className="animate-spin" /> : recording ? <Square size={13} strokeWidth={2} /> : <Mic size={15} strokeWidth={1.7} />}
      {recording && label ? <span className="ft-mono" dir="ltr">{formatClock(recorder.elapsedMs)}</span> : label}
    </button>
  );
}

/** يكمل على المكتوب بدل ما يمسحه */
export const joinText = (old: string, added: string, sep = ' '): string => (old.trim() ? `${old.trimEnd()}${sep}${added}` : added);
