"""
companion_hub — خادم فريم تايمر المحلي الموحّد (منفذ واحد، الافتراضي 48765).

(أ) الذكاء الصوتي: تفريغ كلام الممنتج بـ faster-whisper على كرت NVIDIA (CUDA float16)
    مع تحويل تلقائي للمعالج (CPU int8) إذا لم يتوفر الكرت أو مكتباته، ثم ترتيب المهام.
(ب) جسر الهاتف: صفحة ويب للهاتف عبر QR لالتقاط الأوراق بالكاميرا ونقل الملفات إلى
    المشروع النشط، مع إشعار فوري لتطبيق Electron عبر WebSocket.

الأمان:
  • رمز ربط عشوائي (session_token) محفوظ على الحاسبة ويُدمج في رابط الـ QR — يبقى ثابتاً حتى تشتغل
    أيقونة الشاشة الرئيسية بالهاتف، ويتغيّر من زر «رمز جديد» بالبرنامج (فينقطع كل هاتف قديم).
  • أوامر الهاتف (المؤقت والمهام) قائمة محددة فقط، ومرفوضة إذا الميزة مطفية من البرنامج.
  • واجهات التطبيق (التفريغ، معلومات الاتصال، الحذف، الأحداث) لهذا الجهاز فقط (127.0.0.1).
  • فحص ترويسة Host (ضد DNS rebinding) + فحص Origin للـ WebSocket.
  • سجل الطلبات معطّل حتى لا يُطبع الرمز في الطرفية.

التشغيل:  .venv\\Scripts\\python server.py
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import math
import mimetypes
import os
import re
import secrets
import shutil
import socket
import sys
import tempfile
import threading
import time
import uuid
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional
from urllib.parse import quote

from fastapi import FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from pydantic import BaseModel
from starlette.datastructures import MutableHeaders

from dialect import Lexicon, correct, drop_phantoms
from task_parser import parse_tasks

# ============================================================
# الإعدادات
# ============================================================

VERSION = "1.3.0"
HERE = Path(__file__).resolve().parent
# ملفات المستخدم (الوارد، الموديلات، المفاتيح) — نسخة التثبيت تحطها خارج مجلد البرنامج
DATA_DIR = Path(os.environ.get("FT_DATA_DIR", HERE)).resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)
HOST = os.environ.get("FT_HOST", "0.0.0.0")
PORT = int(os.environ.get("FT_PORT", "48765"))
# رمز خروج متفق عليه مع مشغّل Electron: المنفذ محجوز ⇒ جرّب منفذاً آخر
EXIT_PORT_BUSY = 3
UPLOAD_DIR = Path(os.environ.get("FT_UPLOAD_DIR", DATA_DIR / "uploads")).resolve()
MODELS_DIR = Path(os.environ.get("FT_MODELS_DIR", DATA_DIR / "models")).resolve()
DEFAULT_MODEL = os.environ.get("FT_WHISPER_MODEL", "medium")
ALLOWED_MODELS = ("small", "medium", "large-v3-turbo")

TOKEN_FILE = DATA_DIR / ".phone_token"


def load_phone_token(fresh: bool = False) -> str:
    if not fresh:
        try:
            saved = TOKEN_FILE.read_text("utf-8").strip()
            if re.fullmatch(r"[\w\-]{20,64}", saved):
                return saved
        except OSError:
            pass
    token = secrets.token_urlsafe(18)
    TOKEN_FILE.write_text(token, "utf-8")
    return token


SESSION_TOKEN = load_phone_token()
# مشاركة ملف من الحاسبة تكشف محتواه للهاتف ⇒ لا يكفي أن يأتي الطلب من نفس الجهاز (أي صفحة متصفح تقدر)،
# بل يجب مفتاح لا يقرأه إلا برنامج على هذه الحاسبة.
DESKTOP_KEY = secrets.token_urlsafe(32)
DESKTOP_KEY_FILE = DATA_DIR / ".desktop_key"

# تنزيل النماذج العامة لا يحتاج حساب Hugging Face — نخفي التنبيه المزعج
os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

MAX_FILE_BYTES = 1024**4  # 1TB للملف الواحد
# الملفات الكبيرة تنقسم أجزاء: أكثر من جزء بنفس الوقت، والانقطاع يكمّل من نفس المكان
CHUNK_BYTES = 16 * 1024**2
PARTS_KEEP_DAYS = 7
OUTBOX_LIMIT = 500
MAX_AUDIO_BYTES = 60 * 1024**2
INDEX_LIMIT = 300
PHONE_ONLINE_WINDOW_S = 20

# لا نص تمهيدي لـ Whisper: كان يكتب كلماته في التسجيلات القصيرة وإن لم تُقل. القاموس يصحح بعد التفريغ بدلاً عنه
LEXICON_FILE = HERE / "lexicon.txt"
CPU_FIX_SEGMENTS = 2

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".heic", ".heif", ".tif", ".tiff", ".avif"}
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".3gp", ".mts", ".m2ts"}
AUDIO_EXT = {".mp3", ".m4a", ".aac", ".wav", ".flac", ".ogg", ".opus", ".amr", ".aiff", ".aif"}
# كل الأنواع مسموحة ما عدا ما ينفّذه ويندوز بنقرتين (حتى لا يصل برنامج متنكر بملف)
BLOCKED_EXT = {
    ".exe", ".msi", ".msix", ".appx", ".bat", ".cmd", ".com", ".scr", ".pif", ".ps1", ".psm1", ".vbs", ".vbe", ".js", ".jse",
    ".wsf", ".wsh", ".hta", ".cpl", ".lnk", ".url", ".reg", ".inf", ".dll", ".sys", ".jar", ".msc", ".scf", ".chm", ".application",
}

logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(levelname)-7s %(message)s", datefmt="%H:%M:%S")
log = logging.getLogger("companion_hub")
for noisy in ("httpx", "httpx2", "httpcore", "httpcore2", "huggingface_hub", "faster_whisper"):  # سطر لكل ملف أثناء تنزيل النموذج
    logging.getLogger(noisy).setLevel(logging.WARNING)

for stream in (sys.stdout, sys.stderr):  # طباعة عربية سليمة حتى عند تشغيله من Electron
    try:
        stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
    except Exception:
        pass


# ============================================================
# مكتبات NVIDIA (cuBLAS / cuDNN) المثبتة عبر pip — ويندوز فقط
# ============================================================

def _register_nvidia_dlls() -> None:
    if os.name != "nt":
        return
    try:
        import nvidia  # type: ignore[import-not-found]
    except ImportError:
        return
    for base in getattr(nvidia, "__path__", []):
        for bin_dir in Path(base).glob("*/bin"):
            try:
                os.add_dll_directory(str(bin_dir))
            except OSError:
                continue
            os.environ["PATH"] = f"{bin_dir}{os.pathsep}{os.environ.get('PATH', '')}"


_register_nvidia_dlls()


# ============================================================
# الشبكة المحلية
# ============================================================

def detect_lan_ip() -> Optional[str]:
    """عنوان الحاسبة على الواي فاي/الشبكة المحلية (بدون إرسال أي بيانات للخارج)."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))  # UDP بدون إرسال — فقط لمعرفة الواجهة الافتراضية
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith("127.") and not ip.startswith("169.254."):
                return ip
    except OSError:
        pass
    return None


