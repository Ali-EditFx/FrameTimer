/**
 * محرك الأصوات المحيطية.
 *
 *  - أصوات الطبيعة والأماكن: تسجيلات حقيقية عالية الجودة (public/sounds/ambient — المصادر في CREDITS.txt)
 *    بحلقات سلسة دقيقة على مستوى العينة (loopStart/loopEnd داخل الملف ⇒ بدون «طقة» عند الالتفاف).
 *  - ضوضاء التركيز (بنية/وردية) والأصوات الحصرية: توليد رياضي عبر Web Audio (صفر ملفات).
 *
 * المسار:  [مصدر القناة] → Fader القناة (Fade ناعم) → Master → Compressor أمان → Duck → السماعات
 *
 *  - لا شيء يعمل من تلقاء نفسه: كل قناة تبدأ فقط بنقرة أو بتحريك شريطها.
 *  - كل التسجيلات موحّدة الجهارة (-26 LUFS) ⇒ نفس موضع الشريط = نفس الإحساس بالعلو.
 *  - Compressor ناعم على المجموع: تشغيل كل القنوات معاً لا يصير صاخباً أو مشوّهاً.
 *  - التسجيل يُحمَّل عند أول تشغيل فقط، ويُحرَّر من الذاكرة بعد دقيقتين من إيقافه.
 *  - duckVolume(true) يخفض كل الأصوات المحيطية إلى 15% أثناء رنين المنبه.
 */
import type { AmbientSoundId } from '@/types/app';
import { getNoiseBuffer, holdAudio, perceptualGain, rampParam, releaseAudio } from './audioCore';
import { tr } from '@/lib/i18n';

/* ============================================================
 * الكتالوج
 * ============================================================ */

export type AmbientGroup = 'nature' | 'noise';

export interface AmbientSoundMeta {
  id: AmbientSoundId;
  label: string;
  description: string;
  group: AmbientGroup;
  /** حصري: يُفتح من المتجر بالنقاط */
  premium: boolean;
}

export const AMBIENT_SOUNDS: AmbientSoundMeta[] = [
  { id: 'rain', label: tr('مطر'), description: tr('مطر هادئ ومتواصل على برك الماء — تسجيل حقيقي'), group: 'nature', premium: false },
  { id: 'ocean', label: tr('أمواج البحر'), description: tr('موج صغير يصل الشاطئ ويتراجع — تسجيل حقيقي'), group: 'nature', premium: false },
  { id: 'stream', label: tr('جدول ماء'), description: tr('جدول جبلي صافٍ بانسياب ثابت — تسجيل حقيقي'), group: 'nature', premium: false },
  { id: 'forest', label: tr('غابة وطيور'), description: tr('طرف غابة: طيور بعيدة ونسيم خفيف — تسجيل حقيقي'), group: 'nature', premium: false },
  { id: 'wind', label: tr('ريح في الأشجار'), description: tr('نسيم يمر بين أشجار الغابة — تسجيل حقيقي'), group: 'nature', premium: false },
  { id: 'fire', label: tr('نار المدفأة'), description: tr('طقطقة حطب دافئة — تسجيل حقيقي'), group: 'nature', premium: false },
  { id: 'cafe', label: tr('مقهى هادئ'), description: tr('همهمة مقهى بعيدة بدون كلام واضح — تسجيل حقيقي'), group: 'nature', premium: false },
  { id: 'brown', label: tr('ضوضاء بنية'), description: tr('دافئة وعميقة — تعزل ضجيج الخارج'), group: 'noise', premium: false },
  { id: 'pink', label: tr('ضوضاء وردية'), description: tr('متوازنة وناعمة على الأذن'), group: 'noise', premium: false },
  { id: 'tape_hiss', label: tr('شريط كاسيت دافئ'), description: 'Lo-Fi Tape Hiss', group: 'noise', premium: true },
  { id: 'room_tone', label: tr('همس مكيف استوديو'), description: 'Studio Room Tone', group: 'noise', premium: true },
  { id: 'fan', label: tr('مروحة مكتب'), description: tr('هواء مروحة ثابت مع دوران خفيف'), group: 'noise', premium: true },
  { id: 'airplane', label: tr('مقصورة طائرة'), description: tr('هدير طائرة بعيد ومنخفض'), group: 'noise', premium: true },
  { id: 'waterfall', label: tr('شلال'), description: tr('ماء يتدفق بقوة من بعيد'), group: 'noise', premium: true },
  { id: 'underwater', label: tr('تحت الماء'), description: tr('هدوء عميق مكتوم يتموج ببطء'), group: 'noise', premium: true },
];

