#!/usr/bin/env python3
"""Renders the Chrome Web Store images with headless Chrome, and copies them to the landing page.

    python3 store/src/render.py            # store images and the landing page's images
    python3 store/src/render.py store      # only store/*.png
    python3 store/src/render.py site       # only the landing page's images, from the existing store images

The landing page lives in the spite.github.io repository, next to this one; set SITE to its
pano-fetch folder if it is elsewhere. Set CHROME to the browser binary if it isn't found.
Works from WSL with Windows Chrome.
"""
import functools
import http.server
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STORE = ROOT / "store"
SITE = Path(os.environ.get("SITE") or ROOT.parent / "spite.github.io" / "pano-fetch")
WSL = shutil.which("wslpath") is not None and Path("/mnt/c").exists()
CHROME = os.environ.get("CHROME") or (
    "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" if WSL else shutil.which("google-chrome") or "chromium"
)

# name: (view, width, height)
VIEWS = {
    "screenshot-1": ("shot1", 1280, 800),
    "screenshot-2": ("shot2", 1280, 800),
    "screenshot-3": ("shot3", 1280, 800),
    "screenshot-4": ("shot4", 1280, 800),
    "promo-small-440x280": ("small", 440, 280),
    "promo-marquee-1400x560": ("marquee", 1400, 560),
}
# Rendered for the landing page only, into store/src/img.
POSTER = ("poster", 1600, 900)


def host_path(p):
    return subprocess.check_output(["wslpath", "-w", str(p)], text=True).strip() if WSL else str(p)


if WSL:
    PROFILE = f"C:\\Temp\\claude-store-render-{os.getpid()}"
    PROFILE_DIR = Path(f"/mnt/c/Temp/claude-store-render-{os.getpid()}")
else:
    PROFILE_DIR = Path(tempfile.mkdtemp(prefix="claude-store-render-"))
    PROFILE = str(PROFILE_DIR)


def reap():
    """Stops any Chrome process still using this run's profile."""
    if WSL:
        ps = (
            "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | "
            f"Where-Object {{ $_.CommandLine -like '*user-data-dir={PROFILE}*' }} | "
            "ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
        )
        subprocess.run(["powershell.exe", "-NoProfile", "-Command", ps], capture_output=True)
    else:
        subprocess.run(["pkill", "-f", f"user-data-dir={PROFILE}"], capture_output=True)


def serve():
    """Serves the repository over HTTP: WebGL refuses textures loaded from file:// pages."""
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    handler = functools.partial(Quiet, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def chrome(url, *args):
    cmd = [
        CHROME, "--headless=new", f"--user-data-dir={PROFILE}", "--mute-audio", "--hide-scrollbars",
        "--force-device-scale-factor=1", "--virtual-time-budget=8000", "--no-first-run",
        *(["--use-angle=d3d11"] if WSL else []), *args, url,
    ]
    try:
        return subprocess.run(cmd, capture_output=True, text=True, errors="replace", timeout=90)
    finally:
        reap()


def shoot(url, w, h, target):
    """Screenshots url into target, with one retry: a cold Chrome start occasionally exits without writing it."""
    for _ in range(2):
        target.unlink(missing_ok=True)
        chrome(url, f"--window-size={w},{h}", f"--screenshot={host_path(target)}")
        if target.exists():
            return
    sys.exit(f"failed to render {target.name}")


def render_store():
    server = serve()
    try:
        base = f"http://127.0.0.1:{server.server_port}/store/src/assets.html"
        for name, (view, w, h) in VIEWS.items():
            target = STORE / f"{name}.png"
            shoot(f"{base}?view={view}", w, h, target)
            print(f"store: {target.relative_to(ROOT)}")
        view, w, h = POSTER
        target = STORE / "src" / "img" / "hero-poster.png"
        shoot(f"{base}?view={view}", w, h, target)
        print(f"site: {target.relative_to(ROOT)}")
    finally:
        server.shutdown()


def export_site():
    """Copies what the landing page uses: WebP screenshots, the hero panorama and its poster, the viewer and a link preview."""
    from PIL import Image

    if not SITE.is_dir():
        sys.exit(f"landing page folder not found: {SITE} (set SITE)")
    out = SITE / "img"
    out.mkdir(exist_ok=True)
    for i in range(1, len([v for v in VIEWS if v.startswith("screenshot")]) + 1):
        Image.open(STORE / f"screenshot-{i}.png").convert("RGB").save(out / f"screenshot-{i}.webp", quality=86, method=6)
    Image.open(STORE / "src" / "img" / "sagrada.jpg").convert("RGB").save(out / "hero.webp", quality=80, method=6)
    Image.open(STORE / "src" / "img" / "hero-poster.png").convert("RGB").save(out / "hero-poster.webp", quality=70, method=6)
    # 1200x630 for link previews: the marquee scaled to that height, keeping the left side with the text.
    Image.open(STORE / "promo-marquee-1400x560.png").convert("RGB").resize((1575, 630), Image.LANCZOS).crop(
        (0, 0, 1200, 630)
    ).save(out / "og.jpg", quality=88)
    shutil.copyfile(ROOT / "src" / "assets" / "icon128.png", out / "icon-128.png")
    shutil.copyfile(STORE / "src" / "pano.js", SITE / "pano.js")
    print(f"site: {out} ({len(list(out.iterdir()))} files) and pano.js")


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    try:
        if what in ("all", "store"):
            render_store()
        if what in ("all", "site"):
            export_site()
    finally:
        reap()
        shutil.rmtree(PROFILE_DIR, ignore_errors=True)


if __name__ == "__main__":
    main()
