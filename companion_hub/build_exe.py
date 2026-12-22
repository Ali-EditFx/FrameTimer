"""يحوّل الخادم إلى build/pack/companion_hub/companion_hub.exe حتى يشتغل بدون بايثون عند الناس.

    .venv\\Scripts\\python -m pip install pyinstaller
    .venv\\Scripts\\python build_exe.py
"""
import shutil
import tempfile
from pathlib import Path

import PyInstaller.__main__

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "build" / "pack"

if __name__ == "__main__":
    work = tempfile.mkdtemp(prefix="ft-hub-")
    try:
        PyInstaller.__main__.run([
            str(HERE / "server.py"), "--noconfirm", "--clean", "--console", "--name", "companion_hub",
            "--distpath", str(OUT), "--workpath", work, "--specpath", work,
            "--icon", str(HERE.parent / "build" / "icon.ico"), "--paths", str(HERE),
            "--add-data", f"{HERE / 'phone_ui.html'};.", "--add-data", f"{HERE / 'icon.png'};.", "--add-data", f"{HERE / 'lexicon.txt'};.",
            "--collect-submodules", "uvicorn", "--collect-data", "faster_whisper",
            # مكتبات CUDA حجمها أكثر من 2GB ⇒ نسخة الناس تستعمل المعالج
            "--exclude-module", "nvidia", "--exclude-module", "tkinter",
        ])
    finally:
        shutil.rmtree(work, ignore_errors=True)
