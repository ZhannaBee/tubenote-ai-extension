# Chrome Web Store & Microsoft Edge Add-ons Listing — TubeNote

## Extension Metadata

- **Name:** `TubeNote — Clean YouTube Transcript & AI Summary Exporter`
- **Publisher / Provider:** `CleanParse Lab`
- **Short Summary (132 chars max — 128 chars):**  
  `Merge YouTube captions into clean timestamped paragraphs, export MD/SRT/TXT/JSON & 1-click AI summaries — 100% local, no server.`
- **Category:** Productivity
- **Language:** English (full UTF-8 support for Korean, English, Japanese, Chinese & multilingual YouTube captions)
- **Pricing Model:** Free with optional one-time Pro upgrade ($9 via Gumroad — no subscription)

---

## Detailed Description (Store Listing Copy)

Stop copying broken 3-word lines from YouTube's transcript sidebar.

**TubeNote** turns messy YouTube auto-generated captions into **clean, readable paragraphs** with **clickable timestamp links** like `[03:42](https://youtu.be/<id>?t=222)` — and packages them into **1-click AI summary prompts** for **ChatGPT, Claude, and Google Gemini**, or clean **`.md` / `.srt` / `.txt` / `.json`** files.

Everything runs **100% locally inside your browser**. Zero backend servers, zero accounts, zero tracking, and strict Manifest V3 privacy.

### Key Features

**1. Clean Paragraph Merging Engine (Multilingual UTF-8)**
- Automatically merges choppy auto-generated caption fragments into natural, readable paragraphs using **sentence punctuation**, **2-second+ pause gaps**, and **YouTube chapter boundaries**.
- Deduplicates overlapping rolling captions and cleanly handles **English, Korean, Japanese, Chinese, and multilingual UTF-8** transcripts.
- Every paragraph includes a clickable timestamp link (`[03:42](https://youtu.be/<id>?t=222)`) that jumps the YouTube player directly in-page and works inside Notion, Obsidian, GitHub, and Markdown editors.

**2. Dual Local Extraction + Full YouTube SPA Support**
- Extracts caption tracks (JSON3 & Timedtext XML) directly in-browser with full language track switching, plus automatic fallback to YouTube's built-in Transcript Panel DOM.
- Seamlessly responds to YouTube SPA video transitions (`yt-navigate-finish`) so switching videos updates your transcript immediately without refreshing the page.

**3. 1-Click AI Summary Pack (ChatGPT · Claude · Gemini)**
- Combine your cleaned, timestamped transcript with structured AI prompt presets (**Key Summary**, **Study Notes**, **Action Items**, or your own **Custom Prompt**).
- Copy the full prompt + transcript in one click, or launch **ChatGPT**, **Claude**, or **Google Gemini** directly with your prompt already on the clipboard.

**4. Non-Intrusive Shadow DOM Widget & Dark/Light Popup**
- Compact Shadow DOM panel sits cleanly beside the YouTube player, auto-adapting to YouTube's Dark and Light themes with zero CSS conflicts.
- Sleek Dark/Light toolbar popup lets you switch caption tracks, export `.md` / `.srt` / `.txt` / `.json`, edit custom AI prompts, and manage your Pro license.

**5. Privacy-First, Zero-Server Architecture**
- Runs strictly on `https://www.youtube.com/watch*` — never requests `<all_urls>`.
- Strict Manifest V3 CSP (`script-src 'self'; object-src 'self';`) with zero external CDNs or remote code.

---

### Free vs. Pro ($9 One-Time — No Subscription!)

**Free Forever**
- **Unlimited** clean raw text copy & `.txt` downloads
- **3 Clean Timestamped Markdown (`.md`)** exports per day
- **1 built-in AI Summary preset** (*Key Summary*) with 1-click ChatGPT / Claude / Gemini quick-open
- Full YouTube SPA support, clickable timestamps & Dark/Light UI

