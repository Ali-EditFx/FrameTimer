/**
 * عناصر متجر المكافآت — المصدر الوحيد للأسعار والأسماء.
 * السعر 0 = مجاني ومملوك دائماً (الافتراضي في كل فئة).
 * رسومات اللوغوات SVG في components/brand/LogoMarks.tsx (بنفس المعرّفات).
 */
import type { AlarmToneId, AmbientSoundId, LogoId, ShopCategory, ShopItem, SkinId, TimerStyleId } from '@/types/app';
import { tr } from '@/lib/i18n';

export const SHOP_ITEMS: ShopItem[] = [
  /* ---------------- السكينات ---------------- */
  {
    id: 'skin_ember',
    category: 'skin',
    name: tr('جمر'),
    description: tr('بني دافئ غامق ولمسة طماطمية — المظهر الأساسي'),
    price: 0,
    value: 'ember',
    swatch: ['#1a1210', '#2e211b', '#f0603a'],
  },
  {
    id: 'skin_paper',
    category: 'skin',
    name: tr('نهاري'),
    description: tr('مظهر فاتح مريح بضوء النهار'),
    price: 0,
    value: 'paper',
    swatch: ['#faf6f2', '#ffffff', '#c8401c'],
  },
  {
    id: 'skin_adobe_charcoal',
    category: 'skin',
    name: tr('فحم أدوبي'),
    description: tr('الرمادي الفحمي الكلاسيكي بلمسة زرقاء — مألوف لعين ممنتج Adobe'),
    price: 0,
    value: 'adobe-charcoal',
    swatch: ['#1d1d1f', '#2a2a2d', '#2d8ceb'],
  },
  {
    id: 'skin_davinci_slate',
    category: 'skin',
    name: tr('رمادي دافينشي'),
    description: tr('رمادي أردوازي محايد مع لمسة كهرمانية — مريح لجلسات التلوين'),
    price: 20,
    value: 'davinci-slate',
    swatch: ['#1b1d21', '#26292e', '#e0a24a'],
  },
  {
    id: 'skin_pure_oled',
    category: 'skin',
    name: tr('أوليد أسود نقي'),
    description: tr('أسود مطلق لشاشات OLED — أقل إجهاد في الغرف المظلمة'),
    price: 30,
    value: 'pure-oled',
    swatch: ['#000000', '#0d0d0d', '#e8e8e8'],
  },
  {
    id: 'skin_warm_studio',
    category: 'skin',
    name: tr('الاستوديو الدافئ'),
    description: tr('بني دافئ كإضاءة استوديو ليلية — للسهرات الطويلة'),
    price: 40,
    value: 'warm-studio',
    swatch: ['#1f1b18', '#2b2622', '#d08b5b'],
  },
  {
    id: 'skin_cool_silver_glass',
    category: 'skin',
    name: tr('زجاج فضي بارد'),
    description: tr('زجاج فضي شفاف بلون أزرق بارد — مظهر عصري هادئ'),
    price: 50,
    value: 'cool-silver-glass',
    swatch: ['#202327', '#2c3036', '#8fb4d9'],
  },
  {
    id: 'skin_forest',
    category: 'skin',
    name: tr('غابة الصبح'),
    description: tr('أخضر غامق هادي مثل ضوء بين الشجر'),
    price: 80,
    value: 'forest',
    swatch: ['#111814', '#22302a', '#7fc29b'],
  },
  {
    id: 'skin_midnight',
    category: 'skin',
    name: tr('نص الليل'),
    description: tr('أزرق ليلي عميق للي يشتغل لين الفجر'),
    price: 120,
    value: 'midnight',
    swatch: ['#0d1220', '#1c253a', '#8aa8ff'],
  },
  {
    id: 'skin_plum',
    category: 'skin',
    name: tr('برقوق'),
    description: tr('بنفسجي غامق بلمسة وردية'),
    price: 160,
    value: 'plum',
    swatch: ['#19111c', '#2e2033', '#e08fc4'],
  },
  {
    id: 'skin_rose',
    category: 'skin',
    name: tr('ورد الجوري'),
    description: tr('وردي غامق دافي'),
    price: 200,
    value: 'rose',
    swatch: ['#1c1113', '#352025', '#f08497'],
  },
  {
    id: 'skin_sunset',
    category: 'skin',
    name: tr('غروب بغداد'),
    description: tr('برتقالي وذهبي على سما غامقة'),
    price: 280,
    value: 'sunset',
    swatch: ['#1b1118', '#35212a', '#ffab5c'],
  },
  {
    id: 'skin_sand',
    category: 'skin',
    name: tr('رمل'),
    description: tr('فاتح رملي بأخضر هادي — مريح للنهار'),
    price: 100,
    value: 'sand',
    swatch: ['#efe6d6', '#fbf7ee', '#1f6f5c'],
  },

  /* ---------------- اللوغوات ---------------- */
  {
    id: 'logo_timeline_blade',
    category: 'logo',
    name: tr('شفرة التايملاين'),
    description: tr('ثلاث طبقات تايملاين يقطعها Playhead'),
    price: 0,
    value: 'timeline_blade',
  },
  {
    id: 'logo_keyframe_diamond',
    category: 'logo',
    name: tr('معين الـ Keyframe'),
    description: tr('معين Keyframe مع منحنى سرعة Ease'),
    price: 10,
    value: 'keyframe_diamond',
  },
  {
    id: 'logo_cinema_lens',
    category: 'logo',
    name: tr('عدسة السينما'),
    description: tr('عدسة سينمائية بشفرات Aperture'),
    price: 20,
    value: 'cinema_lens',
  },
  {
    id: 'logo_golden_clapper',
    category: 'logo',
    name: tr('كلاكيت المخرج الذهبي'),
    description: tr('كلاكيت مخطط بالذهب'),
    price: 35,
    value: 'golden_clapper',
  },
  {
    id: 'logo_frame_4k',
    category: 'logo',
    name: tr('إطار 4K'),
    description: tr('زوايا إطار الكاميرا مع علامة 4K'),
    price: 50,
    value: 'frame_4k',
  },
  {
    id: 'logo_waveform',
    category: 'logo',
    name: tr('موجة الصوت'),
    description: tr('أعمدة صوت بلون السكين'),
    price: 90,
    value: 'waveform',
  },
  {
    id: 'logo_film_reel',
    category: 'logo',
    name: tr('بكرة الفلم'),
    description: tr('بكرة سينما قديمة'),
    price: 140,
    value: 'film_reel',
  },
  {
    id: 'logo_crown',
    category: 'logo',
    name: tr('تاج المونتير'),
    description: tr('للي يكمل لآخر المشوار'),
    price: 350,
    value: 'crown',
  },

  /* ---------------- أشكال المؤقت ---------------- */
  {
    id: 'timer_classic',
    category: 'timer_style',
    name: tr('الحلقة الكلاسيكية'),
    description: tr('حلقة تقدم ناعمة ووقت واضح'),
    price: 0,
    value: 'classic',
  },
  {
    id: 'timer_smpte',
    category: 'timer_style',
    name: tr('التايم كود SMPTE'),
    description: tr('عدّاد HH:MM:SS:FF بالإطارات كأنك داخل التايملاين'),
    price: 25,
    value: 'smpte',
  },
  {
    id: 'timer_playhead',
    category: 'timer_style',
    name: tr('مؤشر التايملاين Playhead'),
    description: tr('تايملاين احترافي يتحرك عليه Playhead حتى نهاية الجلسة'),
    price: 40,
    value: 'playhead',
  },
  {
    id: 'timer_digits',
    category: 'timer_style',
    name: tr('أرقام كبيرة'),
    description: tr('الوقت وبس، بدون أي شي يشتت'),
    price: 60,
    value: 'digits',
  },
  {
    id: 'timer_film',
    category: 'timer_style',
    name: tr('شريط الفلم'),
    description: tr('كل إطار ينطفي كلما تقرب من النهاية'),
    price: 150,
    value: 'film',
  },

  /* ---------------- الأصوات والنغمات ---------------- */
  {
    id: 'alarm_cinema_bell',
    category: 'alarm',
    name: tr('جرس السينما'),
    description: tr('منبه — جرس عميق بصدى طويل'),
    price: 15,
    value: 'cinema_bell',
  },
  {
    id: 'alarm_studio_click',
    category: 'alarm',
    name: tr('نقرة استوديو'),
    description: tr('منبه — تكات ميترونوم ثم كلاكيت'),
    price: 20,
    value: 'studio_click',
  },
  {
    id: 'ambient_tape_hiss',
    category: 'ambient',
    name: tr('شريط كاسيت دافئ'),
    description: tr('صوت محيطي — Lo-Fi Tape Hiss'),
    price: 30,
    value: 'tape_hiss',
  },
  {
    id: 'ambient_room_tone',
    category: 'ambient',
    name: tr('همس استوديو'),
    description: tr('صوت محيطي — همس مكيف استوديو Room Tone'),
    price: 30,
    value: 'room_tone',
  },
];

