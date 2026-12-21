/**
 * محرك المنبه — قوي وواضح، وآمن حتى لو كان صوت Windows والسماعات على 100%.
 *
 * مسار الإخراج الإلزامي (لا يمكن تجاوزه):
 *   النغمة → مستوى المنبه (شريط مستقل) → DynamicsCompressor (Soft Limiter)
 *          → Soft-Clip (tanh) → سقف Gain ثابت ⇒ أقصى ذروة ممكنة رياضياً = ALARM_CEILING
 *
 *  - الوضوح يأتي من تصميم الترددات (1–3 kHz) والإيقاع، لا من رفع المستوى.
 *  - أثناء الرنين تنخفض الأصوات المحيطية إلى 15% (duckVolume).
 *  - خيار التكرار كل 10 ثوانٍ حتى الإيقاف اليدوي (مع حد أمان 10 دقائق).
 */
import type { AlarmToneId } from '@/types/app';
import { holdAudio, perceptualGain, releaseAudio, seededRandom } from './audioCore';
import { duckVolume } from './noiseEngine';
import { tr } from '@/lib/i18n';

/* ============================================================
 * الكتالوج والإعدادات
 * ============================================================ */

export interface AlarmToneMeta {
  id: AlarmToneId;
  label: string;
  description: string;
  premium: boolean;
}

export const ALARM_TONES: AlarmToneMeta[] = [
  { id: 'studio_bell', label: tr('جرس استوديو حاد'), description: tr('ضربتان واضحتان'), premium: false },
  { id: 'digital_pulse', label: tr('نبض رقمي واضح'), description: tr('نبضات قصيرة متتابعة'), premium: false },
  { id: 'deep_focus', label: tr('نغمة تركيز عميقة'), description: tr('تصاعد هادئ دافئ'), premium: false },
  { id: 'cinema_bell', label: tr('جرس السينما العميق'), description: tr('جرس عميق بصدى طويل'), premium: true },
  { id: 'studio_click', label: tr('نقرة استوديو ميكانيكية'), description: tr('تكات ميترونوم ثم كلاكيت'), premium: true },
  { id: 'marimba', label: tr('ماريمبا'), description: tr('نغمات خشبية مرحة صاعدة'), premium: true },
  { id: 'kalimba', label: tr('كاليمبا'), description: tr('رنين معدني رقيق كصندوق موسيقى'), premium: true },
  { id: 'singing_bowl', label: tr('وعاء التأمل'), description: tr('رنين طويل هادئ يتلاشى ببطء'), premium: true },
  { id: 'harp_rise', label: tr('قيثارة صاعدة'), description: tr('أربع نغمات ناعمة تصعد'), premium: true },
  { id: 'soft_chime', label: tr('أجراس الريح'), description: tr('أجراس صغيرة متفرقة'), premium: true },
  { id: 'gong', label: tr('غونغ عميق'), description: tr('ضربة عميقة واحدة بصدى'), premium: true },
  { id: 'piano_chord', label: tr('وتر بيانو'), description: tr('وتر هادئ ثم نغمة أعلى'), premium: true },
  { id: 'retro_coin', label: tr('عملة ألعاب قديمة'), description: tr('صوت جمع عملة كالألعاب القديمة'), premium: true },
];

export const ALARM_TONE_BY_ID = Object.fromEntries(ALARM_TONES.map((t) => [t.id, t])) as Record<AlarmToneId, AlarmToneMeta>;

/** السقف المطلق للإخراج (≈ -3 dBFS) */
export const ALARM_CEILING = 0.7;
export const REPEAT_EVERY_MS = 10_000;
export const MAX_RING_MS = 10 * 60_000;

export interface AlarmConfig {
  tone: AlarmToneId;
  /** 0..1 (منحنى إدراكي) */
  volume: number;
  repeatUntilStopped: boolean;
}

let config: AlarmConfig = { tone: 'studio_bell', volume: 0.7, repeatUntilStopped: false };

export function configureAlarm(patch: Partial<AlarmConfig>): void {
  config = { ...config, ...patch, volume: Math.min(1, Math.max(0, patch.volume ?? config.volume)) };
  if (chainNodes) chainNodes.volume.gain.setTargetAtTime(perceptualGain(config.volume), chainNodes.ctx.currentTime, 0.03);
}

export const getAlarmConfig = (): AlarmConfig => config;

/* ============================================================
 * مسار الإخراج المحمي
 * ============================================================ */