def local_hostnames() -> set[str]:
    names = {"localhost", "127.0.0.1", "::1", "[::1]"}
    hostname = socket.gethostname().lower()
    names |= {hostname, f"{hostname}.local"}
    lan = detect_lan_ip()
    if lan:
        names.add(lan)
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None):
            names.add(str(info[4][0]).lower())
    except OSError:
        pass
    return names


class HostCache:
    def __init__(self) -> None:
        self.names = local_hostnames()
        self.at = time.monotonic()

    def allowed(self, host: str) -> bool:
        if host in self.names:
            return True
        if time.monotonic() - self.at > 15:  # تغيّر عنوان الشبكة (DHCP) ⇒ نحدّث القائمة
            self.names = local_hostnames()
            self.at = time.monotonic()
        return host in self.names


HOSTS = HostCache()


def lan_urls() -> dict[str, Any]:
    ip = detect_lan_ip()
    lan_url = f"http://{ip}:{PORT}" if ip else None
    return {
        "lanIp": ip,
        "lanAvailable": ip is not None,
        "lanUrl": lan_url or f"http://127.0.0.1:{PORT}",
        "phoneUrl": f"{lan_url or f'http://127.0.0.1:{PORT}'}/phone?t={SESSION_TOKEN}",
    }


# ============================================================
# Whisper (CUDA float16 ← → CPU int8)
# ============================================================

class ModelNotReady(Exception):
    pass


class WhisperEngine:
    def __init__(self) -> None:
        self.model: Any = None
        self.name: Optional[str] = None
        self.device: Optional[str] = None
        self.compute_type: Optional[str] = None
        self.loading: Optional[str] = None
        self.error: Optional[str] = None
        self.available = True
        self.cuda_devices = 0
        self._state = threading.Lock()
        self._infer = threading.Lock()
        self.requested_at = 0.0
        try:
            import ctranslate2  # noqa: F401  (يأتي مع faster-whisper)

            self.cuda_devices = int(ctranslate2.get_cuda_device_count())
        except Exception:
            self.cuda_devices = 0
        try:
            import faster_whisper  # noqa: F401
        except ImportError:
            self.available = False
            self.error = "faster-whisper غير مثبت — شغّل: pip install -r requirements.txt"

    @property
    def cuda(self) -> bool:
        return self.cuda_devices > 0

    def status(self) -> dict[str, Any]:
        return {
            "available": self.available,
            "model": self.name,
            "loaded": self.model is not None,
            "loading": self.loading,
            "device": self.device,
            "computeType": self.compute_type,
            "error": self.error,
        }

    def request(self, name: str) -> None:
        """يبدأ تحميل النموذج في الخلفية إن لم يكن محمّلاً أو قيد التحميل."""
        self.requested_at = time.monotonic()
        if not self.available or name not in ALLOWED_MODELS:
            return
        with self._state:
            if self.loading or (self.name == name and self.model is not None):
                return
            self.loading = name
            self.error = None
        threading.Thread(target=self._load_safe, args=(name,), daemon=True).start()

    def _load_safe(self, name: str, force_cpu: bool = False) -> None:
        try:
            self._load(name, force_cpu)
        except Exception as err:  # فشل نهائي (حتى على المعالج)
            log.error("تعذر تحميل Whisper %s: %s", name, err)
            with self._state:
                self.error = f"تعذر تحميل نموذج Whisper ({name}): {err}"
        finally:
            with self._state:
                self.loading = None

    def _load(self, name: str, force_cpu: bool = False) -> None:
        from faster_whisper import WhisperModel

        MODELS_DIR.mkdir(parents=True, exist_ok=True)
        attempts = [] if force_cpu or not self.cuda else [("cuda", "float16")]
        attempts.append(("cpu", "int8"))
        last_err: Optional[Exception] = None
        for device, compute in attempts:
            try:
                log.info("تحميل Whisper %s على %s (%s)… أول مرة قد يستغرق دقائق للتنزيل", name, device.upper(), compute)
                started = time.monotonic()
                model = WhisperModel(name, device=device, compute_type=compute, download_root=str(MODELS_DIR))
                if device == "cuda":
                    # مكتبات cuBLAS/cuDNN تُحمَّل عند أول تفريغ فقط ⇒ نجرّب ثانية صامتة الآن
                    import numpy as np

                    segments, _ = model.transcribe(np.zeros(16000, dtype=np.float32), language="ar", beam_size=1)
                    list(segments)
                with self._infer:  # لا نستبدل النموذج أثناء تفريغ جارٍ
                    old = self.model
                    self.model, self.name, self.device, self.compute_type = model, name, device, compute
                    del old
                log.info("Whisper %s جاهز على %s خلال %.1f ث", name, device.upper(), time.monotonic() - started)
                return
            except Exception as err:
                last_err = err
                if device == "cuda":
                    log.warning("CUDA غير متاح لـ Whisper (%s) — تحويل تلقائي للمعالج CPU/int8", err)
        raise last_err or RuntimeError("unknown")

    def transcribe(self, audio_path: str, name: str, words: tuple[str, ...] = ()) -> dict[str, Any]:
        if not self.available:
            raise ModelNotReady(self.error or "faster-whisper غير مثبت")
        if name not in ALLOWED_MODELS:
            name = self.name or DEFAULT_MODEL
        if self.model is None or self.name != name:
            self.request(name)
            if self.model is None:
                raise ModelNotReady(
                    self.error or f"نموذج Whisper ({name}) قيد التحميل — أول مرة فقط، حاول بعد قليل"
                )
            # نموذج آخر محمّل حالياً: نستخدمه الآن والمطلوب يتحمّل بالخلفية
        try:
            return self._run(audio_path, words)
        except RuntimeError as err:
            # مكتبات CUDA ناقصة تظهر غالباً عند أول تفريغ (cublas64_12.dll...) ⇒ نعيد على المعالج
            if self.device != "cuda":
                raise
            log.warning("فشل التفريغ على CUDA (%s) — إعادة المحاولة على المعالج", err)
            with self._state:
                self.loading = self.name
            try:
                self._load(self.name or DEFAULT_MODEL, force_cpu=True)
            finally:
                with self._state:
                    self.loading = None
            return self._run(audio_path, words)

    def _language(self, audio: Any) -> str:
        """عربي أو إنجليزي فقط. العربي هو الأصل (كلام مخلوط بمصطلحات)، والإنجليزي إذا كان واضح."""
        try:
            _, _, probs = self.model.detect_language(audio)
            p = dict(probs)
            return "en" if p.get("en", 0) > 0.6 and p.get("en", 0) > 3 * p.get("ar", 0) else "ar"
        except Exception:
            log.warning("تعذر كشف اللغة — نعتبرها عربي", exc_info=True)
            return "ar"

    def _scorer(self, audio: Any, language: str) -> Any:
        """يعيد سماع المقطع نفسه ويعطي كل نص درجة موافقته للصوت (لوغاريتم الاحتمال)."""
        import numpy as np
        from faster_whisper.audio import pad_or_trim
        from faster_whisper.tokenizer import Tokenizer

        features = self.model.feature_extractor(audio)[:, :3000]
        encoded = self.model.encode(pad_or_trim(features))
        tokenizer = Tokenizer(self.model.hf_tokenizer, True, task="transcribe", language=language)

        def score(texts: list[str]) -> list[float]:
            return [
                float(np.sum(np.log(np.maximum(self.model.model.align(encoded, tokenizer.sot_sequence, [tokenizer.encode(" " + t)], features.shape[-1])[0].text_token_probs, 1e-9))))
                for t in texts
            ]

        return score

    def _clean(self, audio: Any, segments: list[Any], language: str, words: tuple[str, ...]) -> str:
        """تصحيح كلمة بكلمة من القاموس وكلمات المستخدم. أي عطل هنا يُبقي نص Whisper كما هو."""
        lexicon = Lexicon.load(LEXICON_FILE, words)
        # shortcut: على المعالج نصحح التسجيل القصير فقط (إعادة السماع بطيئة)، يُرفع إذا صار أسرع
        fix = language == "ar" and (self.device == "cuda" or len(segments) <= CPU_FIX_SEGMENTS)
        out = []
        for seg in segments:
            text = drop_phantoms(seg.text.strip())
            if fix and text:
                try:
                    piece = audio[int(max(0.0, seg.start - 0.2) * 16000) : int((seg.end + 0.3) * 16000)]
                    text = correct(text, lexicon, self._scorer(piece, language))
                except Exception:
                    log.warning("تعذر تصحيح مقطع — يبقى كما كُتب", exc_info=True)
            out.append(text)
        return " ".join(t for t in out if t)

    def _run(self, audio_path: str, words: tuple[str, ...] = ()) -> dict[str, Any]:
        audio = decode_audio(audio_path)
        if audio.size < 1600:
            raise ValueError("التسجيل فارغ أو قصير جداً")
        with self._infer:
            started = time.monotonic()
            language = self._language(audio)
            segments, info = self.model.transcribe(
                audio,
                language=language,
                task="transcribe",
                beam_size=5,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 500},
                condition_on_previous_text=False,
            )
            # مقطع يشكّ النموذج نفسه أنه بلا كلام
            heard = [s for s in segments if not (s.no_speech_prob > 0.6 and s.avg_logprob < -0.8)]
            text = self._clean(audio, heard, language, words)
            return {
                "text": text,
                "language": info.language,
                "durationMs": int(info.duration * 1000),
                "processingMs": int((time.monotonic() - started) * 1000),
                "model": self.name,
                "device": self.device,
            }