export const AMBIENT_BY_ID = Object.fromEntries(AMBIENT_SOUNDS.map((s) => [s.id, s])) as Record<
  AmbientSoundId,
  AmbientSoundMeta
>;

export const FADE_SECONDS = 1.2;
export const DUCK_LEVEL = 0.15;
/** مستويات افتراضية هادئة (خلفية لا تزاحم التركيز) */
export const DEFAULT_CHANNEL_VOLUME = 0.5;
export const DEFAULT_MASTER_VOLUME = 0.75;

/**
 * أقصى تكبير عند 100% للقناة والعام معاً: التسجيلات على -26 LUFS ⇒ حتى ‎-19 LUFS تقريباً للقناة الواحدة.
 * عند المستويات الافتراضية ⇒ حوالي ‎-33 LUFS: صوت خلفية هادئ.
 */
const FULL_SCALE_GAIN = 2.2;

/* ============================================================
 * التسجيلات
 * ============================================================ */

interface Recording {
  file: string;
  /** حدود الحلقة داخل الملف (ثوانٍ) — الملف فيه ربع ثانية زائدة قبلها وبعدها */
  loopStart: number;
  loopEnd: number;
  /** موازنة الجهارة المحسوسة (الطقطقة والطيور أوضح للأذن من قياس LUFS) */
  trim: number;
}

const RECORDINGS: Partial<Record<AmbientSoundId, Recording>> = {
  rain: { file: 'rain.ogg', loopStart: 0.25, loopEnd: 64.25, trim: 1.05 },
  ocean: { file: 'ocean.ogg', loopStart: 0.25, loopEnd: 90.25, trim: 1 },
  stream: { file: 'stream.ogg', loopStart: 0.25, loopEnd: 70.25, trim: 0.9 },
  forest: { file: 'forest.ogg', loopStart: 0.25, loopEnd: 90.25, trim: 1.1 },
  wind: { file: 'wind.ogg', loopStart: 0.25, loopEnd: 80.25, trim: 1 },
  fire: { file: 'fire.ogg', loopStart: 0.25, loopEnd: 46.25, trim: 1.5 },
  cafe: { file: 'cafe.ogg', loopStart: 0.25, loopEnd: 90.25, trim: 0.85 },
};

export const isRecording = (id: AmbientSoundId): boolean => !!RECORDINGS[id];

const RELEASE_BUFFER_MS = 120_000;
const bufferCache = new Map<AmbientSoundId, Promise<AudioBuffer>>();
const releaseTimers = new Map<AmbientSoundId, ReturnType<typeof setTimeout>>();

function recordingUrl(file: string): string {
  // نسبي لمكان index.html: http://localhost أثناء التطوير و file:// بعد البناء
  return new URL(`sounds/ambient/${file}`, document.baseURI).href;
}

function loadRecording(c: BaseAudioContext, id: AmbientSoundId): Promise<AudioBuffer> {
  const pendingRelease = releaseTimers.get(id);
  if (pendingRelease) {
    clearTimeout(pendingRelease);
    releaseTimers.delete(id);
  }
  const cached = bufferCache.get(id);
  if (cached) return cached;
  const rec = RECORDINGS[id];
  if (!rec) return Promise.reject(new Error(tr('لا يوجد تسجيل لـ {0}', id)));
  const promise = fetch(recordingUrl(rec.file))
    .then((res) => {
      if (!res.ok) throw new Error(tr('تعذر تحميل {0} ({1})', rec.file, res.status));
      return res.arrayBuffer();
    })
    .then((data) => c.decodeAudioData(data));
  bufferCache.set(id, promise);
  promise.catch(() => bufferCache.delete(id)); // فشل ⇒ محاولة جديدة في المرة القادمة
  return promise;
}