interface SafeChain {
  ctx: AudioContext;
  /** مدخل النغمات (يمر بمستوى المنبه) */
  input: GainNode;
  volume: GainNode;
  /** مدخل الإشارات الناعمة (يتجاوز شريط المنبه لكن ليس الحماية) */
  cueInput: GainNode;
}

let chainNodes: SafeChain | null = null;

function makeSoftClipCurve(): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 1.2) / Math.tanh(1.2); // |y| ≤ 1 دائماً
  }
  return curve;
}

function getChain(ctx: AudioContext): SafeChain {
  if (chainNodes && chainNodes.ctx === ctx) return chainNodes;

  const input = ctx.createGain();
  const volume = ctx.createGain();
  volume.gain.value = perceptualGain(config.volume);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 6;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;

  const clip = ctx.createWaveShaper();
  clip.curve = makeSoftClipCurve();
  clip.oversample = '2x';

  const ceiling = ctx.createGain();
  ceiling.gain.value = ALARM_CEILING;

  const cueInput = ctx.createGain();

  input.connect(volume);
  volume.connect(limiter);
  cueInput.connect(limiter);
  limiter.connect(clip);
  clip.connect(ceiling);
  ceiling.connect(ctx.destination);

  chainNodes = { ctx, input, volume, cueInput };
  return chainNodes;
}

/* ============================================================
 * أدوات التخليق
 * ============================================================ */

interface Voice {
  ctx: AudioContext;
  out: AudioNode;
  /** كل مصادر هذه الرنة (لإيقافها فوراً) */
  sources: AudioScheduledSourceNode[];
}

let clickBuffer: AudioBuffer | null = null;
function getClickBuffer(ctx: AudioContext): AudioBuffer {
  if (!clickBuffer || clickBuffer.sampleRate !== ctx.sampleRate) {
    const len = Math.floor(ctx.sampleRate * 0.25);
    clickBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = clickBuffer.getChannelData(0);
    const rand = seededRandom(0xc11c);
    for (let i = 0; i < len; i++) d[i] = rand() * 2 - 1;
  }
  return clickBuffer;
}

/** نغمة جزئية بغلاف: هجوم سريع ثم تلاشٍ أسي */
function partial(
  v: Voice,
  t: number,
  freq: number,
  amp: number,
  decay: number,
  opts: { attack?: number; type?: OscillatorType; detuneCents?: number; glideTo?: number; glideTime?: number } = {},
): void {
  const { ctx } = v;
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo, t + (opts.glideTime ?? decay));
  if (opts.detuneCents) osc.detune.value = opts.detuneCents;
  const g = ctx.createGain();
  const attack = opts.attack ?? 0.004;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(amp, t + attack);
  g.gain.setTargetAtTime(0, t + attack, decay / 4); // ~decay ثانية حتى الصمت تقريباً
  osc.connect(g);
  g.connect(v.out);
  osc.start(t);
  osc.stop(t + attack + decay * 1.6);
  v.sources.push(osc);
}

/** دفقة ضوضاء مفلترة (ضربة/نقرة) */
function noiseBurst(v: Voice, t: number, freq: number, q: number, amp: number, decay: number): void {
  const { ctx } = v;
  const src = ctx.createBufferSource();
  src.buffer = getClickBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(amp, t + 0.0015);
  g.gain.setTargetAtTime(0, t + 0.0015, decay / 4);
  src.connect(bp);
  bp.connect(g);
  g.connect(v.out);
  src.start(t, Math.random() * 0.1);
  src.stop(t + decay * 1.5 + 0.01);
  v.sources.push(src);
}

/** ضربة جرس: جزئيات غير متناغمة (نسب الأجراس الحقيقية) */
function bellStrike(v: Voice, t: number, fundamental: number, partials: Array<[number, number, number]>, level: number): void {
  for (const [ratio, amp, decay] of partials) partial(v, t, fundamental * ratio, amp * level, decay, { attack: 0.003 });
  noiseBurst(v, t, Math.min(6000, fundamental * 3), 1.2, 0.08 * level, 0.02);
}

/* ============================================================
 * النغمات (كل دالة ترجع مدتها بالثواني)
 * ============================================================ */