def decode_audio(path: str):
    """
    فك أي تسجيل (webm/ogg/wav/m4a) إلى 16kHz mono float32 عبر PyAV مباشرة.
    (decode_audio في faster-whisper 1.2 يمرر وسيطاً حُذف من PyAV 16+ ⇒ نفك الصوت بأنفسنا)
    """
    import av
    import numpy as np

    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    chunks = []
    with av.open(path, mode="r") as container:
        for frame in container.decode(audio=0):
            frame.pts = None
            for out in resampler.resample(frame):
                chunks.append(out.to_ndarray().reshape(-1))
        for out in resampler.resample(None):
            chunks.append(out.to_ndarray().reshape(-1))
    if not chunks:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate(chunks).astype(np.float32) / 32768.0


ENGINE = WhisperEngine()


# ============================================================
# فهرس الملفات + اتصالات Electron والهاتف
# ============================================================

INDEX_FILE = UPLOAD_DIR / "index.json"
PROJECT_ID_RE = re.compile(r"^[A-Za-z0-9_\-]{1,64}$")
UNSAFE_NAME_RE = re.compile(r"[^\w\-.() ؀-ۿ]+")


def file_kind(ext: str) -> str:
    if ext in IMAGE_EXT:
        return "image"
    if ext in VIDEO_EXT:
        return "video"
    if ext in AUDIO_EXT:
        return "audio"
    return "file"


def safe_project_id(value: Optional[str]) -> str:
    return value if value and PROJECT_ID_RE.match(value) else "inbox"


def safe_stem(name: str) -> str:
    stem = UNSAFE_NAME_RE.sub("_", Path(name).stem).strip(" ._")
    return (stem or "file")[:80]


