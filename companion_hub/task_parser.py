"""
محلل مهام محلي ذكي — صفر تكلفة، يعمل بدون إنترنت.

يحوّل كلام الممنتج (عربي فصيح أو لهجة عراقية مع مصطلحات مونتاج إنجليزية) إلى مهام مرتبة:
  • التقسيم: «أول شي»، «وبعدين»، «وراها»، «لازم»، «وهمين»، الفواصل والأسطر و«و» التي تبدأ عملاً جديداً.
  • التصنيف على مراحل المونتاج: rough_cut, final_cut, camera, motion_plan, intro, vfx_ae, audio, color, export
  • استخراج المدة التقديرية: «نص ساعة»، «ربع ساعة»، «ساعتين»، «20 دقيقة»، «1.5 ساعة»...

نفس منطق المحلل المدمج في الواجهة (src/lib/taskTextParser.ts) حتى تتطابق النتائج.

اختياري: parse_with_llm() يستدعي Claude فقط إذا حفظ المستخدم مفتاح API في الإعدادات
(يصل المفتاح من تطبيق Electron على نفس الجهاز فقط، ولا يُخزَّن هنا أبداً).
"""
from __future__ import annotations

import logging
import re
from dataclasses import asdict, dataclass
from typing import Literal, Optional

log = logging.getLogger("companion_hub.parser")

EDITING_STAGES = (
    "rough_cut",
    "final_cut",
    "camera",
    "motion_plan",
    "intro",
    "vfx_ae",
    "audio",
    "color",
    "export",
)

MAX_TASKS = 40


@dataclass
class ParsedTask:
    title: str
    stage: str
    estimatedMinutes: Optional[int] = None
    confidence: float = 0.5

    def to_dict(self) -> dict:
        data = asdict(self)
        if data["estimatedMinutes"] is None:
            del data["estimatedMinutes"]
        return data


# ============================================================
# التطبيع
# ============================================================

_ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"
_DIGITS_TABLE = str.maketrans({d: str(i) for i, d in enumerate(_ARABIC_DIGITS)})
_TASHKEEL_RE = re.compile(r"[ً-ْٰـ]")


def normalize_arabic(s: str) -> str:
    """توحيد الحروف وإزالة التشكيل لتسهيل المطابقة (للمقارنة فقط وليس للعرض)."""
    s = _TASHKEEL_RE.sub("", s)
    s = re.sub(r"[إأآٱ]", "ا", s)
    s = s.replace("ى", "ي").replace("ة", "ه")
    return s.translate(_DIGITS_TABLE).lower()


# ============================================================
# تصنيف المرحلة
# ============================================================

# الترتيب مهم: العبارات الأدق أولاً (مثل «مؤثرات صوتية» قبل «مؤثرات»)
STAGE_KEYWORDS: list[tuple[str, list[str]]] = [
    ("audio", ["مؤثرات صوتيه", "صوتيات", "مكساج", "مكس", "صوت", "موسيقي", "ميوزك", "نويز", "audio", "music", "sfx", "mix", "voice", "فويس"]),
    ("final_cut", ["تقطيع نهائي", "قص نهائي", "نهائي", "فاينل", "final", "fine cut", "اللمسات الاخيره"]),
    ("rough_cut", ["تقطيع اولي", "قص اولي", "اولي", "rough", "فرز", "سلكت", "select", "مزامنه", "sync", "تقطيع", "قص", "cut"]),
    ("camera", ["تتبع", "تراكنك", "تراك", "tracking", "track", "كاميرا", "camera", "تثبيت", "stabiliz", "warp", "زووم", "zoom"]),
    ("motion_plan", ["تخطيط", "ستوري بورد", "ستوريبورد", "storyboard", "سكتش", "sketch", "plan", "بلان"]),
    ("intro", ["مقدمه", "انترو", "intro", "opener", "لوقو", "لوجو", "logo", "تايتل", "title"]),
    ("vfx_ae", ["افتر", "after", "مؤثرات", "افكت", "vfx", "كروما", "chroma", "green screen", "روتو", "roto", "ماسك", "mask", "موشن", "motion", "انيميشن", "animation", "كابشن", "caption", "نصوص", "lower third"]),
    ("color", ["تلوين", "الوان", "لون", "كلر", "color", "colour", "grade", "grading", "lut"]),
    ("export", ["تصدير", "اكسبورت", "export", "رندر", "render", "مراجعه", "review", "تسليم", "رفع", "upload"]),
]


