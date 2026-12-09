# TubeNote — Clean YouTube Transcript & AI Summary Exporter

100% browser-local Chrome & Edge Extension (**Manifest V3**) by **CleanParse Lab** — extracts YouTube captions locally on `https://www.youtube.com/watch*`, merges broken auto-captions into clean paragraphs with clickable `[MM:SS](https://youtu.be/<id>?t=<sec>)` timestamp links, exports **`.md` / `.srt` / `.txt` / `.json`**, and copies **1-click AI Summary prompts** for ChatGPT, Claude & Google Gemini. Zero backend servers (`$0` server cost).

## Project Structure

```text
chrome_ext_tubenote/
├── extension/                    # Unpacked Chrome / Edge extension
│   ├── manifest.json             # MV3 manifest (permissions: activeTab, storage; host: api.gumroad.com only)
│   ├── icons/                    # Generated PNG icons (16, 32, 48, 128)
│   ├── lib/
│   │   ├── transcript-extractor.js # Caption tracks (JSON3/XML v1 & v3) + Transcript Panel DOM fallback + chapters
│   │   ├── paragraph-merger.js   # Clean paragraph merging (punctuation, 2s+ pause, chapter boundaries, dedupe)
│   │   ├── prompt-presets.js     # Key Summary (Free) + Study Notes / Action Items / Custom AI Prompt (Pro)
│   │   ├── exporter.js           # Clean .md (with optional Chapter TOC), .srt, .txt, .json & clipboard helpers
│   │   └── license-manager.js    # Serverless Gumroad API v2 verification, refund revocation, 30-day offline grace
│   ├── background/
│   │   └── service-worker.js     # Gumroad verification messaging, daily Free MD quota, safe AI tab launcher
│   ├── content/
│   │   ├── content.js            # Non-intrusive Shadow DOM widget + YouTube SPA (yt-navigate-finish) support
│   │   └── content.css           # Minimal Shadow DOM host reset
│   └── popup/
│       ├── popup.html            # Strict MV3 CSP Dark/Light popup + CleanParse Lab ChatTable/PromptKit links
│       ├── popup.css
│       └── popup.js
├── tests/
│   ├── test_harness.html         # Headless Chrome DOM/SPA/Export/License test suite
│   └── test_runner.py            # Runs headless Chrome + Python artifact, icon, popup, CSP & zero-bypass audits
├── scripts/
│   ├── generate_icons.py         # Pure-Python anti-aliased PNG icon generator
│   └── build_package.py          # Clean Web Store .zip packager & CRC verifier
├── dist/
│   └── tubenote-v1.0.0.zip
├── PRIVACY_POLICY.md
└── CHROME_WEB_STORE_LISTING.md
```

## Quick Start

### 1. Load Unpacked in Chrome or Edge
1. Open `chrome://extensions` (or `edge://extensions`)
2. Enable **Developer mode**
3. Click **Load unpacked** and select `chrome_ext_tubenote/extension/`
4. Open any `https://www.youtube.com/watch?v=...` video

### 2. Configure Live Gumroad Product ID Before Store Publishing
Update `CONFIG.GUMROAD_PRODUCT_ID` and `CONFIG.GUMROAD_CHECKOUT_URL` in [extension/lib/license-manager.js](extension/lib/license-manager.js) (and update the checkout `href` in [extension/popup/popup.html](extension/popup/popup.html)).

> Production builds intentionally contain **zero** hardcoded test or bypass keys. All Pro verification uses Gumroad's official `POST https://api.gumroad.com/v2/licenses/verify` endpoint with refund revocation and a 30-day offline grace cache.

### 3. Run Automated Tests & Build Store Package
```bash
python scripts/generate_icons.py
python tests/test_runner.py
python scripts/build_package.py
```