class Hub:
    def __init__(self) -> None:
        self.entries: list[dict[str, Any]] = []
        self.clients: set[WebSocket] = set()
        self.active_project: Optional[dict[str, str]] = None
        self.phone_last_seen = 0.0
        self.phone_agent: Optional[str] = None
        # ملفات الحاسبة المعروضة للهاتف (لهذه الجلسة فقط، بدون نسخ)
        self.outbox: list[dict[str, Any]] = []
        # التحكم من الهاتف: آخر حالة وصلت من البرنامج (المؤقت والمهام)، ورقم يزيد مع كل تغيير
        self.remote_enabled = False
        self.remote_state: Optional[dict[str, Any]] = None
        self.remote_rev = 0
        self.remote_changed = asyncio.Event()
        self._load_index()

    # ---------- الفهرس ----------

    def _load_index(self) -> None:
        try:
            data = json.loads(INDEX_FILE.read_text("utf-8"))
            self.entries = [e for e in data if isinstance(e, dict) and (UPLOAD_DIR / e["projectId"] / e["filename"]).is_file()]
        except Exception:
            self.entries = []

    def save_index(self) -> None:
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        tmp = INDEX_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.entries[:INDEX_LIMIT], ensure_ascii=False), "utf-8")
        os.replace(tmp, INDEX_FILE)

    def add(self, entry: dict[str, Any]) -> None:
        self.entries.insert(0, entry)
        del self.entries[INDEX_LIMIT:]
        self.save_index()

    def remove(self, project_id: str, filename: str) -> Optional[dict[str, Any]]:
        for i, e in enumerate(self.entries):
            if e["projectId"] == project_id and e["filename"] == filename:
                removed = self.entries.pop(i)
                self.save_index()
                return removed
        return None

    @staticmethod
    def to_inbox_file(entry: dict[str, Any]) -> dict[str, Any]:
        """بصيغة InboxFile في src/types/app.ts"""
        path = UPLOAD_DIR / entry["projectId"] / entry["filename"]
        return {
            "id": entry["id"],
            "name": entry["name"],
            "filename": entry["filename"],
            "type": entry["type"],
            "localPath": str(path),
            "url": f"/uploads/{entry['projectId']}/{quote(entry['filename'])}",
            "createdAt": entry["createdAt"],
            "projectId": entry["projectId"],
            "sizeBytes": entry["sizeBytes"],
            "mimeType": entry.get("mimeType"),
            "note": entry.get("note") or None,
            "source": entry.get("source", "phone_upload"),
        }

    # ---------- من الحاسبة إلى الهاتف ----------

    def outbox_public(self) -> list[dict[str, Any]]:
        return [{k: v for k, v in e.items() if k != "path"} for e in self.outbox]

    # ---------- التحكم من الهاتف ----------

    def set_remote(self, enabled: bool, state: Optional[dict[str, Any]]) -> None:
        self.remote_enabled = enabled
        self.remote_state = state if enabled else None
        self.remote_rev += 1
        self.remote_changed.set()
        self.remote_changed = asyncio.Event()

    # ---------- الهاتف ----------

    def phone_online(self) -> bool:
        return time.time() - self.phone_last_seen < PHONE_ONLINE_WINDOW_S

    async def touch_phone(self, user_agent: Optional[str]) -> None:
        was_online = self.phone_online()
        self.phone_last_seen = time.time()
        self.phone_agent = (user_agent or "")[:200] or None
        if not was_online:
            await self.broadcast({"type": "phone_connected", "userAgent": self.phone_agent})

    # ---------- البث ----------

    async def broadcast(self, event: dict[str, Any]) -> None:
        dead = []
        for ws in list(self.clients):
            try:
                await ws.send_json(event)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)


HUB = Hub()


# ============================================================
# التطبيق + الحماية
# ============================================================

LOOPBACK = {"127.0.0.1", "::1", "localhost"}
DESKTOP_ORIGIN_RE = re.compile(r"^(https?://(localhost|127\.0\.0\.1)(:\d+)?|null|file://)$")


def is_loopback(host: Optional[str]) -> bool:
    return bool(host) and (host in LOOPBACK or host.startswith("127.") or host == "::ffff:127.0.0.1")


def require_desktop(request: Request) -> None:
    if not is_loopback(request.client.host if request.client else None):
        raise HTTPException(403, "هذه الواجهة لتطبيق فريم تايمر على نفس الحاسبة فقط")


def token_ok(token: Optional[str]) -> bool:
    return bool(token) and secrets.compare_digest(token, SESSION_TOKEN)


def require_phone(token: Optional[str]) -> None:
    if not token_ok(token):
        raise HTTPException(401, "رابط الجلسة قديم — امسح رمز QR من البرنامج من جديد")


class HostGuard:
    """ASGI: يرفض أي Host ليس هذه الحاسبة (حماية من DNS rebinding) — HTTP و WebSocket."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: dict, receive: Any, send: Any) -> None:
        if scope["type"] in ("http", "websocket"):
            host = ""
            for key, value in scope.get("headers", []):
                if key == b"host":
                    host = value.decode("latin-1").lower()
                    break
            hostname = host.rsplit(":", 1)[0] if not host.startswith("[") else host.split("]")[0] + "]"
            if not HOSTS.allowed(hostname):
                if scope["type"] == "http":
                    await JSONResponse({"detail": "Host غير مسموح"}, status_code=421)(scope, receive, send)
                else:
                    await send({"type": "websocket.close", "code": 1008})
                return
        await self.app(scope, receive, send)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    DESKTOP_KEY_FILE.write_text(DESKTOP_KEY, "utf-8")
    await run_in_threadpool(clean_old_parts)

    async def preload() -> None:
        # ننتظر قليلاً: إذا طلب التطبيق نموذجاً آخر (warmup) لا ننزّل الافتراضي بلا داعٍ
        await asyncio.sleep(4)
        if ENGINE.requested_at == 0 and ENGINE.model is None:
            ENGINE.request(DEFAULT_MODEL)

    async def heartbeat() -> None:
        while True:
            await asyncio.sleep(20)
            await HUB.broadcast({"type": "ping", "phoneOnline": HUB.phone_online()})

    tasks = [asyncio.create_task(preload()), asyncio.create_task(heartbeat())]
    print_banner()
    yield
    for t in tasks:
        t.cancel()


app = FastAPI(title="FrameTimer companion_hub", version=VERSION, lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=DESKTOP_ORIGIN_RE.pattern,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)
app.add_middleware(HostGuard)


class SecurityHeaders:
    """ASGI مباشر: ما يعيد تغليف أجزاء الملف ⇒ التنزيل والرفع أسرع."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: dict, receive: Any, send: Any) -> None:
        async def send_with_headers(message: dict) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "no-referrer"
                headers.setdefault("Cache-Control", "no-store")
            await send(message)

        await self.app(scope, receive, send_with_headers if scope["type"] == "http" else send)


app.add_middleware(SecurityHeaders)


class BigFileResponse(FileResponse):
    chunk_size = 1024 * 1024


# ============================================================
# الحالة ومعلومات الاتصال
# ============================================================

class WarmupBody(BaseModel):
    model: str = DEFAULT_MODEL


def health_payload() -> dict[str, Any]:
    return {
        "ok": True,
        "app": "companion_hub",
        "version": VERSION,
        "cuda": ENGINE.cuda,
        "whisper": ENGINE.status(),
        "phoneOnline": HUB.phone_online(),
        "desktopClients": len(HUB.clients),
    }


@app.get("/health")
async def health(request: Request):
    # من الهاتف/الشبكة: تأكيد بسيط أن الخادم يعمل (لفحص الجدار الناري) بدون تفاصيل
    if not is_loopback(request.client.host if request.client else None):
        return {"ok": True, "app": "companion_hub"}
    return health_payload()


@app.get("/connection-info")
async def connection_info(request: Request):
    require_desktop(request)
    return {
        **health_payload(),
        **lan_urls(),
        "token": SESSION_TOKEN,
        "port": PORT,
        "uploadDir": str(UPLOAD_DIR),
        "phoneLastSeenAt": int(HUB.phone_last_seen * 1000) or None,
        "activeProject": HUB.active_project,
    }