const TONES: Record<AlarmToneId, (v: Voice, t: number) => number> = {
  /** جرس استوديو حاد: ضربتان على B5 */
  studio_bell(v, t) {
    const partials: Array<[number, number, number]> = [
      [1, 0.42, 1.5],
      [2.76, 0.2, 0.7],
      [5.4, 0.09, 0.35],
      [8.93, 0.04, 0.18],
    ];
    bellStrike(v, t, 987.8, partials, 1);
    bellStrike(v, t + 0.42, 987.8, partials, 0.85);
    return 2.2;
  },

  /** نبض رقمي واضح: 4 نبضات قصيرة × مرتين (موجة مربعة منعّمة بفلتر) */
  digital_pulse(v, t) {
    const { ctx } = v;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3400;
    lp.connect(v.out);
    const local: Voice = { ...v, out: lp };
    for (let group = 0; group < 2; group++) {
      for (let i = 0; i < 4; i++) {
        const start = t + group * 1.0 + i * 0.16;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = 1046.5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, start);
        g.gain.linearRampToValueAtTime(0.32, start + 0.006);
        g.gain.setValueAtTime(0.32, start + 0.085);
        g.gain.linearRampToValueAtTime(0, start + 0.1);
        osc.connect(g);
        g.connect(local.out);
        osc.start(start);
        osc.stop(start + 0.11);
        v.sources.push(osc);
      }
    }
    return 1.9;
  },

  /** نغمة تركيز عميقة: تصاعد A3 → E4 → A4 دافئ مع تشوير خفيف */
  deep_focus(v, t) {
    const notes = [220, 329.63, 440];
    notes.forEach((f, i) => {
      const start = t + i * 0.28;
      partial(v, start, f, 0.26, 2.4, { attack: 0.05 });
      partial(v, start, f, 0.12, 2.2, { attack: 0.06, detuneCents: 6 });
      partial(v, start, f * 2, 0.08, 1.2, { attack: 0.04 });
      partial(v, start, f * 3, 0.03, 0.6, { attack: 0.03 });
    });
    return 3.2;
  },

  /** جرس السينما العميق: D3 بجزئيات جرس أنبوبي + ضربة منخفضة */
  cinema_bell(v, t) {
    const partials: Array<[number, number, number]> = [
      [0.5, 0.16, 4.5],
      [1, 0.34, 3.8],
      [2.0, 0.2, 2.8],
      [2.4, 0.13, 2.2],
      [3.0, 0.15, 1.8],
      [4.2, 0.09, 1.1],
      [5.4, 0.06, 0.7],
    ];
    bellStrike(v, t, 146.83, partials, 1);
    partial(v, t, 70, 0.3, 0.7, { attack: 0.005, glideTo: 45, glideTime: 0.6 });
    bellStrike(v, t + 1.7, 146.83, partials, 0.6);
    return 4.6;
  },

  /** نقرة استوديو ميكانيكية: 3 تكات ميترونوم ثم ضربة كلاكيت */
  studio_click(v, t) {
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.45;
      partial(v, s, 1850, 0.55, 0.05, { attack: 0.001 });
      noiseBurst(v, s, 3200, 2, 0.4, 0.015);
    }
    const clap = t + 1.35;
    noiseBurst(v, clap, 1200, 0.8, 0.9, 0.08);
    noiseBurst(v, clap + 0.012, 2600, 1, 0.6, 0.06);
    partial(v, clap, 130, 0.45, 0.14, { attack: 0.002, glideTo: 90, glideTime: 0.1 });
    return 1.8;
  },

  /** ماريمبا: C5 E5 G5 C6 بجزئيات خشبية قصيرة */
  marimba(v, t) {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const s = t + i * 0.17;
      partial(v, s, f, 0.36, 0.45, { attack: 0.002 });
      partial(v, s, f * 4, 0.08, 0.12, { attack: 0.002 });
      partial(v, s, f * 10, 0.03, 0.04, { attack: 0.001 });
    });
    return 1.5;
  },

  /** كاليمبا: نغمات معدنية رقيقة بجزئيات غير متناغمة */
  kalimba(v, t) {
    [659.25, 880, 783.99, 1046.5, 987.77].forEach((f, i) => {
      const s = t + i * 0.22;
      partial(v, s, f, 0.3, 0.9, { attack: 0.002 });
      partial(v, s, f * 5.4, 0.05, 0.2, { attack: 0.001 });
    });
    return 2.2;
  },

  /** وعاء التأمل: جزئيات متقاربة تنبض ببطء */
  singing_bowl(v, t) {
    const f = 196;
    partial(v, t, f, 0.3, 6, { attack: 0.02 });
    partial(v, t, f, 0.16, 6, { attack: 0.02, detuneCents: 4 });
    partial(v, t, f * 2.71, 0.12, 4.5, { attack: 0.02 });
    partial(v, t, f * 5.15, 0.05, 2.5, { attack: 0.02 });
    noiseBurst(v, t, 900, 1, 0.12, 0.05);
    return 6;
  },

  /** قيثارة: A4 C#5 E5 A5 بنبرة مثلثية ناعمة */
  harp_rise(v, t) {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      const s = t + i * 0.2;
      partial(v, s, f, 0.3, 1.6, { attack: 0.004, type: 'triangle' });
      partial(v, s, f * 2, 0.06, 0.7, { attack: 0.004 });
    });
    return 2.6;
  },

  /** أجراس الريح: نغمات عالية من سلّم خماسي بتوقيت ثابت */
  soft_chime(v, t) {
    const notes = [1318.5, 1568, 1760, 2093, 2349.3, 1975.5, 1568];
    const gaps = [0, 0.18, 0.31, 0.52, 0.7, 0.95, 1.12];
    notes.forEach((f, i) => bellStrike(v, t + gaps[i], f, [[1, 0.2, 1.4], [2.76, 0.06, 0.5]], 0.8));
    return 2.6;
  },

  /** غونغ: ضربة منخفضة بجزئيات كثيرة وصدى طويل */
  gong(v, t) {
    bellStrike(v, t, 98, [[1, 0.36, 5], [1.48, 0.2, 4], [2.1, 0.16, 3.2], [2.9, 0.1, 2.4], [3.6, 0.07, 1.8], [4.9, 0.04, 1.2]], 1);
    partial(v, t, 55, 0.28, 2.5, { attack: 0.01, glideTo: 49, glideTime: 2 });
    return 5;
  },

  /** وتر بيانو: C4 E4 G4 ثم C5 */
  piano_chord(v, t) {
    const key = (s: number, f: number, a: number) => {
      partial(v, s, f, a, 2.2, { attack: 0.003 });
      partial(v, s, f * 2, a * 0.35, 1.2, { attack: 0.003 });
      partial(v, s, f * 3, a * 0.12, 0.6, { attack: 0.003 });
    };
    [261.63, 329.63, 392].forEach((f) => key(t, f, 0.2));
    key(t + 0.6, 523.25, 0.3);
    return 3;
  },

  /** عملة ألعاب: نغمتان مربعتان سريعتان B5 ثم E6، مرتين */
  retro_coin(v, t) {
    const { ctx } = v;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4000;
    lp.connect(v.out);
    for (let r = 0; r < 2; r++) {
      [[987.77, 0, 0.08], [1318.5, 0.08, 0.35]].forEach(([f, d, len]) => {
        const s = t + r * 0.7 + d;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.2, s);
        g.gain.setTargetAtTime(0, s + 0.02, len / 3);
        osc.connect(g);
        g.connect(lp);
        osc.start(s);
        osc.stop(s + len + 0.05);
        v.sources.push(osc);
      });
    }
    return 1.5;
  },
};