/** تحرير التسجيل من الذاكرة بعد مدة من إيقافه (إعادة التشغيل السريعة لا تعيد التحميل) */
function scheduleRelease(id: AmbientSoundId): void {
  if (!RECORDINGS[id] || releaseTimers.has(id)) return;
  releaseTimers.set(
    id,
    setTimeout(() => {
      releaseTimers.delete(id);
      if (!voices.has(id)) bufferCache.delete(id);
    }, RELEASE_BUFFER_MS),
  );
}

/* ============================================================
 * الأصوات المولّدة
 * ============================================================ */

interface ChannelGraph {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
}

type Builder = (c: AudioContext, out: AudioNode) => ChannelGraph;

/**
 * موازنة الأصوات المولّدة مع التسجيلات (نفس الشريط = نفس العلو تقريباً).
 * معايَرة بقياس K-weighted (ITU BS.1770) للمخرج الفعلي: التسجيلات ≈ ‎-19.5 LUFS عند 100%.
 */
const SYNTH_TRIM: Partial<Record<AmbientSoundId, number>> = {
  brown: 0.174, // ‎-20.5 LUFS عند 100% (أخفض قليلاً من الطبيعة: الضوضاء المستمرة أثقل على الأذن)
  pink: 0.191,
  tape_hiss: 0.21, // ‎-22 LUFS: همس خفيف بطبيعته
  room_tone: 0.115,
  // مقيسة بنفس طريقة البنية والوردية (فرق أقل من 0.5 dB عنهما)
  fan: 0.183,
  airplane: 0.14,
  waterfall: 0.217,
  underwater: 0.17,
};

function loopSource(c: AudioContext, buffer: AudioBuffer, g: ChannelGraph): AudioBufferSourceNode {
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  // بداية عشوائية داخل الحلقة ⇒ طبقتان من نفس الـ Buffer لا تترابطان
  src.start(0, Math.random() * buffer.duration);
  g.sources.push(src);
  g.nodes.push(src);
  return src;
}

function filter(c: AudioContext, type: BiquadFilterType, freq: number, q = 0.707, gainDb = 0): BiquadFilterNode {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.gain.value = gainDb;
  return f;
}

function gainNode(c: BaseAudioContext, value: number): GainNode {
  const g = c.createGain();
  g.gain.value = value;
  return g;
}

/** يربط سلسلة عقد بالترتيب ويضيفها لقائمة التنظيف */
function chain(g: ChannelGraph, ...list: AudioNode[]): void {
  for (let i = 0; i < list.length - 1; i++) list[i].connect(list[i + 1]);
  for (const n of list) if (!g.nodes.includes(n)) g.nodes.push(n);
}

function lfo(c: AudioContext, frequency: number, targets: Array<[AudioParam, number]>, g: ChannelGraph): void {
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  for (const [param, depth] of targets) {
    const d = gainNode(c, depth);
    osc.connect(d);
    d.connect(param);
    g.nodes.push(d);
  }
  osc.start();
  g.sources.push(osc);
  g.nodes.push(osc);
}