def guess_stage(title: str, fallback: str = "rough_cut") -> str:
    text = normalize_arabic(title)
    best: Optional[str] = None
    best_score = 0
    for stage, words in STAGE_KEYWORDS:
        score = 0
        for w in words:
            if w in text:
                score += 2 if len(w) > 5 else 1  # العبارات الطويلة أدق
        if score > best_score:
            best_score = score
            best = stage
    return best or fallback


# ============================================================
# المدة التقديرية
# ============================================================

DURATION_PATTERNS: list[tuple[re.Pattern[str], callable]] = [
    (re.compile(r"(?:نص|نصف)\s*ساع[هة]"), lambda m: 30),
    (re.compile(r"ربع\s*ساع[هة]"), lambda m: 15),
    (re.compile(r"ساعتين"), lambda m: 120),
    (re.compile(r"(\d+(?:\.\d+)?)\s*(?:ساع[هة]|ساعات|hours?|h\b)", re.I), lambda m: round(float(m.group(1)) * 60)),
    (re.compile(r"(\d+)\s*(?:دقيق[هة]|دقايق|دقائق|دقيقتين|د\b|mins?|minutes?|m\b)", re.I), lambda m: int(m.group(1))),
    (re.compile(r"دقيقتين"), lambda m: 2),
    (re.compile(r"ساع[هة]"), lambda m: 60),
]

_TRAILING_PREP_RE = re.compile(r"\s(?:تقريبا|تقريباً|حوالي|خلال|يمكن|بـ?)\s*$")


def extract_minutes(text: str) -> tuple[Optional[int], str]:
    norm = text.translate(_DIGITS_TABLE)
    for pattern, to_minutes in DURATION_PATTERNS:
        m = pattern.search(norm)
        if not m:
            continue
        minutes = int(to_minutes(m))
        rest = norm.replace(m.group(0), " ", 1)
        rest = _TRAILING_PREP_RE.sub(" ", rest)
        rest = re.sub(r"\s+", " ", rest).strip()
        return (minutes if 0 < minutes <= 600 else None), rest
    return None, norm


# ============================================================
# التقسيم والتنظيف
# ============================================================

CONNECTORS = [
    "وبعدين", "بعدين", "وبعدها", "بعدها", "وراها", "ووراها", "وراه", "ووراه",
    "وورا هذا", "وبعد هذا", "بعد ذلك", "وبعد ذلك", "ثم", "وثم", "وهمين", "وهم",
    "وكمان", "وأخيراً", "واخيرا", "وآخر شي", "واخر شي", "then", "and then",
]
# الأطول أولاً حتى لا تبتلع «بعدين» جزءاً من «وبعدين»
_CONNECTOR_RE = re.compile(
    r"\s+(?:" + "|".join(re.escape(c) for c in sorted(CONNECTORS, key=len, reverse=True)) + r")\s+",
    re.I,
)

_LEADING_FILLERS_RE = re.compile(
    r"^(?:و\s*)?(?:اليوم|هسه|هسة|هسا|باجر|بكرة|بكره|أول\s*شي|اول\s*شي|ثاني\s*شي|ثالث\s*شي|أولاً|اولا|أولا|"
    r"ثانياً|ثانيا|ثالثاً|ثالثا|لازم|راح|رح|أريد|اريد|أبي|ابي|أبغى|ابغى|خلي|خلّي|نسوي|اسوي|أسوي|"
    r"نشتغل\s+على|اشتغل\s+على|أشتغل\s+على|عندي|المهمة|مهمة)\s+"
)