/* ============================================================
 * التشغيل والحالة
 * ============================================================ */

export interface AlarmState {
  ringing: boolean;
  /** تجربة من الإعدادات (رنة واحدة) */
  preview: boolean;
  tone: AlarmToneId | null;
}

let state: AlarmState = { ringing: false, preview: false, tone: null };
const stateListeners = new Set<(s: AlarmState) => void>();

function setState(next: AlarmState): void {
  state = next;
  for (const l of stateListeners) l(state);
}

export function onAlarmStateChange(cb: (s: AlarmState) => void): () => void {
  stateListeners.add(cb);
  return () => {
    stateListeners.delete(cb);
  };
}

export const getAlarmState = (): AlarmState => state;
export const isAlarmRinging = (): boolean => state.ringing;

const ALARM_TAG = 'alarm';
let activeBus: GainNode | null = null;
let activeSources: AudioScheduledSourceNode[] = [];
let repeatTimer: ReturnType<typeof setInterval> | null = null;
let endTimer: ReturnType<typeof setTimeout> | null = null;
let ringStartedAt = 0;

/** يشغّل رنة واحدة للنغمة على Bus خاص (لإيقافها فوراً) ويرجع مدتها */
function strike(tone: AlarmToneId): number {
  const ctx = holdAudio(ALARM_TAG);
  const chain = getChain(ctx);
  if (!activeBus) {
    activeBus = ctx.createGain();
    activeBus.connect(chain.input);
  }
  const voice: Voice = { ctx, out: activeBus, sources: [] };
  // هامش صغير لضمان دقة الجدولة حتى لو كان السياق يستأنف للتو
  const duration = TONES[tone](voice, ctx.currentTime + 0.05);
  activeSources.push(...voice.sources);
  // تنظيف المصادر المنتهية (الرنات المتكررة)
  if (activeSources.length > 400) activeSources = activeSources.slice(-200);
  return duration;
}

