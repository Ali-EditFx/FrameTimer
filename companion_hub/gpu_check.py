"""
فحص سريع لتسريع كرت NVIDIA لـ Whisper (يستخدمه FrameTimer.cmd).
يطبع JSON ويخرج بـ 0 إذا كان CUDA جاهزاً (كرت + cuBLAS + cuDNN)، وإلا 1.
"""
from __future__ import annotations

import ctypes
import json
import os
import sys
from pathlib import Path


def register_nvidia_dlls() -> None:
    """نفس منطق server.py: مكتبات nvidia-* المثبتة عبر pip"""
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


def main() -> int:
    result: dict[str, object] = {"cudaDevices": 0, "cublas": False, "cudnn": False}
    if os.name == "nt":
        register_nvidia_dlls()
    try:
        import ctranslate2

        result["cudaDevices"] = int(ctranslate2.get_cuda_device_count())
    except Exception as err:  # noqa: BLE001
        result["error"] = str(err)
    if os.name == "nt":
        for key, dll in (("cublas", "cublas64_12.dll"), ("cudnn", "cudnn64_9.dll")):
            try:
                ctypes.WinDLL(dll)
                result[key] = True
            except OSError:
                pass
    print(json.dumps(result))
    return 0 if result["cudaDevices"] and result["cublas"] and result["cudnn"] else 1


if __name__ == "__main__":
    sys.exit(main())