@app.post("/warmup")
async def warmup(request: Request, body: WarmupBody):
    require_desktop(request)
    if body.model not in ALLOWED_MODELS:
        raise HTTPException(400, "نموذج غير مدعوم")
    ENGINE.request(body.model)
    return {"ok": True, "whisper": ENGINE.status()}


# ============================================================
# التفريغ وترتيب المهام
# ============================================================

class ParseTextBody(BaseModel):
    text: str


@app.post("/transcribe-and-parse")
async def transcribe_and_parse(
    request: Request,
    audio: UploadFile = File(...),
    parse: bool = Query(default=True),
    words: str = Form(default=""),
    x_frametimer_whisper_model: Optional[str] = Header(default=None),
    x_frametimer_llm_key: Optional[str] = Header(default=None),
):
    require_desktop(request)
    suffix = Path(audio.filename or "voice.webm").suffix.lower()
    if suffix not in {".webm", ".ogg", ".wav", ".m4a", ".mp3", ".opus"}:
        suffix = ".webm"

    tmp = tempfile.NamedTemporaryFile(prefix="ft-voice-", suffix=suffix, delete=False)
    try:
        size = 0
        with tmp:
            while chunk := await audio.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_AUDIO_BYTES:
                    raise HTTPException(413, "التسجيل أطول من المسموح")
                tmp.write(chunk)
        if size < 1000:
            raise HTTPException(400, "التسجيل فارغ")

        model = x_frametimer_whisper_model if x_frametimer_whisper_model in ALLOWED_MODELS else (ENGINE.name or DEFAULT_MODEL)
        try:
            result = await run_in_threadpool(ENGINE.transcribe, tmp.name, model, tuple(words[:6000].split()[:400]))
        except ModelNotReady as err:
            raise HTTPException(503, str(err)) from err
        except Exception as err:
            log.exception("فشل التفريغ")
            raise HTTPException(500, f"فشل التفريغ: {err}") from err

        if not parse:  # إملاء: نص فقط
            return {**result, "tasks": [], "engine": "whisper"}
        tasks, parser = await run_in_threadpool(parse_tasks, result["text"], x_frametimer_llm_key)
        log.info("تفريغ %.1f ث صوت خلال %.1f ث (%s) → %d مهام [%s]",
                 result["durationMs"] / 1000, result["processingMs"] / 1000, result["device"], len(tasks), parser)
        return {**result, "tasks": [t.to_dict() for t in tasks], "engine": "whisper", "parser": parser}
    finally:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass


@app.post("/parse-text")
async def parse_text(
    request: Request,
    body: ParseTextBody,
    x_frametimer_llm_key: Optional[str] = Header(default=None),
):
    require_desktop(request)
    text = body.text[:8000]
    tasks, parser = await run_in_threadpool(parse_tasks, text, x_frametimer_llm_key)
    return {"text": text, "tasks": [t.to_dict() for t in tasks], "engine": "whisper", "parser": parser}


# ============================================================
# جسر الهاتف
# ============================================================

PHONE_HTML = HERE / "phone_ui.html"
PHONE_CSP = (
    "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; "
    "style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
)

EXPIRED_HTML = """<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>فريم تايمر</title>
<body style="background:#151517;color:#e8e8ea;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center">
<div><h2 style="font-weight:600">الرابط قديم أو غير صحيح</h2>
<p style="color:#9a9aa2;line-height:1.8">افتح صفحة «النقل» في فريم تايمر على الحاسبة وامسح رمز QR من جديد.</p></div></body></html>"""


@app.get("/phone", response_class=HTMLResponse)
async def phone_page(request: Request, t: Optional[str] = Query(default=None)):
    if not token_ok(t):
        return HTMLResponse(EXPIRED_HTML, status_code=401)
    await HUB.touch_phone(request.headers.get("user-agent"))
    html = PHONE_HTML.read_text("utf-8")
    return HTMLResponse(html, headers={"Content-Security-Policy": PHONE_CSP, "X-Frame-Options": "DENY"})


@app.get("/phone/icon.png")
async def phone_icon():
    return FileResponse(HERE / "icon.png", headers={"Cache-Control": "public, max-age=86400"})


@app.post("/phone/reset-token")
async def reset_phone_token(request: Request, x_ft_desktop_key: Optional[str] = Header(default=None)):
    """رمز جديد ⇒ كل هاتف كان مربوط ينقطع ويحتاج يمسح الرمز من جديد."""
    global SESSION_TOKEN
    require_desktop_key(request, x_ft_desktop_key)
    SESSION_TOKEN = load_phone_token(fresh=True)
    HUB.phone_last_seen = 0.0
    return {"ok": True, **lan_urls()}


# ============================================================
# التحكم من الهاتف: المؤقت والاستراحة والمهام
# ============================================================

LONG_POLL_S = 20
PHONE_COMMANDS = {"toggle", "skip", "reset", "extend", "phase", "five", "task_done", "task_active", "task_add", "water", "habit", "pray", "plan", "tasbih", "note"}
NOTE_CHARS = 4000


class PhoneCommand(BaseModel):
    cmd: str
    arg: Optional[str] = None


@app.get("/phone/state")
async def phone_state(request: Request, t: Optional[str] = Query(default=None), rev: int = Query(default=-1)):
    """الحالة الحالية. إذا الهاتف عنده آخر نسخة (rev) ننتظر التغيير لحد 20 ثانية ⇒ تحديث فوري بلا طلبات متكررة."""
    require_phone(t)
    await HUB.touch_phone(request.headers.get("user-agent"))
    if rev == HUB.remote_rev:
        try:
            await asyncio.wait_for(HUB.remote_changed.wait(), LONG_POLL_S)
        except asyncio.TimeoutError:
            pass
        require_phone(t)  # الرمز ممكن تبدّل أثناء الانتظار
    return {
        "ok": True,
        "rev": HUB.remote_rev,
        "enabled": HUB.remote_enabled,
        "desktopConnected": len(HUB.clients) > 0,
        "now": int(time.time() * 1000),
        "state": HUB.remote_state,
    }


@app.post("/phone/command")
async def phone_command(body: PhoneCommand, x_ft_token: Optional[str] = Header(default=None)):
    require_phone(x_ft_token)
    if not HUB.remote_enabled:
        raise HTTPException(403, "التحكم من التلفون مطفي بالبرنامج")
    if body.cmd not in PHONE_COMMANDS:
        raise HTTPException(400, "أمر غير معروف")
    if not HUB.clients:
        raise HTTPException(409, "البرنامج مغلق بالحاسبة")
    await HUB.broadcast({"type": "phone_command", "cmd": body.cmd, "arg": (body.arg or "").strip()[: NOTE_CHARS if body.cmd == "note" else 200]})
    return {"ok": True}