export const SHOP_BY_ID: Record<string, ShopItem> = Object.fromEntries(SHOP_ITEMS.map((i) => [i.id, i]));

export const FREE_ITEM_IDS: string[] = SHOP_ITEMS.filter((i) => i.price === 0).map((i) => i.id);

export const itemsOf = (category: ShopCategory): ShopItem[] => SHOP_ITEMS.filter((i) => i.category === category);

/** العنصر المرتبط بقيمة (مثلاً سكين 'pure-oled' → skin_pure_oled) */
export function itemByValue(category: ShopCategory, value: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.category === category && i.value === value);
}

export const DEFAULT_EQUIPPED = {
  skin: 'ember' as SkinId,
  logo: 'timeline_blade' as LogoId,
  timerStyle: 'classic' as TimerStyleId,
  alarmTone: 'studio_bell' as AlarmToneId,
};

/** الأصوات المدفوعة (للمزامنة مع useAudioStore.unlockPremium) */
export const PREMIUM_SOUND_VALUES = SHOP_ITEMS.filter((i) => i.category === 'alarm' || i.category === 'ambient').map(
  (i) => ({ itemId: i.id, value: i.value as AmbientSoundId | AlarmToneId }),
);

export const CATEGORY_LABEL: Record<ShopCategory, string> = {
  skin: tr('السكينات'),
  logo: tr('اللوغوات'),
  timer_style: tr('المؤقت'),
  alarm: tr('نغمة منبه'),
  ambient: tr('صوت محيطي'),
};
