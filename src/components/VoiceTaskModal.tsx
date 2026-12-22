/**
 * VoiceTaskModal — «تحدث لترتيب مهامك»
 * تسجيل بالمايك (MediaRecorder + مؤشر موجات) → الخادم المحلي (Whisper) → مراجعة وتعديل المهام قبل الحفظ.
 * إذا كان الخادم مغلقاً: وضع الكتابة المباشرة مع محلل محلي يفهم اللهجة العراقية.
 */
import { useEffect, useRef, useState } from 'react';
import { Cpu, Keyboard, Loader2, Mic, Plus, RotateCcw, Square, Trash2, Wand2, X } from 'lucide-react';
import type { ParsedVoiceTask } from '@/types/app';
import { StageSelect } from '@/components/StageBadge';
import { VoiceVisualizer } from '@/components/VoiceVisualizer';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import { formatClock } from '@/lib/timeFormat';
import {
  CompanionOfflineError,
  describeWhisper,
  ensureCompanion,
  parseText,
  transcribeAndParse,
  useCompanionStore,
  waitForWhisper,
} from '@/services/companionClient';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { kindOf } from '@/store/useSpaceStore';
import { useTaskStore } from '@/store/useTaskStore';
import { homeSpace, listOf } from '@/lib/spaces';
import { tr } from '@/lib/i18n';

type Phase = 'record' | 'processing' | 'type' | 'review';

interface DraftTask extends ParsedVoiceTask {
  key: number;
}

let keySeq = 0;
const toDrafts = (tasks: ParsedVoiceTask[]): DraftTask[] => tasks.map((t) => ({ ...t, key: ++keySeq }));

interface VoiceTaskModalProps {
  open: boolean;
  onClose(): void;
}

export function VoiceTaskModal({ open, onClose }: VoiceTaskModalProps) {
  if (!open) return null;
  return <VoiceTaskModalBody onClose={onClose} />;
}