@app.get("/phone/status")
async def phone_status(request: Request, t: Optional[str] = Query(default=None)):
    require_phone(t)
    await HUB.touch_phone(request.headers.get("user-agent"))
    recent = []
    for e in HUB.entries[:15]:
        f = Hub.to_inbox_file(e)
        recent.append({
            "id": f["id"], "name": f["name"], "type": f["type"], "sizeBytes": f["sizeBytes"],
            "createdAt": f["createdAt"], "note": f["note"], "projectName": e.get("projectName"),
            "thumb": f"{f['url']}?t={SESSION_TOKEN}" if f["type"] == "image" else None,
        })
    return {
        "ok": True,
        "desktopConnected": len(HUB.clients) > 0,
        "project": HUB.active_project,
        "recent": recent,
        "outbox": HUB.outbox_public(),
        "maxFileBytes": MAX_FILE_BYTES,
    }


@dataclass
class Target:
    path: Path
    name: str
    ext: str
    note: str
    source: str
    mime: str
    project_id: str
    project_name: Optional[str]


def plan_target(name: str, note: str, source: str, content_type: str) -> Target:
    """اسم ومكان الملف داخل مجلد المشروع النشط (مع رفض البرامج التنفيذية)."""
    original = Path(name.strip() or "file").name
    mime = content_type.split(";")[0].strip()
    ext = Path(original).suffix.lower()
    if not ext:
        ext = mimetypes.guess_extension(mime) or ""
        ext = ".jpg" if ext in (".jpe", ".jfif") else ext
    if ext.rstrip(". ") in BLOCKED_EXT:
        raise HTTPException(415, f"برامج التشغيل ({ext}) ممنوعة للحماية — اضغطها بملف zip إذا تحتاجها")
    if not re.fullmatch(r"(\.[\w\-]{1,12})?", ext):
        ext = ""

    note = note.strip()[:300]
    source = source if source in ("phone_camera", "phone_upload") else "phone_upload"
    project = HUB.active_project
    project_id = safe_project_id(project["id"] if project else None)

    # اسم صورة الكاميرا: الملاحظة إن وُجدت (مثل «تخطيط موشن المشهد 3») وإلا اسم الملف الأصلي
    stem = safe_stem(note) if source == "phone_camera" and note else safe_stem(original)
    folder = UPLOAD_DIR / project_id
    folder.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    path = folder / f"{stamp}_{stem}{ext}"
    n = 2
    while path.exists():
        path = folder / f"{stamp}_{stem}-{n}{ext}"
        n += 1
    return Target(path, f"{stem}{ext}", ext, note, source, mime, project_id, project["name"] if project else None)


async def register_upload(target: Target, size: int) -> dict[str, Any]:
    entry = {
        "id": f"inb_{uuid.uuid4().hex[:12]}",
        "projectId": target.project_id,
        "projectName": target.project_name,
        "name": target.name,
        "filename": target.path.name,
        "type": file_kind(target.ext),
        "mimeType": mimetypes.guess_type(target.path.name)[0] or target.mime or None,
        "sizeBytes": size,
        "note": target.note or None,
        "source": target.source,
        "createdAt": int(time.time() * 1000),
    }
    HUB.add(entry)
    inbox_file = Hub.to_inbox_file(entry)
    await HUB.broadcast({"type": "file_uploaded", "projectId": target.project_id, "file": inbox_file})
    log.info("وصل من الهاتف: %s (%.1f MB) → %s", entry["name"], size / 1024**2, target.project_id)
    return {"ok": True, "file": {**inbox_file, "localPath": None}, "projectName": target.project_name}


@app.post("/phone/upload")
async def phone_upload(
    request: Request,
    t: Optional[str] = Query(default=None),
    name: str = Query(default="file"),
    note: str = Query(default=""),
    source: str = Query(default="phone_upload"),
    x_ft_token: Optional[str] = Header(default=None),
):
    """
    رفع ملف واحد كجسم الطلب مباشرة (بدون multipart) ⇒ يُكتب على القرص أثناء الوصول
    بدون نسخة مؤقتة — مهم لفيديوهات الهاتف الكبيرة. الهاتف يرسل الملفات واحداً تلو الآخر.
    """
    require_phone(x_ft_token or t)
    await HUB.touch_phone(request.headers.get("user-agent"))

    length = int(request.headers.get("content-length") or 0)
    if length > MAX_FILE_BYTES:
        raise HTTPException(413, "الملف أكبر من 1TB")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    if length > shutil.disk_usage(UPLOAD_DIR).free - 1024**3:
        raise HTTPException(507, "ماكو مساحة كافية على الحاسبة لهذا الملف")

    target = plan_target(name, note, source, request.headers.get("content-type", ""))
    partial = target.path.with_name(target.path.name + ".part")

    size = 0
    try:
        with open(partial, "wb") as fh:
            async for chunk in request.stream():
                size += len(chunk)
                if size > MAX_FILE_BYTES:
                    raise HTTPException(413, "الملف أكبر من 1TB")
                fh.write(chunk)
        if size == 0:
            raise HTTPException(400, "الملف فارغ")
        os.replace(partial, target.path)
    except BaseException:
        try:
            partial.unlink(missing_ok=True)
        except OSError:
            pass
        raise

    return await register_upload(target, size)


# ---------- الملفات الكبيرة: أجزاء متوازية مع تكملة بعد الانقطاع ----------

PARTS_DIR = UPLOAD_DIR / ".parts"
PART_ID_RE = re.compile(r"^[0-9a-f]{32}$")
# كل قراءة وكتابة لملف المتابعة تحت القفل: ويندوز يرفض فتح ملف أثناء تبديله
PART_LOCK = threading.RLock()


def part_paths(part_id: str) -> tuple[Path, Path]:
    if not PART_ID_RE.match(part_id):
        raise HTTPException(404, "الرفع غير موجود")
    return PARTS_DIR / f"{part_id}.part", PARTS_DIR / f"{part_id}.json"


def read_part(part_id: str) -> dict[str, Any]:
    data, meta = part_paths(part_id)
    with PART_LOCK:
        try:
            info = json.loads(meta.read_text("utf-8"))
        except (OSError, ValueError):
            raise HTTPException(404, "الرفع غير موجود — ابدأ من جديد") from None
        if not data.is_file():
            raise HTTPException(404, "الرفع غير موجود — ابدأ من جديد")
        return info


