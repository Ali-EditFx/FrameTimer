/** الموديلات المعروضة للتنزيل، كلها تحت 5 جيجا. فحص scripts/ai-eval.mts (12 حالة باللهجة، 2026-12-21): Qwen 4B ‏10، Qwen 9B ‏10، Gemma E4B ‏6، Gemma E2B ‏4 (مستبعد). */

export interface AiModel {
  id: string;
  name: string;
  tier: string;
  about: string;
  by: string;
  file: string;
  url: string;
  size: number;
  sha256: string;
  /** ذاكرة كرت الشاشة (أو الرام) المطلوبة بالجيجا */
  needGb: number;
  recommended?: boolean;
  /** ملف اختياري يجعل الموديل يرى الصور. اسمه يحمل عائلة الموديل حتى لا يُربط بموديل آخر */
  vision?: { file: string; url: string; size: number; sha256: string };
}

/** معرّف ملف الصور في قائمة التنزيل */
export const visionId = (id: string) => `${id}:vision`;

/** علامة ترجمة فقط — بدون استيراد لأن Electron يقرا هذا الملف */
const k = (ar: string) => ar;
const hf = (repo: string, file: string) => `https://huggingface.co/${repo}/resolve/main/${file}`;

export const AI_MODELS: AiModel[] = [
  {
    id: 'mini',
    name: 'Qwen3.5 0.8B',
    tier: k('الأصغر: نصف جيجا'),
    about: k('لأضعف الأجهزة. الأوامر الواضحة (أضف، احذف، انقل، ابدأ) ينفّذها البرنامج بنفسه بدقة، أما الأسئلة المفتوحة فإجاباته عليها بسيطة.'),
    by: 'Alibaba',
    file: 'Qwen3.5-0.8B-Q4_K_M.gguf',
    url: hf('unsloth/Qwen3.5-0.8B-GGUF', 'Qwen3.5-0.8B-Q4_K_M.gguf'),
    size: 532_517_120,
    sha256: 'bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517',
    needGb: 1,
  },
  {
    id: 'tiny',
    name: 'Qwen3.5 2B',
    tier: k('للأجهزة الضعيفة'),
    about: k('للابتوب بلا كرت شاشة أو برام 8 جيجا. صغير وسريع وينفّذ أوامر البرنامج، لكنه أقل فهماً من الخفيف.'),
    by: 'Alibaba',
    file: 'Qwen3.5-2B-Q4_K_M.gguf',
    url: hf('unsloth/Qwen3.5-2B-GGUF', 'Qwen3.5-2B-Q4_K_M.gguf'),
    size: 1_280_835_840,
    sha256: 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223',
    needGb: 2,
  },
  {
    id: 'light',
    name: 'Qwen3.5 4B',
    tier: k('خفيف وفاهم'),
    about: k('سريع ويفهم اللهجة ويتحكم بالبرنامج. يكفي أغلب الناس.'),
    by: 'Alibaba',
    file: 'Qwen3.5-4B-Q4_K_M.gguf',
    url: hf('unsloth/Qwen3.5-4B-GGUF', 'Qwen3.5-4B-Q4_K_M.gguf'),
    size: 2_740_937_888,
    sha256: '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4',
    needGb: 4,
    recommended: true,
    // قياس خط اليد 2026-12-22: إنجليزي نحو 1% خطأ، كلمات أدوية 5%، عربي 38–46%
    vision: {
      file: 'mmproj-Qwen3.5-4B-F16.gguf',
      url: hf('unsloth/Qwen3.5-4B-GGUF', 'mmproj-F16.gguf'),
      size: 672_423_616,
      sha256: 'cd88edcf8d031894960bb0c9c5b9b7e1fea6ebee02b9f7ce925a00d12891f864',
    },
  },
  {
    id: 'medium',
    name: 'Gemma 4 E4B',
    tier: k('متوسط'),
    about: k('من كوكل. بفحصنا فهمه للهجة وأوامر البرنامج أضعف من الخفيف.'),
    by: 'Google',
    file: 'gemma-4-E4B-it-Q4_0.gguf',
    url: hf('ggml-org/gemma-4-E4B-it-GGUF', 'gemma-4-E4B-it-Q4_0.gguf'),
    size: 4_590_807_392,
    sha256: 'a555b900214b477d8880e7832e0b8925e139b0159640036b09fe472b6f2097f2',
    needGb: 6,
  },
  {
    id: 'strong',
    name: 'Qwen3.5 9B',
    tier: k('قوي'),
    about: k('أذكى بالشرح والتخطيط الطويل. يريد كرت شاشة زين.'),
    by: 'Alibaba',
    file: 'Qwen3.5-9B-Q3_K_M.gguf',
    url: hf('unsloth/Qwen3.5-9B-GGUF', 'Qwen3.5-9B-Q3_K_M.gguf'),
    size: 4_673_643_744,
    sha256: '8fed90306e4f019e2bf35f3766470b7bc59ea1a9dae00f5ceb20b43cb5514393',
    needGb: 7,
  },
];