# «و» العادية لا تفصل مهام (الصوت والموسيقى = مهمة واحدة)، لكن «و» متبوعة بفعل عمل
# أو مرحلة مونتاج بدون «ال» تبدأ غالباً مهمة جديدة: «انترو بالافتر وتتبع كاميرا».
WAW_TASK_STARTERS = {
    normalize_arabic(w)
    for w in [
        "تتبع", "تراكنك", "تلوين", "رندر", "تصدير", "كروما", "روتو", "انترو", "مقدمه", "مونتاج", "تقطيع",
        "مكس", "مكساج", "تثبيت", "كابشن", "مراجعه", "تسليم", "تخطيط", "ستوري",
        "اضبط", "نضبط", "اسوي", "نسوي", "اعدل", "نعدل", "اشتغل", "نشتغل", "اكمل", "نكمل", "اقطع", "نقطع",
        "الون", "نلون", "اصدر", "نصدر", "اركب", "نركب", "اصلح", "نصلح",
    ]
}

_WAW_RE = re.compile(r"\s+و(\S+)")
_SPLIT_RE = re.compile(r"\n+|[،؛;]|(?<=[^\d])\.(?=\s|$)|\s-\s")
_LIST_MARK_RE = re.compile(r"^\s*(?:\d+[).\-]|[-•*])\s*")
_EDGE_PUNCT_RE = re.compile(r"^[\s\-–—•*:.،,؛;]+|[\s\-–—•*:.،,؛;]+$")


def _split_on_task_waw(piece: str) -> list[str]:
    parts: list[str] = []
    start = 0
    for m in _WAW_RE.finditer(piece):
        word = re.sub(r"[،,.؛;]+$", "", normalize_arabic(m.group(1)))
        left = piece[start : m.start()].strip()
        if word in WAW_TASK_STARTERS and len(left.split()) >= 2:
            parts.append(left)
            start = m.start(1)  # نبدأ من الكلمة بدون «و»
    parts.append(piece[start:].strip())
    return [p for p in parts if p]


def _clean_title(s: str) -> str:
    t = s.strip()
    for _ in range(3):
        t = _LEADING_FILLERS_RE.sub("", t).strip()
    t = _EDGE_PUNCT_RE.sub("", t).strip()
    return t[:160]


def parse_tasks_local(text: str) -> list[ParsedTask]:
    """يقسم النص إلى مهام مصنفة مع المدة التقديرية (بدون إنترنت)."""
    if not text or not text.strip():
        return []

    pieces: list[str] = []
    for chunk in _SPLIT_RE.split(text.replace("\r", "")):
        if not chunk:
            continue
        for sub in _CONNECTOR_RE.split(chunk):
            for part in _split_on_task_waw(sub):
                part = _LIST_MARK_RE.sub("", part).strip()
                if part:
                    pieces.append(part)

    tasks: list[ParsedTask] = []
    for piece in pieces:
        minutes, rest = extract_minutes(piece)
        title = _clean_title(rest)
        if len(title) < 2:
            continue
        tasks.append(ParsedTask(title=title, stage=guess_stage(title), estimatedMinutes=minutes))
    return tasks[:MAX_TASKS]


# ============================================================
# اختياري: Claude (فقط مع مفتاح API من الإعدادات)
# ============================================================

LLM_MODEL = "claude-opus-5-5"
LLM_TIMEOUT_S = 30.0

_LLM_SYSTEM = """You turn a video editor's spoken to-do list into a clean, ordered task list.
The speech is Arabic, usually Iraqi dialect, mixed with English editing terms (After Effects, Premiere, DaVinci, CapCut, keyframe, tracking, LUT, render...).
It may come from speech-to-text, so fix obvious transcription slips in editing terms.

Rules:
- One task per distinct piece of work, in the order the editor said them. Connectors such as «أول شي»، «وبعدين»، «وراها»، «لازم»، «وهمين» start new tasks.
- title: short and actionable, in the editor's own language and dialect (do not translate to English), without filler words or the duration.
- stage: exactly one of
  rough_cut (selects, sync, first assembly), final_cut (fine cut, polish), camera (tracking, stabilizing, zoom/camera moves),
  motion_plan (storyboard, sketching motion), intro (intro, logo, titles), vfx_ae (After Effects, VFX, chroma, roto, motion graphics, captions),
  audio (mix, music, SFX, noise cleanup, voice), color (color correction, grading, LUT), export (render, export, review, delivery, upload).
- estimated_minutes: only if the editor said a duration («نص ساعة» = 30, «ربع ساعة» = 15, «ساعتين» = 120), otherwise null.
- Ignore chit-chat that is not work. Return at most 40 tasks."""