def clean_old_parts() -> None:
    """أجزاء ما كملت من أسبوع تنحذف حتى ما تاكل مساحة."""
    if not PARTS_DIR.is_dir():
        return
    limit = time.time() - PARTS_KEEP_DAYS * 86400
    for p in PARTS_DIR.iterdir():
        try:
            if p.stat().st_mtime < limit:
                p.unlink()
        except OSError:
            pass


@app.post("/phone/upload/begin")
async def upload_begin(
    request: Request,
    size: int = Query(gt=0),
    name: str = Query(default="file"),
    note: str = Query(default=""),
    mtime: str = Query(default="", max_length=40),
    mime: str = Query(default="", max_length=120),
    x_ft_token: Optional[str] = Header(default=None),
):
    """نفس الملف (اسم + حجم + تاريخ) يرجع لنفس الرفع ⇒ نرسل الأجزاء الناقصة فقط."""
    require_phone(x_ft_token)
    await HUB.touch_phone(request.headers.get("user-agent"))
    if size > MAX_FILE_BYTES:
        raise HTTPException(413, "الملف أكبر من 1TB")
    plan_target(name, note, "phone_upload", mime)  # النوع الممنوع ينرفض قبل ما نستلم شي
    part_id = hashlib.sha256(f"{name}|{size}|{mtime}".encode()).hexdigest()[:32]
    data, meta = part_paths(part_id)

    def prepare() -> list[int]:
        with PART_LOCK:
            PARTS_DIR.mkdir(parents=True, exist_ok=True)
            if data.is_file() and meta.is_file():
                try:
                    return json.loads(meta.read_text("utf-8"))["done"]
                except (ValueError, KeyError):
                    pass
            if size > shutil.disk_usage(UPLOAD_DIR).free - 1024**3:
                raise HTTPException(507, "ماكو مساحة كافية على الحاسبة لهذا الملف")
            data.write_bytes(b"")
            meta.write_text(json.dumps({"size": size, "name": name, "note": note, "mime": mime, "done": []}, ensure_ascii=False), "utf-8")
            return []

    done = await run_in_threadpool(prepare)
    return {"ok": True, "id": part_id, "chunk": CHUNK_BYTES, "done": done}


@app.put("/phone/upload/{part_id}/{index}")
async def upload_chunk(request: Request, part_id: str, index: int, x_ft_token: Optional[str] = Header(default=None)):
    require_phone(x_ft_token)
    info = await run_in_threadpool(read_part, part_id)
    offset = index * CHUNK_BYTES
    if index < 0 or offset >= info["size"]:
        raise HTTPException(400, "جزء غير صحيح")
    expected = min(CHUNK_BYTES, info["size"] - offset)
    body = bytearray()
    async for piece in request.stream():
        body += piece
        if len(body) > expected:
            raise HTTPException(400, "حجم الجزء غير صحيح")
    if len(body) != expected:
        raise HTTPException(400, "الجزء وصل ناقص")
    HUB.phone_last_seen = time.time()

    def write() -> None:
        data, meta = part_paths(part_id)
        with open(data, "r+b") as fh:
            fh.seek(offset)
            fh.write(body)
        # الجزء ينحسب «واصل» فقط بعد ما ينكتب
        with PART_LOCK:
            current = read_part(part_id)
            if index not in current["done"]:
                current["done"].append(index)
                tmp = meta.with_suffix(".tmp")
                tmp.write_text(json.dumps(current, ensure_ascii=False), "utf-8")
                os.replace(tmp, meta)

    await run_in_threadpool(write)
    info = await run_in_threadpool(read_part, part_id)
    done = sum(min(CHUNK_BYTES, info["size"] - i * CHUNK_BYTES) for i in info["done"])
    await HUB.broadcast({"type": "upload_progress", "id": part_id, "name": info["name"], "done": done, "total": info["size"]})
    return {"ok": True}


@app.post("/phone/upload/{part_id}/finish")
async def upload_finish(part_id: str, x_ft_token: Optional[str] = Header(default=None)):
    require_phone(x_ft_token)

    def assemble() -> tuple[Target, int]:
        with PART_LOCK:
            info = read_part(part_id)
            data, meta = part_paths(part_id)
            if len(info["done"]) != math.ceil(info["size"] / CHUNK_BYTES) or data.stat().st_size != info["size"]:
                raise HTTPException(409, "باقي أجزاء ما وصلت")
            target = plan_target(info["name"], info["note"], "phone_upload", info["mime"])
            os.replace(data, target.path)
            meta.unlink(missing_ok=True)
            return target, info["size"]

    target, size = await run_in_threadpool(assemble)
    return await register_upload(target, size)


# ============================================================
# من الحاسبة إلى الهاتف
# ============================================================

class OutboxBody(BaseModel):
    paths: list[str] = []


def require_desktop_key(request: Request, key: Optional[str]) -> None:
    require_desktop(request)
    if not key or not secrets.compare_digest(key.encode(), DESKTOP_KEY.encode()):
        raise HTTPException(403, "هذه الواجهة لبرنامج فريم تايمر فقط")


@app.post("/outbox")
async def share_files(request: Request, body: OutboxBody, x_ft_desktop_key: Optional[str] = Header(default=None)):
    require_desktop_key(request, x_ft_desktop_key)
    added = []
    for raw in body.paths[:OUTBOX_LIMIT]:
        path = Path(raw)
        if not path.is_absolute() or not path.is_file():
            continue
        added.append({
            "id": f"out_{uuid.uuid4().hex[:16]}",
            "name": path.name,
            "type": file_kind(path.suffix.lower()),
            "sizeBytes": path.stat().st_size,
            "mimeType": mimetypes.guess_type(path.name)[0],
            "createdAt": int(time.time() * 1000),
            "downloads": 0,
            "path": str(path),
        })
    if not added:
        raise HTTPException(400, "ما وصل أي ملف صالح (المجلدات ما تنرسل، اضغطها zip)")
    HUB.outbox = (added + HUB.outbox)[:OUTBOX_LIMIT]
    await HUB.broadcast({"type": "outbox_changed", "files": HUB.outbox_public()})
    return {"ok": True, "files": HUB.outbox_public()}


@app.get("/outbox")
async def list_outbox(request: Request):
    require_desktop(request)
    return {"ok": True, "files": HUB.outbox_public()}


@app.delete("/outbox/{item_id}")
async def unshare_file(request: Request, item_id: str):
    """إيقاف المشاركة فقط — الملف الأصلي على الحاسبة لا يُمس. all = الكل"""
    require_desktop(request)
    HUB.outbox = [e for e in HUB.outbox if item_id != "all" and e["id"] != item_id]
    await HUB.broadcast({"type": "outbox_changed", "files": HUB.outbox_public()})
    return {"ok": True, "files": HUB.outbox_public()}