const SYNTH_BUILDERS: Partial<Record<AmbientSoundId, Builder>> = {
  brown(c, out) {
    const g: ChannelGraph = { sources: [], nodes: [] };
    // تنعيم إضافي للأعلى ⇒ «هدير» دافئ بدل الخشخشة
    chain(g, loopSource(c, getNoiseBuffer(c, 'brown', 10), g), filter(c, 'highpass', 28), filter(c, 'lowpass', 1600, 0.5), out);
    return g;
  },

  pink(c, out) {
    const g: ChannelGraph = { sources: [], nodes: [] };
    chain(
      g,
      loopSource(c, getNoiseBuffer(c, 'pink', 10), g),
      filter(c, 'highpass', 40),
      filter(c, 'lowpass', 7000, 0.5),
      filter(c, 'highshelf', 4000, 0.707, -3),
      out,
    );
    return g;
  },

  tape_hiss(c, out) {
    const g: ChannelGraph = { sources: [], nodes: [] };
    const hissGain = gainNode(c, 0.5);
    chain(
      g,
      loopSource(c, getNoiseBuffer(c, 'white'), g),
      filter(c, 'highpass', 2200),
      filter(c, 'lowpass', 9500),
      filter(c, 'peaking', 6000, 0.9, 2),
      hissGain,
      out,
    );
    // دفء الشريط: طبقة منخفضة خفيفة جداً
    chain(g, loopSource(c, getNoiseBuffer(c, 'brown'), g), filter(c, 'lowpass', 180), gainNode(c, 0.22), out);
    // Wow & Flutter: تذبذب خفيف في مستوى الهسهسة
    lfo(c, 0.7, [[hissGain.gain, 0.045]], g);
    lfo(c, 0.13, [[hissGain.gain, 0.03]], g);
    return g;
  },

  room_tone(c, out) {
    const g: ChannelGraph = { sources: [], nodes: [] };
    const bodyGain = gainNode(c, 1);
    chain(g, loopSource(c, getNoiseBuffer(c, 'brown'), g), filter(c, 'lowpass', 380), filter(c, 'peaking', 110, 1, 5), bodyGain, out);
    // هواء المكيف: همس متوسط خافت
    chain(g, loopSource(c, getNoiseBuffer(c, 'pink'), g), filter(c, 'bandpass', 1800, 0.7), gainNode(c, 0.14), out);
    lfo(c, 0.05, [[bodyGain.gain, 0.06]], g);
    return g;
  },

  fan(c, out) {
    const g: ChannelGraph = { sources: [], nodes: [] };
    const air = gainNode(c, 1);
    chain(g, loopSource(c, getNoiseBuffer(c, 'pink'), g), filter(c, 'highpass', 120), filter(c, 'lowpass', 2600, 0.6), air, out);
    // دوران الشفرات: تذبذب سريع خفيف
    lfo(c, 7.5, [[air.gain, 0.05]], g);
    chain(g, loopSource(c, getNoiseBuffer(c, 'brown'), g), filter(c, 'peaking', 95, 2, 6), filter(c, 'lowpass', 300), gainNode(c, 0.5), out);
    return g;
  },

  airplane(c, out) {
    const g: ChannelGraph = { sources: [], nodes: [] };
    chain(g, loopSource(c, getNoiseBuffer(c, 'brown', 10), g), filter(c, 'highpass', 30), filter(c, 'peaking', 140, 0.8, 4), filter(c, 'lowpass', 900, 0.5), out);
    chain(g, loopSource(c, getNoiseBuffer(c, 'pink'), g), filter(c, 'bandpass', 3000, 0.6), gainNode(c, 0.12), out);
    return g;
  },

  waterfall(c, out) {
    const g: ChannelGraph = { sources: [], nodes: [] };
    const body = gainNode(c, 1);
    chain(g, loopSource(c, getNoiseBuffer(c, 'white'), g), filter(c, 'highpass', 250), filter(c, 'lowpass', 5200, 0.5), filter(c, 'highshelf', 3000, 0.707, -6), body, out);
    chain(g, loopSource(c, getNoiseBuffer(c, 'brown'), g), filter(c, 'lowpass', 400), gainNode(c, 0.6), out);
    lfo(c, 0.31, [[body.gain, 0.08]], g);
    lfo(c, 0.07, [[body.gain, 0.05]], g);
    return g;
  },

  underwater(c, out) {
    const g: ChannelGraph = { sources: [], nodes: [] };
    const lp = filter(c, 'lowpass', 420, 1.2);
    const swell = gainNode(c, 1);
    chain(g, loopSource(c, getNoiseBuffer(c, 'brown', 10), g), filter(c, 'highpass', 25), lp, swell, out);
    lfo(c, 0.09, [[lp.frequency, 160], [swell.gain, 0.15]], g);
    return g;
  },
};

/* ============================================================
 * الخلاط
 * ============================================================ */

interface Voice {
  fader: GainNode;
  graph: ChannelGraph | null;
  stopTimer: ReturnType<typeof setTimeout> | null;
  loading: boolean;
}

interface Bus {
  master: GainNode;
  limiter: DynamicsCompressorNode;
  duck: GainNode;
}

export interface AmbientEngineEvent {
  id: AmbientSoundId;
  type: 'loading' | 'ready' | 'error';
  error?: string;
}