def parse_with_llm(text: str, api_key: str) -> Optional[list[ParsedTask]]:
    """
    يرتب المهام عبر Claude. يرجع None عند أي مشكلة (لا مفتاح صالح، بدون إنترنت، رفض...)
    حتى يستخدم الخادم المحلل المحلي تلقائياً — المستخدم لا يرى خطأ أبداً.
    """
    key = (api_key or "").strip()
    if not text.strip() or not key.startswith("sk-ant-"):
        return None
    try:
        import anthropic
        from pydantic import BaseModel, Field
    except ImportError:
        log.warning("مكتبة anthropic غير مثبتة — pip install anthropic")
        return None

    Stage = Literal[
        "rough_cut", "final_cut", "camera", "motion_plan", "intro", "vfx_ae", "audio", "color", "export"
    ]

    class LlmTask(BaseModel):
        title: str = Field(description="Short actionable task title in the editor's language")
        stage: Stage
        estimated_minutes: Optional[int] = Field(default=None, description="Only if a duration was said")

    class LlmTaskList(BaseModel):
        tasks: list[LlmTask]

    try:
        client = anthropic.Anthropic(api_key=key, timeout=LLM_TIMEOUT_S, max_retries=1)
        response = client.beta.messages.parse(
            model=LLM_MODEL,
            max_tokens=8000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low"},
            system=_LLM_SYSTEM,
            messages=[{"role": "user", "content": text[:6000]}],
            output_format=LlmTaskList,
        )
    except anthropic.AuthenticationError:
        log.warning("مفتاح Claude غير صالح — سيُستخدم المحلل المحلي")
        return None
    except anthropic.RateLimitError:
        log.warning("تجاوز حد الطلبات في Claude — سيُستخدم المحلل المحلي")
        return None
    except anthropic.APIStatusError as err:
        log.warning("خطأ من Claude (%s) — سيُستخدم المحلل المحلي", err.status_code)
        return None
    except anthropic.APIConnectionError:
        log.info("لا اتصال بـ Claude — سيُستخدم المحلل المحلي")
        return None
    except Exception as err:  # أي خطأ آخر (تحليل JSON...) لا يوقف المستخدم
        log.warning("تعذر ترتيب المهام عبر Claude: %s", err)
        return None

    if response.stop_reason == "refusal" or response.parsed_output is None:
        return None

    tasks: list[ParsedTask] = []
    for t in response.parsed_output.tasks[:MAX_TASKS]:
        title = t.title.strip()[:160]
        if len(title) < 2:
            continue
        minutes = t.estimated_minutes if t.estimated_minutes and 0 < t.estimated_minutes <= 600 else None
        tasks.append(ParsedTask(title=title, stage=t.stage, estimatedMinutes=minutes, confidence=0.85))
    return tasks or None


def parse_tasks(text: str, api_key: Optional[str] = None) -> tuple[list[ParsedTask], str]:
    """Claude إن وُجد مفتاح ونجح، وإلا المحلل المحلي. يرجع (المهام، المحرك: llm | local)."""
    if api_key:
        llm_tasks = parse_with_llm(text, api_key)
        if llm_tasks:
            return llm_tasks, "llm"
    return parse_tasks_local(text), "local"


if __name__ == "__main__":  # تجربة سريعة: python task_parser.py "أول شي أقطع المقابلة وبعدين التلوين نص ساعة"
    import json
    import sys

    sample = " ".join(sys.argv[1:]) or "أول شي أتتبع اللقطة الثالثة، وبعدين أسوي المكساج نص ساعة، وراها التلوين"
    print(json.dumps([t.to_dict() for t in parse_tasks_local(sample)], ensure_ascii=False, indent=2))
