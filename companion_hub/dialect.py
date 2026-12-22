"""
تصحيح الإملاء بعد Whisper: كلمة مكان كلمة تشبهها لفظاً من القاموس، ولا تُقبل إلا إذا وافقها الصوت.
لا إضافة ولا حذف ولا إعادة ترتيب: تركيب الجملة يبقى كما قيل.
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Callable, Iterable

WORD = re.compile(r"[\w\u064b-\u0652]+")
DIACRITICS = re.compile(r"[\u064b-\u0652\u0640]")
# حروف متقاربة في السمع: استبدالها نصف خطأ
CLOSE = [set(x) for x in ("سصز", "تطد", "كقگغ", "جچشد", "ذزدظض", "حهخع", "اويىةه", "اأإآع", "بپ", "فڤ")]
PREFIXES = ("وال", "بال", "فال", "ال", "لل", "و", "ف", "ب", "ل", "")
# جمل يكتبها Whisper من عنده على الصمت والضجيج (من ترجمات المقاطع التي تدرّب عليها)
# سمعٌ خاطئ ثابت أبعد من أن تجده المسافة، والصوت هو الحكم هنا أيضاً
ALIASES = {"بر": ("باچر",), "بذر": ("باچر",), "بذا": ("باچر",), "باشر": ("باچر",), "باجر": ("باچر",), "حسن": ("هسه",), "اسم": ("هسه",), "هسهم": ("هسه",), "وشراء": ("وش راي",), "كبزه": ("خبز",), "قبزه": ("خبز",)}
PHANTOM = re.compile(
    r"اشتركوا? (في |ب)القناة|لا تنسوا? الاشتراك|شكرا ?ل?(لمشاهدة|كم على المشاهدة)|ترجمة نانسي|نانسي قنقر|تفعيل الجرس|الى اللقاء في الحلقة|"
    r"subtitles? by|thanks? for watching|please subscribe|amara\.org",
    re.I,
)


def plain(w: str) -> str:
    w = DIACRITICS.sub("", w.lower())
    return re.sub("[أإآ]", "ا", w).replace("ى", "ي")


def distance(a: str, b: str, limit: float) -> float:
    """مسافة تعديل، والحرف القريب في السمع بنصف خطأ."""
    if abs(len(a) - len(b)) > limit:
        return limit + 1
    prev = [float(i) for i in range(len(b) + 1)]
    for i, x in enumerate(a, 1):
        cur = [float(i)]
        for j, y in enumerate(b, 1):
            swap = 0.0 if x == y else 0.5 if any(x in g and y in g for g in CLOSE) else 1.0
            # حرف مدّ زائد أو ناقص نصف خطأ (شلون/شالون)
            cur.append(min(prev[j] + (0.5 if x in "اويةه" else 1), cur[j - 1] + (0.5 if y in "اويةه" else 1), prev[j - 1] + swap))
        if min(cur) > limit:
            return limit + 1
        prev = cur
    return prev[-1]


class Lexicon:
    def __init__(self, words: Iterable[str]) -> None:
        self.words: dict[str, str] = {}
        for w in words:
            self.words.setdefault(plain(w), w)

    @classmethod
    def load(cls, path: Path, extra: Iterable[str] = ()) -> "Lexicon":
        try:
            lines = path.read_text("utf-8").splitlines()
        except OSError:
            lines = []
        return cls([*extra, *(w for line in lines if not line.startswith("#") for w in line.split())])

    def known(self, word: str) -> bool:
        p = plain(word)
        return any(p[len(x):] in self.words for x in PREFIXES if p.startswith(x))

    def near(self, word: str, limit: int = 3) -> list[str]:
        """أقرب كلمات القاموس لفظاً، مع بقاء السوابق (والـ، بـ…)."""
        p = plain(word)
        found: dict[str, float] = {w: 0.0 for w in ALIASES.get(p.replace("ة", "ه"), ())}
        for x in PREFIXES:
            if not p.startswith(x) or len(p) - len(x) < 2:
                continue
            stem = p[len(x):]
            top = 1.0 if len(stem) <= 4 else 1.5 if len(stem) <= 6 else 2.0
            for k, w in self.words.items():
                if len(k) < 3 and len(stem) > 3:
                    continue
                d = distance(stem, k, top)
                if d <= top:
                    found[x + w] = min(d, found.get(x + w, 9))
        return [w for w, _ in sorted(found.items(), key=lambda kv: kv[1])[:limit]]


def drop_phantoms(text: str) -> str:
    """يحذف جمل الترجمات المعروفة، والكلمة المكررة أكثر من ثلاث مرات متتالية."""
    parts = [p for p in re.split(r"(?<=[.!؟?])\s+", text) if not PHANTOM.search(plain(p))]
    return re.sub(r"\b(\w+)(?:[\s،,]+\1\b){3,}", r"\1", " ".join(parts)).strip()


def correct(text: str, lexicon: Lexicon, score: Callable[[list[str]], list[float]], margin: float = 3.0, max_words: int = 8) -> str:
    """score يرجع لوغاريتم احتمال كل نص على الصوت نفسه. البديل يُقبل إذا لم يخسر أكثر من margin عن المكتوب."""
    spans = [m for m in WORD.finditer(text)]
    suspects = [m for m in spans if len(m.group()) > 1 and not m.group().isdigit() and re.search(r"[\u0621-\u064a]", m.group()) and (not lexicon.known(m.group()) or plain(m.group()) in ALIASES)][:max_words]
    # من الآخر إلى الأول حتى تبقى مواضع ما قبله صحيحة
    for m in reversed(suspects):
        options = [w for w in lexicon.near(m.group()) if plain(w) != plain(m.group())]
        if not options:
            continue
        texts = [text[: m.start()] + w + text[m.end():] for w in options]
        scores = score([text, *texts])
        best = max(range(len(texts)), key=lambda i: scores[i + 1])
        if scores[best + 1] > scores[0] - margin:
            text = texts[best]
    return text