let bus: Bus | null = null;
const voices = new Map<AmbientSoundId, Voice>();
const volumes = new Map<AmbientSoundId, number>();
const listeners = new Set<(e: AmbientEngineEvent) => void>();
let masterVolume = DEFAULT_MASTER_VOLUME;
let muted = false;
let ducked = false;

/** إشعارات التحميل/الجاهزية/الخطأ (للواجهة) */
export function onAmbientEvent(listener: (e: AmbientEngineEvent) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const emit = (e: AmbientEngineEvent) => listeners.forEach((l) => l(e));

function getBus(c: AudioContext): Bus {
  if (!bus) {
    const master = gainNode(c, muted ? 0 : perceptualGain(masterVolume));
    // أمان: يضغط القمم فقط عند تشغيل قنوات كثيرة بمستويات عالية — لا يتدخل في المستويات العادية
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 10;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.02;
    limiter.release.value = 0.6;
    const duck = gainNode(c, ducked ? DUCK_LEVEL : 1);
    master.connect(limiter);
    limiter.connect(duck);
    duck.connect(c.destination);
    bus = { master, limiter, duck };
  }
  return bus;
}

const tagOf = (id: AmbientSoundId) => `ambient:${id}`;

function channelTarget(id: AmbientSoundId): number {
  const trim = RECORDINGS[id]?.trim ?? SYNTH_TRIM[id] ?? 1;
  return FULL_SCALE_GAIN * trim * perceptualGain(volumes.get(id) ?? DEFAULT_CHANNEL_VOLUME, 1.7);
}

function destroyVoice(id: AmbientSoundId, v: Voice): void {
  for (const s of v.graph?.sources ?? []) {
    try {
      s.stop();
    } catch {
      /* سبق إيقافه */
    }
  }
  for (const n of v.graph?.nodes ?? []) n.disconnect();
  v.fader.disconnect();
  if (voices.get(id) === v) voices.delete(id);
  releaseAudio(tagOf(id));
  scheduleRelease(id);
}

function startRecording(c: AudioContext, id: AmbientSoundId, voice: Voice): void {
  const rec = RECORDINGS[id];
  if (!rec) return;
  voice.loading = true;
  emit({ id, type: 'loading' });
  loadRecording(c, id)
    .then((buffer) => {
      voice.loading = false;
      // أُوقفت القناة أثناء التحميل ⇒ لا نشغّل شيئاً
      if (voices.get(id) !== voice || voice.stopTimer) {
        emit({ id, type: 'ready' });
        return;
      }
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = rec.loopStart;
      src.loopEnd = Math.min(rec.loopEnd, buffer.duration);
      const span = src.loopEnd - src.loopStart;
      // بداية عشوائية ⇒ لا يبدأ نفس المقطع كل مرة
      src.start(0, rec.loopStart + Math.random() * span);
      src.connect(voice.fader);
      voice.graph = { sources: [src], nodes: [src] };
      rampParam(voice.fader.gain, channelTarget(id), FADE_SECONDS, c);
      emit({ id, type: 'ready' });
    })
    .catch((err: unknown) => {
      voice.loading = false;
      destroyVoice(id, voice);
      emit({ id, type: 'error', error: err instanceof Error ? err.message : String(err) });
    });
}

/** تشغيل/إيقاف قناة مع Fade ناعم */
export function setChannelPlaying(id: AmbientSoundId, playing: boolean): void {
  const existing = voices.get(id);

  if (playing) {
    const c = holdAudio(tagOf(id));
    if (existing) {
      // إعادة تشغيل أثناء الـ Fade-out: نلغي الإيقاف ونرجع للمستوى
      if (existing.stopTimer) clearTimeout(existing.stopTimer);
      existing.stopTimer = null;
      if (existing.graph) rampParam(existing.fader.gain, channelTarget(id), FADE_SECONDS, c);
      return;
    }
    const fader = gainNode(c, 0);
    fader.connect(getBus(c).master);
    const voice: Voice = { fader, graph: null, stopTimer: null, loading: false };
    voices.set(id, voice);
    const build = SYNTH_BUILDERS[id];
    if (build) {
      voice.graph = build(c, fader);
      rampParam(fader.gain, channelTarget(id), FADE_SECONDS, c);
    } else {
      startRecording(c, id, voice);
    }
    return;
  }

  if (!existing || existing.stopTimer) return;
  const c = existing.fader.context as AudioContext;
  rampParam(existing.fader.gain, 0, FADE_SECONDS, c);
  existing.stopTimer = setTimeout(() => destroyVoice(id, existing), FADE_SECONDS * 1000 + 150);
}

export function toggleChannel(id: AmbientSoundId): boolean {
  const next = !isChannelPlaying(id);
  setChannelPlaying(id, next);
  return next;
}

export function setChannelVolume(id: AmbientSoundId, volume: number): void {
  volumes.set(id, Math.min(1, Math.max(0, volume)));
  const v = voices.get(id);
  if (v?.graph && !v.stopTimer) rampParam(v.fader.gain, channelTarget(id), 0.08, v.fader.context);
}

export function setMasterVolume(volume: number): void {
  masterVolume = Math.min(1, Math.max(0, volume));
  if (bus && !muted) rampParam(bus.master.gain, perceptualGain(masterVolume), 0.08, bus.master.context);
}

/** كتم سريع (بدون إيقاف القنوات ⇒ الرجوع فوري) */
export function setMuted(value: boolean): void {
  muted = value;
  if (bus) rampParam(bus.master.gain, muted ? 0 : perceptualGain(masterVolume), 0.15, bus.master.context);
}

/** خفض الأصوات المحيطية إلى 15% أثناء رنين المنبه، ثم إرجاعها بنعومة */
export function duckVolume(on: boolean): void {
  if (ducked === on) return;
  ducked = on;
  if (bus) rampParam(bus.duck.gain, on ? DUCK_LEVEL : 1, on ? 0.25 : FADE_SECONDS, bus.duck.context);
}

export function stopAllChannels(): void {
  for (const id of [...voices.keys()]) setChannelPlaying(id, false);
}

export function isChannelPlaying(id: AmbientSoundId): boolean {
  const v = voices.get(id);
  return !!v && !v.stopTimer;
}

export function isChannelLoading(id: AmbientSoundId): boolean {
  return !!voices.get(id)?.loading;
}

export function getPlayingChannels(): AmbientSoundId[] {
  return [...voices.entries()].filter(([, v]) => !v.stopTimer).map(([id]) => id);
}

/** تهيئة المستويات المحفوظة قبل أي تشغيل */
export function configureAmbient(opts: {
  volumes?: Partial<Record<AmbientSoundId, number>>;
  masterVolume?: number;
  muted?: boolean;
}): void {
  if (opts.volumes) {
    for (const [id, vol] of Object.entries(opts.volumes) as Array<[AmbientSoundId, number]>) {
      if (typeof vol === 'number') setChannelVolume(id, vol);
    }
  }
  if (typeof opts.masterVolume === 'number') setMasterVolume(opts.masterVolume);
  if (typeof opts.muted === 'boolean') setMuted(opts.muted);
}

/**
 * للمعايرة فقط: يبني قناة مولّدة داخل OfflineAudioContext بمستوى 100% (بدون Master) ويرجع العينات.
 * يُستخدم لقياس الجهارة ومطابقتها مع التسجيلات.
 */
export async function renderSynthForCalibration(id: AmbientSoundId, seconds = 8, sampleRate = 48000): Promise<Float32Array[]> {
  const build = SYNTH_BUILDERS[id];
  if (!build) throw new Error(tr('{0} ليس صوتاً مولّداً', id));
  const off = new OfflineAudioContext(2, Math.floor(seconds * sampleRate), sampleRate);
  const out = gainNode(off, FULL_SCALE_GAIN * (SYNTH_TRIM[id] ?? 1));
  out.connect(off.destination);
  build(off as unknown as AudioContext, out);
  const rendered = await off.startRendering();
  return [rendered.getChannelData(0), rendered.getChannelData(1)];
}

export const noiseEngine = {
  setChannelPlaying,
  toggleChannel,
  setChannelVolume,
  setMasterVolume,
  setMuted,
  duckVolume,
  stopAllChannels,
  isChannelPlaying,
  isChannelLoading,
  getPlayingChannels,
  configureAmbient,
};
