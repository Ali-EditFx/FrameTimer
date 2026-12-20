/**
 * تسجيل صوتي بالمايك عبر MediaRecorder + AnalyserNode للمؤشر البصري.
 * ينظف المايك وسياق الصوت تلقائياً عند الإيقاف أو إغلاق المكون.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { tr } from '@/lib/i18n';

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'error';

const MAX_RECORDING_MS = 3 * 60_000;

function pickMimeType(): string | undefined {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  return candidates.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
}

export interface VoiceRecorder {
  status: RecorderStatus;
  error: string | null;
  elapsedMs: number;
  analyser: AnalyserNode | null;
  start(): Promise<void>;
  /** يوقف التسجيل ويرجع الملف الصوتي (null إذا لم يكن هناك تسجيل) */
  stop(): Promise<Blob | null>;
  cancel(): void;
}

export function useVoiceRecorder(): VoiceRecorder {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopResolverRef = useRef<((b: Blob | null) => void) | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
    recorderRef.current = null;
    setAnalyser(null);
  }, []);

  const stop = useCallback((): Promise<Blob | null> => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') {
      cleanup();
      setStatus('idle');
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      stopResolverRef.current = resolve;
      rec.stop();
    });
  }, [cleanup]);

  const start = useCallback(async () => {
    if (recorderRef.current) return;
    setError(null);
    setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      streamRef.current = stream;

      const ctx = new AudioContext();
      const node = ctx.createAnalyser();
      node.fftSize = 128;
      node.smoothingTimeConstant = 0.75;
      ctx.createMediaStreamSource(stream).connect(node);
      ctxRef.current = ctx;
      setAnalyser(node);

      const mimeType = pickMimeType();
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = () => {
        const blob = chunksRef.current.length ? new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' }) : null;
        chunksRef.current = [];
        cleanup();
        setStatus('idle');
        stopResolverRef.current?.(blob);
        stopResolverRef.current = null;
      };
      recorderRef.current = rec;
      rec.start(250);

      const startedAt = Date.now();
      setElapsedMs(0);
      timerRef.current = setInterval(() => {
        const ms = Date.now() - startedAt;
        setElapsedMs(ms);
        if (ms >= MAX_RECORDING_MS) void stop();
      }, 200);
      setStatus('recording');
    } catch (err) {
      cleanup();
      const name = err instanceof DOMException ? err.name : '';
      setError(
        name === 'NotAllowedError'
          ? tr('تم رفض الوصول للمايكروفون')
          : name === 'NotFoundError'
            ? tr('لا يوجد مايكروفون متصل')
            : tr('تعذر تشغيل المايكروفون'),
      );
      setStatus('error');
    }
  }, [cleanup, stop]);

  const cancel = useCallback(() => {
    const rec = recorderRef.current;
    stopResolverRef.current = null;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = null;
      rec.stop();
    }
    chunksRef.current = [];
    cleanup();
    setStatus('idle');
    setElapsedMs(0);
  }, [cleanup]);

  // تحرير المايك عند إغلاق المكون
  useEffect(() => cancel, [cancel]);

  return { status, error, elapsedMs, analyser, start, stop, cancel };
}
