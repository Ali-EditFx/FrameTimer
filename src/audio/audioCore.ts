/**
 * نواة الصوت المشتركة لفريم تايمر.
 *  - AudioContext واحد للتطبيق كله (الأصوات المحيطية + المنبه + إشارات التنفس).
 *  - يُعلَّق تلقائياً عندما لا يوجد أي صوت فعّال ⇒ استهلاك CPU صفري وقت الصمت.
 *  - مولدات ضوضاء رياضية بحلقات سلسة (Crossfade عند نقطة الالتفاف) ⇒ صفر ملفات صوتية.
 */

let ctx: AudioContext | null = null;
const holders = new Set<string>();
let suspendTimer: ReturnType<typeof setTimeout> | null = null;

const SUSPEND_AFTER_MS = 4000;

export function getAudioContext(): AudioContext {
  if (!ctx) {
    // 'playback' = مخازن أكبر ⇒ أقل استهلاك للمعالج (لا نحتاج زمن استجابة منخفض)
    ctx = new AudioContext({ latencyHint: 'playback' });
    // سياسة التشغيل التلقائي في المتصفح: نستأنف عند أول تفاعل (Electron لا يحتاجها)
    const unlock = () => {
      if (ctx?.state === 'suspended' && holders.size > 0) void ctx.resume().catch(() => {});
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }
  return ctx;
}

/** حجز المحرك لمستخدم معيّن (قناة محيطية، منبه...). يستأنف السياق إن كان معلقاً. */
export function holdAudio(tag: string): AudioContext {
  const c = getAudioContext();
  holders.add(tag);
  if (suspendTimer) {
    clearTimeout(suspendTimer);
    suspendTimer = null;
  }
  if (c.state === 'suspended') void c.resume().catch(() => {});
  return c;
}

/** تحرير الحجز؛ عند خلو المحرك يُعلَّق بعد ثوانٍ قليلة */
export function releaseAudio(tag: string): void {
  holders.delete(tag);
  if (holders.size > 0 || !ctx || suspendTimer) return;
  suspendTimer = setTimeout(() => {
    suspendTimer = null;
    if (holders.size === 0 && ctx?.state === 'running') void ctx.suspend().catch(() => {});
  }, SUSPEND_AFTER_MS);
}

/* ============================================================
 * أدوات الأتمتة
 * ============================================================ */

/** انتقال ناعم لقيمة AudioParam انطلاقاً من قيمتها الحالية الفعلية (حتى أثناء انتقال سابق) */
export function rampParam(param: AudioParam, target: number, seconds: number, c: BaseAudioContext): void {
  const now = c.currentTime;
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(now);
  } else {
    const current = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
  }
  param.linearRampToValueAtTime(target, now + Math.max(0.005, seconds));
}

/** منحنى إدراكي لمستوى الصوت: شريط 0..1 ⇒ Gain (الأذن لوغاريتمية) */
export const perceptualGain = (v: number, exponent = 2): number => Math.pow(Math.min(1, Math.max(0, v)), exponent);

/* ============================================================
 * مولدات الضوضاء
 * ============================================================ */

export type NoiseColor = 'white' | 'pink' | 'brown';

const bufferCache = new Map<string, AudioBuffer>();

/** مولد عشوائي ببذرة (Mulberry32) ⇒ نفس الصوت في كل تشغيل وقنوات يسار/يمين مختلفة */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillNoise(out: Float32Array, color: NoiseColor, rand: () => number): void {
  if (color === 'white') {
    for (let i = 0; i < out.length; i++) out[i] = rand() * 2 - 1;
    return;
  }
  if (color === 'pink') {
    // Paul Kellet (refined) — -3dB/oct
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < out.length; i++) {
      const w = rand() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
    return;
  }
  // brown — تكامل مع تسريب (يمنع الانجراف) -6dB/oct
  let last = 0;
  for (let i = 0; i < out.length; i++) {
    const w = rand() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    out[i] = last;
  }
}

/** إزالة الانحياز DC ثم تطبيع RMS لمستوى موحد بين الألوان */
function normalizeRms(data: Float32Array, targetRms: number): void {
  let mean = 0;
  for (let i = 0; i < data.length; i++) mean += data[i];
  mean /= data.length;
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    data[i] -= mean;
    sum += data[i] * data[i];
  }
  const rms = Math.sqrt(sum / data.length) || 1;
  const k = targetRms / rms;
  for (let i = 0; i < data.length; i++) data[i] = Math.max(-1, Math.min(1, data[i] * k));
}

/**
 * يملأ قناة بطول N مع حلقة سلسة: يولّد N+F عينة ثم يمزج أول F عينة مع آخر F
 * (Equal-power crossfade) ⇒ لا «طقة» عند الالتفاف.
 */
export function makeLoopChannel(
  length: number,
  fadeLen: number,
  generate: (out: Float32Array) => void,
): Float32Array<ArrayBuffer> {
  const raw = new Float32Array(length + fadeLen);
  generate(raw);
  const out = new Float32Array(length);
  out.set(raw.subarray(0, length));
  for (let i = 0; i < fadeLen; i++) {
    const x = i / fadeLen;
    out[i] = raw[i] * Math.sin((x * Math.PI) / 2) + raw[length + i] * Math.cos((x * Math.PI) / 2);
  }
  return out;
}

/** Buffer ضوضاء ستيريو (يسار ويمين غير مترابطين ⇒ إحساس بالمساحة) بحلقة سلسة */
export function getNoiseBuffer(c: BaseAudioContext, color: NoiseColor, seconds = 6): AudioBuffer {
  const key = `${color}:${seconds}:${c.sampleRate}`;
  const cached = bufferCache.get(key);
  if (cached) return cached;

  const length = Math.floor(seconds * c.sampleRate);
  const fade = Math.floor(0.25 * c.sampleRate);
  const buffer = c.createBuffer(2, length, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const rand = seededRandom(0x9e3779b9 ^ (color.length * 7919 + ch * 104729));
    const data = makeLoopChannel(length, fade, (out) => fillNoise(out, color, rand));
    normalizeRms(data, 0.18);
    buffer.copyToChannel(data, ch);
  }
  bufferCache.set(key, buffer);
  return buffer;
}

/** Buffer مخصص مخزّن (للمطر بقطراته المحسوبة مسبقاً) */
export function getCustomBuffer(key: string, c: BaseAudioContext, build: (c: BaseAudioContext) => AudioBuffer): AudioBuffer {
  const fullKey = `${key}:${c.sampleRate}`;
  const cached = bufferCache.get(fullKey);
  if (cached) return cached;
  const buffer = build(c);
  bufferCache.set(fullKey, buffer);
  return buffer;
}

export { normalizeRms, fillNoise };
