"""
TubeNote — Automated End-to-End Verification Suite
1. Runs JS DOM/UX test suite inside real headless Google Chrome (Blink + V8) via local HTTP server:
   - Caption XML v1, Timedtext XML v3 & JSON3 parsing with Korean/English UTF-8
   - YouTube Transcript Panel DOM fallback (cues + section header chapters)
   - Korean & English clean paragraph merging (2s+ gap, chapter boundary, sentence punctuation, overlap dedupe)
   - Clickable timestamp links ([03:42](https://youtu.be/<id>?t=222), [1:05:09](...))
   - SubRip (.srt) HH:MM:SS,mmm timecode format & non-overlap validation
   - AI Summary presets (Free Key Summary vs Pro Study Notes / Action Items / Custom) & $ literal safety
   - Free 3/day Markdown export limit & daily reset vs Pro Gumroad unlock, refund revocation & 30-day offline grace
   - YouTube SPA transition (yt-navigate-finish Video A -> Video B -> Home) & Shadow DOM widget
2. Validates exported Markdown (with/without Chapter TOC), .srt, .txt & .json artifacts in Python.
3. Smoke-tests popup.html in headless Chrome (Free 0/3 quota, CleanParse Lab ChatTable & PromptKit cross-links).
4. Audits manifest.json minimal permissions, strict MV3 CSP, PNG icon dimensions, and ZERO production bypass keys.
"""

from __future__ import annotations

import functools
import html
import http.server
import json
from pathlib import Path
import re
import socketserver
import struct
import subprocess
import sys
import threading

ROOT_DIR = Path(__file__).resolve().parent.parent
EXT_DIR = ROOT_DIR / "extension"

CHROME_CANDIDATES = [
    Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
    Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
    Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
    Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
    # Linux / CI container
    Path("/usr/bin/google-chrome"),
    Path("/usr/bin/google-chrome-stable"),
    Path("/usr/bin/chromium"),
    Path("/usr/bin/chromium-browser"),
    Path("/usr/bin/microsoft-edge"),
    Path("/opt/google/chrome/chrome"),
]

# Playwright's bundled "Google Chrome for Testing" build, matched by version.
PLAYWRIGHT_CHROME_GLOBS = [
    Path.home() / ".cache/ms-playwright",
    Path("/workspace/.cache/ms-playwright"),
]


def is_linux() -> bool:
    return sys.platform.startswith("linux")


def browser_flags() -> list[str]:
    """Container-safe headless flags: --no-sandbox is only needed off Windows/macOS."""
    flags = ["--headless=new", "--disable-gpu"]
    if is_linux():
        flags += ["--no-sandbox", "--disable-dev-shm-usage"]
    return flags


def find_browser() -> Path:
    for p in CHROME_CANDIDATES:
        if p.exists():
            return p
    for root in PLAYWRIGHT_CHROME_GLOBS:
        if not root.is_dir():
            continue
        for candidate in sorted(root.glob("chromium-*/chrome-linux64/chrome"), reverse=True):
            if candidate.exists():
                return candidate
    raise FileNotFoundError("Could not find Chrome or Edge binary for headless DOM tests.")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:  # noqa: A002
        pass


def run_browser_tests() -> dict:
    handler = functools.partial(QuietHandler, directory=str(ROOT_DIR))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            browser = find_browser()
            url = f"http://127.0.0.1:{port}/tests/test_harness.html"
            cmd = [
                str(browser),
                *browser_flags(),
                "--virtual-time-budget=6000",
                "--dump-dom",
                url,
            ]
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=30,
                check=False,
            )
            if proc.returncode != 0:
                raise RuntimeError(f"Headless browser exited with {proc.returncode}: {proc.stderr[:400]}")

            match = re.search(r'<pre id="test-result">(.*?)</pre>', proc.stdout, re.DOTALL)
            if not match:
                raise RuntimeError(f"Could not find test-result JSON in dumped DOM:\n{proc.stdout[:600]}")

            raw_json = html.unescape(match.group(1)).strip()
            return json.loads(raw_json)
        finally:
            httpd.shutdown()