function VoiceTaskModalBody({ onClose }: { onClose(): void }) {
  // توقف التسجيل وحده عند الحد ⇒ يكمل التفريغ مثل الإيقاف اليدوي
  const autoRef = useRef<(b: Blob) => void>(() => undefined);
  const recorder = useVoiceRecorder({ onAutoStop: (b) => autoRef.current(b) });
  const project = useProjectStore(selectActiveProject);
  const createProject = useProjectStore((s) => s.createProject);
  const addTasks = useTaskStore((s) => s.addTasks);
  const notify = useAppStore((s) => s.notify);

  const [phase, setPhase] = useState<Phase>('record');
  const [info, setInfo] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [engine, setEngine] = useState<'whisper' | 'local' | undefined>();
  const [parser, setParser] = useState<'local' | 'llm' | undefined>();
  const [drafts, setDrafts] = useState<DraftTask[]>([]);
  const [newProjectName, setNewProjectName] = useState('');
  const [processingNote, setProcessingNote] = useState(tr('جاري التفريغ وترتيب المهام…'));
  const closedRef = useRef(false);
  /** المستخدم اختار الكتابة بدل انتظار تجهيز Whisper */
  const skipWaitRef = useRef(false);
  const aborted = () => closedRef.current || skipWaitRef.current;

  // تجهيز الخادم في الخلفية بمجرد فتح النافذة ⇒ جاهز عند انتهاء التسجيل
  useEffect(() => {
    closedRef.current = false;
    void ensureCompanion();
    return () => {
      closedRef.current = true;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && phase !== 'processing' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const close = () => {
    recorder.cancel();
    onClose();
  };

  /* ---------- التسجيل ---------- */

  const stopAndTranscribe = async (given?: Blob) => {
    const blob = given ?? (await recorder.stop());
    if (!blob || blob.size < 1200) {
      setInfo(tr('التسجيل قصير جداً — حاول مرة ثانية'));
      return;
    }
    setPhase('processing');
    skipWaitRef.current = false;
    try {
      setProcessingNote(tr('جاري الاتصال بالخادم المحلي…'));
      const health = await ensureCompanion();
      if (!health) throw new CompanionOfflineError();
      const wanted = useSettingsStore.getState().companion.whisperModel;
      if (!health.whisper?.loaded || health.whisper.model !== wanted) {
        const ready = await waitForWhisper(wanted, setProcessingNote, aborted);
        if (aborted()) return;
        if (!ready) throw new Error(tr('نموذج Whisper لم يجهز — تأكد من الاتصال بالإنترنت لأول تنزيل'));
      }
      setProcessingNote(tr('جاري التفريغ وترتيب المهام…'));
      const result = await transcribeAndParse(blob);
      if (aborted()) return;
      setTranscript(result.text);
      setEngine(result.engine);
      setParser(result.parser);
      setDrafts(toDrafts(result.tasks));
      setInfo(result.tasks.length ? null : tr('لم أستخرج مهاماً واضحة — عدّل النص واضغط «إعادة التحليل»'));
      setPhase('review');
    } catch (err) {
      setInfo(
        err instanceof CompanionOfflineError
          ? tr('تعذر تشغيل الخادم المحلي (Whisper) — اكتب مهامك هنا وسأرتبها محلياً. للتشخيص: نافذة «ربط الهاتف»')
          : tr('تعذر التفريغ: {0}', err instanceof Error ? err.message : String(err)),
      );
      setPhase('type');
    }
  };
  autoRef.current = (b) => void stopAndTranscribe(b);

  /* ---------- الكتابة / إعادة التحليل ---------- */

  const analyzeText = async (text: string) => {
    if (!text.trim()) return;
    setPhase('processing');
    const result = await parseText(text);
    setTranscript(text);
    setEngine(result.engine);
    setParser(result.parser);
    setDrafts(toDrafts(result.tasks));
    setInfo(result.tasks.length ? null : tr('لم أستخرج مهاماً — جرّب فصل المهام بفاصلة أو سطر جديد'));
    setPhase('review');
  };

  /* ---------- المراجعة ---------- */

  const updateDraft = (key: number, patch: Partial<ParsedVoiceTask>) =>
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const save = () => {
    const valid = drafts.filter((d) => d.title.trim());
    if (!valid.length) return;
    const target = project ?? (newProjectName.trim() ? createProject(newProjectName.trim(), 'unknown', kindOf(homeSpace()), homeSpace().id) : listOf(homeSpace()));
    const created = addTasks(
      valid.map((d) => ({
        projectId: target.id,
        title: d.title,
        stage: d.stage,
        estimatedMinutes: d.estimatedMinutes,
        source: 'voice' as const,
      })),
    );
    notify(tr('أضيفت {0} مهام إلى «{1}»', created.length, target.name), 'ok');
    onClose();
  };

  const recording = recorder.status === 'recording';

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-6"
      style={{ top: 'var(--ft-titlebar-h)' }}
      onMouseDown={(e) => e.target === e.currentTarget && phase !== 'processing' && close()}
    >
      <div role="dialog" aria-modal="true" aria-label={tr('تحدث لترتيب مهامك')} className="ft-glass flex max-h-full w-full max-w-2xl flex-col gap-4 overflow-hidden p-5" style={{ background: 'var(--ft-bg-elevated)' }}>
        {/* الرأس */}
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <h2 className="text-[16px] font-semibold">{tr('تحدث لترتيب مهامك')}</h2>
            <span className="text-faint text-[12px]">
              {project ? tr('المشروع: {0}', project.name) : tr('بدون مشروع نشط — سيُنشأ مشروع جديد عند الحفظ')}
            </span>
          </div>
          <div className="flex-1" />
          <WhisperChip />
          <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('إغلاق')} onClick={close} disabled={phase === 'processing'}>
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        {info && <p className="text-warn ft-inset px-3 py-2 text-[12.5px]">{info}</p>}

        {/* التسجيل */}
        {phase === 'record' && (
          <div className="flex flex-col items-center gap-4 py-2">
            <p className="text-muted text-center text-[13px] leading-relaxed">
              {tr('احكِ مهامك بشكل طبيعي — مثال: «أول شي أتتبع اللقطة الثالثة، وبعدين أسوي المكساج نص ساعة، وراها التلوين»')}
            </p>
            <div className="w-full rounded-md border border-line bg-well px-4 py-3">
              <VoiceVisualizer analyser={recorder.analyser} />
            </div>
            <span className="ft-mono text-muted text-[13px]" dir="ltr">
              {formatClock(recorder.elapsedMs)}
            </span>
            {recording ? (
              <button type="button" className="ft-btn ft-btn-primary h-12! min-w-44 text-[14px]!" onClick={() => void stopAndTranscribe()}>
                <Square size={15} strokeWidth={2} />
                {tr('إنهاء وتحليل')}
              </button>
            ) : (
              <button
                type="button"
                className="ft-btn ft-btn-primary h-12! min-w-44 text-[14px]!"
                onClick={() => void recorder.start()}
                disabled={recorder.status === 'requesting'}
              >
                {recorder.status === 'requesting' ? <Loader2 size={16} className="animate-spin" /> : <Mic size={16} strokeWidth={1.8} />}
                {tr('ابدأ التسجيل')}
              </button>
            )}
            {recorder.error && <span className="text-danger text-[12.5px]">{recorder.error}</span>}
            <button
              type="button"
              className="text-faint hover:text-muted flex items-center gap-1.5 text-[12.5px]"
              onClick={() => {
                recorder.cancel();
                setPhase('type');
              }}
            >
              <Keyboard size={14} strokeWidth={1.6} />
              {tr('أو اكتب مهامك بدل الصوت')}
            </button>
          </div>
        )}

        {/* المعالجة */}
        {phase === 'processing' && (
          <div className="text-muted flex flex-col items-center gap-3 py-10 text-[13px]">
            <Loader2 size={26} strokeWidth={1.5} className="text-accent animate-spin" />
            {processingNote}
            {processingNote !== tr('جاري التفريغ وترتيب المهام…') && (
              <button
                type="button"
                className="text-faint hover:text-muted mt-1 flex items-center gap-1.5 text-[12.5px]"
                onClick={() => {
                  skipWaitRef.current = true;
                  setInfo(tr('يمكنك كتابة مهامك الآن — Whisper يكمل التجهيز في الخلفية'));
                  setPhase('type');
                }}
              >
                <Keyboard size={14} strokeWidth={1.6} />
                {tr('اكتب مهامك بدل الانتظار')}
              </button>
            )}
          </div>
        )}

        {/* الكتابة */}
        {phase === 'type' && (
          <div className="flex flex-col gap-3">
            <textarea
              autoFocus
              className="ft-input h-36! resize-none py-2 leading-relaxed"
              placeholder={tr('اكتب كل مهمة بسطر، أو بجملة متصلة:\nأول شي أقطع المقابلة، وبعدين أنظف الصوت 30 دقيقة، وراها التلوين')}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.ctrlKey && void analyzeText(transcript)}
            />
            <div className="flex items-center justify-between">
              <button type="button" className="ft-btn ft-btn-ghost text-muted" onClick={() => setPhase('record')}>
                <Mic size={14} strokeWidth={1.6} />
                {tr('رجوع للتسجيل')}
              </button>
              <button type="button" className="ft-btn ft-btn-primary" disabled={!transcript.trim()} onClick={() => void analyzeText(transcript)}>
                <Wand2 size={15} strokeWidth={1.7} />
                {tr('رتّب المهام')}
              </button>
            </div>
          </div>
        )}

        {/* المراجعة */}
        {phase === 'review' && (
          <div className="flex min-h-0 flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="ft-section-title">{tr('النص (')}{engineLabel(engine, parser)})</span>
                <button type="button" className="text-faint hover:text-muted flex items-center gap-1 text-[12px]" onClick={() => void analyzeText(transcript)}>
                  <RotateCcw size={12} strokeWidth={1.7} />
                  {tr('إعادة التحليل')}
                </button>
              </div>
              <textarea className="ft-input h-16! resize-none py-1.5 text-[12.5px] leading-relaxed" value={transcript} onChange={(e) => setTranscript(e.target.value)} />
            </div>

            <div className="flex min-h-0 flex-col gap-1.5">
              <span className="ft-section-title">{tr('المهام المقترحة — عدّلها قبل الحفظ')}</span>
              <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pe-1">
                {drafts.map((d) => (
                  <li key={d.key} className="flex items-center gap-2">
                    <input className="ft-input flex-1" value={d.title} onChange={(e) => updateDraft(d.key, { title: e.target.value })} aria-label={tr('عنوان المهمة')} />
                    <StageSelect value={d.stage} onChange={(stage) => updateDraft(d.key, { stage })} />
                    <input
                      className="ft-input ft-mono w-16! text-center"
                      type="number"
                      min={1}
                      max={600}
                      placeholder={tr('د')}
                      value={d.estimatedMinutes ?? ''}
                      onChange={(e) => updateDraft(d.key, { estimatedMinutes: e.target.value ? Number(e.target.value) : undefined })}
                      aria-label={tr('المدة التقديرية')}
                    />
                    <button
                      type="button"
                      className="text-faint hover:text-danger grid h-8 w-8 shrink-0 place-items-center rounded hover:bg-hover"
                      aria-label={tr('حذف')}
                      onClick={() => setDrafts((list) => list.filter((x) => x.key !== d.key))}
                    >
                      <Trash2 size={14} strokeWidth={1.6} />
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="text-faint hover:text-muted flex items-center gap-1 self-start text-[12.5px]"
                onClick={() => setDrafts((list) => [...list, ...toDrafts([{ title: '', stage: 'rough_cut' }])])}
              >
                <Plus size={13} strokeWidth={1.7} />
                {tr('مهمة')}
              </button>
            </div>

            <div className="flex items-center gap-2 border-t border-line pt-3">
              {!project && (
                <input
                  className="ft-input max-w-56"
                  placeholder={tr('اسم المشروع الجديد')}
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                />
              )}
              <div className="flex-1" />
              <button type="button" className="ft-btn ft-btn-ghost" onClick={() => setPhase('record')}>
                {tr('تسجيل جديد')}
              </button>
              <button type="button" className="ft-btn ft-btn-primary" disabled={!drafts.some((d) => d.title.trim())} onClick={save}>
                {tr('حفظ')} {drafts.filter((d) => d.title.trim()).length} {tr('مهام')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** من فرّغ ومن رتّب */
function engineLabel(engine?: 'whisper' | 'local', parser?: 'local' | 'llm'): string {
  if (parser === 'llm') return engine === 'whisper' ? 'Whisper + Claude' : 'Claude';
  return engine === 'whisper' ? 'Whisper' : tr('محلل محلي');
}

/** حالة الخادم: Whisper على الكرت/المعالج، تحميل النموذج، أو مغلق (الكتابة تبقى متاحة) */
function WhisperChip() {
  const status = useCompanionStore((s) => s.status);
  const health = useCompanionStore((s) => s.health);
  const launching = useCompanionStore((s) => s.launch.state === 'launching');
  const loading = !!health?.whisper?.loading || launching;
  const text =
    status === 'online'
      ? (describeWhisper(health) ?? tr('الخادم متصل'))
      : launching
        ? tr('جاري تشغيل الخادم…')
        : tr('الخادم مغلق — الكتابة متاحة');
  return (
    <span className={`ft-chip me-1 text-[11px]! ${status === 'online' && !loading ? 'text-ok!' : ''}`} title="companion_hub">
      {loading ? <Loader2 size={11} className="animate-spin" /> : <Cpu size={11} />}
      {text}
    </span>
  );
}