@app.get("/phone/file/{item_id}")
async def phone_download(
    request: Request,
    item_id: str,
    t: Optional[str] = Query(default=None),
    view: bool = Query(default=False),
):
    require_phone(t)
    entry = next((e for e in HUB.outbox if e["id"] == item_id), None)
    if not entry:
        raise HTTPException(404, "الحاسبة أوقفت مشاركة هذا الملف")
    if not Path(entry["path"]).is_file():
        raise HTTPException(410, "الملف انحذف أو تغيّر مكانه على الحاسبة")
    # التنزيل المجزأ (Range) يعيد الطلب عدة مرات — نحسب أول جزء فقط
    if not view and request.headers.get("range", "bytes=0-").startswith("bytes=0-"):
        entry["downloads"] += 1
        await HUB.broadcast({"type": "outbox_changed", "files": HUB.outbox_public()})
    inline = view and entry["type"] in ("image", "video", "audio")
    return BigFileResponse(entry["path"], filename=entry["name"], content_disposition_type="inline" if inline else "attachment")


# ============================================================
# ملفات الصندوق (للتطبيق) — العرض، القائمة، الحذف
# ============================================================

def resolve_upload(project_id: str, filename: str) -> Path:
    if not PROJECT_ID_RE.match(project_id):
        raise HTTPException(404, "غير موجود")
    path = (UPLOAD_DIR / project_id / filename).resolve()
    if path.parent != (UPLOAD_DIR / project_id).resolve() or not path.is_file() or path.name == "index.json":
        raise HTTPException(404, "غير موجود")
    return path


@app.get("/uploads/{project_id}/{filename}")
async def get_upload(request: Request, project_id: str, filename: str, t: Optional[str] = Query(default=None)):
    if not (is_loopback(request.client.host if request.client else None) or token_ok(t)):
        raise HTTPException(401, "غير مصرح")
    path = resolve_upload(project_id, filename)
    return FileResponse(path, headers={"Cache-Control": "private, max-age=3600"}, content_disposition_type="inline")


@app.get("/files")
async def list_files(request: Request, project_id: Optional[str] = Query(default=None)):
    require_desktop(request)
    entries = [e for e in HUB.entries if not project_id or e["projectId"] == project_id]
    return {"ok": True, "files": [Hub.to_inbox_file(e) for e in entries]}


@app.delete("/uploads/{project_id}/{filename}")
async def delete_upload(request: Request, project_id: str, filename: str):
    require_desktop(request)
    removed = HUB.remove(project_id, filename)
    try:
        path = resolve_upload(project_id, filename)
        path.unlink()
    except HTTPException:
        if not removed:
            raise
    await HUB.broadcast({"type": "file_deleted", "projectId": project_id, "fileId": removed["id"] if removed else None})
    return {"ok": True}


# ============================================================
# WebSocket: أحداث فورية لتطبيق Electron
# ============================================================

@app.websocket("/ws/events")
async def ws_events(ws: WebSocket):
    origin = ws.headers.get("origin")
    client_host = ws.client.host if ws.client else None
    if not is_loopback(client_host) or (origin and not DESKTOP_ORIGIN_RE.match(origin)):
        await ws.close(code=1008)
        return
    await ws.accept()
    HUB.clients.add(ws)
    await ws.send_json({"type": "hello", "version": VERSION, "phoneOnline": HUB.phone_online(), "whisper": ENGINE.status()})
    try:
        while True:
            msg = await ws.receive_json()
            if not isinstance(msg, dict):
                continue
            if msg.get("type") == "active_project":
                pid, pname = msg.get("projectId"), msg.get("projectName")
                if isinstance(pid, str) and PROJECT_ID_RE.match(pid):
                    HUB.active_project = {"id": pid, "name": str(pname or "")[:200]}
                else:
                    HUB.active_project = None
            elif msg.get("type") == "phone_state":
                remote = msg.get("state")
                HUB.set_remote(msg.get("enabled") is True, remote if isinstance(remote, dict) else None)
            elif msg.get("type") == "ping":
                await ws.send_json({"type": "pong"})
    except (WebSocketDisconnect, RuntimeError, ValueError):
        pass
    finally:
        HUB.clients.discard(ws)
        if not HUB.clients:
            HUB.set_remote(False, None)


# ============================================================
# التشغيل
# ============================================================

def print_banner() -> None:
    urls = lan_urls()
    device = "NVIDIA CUDA" if ENGINE.cuda else "CPU (بدون كرت NVIDIA)"
    lines = [
        "",
        "  ┌─ فريم تايمر — companion_hub ─────────────────────────",
        f"  │  الخادم:      http://127.0.0.1:{PORT}",
        f"  │  الشبكة:      {urls['lanUrl'] if urls['lanAvailable'] else 'لا يوجد اتصال بشبكة محلية'}",
        f"  │  Whisper:     {DEFAULT_MODEL} على {device}",
        f"  │  الملفات:     {UPLOAD_DIR}",
        "  │  رمز QR للهاتف: من البرنامج ← «ربط الهاتف»",
        "  └──────────────────────────────────────────────────────",
        "",
    ]
    print("\n".join(lines), flush=True)


class PortBusy(Exception):
    pass


def open_listen_socket(host: str, port: int) -> socket.socket:
    """
    يفتح منفذ الاستماع بحجز حصري.
    ويندوز يسمح لبرنامجين بنفس المنفذ إذا ربط أحدهما 127.0.0.1 والآخر 0.0.0.0 —
    فيرد البرنامج الآخر على طلبات فريم تايمر بصمت. الفحص + SO_EXCLUSIVEADDRUSE يمنعان ذلك.
    """
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.settimeout(0.5)
        if probe.connect_ex(("127.0.0.1", port)) == 0:
            raise PortBusy(f"المنفذ {port} مستخدم من برنامج آخر على هذا الجهاز")
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)  # type: ignore[attr-defined]
        sock.bind((host, port))
        sock.listen(256)
    except OSError as err:
        sock.close()
        raise PortBusy(f"تعذر حجز المنفذ {port}: {err}") from err
    sock.set_inheritable(True)
    return sock


if __name__ == "__main__":
    import multiprocessing

    import uvicorn

    multiprocessing.freeze_support()  # نسخة exe

    try:
        listen_sock = open_listen_socket(HOST, PORT)
    except PortBusy as err:
        log.error("%s — شغّل الخادم من فريم تايمر ليختار منفذاً بديلاً تلقائياً، أو حدّد FT_PORT", err)
        sys.exit(EXIT_PORT_BUSY)

    server = uvicorn.Server(uvicorn.Config(app, log_level="warning", access_log=False))
    try:
        asyncio.run(server.serve(sockets=[listen_sock]))
    except KeyboardInterrupt:
        pass
