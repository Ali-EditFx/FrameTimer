"""فحص مسارات الهاتف على خادم حقيقي ببيانات مؤقتة.  التشغيل: .venv\\Scripts\\python test_server.py"""
import asyncio
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import websockets

HERE = Path(__file__).resolve().parent
CHUNK = 16 * 1024**2


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def call(method: str, path: str, body: bytes | None = None, token: str | None = None, **headers: str):
    req = urllib.request.Request(BASE + path, data=body, method=method, headers={k.replace("_", "-"): v for k, v in headers.items()})
    if token:
        req.add_header("X-FT-Token", token)
    try:
        with urllib.request.urlopen(req, timeout=40) as res:
            return res.status, json.loads(res.read() or b"{}")
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read() or b"{}")


async def scenario(data_dir: Path) -> None:
    run = lambda *a, **k: asyncio.to_thread(call, *a, **k)  # noqa: E731
    token = (await run("GET", "/connection-info"))[1]["token"]

    # رمز غلط، والميزة مطفية، وبدون برنامج
    assert (await run("GET", "/phone/state?t=wrong"))[0] == 401
    cmd = json.dumps({"cmd": "toggle"}).encode()
    js = {"Content_Type": "application/json"}
    assert (await run("POST", "/phone/command", cmd, "wrong", **js))[0] == 401
    assert (await run("POST", "/phone/command", cmd, token, **js))[0] == 403

    async with websockets.connect(BASE.replace("http", "ws") + "/ws/events") as ws:
        assert json.loads(await ws.recv())["type"] == "hello"
        rev = (await run("GET", f"/phone/state?t={token}"))[1]["rev"]
        # الانتظار الطويل يرجع فوراً أول ما تتغيّر الحالة
        waiting = asyncio.create_task(run("GET", f"/phone/state?t={token}&rev={rev}"))
        await asyncio.sleep(0.3)
        started = time.monotonic()
        await ws.send(json.dumps({"type": "phone_state", "enabled": True, "state": {"tasks": []}}))
        _, state = await waiting
        assert time.monotonic() - started < 1 and state["enabled"] and state["state"] == {"tasks": []}

        assert (await run("POST", "/phone/command", cmd, token, **js))[0] == 200
        while (event := json.loads(await ws.recv()))["type"] != "phone_command":
            pass
        assert event["cmd"] == "toggle"
        assert (await run("POST", "/phone/command", b'{"cmd":"shutdown"}', token, **js))[0] == 400

        await ws.send(json.dumps({"type": "phone_state", "enabled": False, "state": {"tasks": [1]}}))
        await asyncio.sleep(0.2)
        assert (await run("POST", "/phone/command", cmd, token, **js))[0] == 403
        assert (await run("GET", f"/phone/state?t={token}"))[1]["state"] is None

    # رفع بأجزاء: ينقطع بالنص ويكمّل
    blob = os.urandom(CHUNK * 2 + 12345)
    q = urllib.parse.urlencode({"name": "لقطة.mov", "size": len(blob), "mtime": "1"})
    assert (await run("POST", "/phone/upload/begin?" + q, b"", "wrong"))[0] == 401
    _, begin = await run("POST", "/phone/upload/begin?" + q, b"", token)
    pid = begin["id"]
    part = lambda i: blob[i * CHUNK : (i + 1) * CHUNK]  # noqa: E731
    assert (await run("PUT", f"/phone/upload/{pid}/2", part(2), token))[0] == 200
    assert (await run("PUT", f"/phone/upload/{pid}/0", part(0)[:100], token))[0] == 400
    assert (await run("PUT", f"/phone/upload/{pid}/3", b"x", token))[0] == 400
    assert (await run("POST", f"/phone/upload/{pid}/finish", b"", token))[0] == 409
    _, again = await run("POST", "/phone/upload/begin?" + q, b"", token)
    assert again["id"] == pid and again["done"] == [2]
    results = await asyncio.gather(*(run("PUT", f"/phone/upload/{pid}/{i}", part(i), token) for i in (0, 1)))
    assert all(r[0] == 200 for r in results)
    code, done = await run("POST", f"/phone/upload/{pid}/finish", b"", token)
    assert code == 200, done
    saved = next((data_dir / "uploads" / "inbox").glob("*.mov"))
    assert saved.read_bytes() == blob
    assert not list((data_dir / "uploads" / ".parts").iterdir())

    # ممنوعات الرفع
    bad = urllib.parse.urlencode({"name": "x.exe", "size": 10})
    assert (await run("POST", "/phone/upload/begin?" + bad, b"", token))[0] == 415
    huge = urllib.parse.urlencode({"name": "x.mov", "size": 1024**4 + 1})
    assert (await run("POST", "/phone/upload/begin?" + huge, b"", token))[0] == 413
    assert (await run("PUT", "/phone/upload/..%2f..%2fx/0", b"x", token))[0] in (404, 405)

    # رمز جديد يقطع الهاتف القديم
    assert (await run("POST", "/phone/reset-token", b""))[0] == 403
    key = (data_dir / ".desktop_key").read_text()
    assert (await run("POST", "/phone/reset-token", b"", X_FT_Desktop_Key=key))[0] == 200
    assert (await run("GET", f"/phone/status?t={token}"))[0] == 401


with tempfile.TemporaryDirectory() as tmp:
    port = free_port()
    BASE = f"http://127.0.0.1:{port}"
    env = {**os.environ, "FT_PORT": str(port), "FT_DATA_DIR": tmp, "FT_HOST": "127.0.0.1", "FT_MODELS_DIR": str(HERE / "models"), "HF_HUB_OFFLINE": "1"}
    proc = subprocess.Popen([sys.executable, str(HERE / "server.py")], env=env, stdout=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                if call("GET", "/health")[0] == 200:
                    break
            except OSError:
                time.sleep(0.5)
        asyncio.run(scenario(Path(tmp)))
        print("server ok")
    finally:
        proc.kill()
        proc.wait()