**TubeNote Pro ($9 One-Time via Gumroad)**
- **Unlimited** clean paragraph-merged **Markdown (`.md`)**, **SubRip (`.srt`)**, and structured **`.json`** exports
- **Automatic Chapter Table of Contents** & `### Chapter` headings in Markdown exports
- Unlock **Study Notes**, **Action Items**, and **Custom AI Summary Prompt** editor
- Serverless Gumroad License Key verification with automatic 30-day offline grace period

---

### More Privacy-First Tools by CleanParse Lab
- **ChatTable:** Export ChatGPT, Claude & Gemini tables directly to real Excel (`.xlsx`), CSV, and clean Markdown.
- **PromptKit:** Instant `/p` & `Alt+P` Prompt Vault with dynamic `{{variable}}` forms for ChatGPT, Claude & Gemini.

---

## Store Privacy Practices & Reviewer Notes (Chrome Web Store & Microsoft Edge Add-ons)

### Important Privacy Disclosure Clarification (No "Authentication Information" Collection)
- **Does this extension collect "Authentication Information"?** **No.**
  - TubeNote **never** collects, reads, or transmits passwords, Google/YouTube account logins, cookies, PINs, security questions, or OAuth tokens.
  - The **only** optional network request is verifying a user-entered **Gumroad commercial purchase license key** (`POST https://api.gumroad.com/v2/licenses/verify`) solely when a user voluntarily activates an optional Pro upgrade. Under Chrome Web Store and Microsoft Edge Add-ons data disclosure definitions, an optional commercial purchase receipt/license key check is **not** user authentication credential collection, and no website content, video URLs, or personal browsing data is ever transmitted.
- **Data Usage Certifications:**
  - We do NOT sell or transfer user data to third parties.
  - We do NOT use or transfer user data for purposes unrelated to the extension's single purpose.
  - We do NOT use or transfer user data to determine creditworthiness or for lending purposes.

### Single Purpose Statement
TubeNote extracts YouTube video captions locally on `youtube.com/watch*` pages, merges them into clean timestamped paragraphs, and lets the user export transcripts (`.md`, `.srt`, `.txt`, `.json`) or copy AI summary prompts locally.

### Permission Justifications
1. **`storage`:** Persists the local Free daily Markdown export counter, Light/Dark popup theme preference, optional Pro custom AI prompt template, and optional cached Gumroad Pro license verification state in `chrome.storage.local`.
2. **`activeTab`:** Enables the popup UI to communicate with the currently active YouTube watch tab when the user clicks the TubeNote toolbar icon.
3. **Content Scripts (`https://www.youtube.com/watch*`):** Strictly scoped to YouTube video watch pages only (no `<all_urls>` or wildcard domains) to locally read caption tracks or the YouTube transcript panel DOM and render the Shadow DOM compact panel.
4. **Host Permission (`https://api.gumroad.com/*`):** Strictly limited to Gumroad's official license verification endpoint (`POST /v2/licenses/verify`) used only when a user optionally activates or verifies a Pro purchase license key.
5. **Remote Code:** None. All JavaScript, CSS, HTML, and PNG icons are bundled locally inside the extension under strict Manifest V3 CSP (`script-src 'self'; object-src 'self';`).

### Suggested Store Screenshots (1280×800)
1. **Hero Shot:** YouTube watch page showing TubeNote's compact Shadow DOM panel beside the player with clean merged paragraphs and clickable `[03:42]` timestamp links.
2. **1-Click AI Summary Pack:** Selecting *Key Summary / Study Notes / Action Items* and clicking ChatGPT, Claude, or Gemini to paste a structured timestamped transcript instantly.
3. **Pro Chapter TOC & Multi-Format Export:** Side-by-side preview of exported Markdown (with Chapter Table of Contents), `.srt` subtitles, and `.json`.
4. **Dark & Light Popup UI:** Clean toolbar popup showing caption track selector, daily quota bar, custom prompt editor, and Gumroad Pro activation.
5. **Privacy & Minimal Permissions Summary:** 100% Local · `youtube.com/watch*` only · `$9` One-Time Pro · Built by CleanParse Lab.