def verify_exported_artifacts(artifacts: dict) -> None:
    # 1. Markdown with Pro Chapter TOC
    md_toc = artifacts["markdownWithToc"]
    assert "## Table of Contents" in md_toc, "Chapter TOC header missing in Pro Markdown"
    assert "[03:42](https://youtu.be/abc123XYZ89?t=222)" in md_toc, "Clickable 03:42 link missing"
    assert "[1:05:09](https://youtu.be/abc123XYZ89?t=3909)" in md_toc, "Clickable >1h link missing"
    assert "### 02. 핵심 아키텍처" in md_toc, "Korean chapter heading missing"

    # 2. Markdown Free (no Chapter TOC)
    md_free = artifacts["markdownFree"]
    assert "## Table of Contents" not in md_free, "Free Markdown should not contain Chapter TOC"
    assert "[03:42](https://youtu.be/abc123XYZ89?t=222)" in md_free

    # 3. SubRip (.srt) strict timecode validation
    srt = artifacts["srtOutput"]
    blocks = [b.strip() for b in srt.strip().split("\n\n") if b.strip()]
    assert len(blocks) == 7, f"Expected 7 SRT blocks, got {len(blocks)}"
    tc_re = re.compile(r"^\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}$")
    for idx, block in enumerate(blocks, start=1):
        lines = block.splitlines()
        assert lines[0] == str(idx), f"SRT index mismatch: expected {idx}, got {lines[0]}"
        assert tc_re.match(lines[1]), f"Invalid SRT timecode line: {lines[1]}"
    assert "00:03:42,000 --> 00:03:45,100" in srt, "Expected 03:42 SRT timecode missing"
    assert "01:05:09,400 --> 01:05:13,400" in srt, "Expected 1:05:09 SRT timecode missing"

    # 4. Plain Text (.txt)
    txt = artifacts["txtOutput"]
    assert "[03:42]" in txt and "실전 YouTube AI 요약 파이프라인" in txt

    # 5. Structured JSON (.json)
    data = json.loads(artifacts["jsonOutput"])
    assert data.get("app") == "TubeNote", f"Unexpected app: {data.get('app')}"
    assert data.get("vendor") == "CleanParse Lab", f"Unexpected vendor: {data.get('vendor')}"
    assert data.get("schemaVersion") == 1
    assert data["video"]["id"] == "abc123XYZ89"
    assert len(data["chapters"]) == 3
    assert len(data["paragraphs"]) == 4
    assert len(data["cues"]) == 7


def verify_png_icons() -> None:
    for size in (16, 32, 48, 128):
        icon_path = EXT_DIR / "icons" / f"icon{size}.png"
        assert icon_path.is_file(), f"Missing icon: {icon_path}"
        blob = icon_path.read_bytes()
        assert blob[:8] == b"\x89PNG\r\n\x1a\n", f"Invalid PNG header in {icon_path.name}"
        w, h = struct.unpack(">II", blob[16:24])
        assert (w, h) == (size, size), f"{icon_path.name} has dimensions {w}x{h}, expected {size}x{size}"


def verify_popup_renders_in_headless_chrome() -> None:
    handler = functools.partial(QuietHandler, directory=str(ROOT_DIR))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            browser = find_browser()
            url = f"http://127.0.0.1:{port}/extension/popup/popup.html"
            cmd = [
                str(browser),
                *browser_flags(),
                "--virtual-time-budget=4000",
                "--dump-dom",
                url,
            ]
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=30,
                check=False,
            )
            assert proc.returncode == 0, f"Popup headless render failed: {proc.stderr[:300]}"
            dom = proc.stdout
            assert "0 / 3 Free Clean MD exports today" in dom, "Free 0/3 MD quota text missing in popup"
            assert "Key Summary" in dom and "Study Notes" in dom and "Action Items" in dom, "AI presets missing"
            assert "ChatGPT" in dom and "Claude" in dom and "Gemini" in dom, "AI quick-launch buttons missing"
            assert "CleanParse Lab" in dom, "CleanParse Lab branding missing in popup footer"
            assert "chattable-ai-exporter" in dom, "ChatTable cross-link missing in popup footer"
            assert "promptkit-ai-extension" in dom, "PromptKit cross-link missing in popup footer"
        finally:
            httpd.shutdown()


