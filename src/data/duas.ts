/**
 * أبواب الأذكار: كل باب يجمع فصولاً من حصن المسلم (hisn.json) وآيات من المصحف (quran.json).
 * النصوص تُقرأ من المصدرين كما هي، وهنا الأرقام فقط: لا يُكتب نص شرعي باليد.
 */
import { k } from '@/lib/i18n';

/** [السورة، من آية، إلى آية] */
export type AyahRange = [number, number, number?];
export interface DhikrGroup {
  id: string;
  label: string;
  icon: string;
  /** القائمة الأصلية في adhkar.json، وعدّادها يبقى بمفتاحه القديم */
  base?: 'morning' | 'after' | 'sleep' | 'wake' | 'istighfar' | 'tasbih';
  chapters?: number[];
  ayat?: AyahRange[];
}

export const DHIKR_GROUPS: DhikrGroup[] = [
  { id: 'morning', label: k('أذكار الصباح'), icon: 'sun', base: 'morning' },
  { id: 'evening', label: k('أذكار المساء'), icon: 'moon', base: 'morning' },
  { id: 'after', label: k('بعد الصلاة'), icon: 'target', base: 'after', chapters: [33, 24] },
  { id: 'istighfar', label: k('الاستغفار والتوبة'), icon: 'heart', base: 'istighfar', chapters: [44], ayat: [[2, 286], [3, 16], [3, 147], [7, 23], [7, 151], [7, 155], [11, 47], [14, 41], [21, 87], [23, 109], [23, 118], [28, 16], [59, 10], [60, 5], [66, 8], [71, 28]] },
  { id: 'tasbih', label: k('التسبيح وفضله'), icon: 'sparkles', base: 'tasbih', chapters: [107] },
  { id: 'sleep', label: k('النوم'), icon: 'bed', base: 'sleep', chapters: [29, 30, 31] },
  { id: 'wake', label: k('الاستيقاظ'), icon: 'coffee', base: 'wake' },
  { id: 'quran', label: k('أدعية من القرآن'), icon: 'book', ayat: [[2, 127, 128], [2, 201], [2, 250], [3, 8, 9], [3, 38], [3, 53], [3, 191, 194], [7, 126], [10, 85, 86], [12, 101], [14, 40], [17, 24], [17, 80], [18, 10], [20, 25, 28], [20, 114], [21, 83], [21, 89], [23, 29], [23, 97, 98], [25, 65], [25, 74], [26, 83, 85], [27, 19], [28, 24], [37, 100], [46, 15], [60, 4], [66, 11]] },
  { id: 'prayer', label: k('أدعية داخل الصلاة'), icon: 'layers', chapters: [16, 17, 18, 19, 20, 21, 22, 23, 32] },
  { id: 'worry', label: k('الهم والكرب'), icon: 'heart', chapters: [34, 35, 43, 46, 53, 40, 45] },
  { id: 'needs', label: k('الدَّين والاستخارة'), icon: 'coins', chapters: [26, 41, 106, 122, 123] },
  { id: 'home', label: k('البيت والطعام'), icon: 'house', chapters: [10, 11, 69, 70, 71, 2, 3, 5, 6, 7, 8, 9] },
  { id: 'mosque', label: k('المسجد والأذان'), icon: 'chat', chapters: [12, 13, 14, 15] },
  { id: 'travel', label: k('السفر'), icon: 'plane', chapters: [95, 96, 97, 100, 101, 102, 103, 104, 105] },
  { id: 'sick', label: k('المرض والشفاء'), icon: 'stethoscope', chapters: [49, 50, 124, 51, 125] },
  { id: 'fasting', label: k('الصيام'), icon: 'apple', chapters: [67, 68, 73, 74, 75] },
  { id: 'people', label: k('مع الناس'), icon: 'handshake', chapters: [47, 48, 77, 79, 82, 84, 85, 87, 89, 93, 108, 112, 113] },
  { id: 'sky', label: k('المطر والريح'), icon: 'globe', chapters: [61, 62, 63, 64, 65, 66] },
  { id: 'hajj', label: k('الحج والعمرة'), icon: 'star', chapters: [115, 116, 117, 118, 119, 120, 121] },
  { id: 'loss', label: k('عند الفقد'), icon: 'heart', chapters: [54, 55, 56, 57, 58, 59, 60] },
];