function clearTimers(): void {
  if (repeatTimer) clearInterval(repeatTimer);
  if (endTimer) clearTimeout(endTimer);
  repeatTimer = null;
  endTimer = null;
}

function finish(): void {
  clearTimers();
  activeSources = [];
  if (activeBus) {
    const bus = activeBus;
    activeBus = null;
    // ذيل قصير بدل القطع الحاد
    bus.gain.setTargetAtTime(0, bus.context.currentTime, 0.008);
    setTimeout(() => bus.disconnect(), 120);
  }
  duckVolume(false);
  releaseAudio(ALARM_TAG);
  setState({ ringing: false, preview: false, tone: null });
}

/**
 * رنين المنبه (نهاية جلسة/استراحة).
 * مع repeatUntilStopped يتكرر كل 10 ثوانٍ حتى stopAlarm() (حد أمان 10 دقائق).
 */
export function ringAlarm(opts: { tone?: AlarmToneId; repeat?: boolean } = {}): void {
  stopAlarm();
  const tone = opts.tone ?? config.tone;
  const repeat = opts.repeat ?? config.repeatUntilStopped;

  duckVolume(true);
  ringStartedAt = Date.now();
  setState({ ringing: true, preview: false, tone });
  const duration = strike(tone);

  if (repeat) {
    repeatTimer = setInterval(() => {
      if (Date.now() - ringStartedAt > MAX_RING_MS) return finish();
      strike(tone);
    }, REPEAT_EVERY_MS);
  } else {
    endTimer = setTimeout(finish, (duration + 0.3) * 1000);
  }
}

/** زر التجربة: رنة واحدة بالإعدادات الحالية (بدون تكرار) */
export function previewAlarm(tone: AlarmToneId = config.tone): void {
  stopAlarm();
  duckVolume(true);
  setState({ ringing: true, preview: true, tone });
  const duration = strike(tone);
  endTimer = setTimeout(finish, (duration + 0.3) * 1000);
}

/** إيقاف فوري */
export function stopAlarm(): void {
  if (!state.ringing && !activeBus) return;
  const now = activeBus?.context.currentTime ?? 0;
  for (const s of activeSources) {
    try {
      s.stop(now + 0.02);
    } catch {
      /* انتهى مسبقاً */
    }
  }
  finish();
}

/* ============================================================
 * إشارات التنفس الناعمة
 * ============================================================ */

export type SoftCue = 'inhale' | 'hold' | 'exhale';

const CUE_TAG = 'cue';
let cueRelease: ReturnType<typeof setTimeout> | null = null;

/** إشارة ناعمة جداً عند تغيّر مرحلة التنفس (تمر بالحماية نفسها، مستقلة عن شريط المنبه) */
export function playSoftCue(kind: SoftCue): void {
  const ctx = holdAudio(CUE_TAG);
  const { cueInput } = getChain(ctx);
  const t = ctx.currentTime + 0.03;
  const voice: Voice = { ctx, out: cueInput, sources: [] };
  if (kind === 'inhale') partial(voice, t, 392, 0.05, 0.9, { attack: 0.08, glideTo: 523.25, glideTime: 0.5 });
  else if (kind === 'exhale') partial(voice, t, 523.25, 0.05, 0.9, { attack: 0.08, glideTo: 392, glideTime: 0.6 });
  else partial(voice, t, 659.25, 0.03, 0.5, { attack: 0.05 });
  if (cueRelease) clearTimeout(cueRelease);
  cueRelease = setTimeout(() => {
    cueRelease = null;
    releaseAudio(CUE_TAG);
  }, 2000);
}

export const alarmEngine = {
  ring: ringAlarm,
  preview: previewAlarm,
  stop: stopAlarm,
  configure: configureAlarm,
  getConfig: getAlarmConfig,
  getState: getAlarmState,
  onStateChange: onAlarmStateChange,
  playSoftCue,
};