def verify_manifest_csp_and_no_bypass_keys() -> None:
    manifest_path = EXT_DIR / "manifest.json"
    manifest_str = manifest_path.read_text(encoding="utf-8")
    manifest = json.loads(manifest_str)

    assert manifest["manifest_version"] == 3, "Must be Manifest V3"
    assert len(manifest["description"]) <= 132, f"Description exceeds 132 chars: {len(manifest['description'])}"
    assert set(manifest.get("permissions", [])) == {"activeTab", "storage"}, (
        f"Permissions must be strictly activeTab & storage, got {manifest.get('permissions')}"
    )
    assert manifest.get("host_permissions") == ["https://api.gumroad.com/*"], (
        f"host_permissions must be strictly https://api.gumroad.com/*, got {manifest.get('host_permissions')}"
    )
    assert "<all_urls>" not in manifest_str, "<all_urls> is forbidden"
    assert "*://*/*" not in manifest_str, "*://*/* is forbidden"

    cs_matches = manifest["content_scripts"][0]["matches"]
    assert cs_matches == ["https://www.youtube.com/watch*"], (
        f"content_scripts matches must be strictly https://www.youtube.com/watch*, got {cs_matches}"
    )

    for icon_path in manifest["icons"].values():
        assert (EXT_DIR / icon_path).is_file(), f"Missing icon: {icon_path}"
    for js_path in manifest["content_scripts"][0]["js"]:
        assert (EXT_DIR / js_path).is_file(), f"Missing content script: {js_path}"
    for css_path in manifest["content_scripts"][0]["css"]:
        assert (EXT_DIR / css_path).is_file(), f"Missing content css: {css_path}"
    assert (EXT_DIR / manifest["background"]["service_worker"]).is_file()
    assert (EXT_DIR / manifest["action"]["default_popup"]).is_file()

    # Strict MV3 CSP audit on popup HTML
    popup_html = (EXT_DIR / "popup" / "popup.html").read_text(encoding="utf-8")
    assert not re.search(r"<script(?![^>]*\bsrc=)", popup_html, re.IGNORECASE), "Inline <script> forbidden by MV3 CSP"
    assert not re.search(r"\bon[a-z]+\s*=", popup_html, re.IGNORECASE), "Inline event handlers forbidden by MV3 CSP"
    assert "cdn.jsdelivr" not in popup_html.lower() and "unpkg.com" not in popup_html.lower()

    # Strict static JS audit: no eval, no new Function, no innerHTML, no CDNs, and ZERO test/bypass keys
    forbidden_patterns = [
        (r"\beval\s*\(", "eval() forbidden"),
        (r"new\s+Function", "new Function forbidden"),
        (r"\.innerHTML\s*=", "innerHTML assignment forbidden for XSS safety"),
        (r"cdn\.jsdelivr|unpkg\.com|cdnjs\.cloudflare", "External CDN forbidden"),
        (r"OFFLINE_TEST_KEYS|offlineTestMode|DEMO-PRO|PRO-TEST", "Test/bypass license key forbidden in production"),
    ]
    for js_file in EXT_DIR.rglob("*.js"):
        src = js_file.read_text(encoding="utf-8")
        for pat, err_msg in forbidden_patterns:
            assert not re.search(pat, src, re.IGNORECASE), f"{err_msg} in {js_file.relative_to(EXT_DIR)}"


def main() -> int:
    print("=== TubeNote Automated Verification Suite ===")
    browser_data = run_browser_tests()

    passed_count = 0
    failed_count = 0
    for item in browser_data["results"]:
        status = "PASS" if item["passed"] else "FAIL"
        print(f"  [{status}] {item['name']}")
        if item["passed"]:
            passed_count += 1
        else:
            failed_count += 1
            print(f"         Error: {item.get('error')}")

    py_tests = [
        (
            "Exported Markdown (TOC & Free), .srt timecodes, .txt & .json schema verification",
            lambda: verify_exported_artifacts(browser_data["artifacts"]),
        ),
        (
            "Generated PNG icon signatures & exact dimensions (16/32/48/128)",
            verify_png_icons,
        ),
        (
            "Popup UI Headless Chrome smoke test (0/3 quota, AI presets, CleanParse Lab ChatTable & PromptKit links)",
            verify_popup_renders_in_headless_chrome,
        ),
        (
            "MV3 manifest minimal permissions, strict CSP, XSS & ZERO production bypass key audit",
            verify_manifest_csp_and_no_bypass_keys,
        ),
    ]

    for name, fn in py_tests:
        try:
            fn()
            print(f"  [PASS] {name}")
            passed_count += 1
        except Exception as exc:  # noqa: BLE001
            print(f"  [FAIL] {name}")
            print(f"         Error: {exc}")
            failed_count += 1

    total = passed_count + failed_count
    print(f"\nResult: {passed_count}/{total} tests passed.")
    return 0 if failed_count == 0 and browser_data.get("allPassed") else 1


if __name__ == "__main__":
    sys.exit(main())
