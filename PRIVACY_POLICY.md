# Privacy Policy — TubeNote (Clean YouTube Transcript & AI Summary Exporter)

**Effective Date:** December 9, 2026  
**Publisher / Provider:** CleanParse Lab  
**Extension Name:** TubeNote — Clean YouTube Transcript & AI Summary Exporter  
**Version:** 1.0.0

## 1. Core Privacy Principle: 100% Browser-Local Processing

TubeNote is designed to operate **entirely inside your browser** with zero CleanParse Lab backend servers (`$0` server architecture).

- **Zero Transcript, Watch History, or Browsing Data Collection:** YouTube captions, video titles, chapters, merged paragraphs, exported files (`.md`, `.srt`, `.txt`, `.json`), and custom AI summary prompts are processed and stored **100% locally on your device**. TubeNote never sends your YouTube viewing activity, transcripts, or exports to CleanParse Lab or any third-party analytics server.
- **Zero Authentication or Account Credential Collection:** TubeNote does **not** collect, read, store, or transmit passwords, Google/YouTube account credentials, session cookies, OAuth tokens, or personal authentication data.
- **Zero Analytics, Ads, or Remote Code:** TubeNote contains **no** tracking pixels, telemetry, crash reporters, ad SDKs, or external CDN scripts.

## 2. Data Stored Locally on Your Device (`chrome.storage.local`)

TubeNote uses the `storage` permission strictly to keep local extension preferences on your device in `chrome.storage.local`:

1. **Daily Free Export Counter:** A local calendar date and count (`0–3`) for Free tier Clean Markdown exports.
2. **Appearance & Prompt Preferences:** Your selected Light/Dark popup theme and (for Pro users) your custom AI summary prompt template.
3. **Optional Pro License Status Cache:** If you voluntarily enter a Gumroad Pro license key, the verified status and verification timestamp are cached locally so Pro features continue working offline (up to a 30-day offline grace period).

None of this locally stored data leaves your browser except during explicit optional Pro license verification described in Section 3.

## 3. Optional External Request: Gumroad Purchase License Verification Only

All core Free features (extracting YouTube transcripts locally, merging paragraphs, generating clickable timestamp links, copying raw text, exporting `.txt`/`.md`, and copying AI summary prompts) make **zero external requests** to any non-YouTube server.

The **only** external API request TubeNote ever makes is optional Pro purchase license verification against Gumroad's official API:

- **Endpoint:** `POST https://api.gumroad.com/v2/licenses/verify`
- **Data Sent:** Only the optional purchase `license_key` you manually type in and TubeNote's `product_id`.
- **What Is NOT Sent:** No YouTube URLs, video IDs, transcripts, custom prompts, browser cookies, or account credentials are ever included.
- **Purpose:** Verify that an optional one-time `$9` Gumroad Pro purchase is active and has not been refunded or disputed. Cached Pro keys are periodically re-verified when online, with an automatic 30-day offline grace period.
- **Third-Party Policy:** Optional purchase verification is handled by Gumroad under [Gumroad's Privacy Policy](https://gumroad.com/privacy).

## 4. Minimal Permissions Justification

TubeNote strictly follows least-privilege design and never requests `<all_urls>`:

- **`storage`:** Saves your local daily free quota counter, Light/Dark theme preference, optional custom AI summary prompt, and optional cached Gumroad Pro license status in `chrome.storage.local`.
- **`activeTab`:** Allows the toolbar popup to request the locally extracted transcript from your currently active YouTube watch tab when you click the extension icon.
- **Content Script (`https://www.youtube.com/watch*`):** Strictly limited to YouTube video watch pages to extract captions locally (from YouTube's caption tracks or transcript panel DOM fallback) and render the non-intrusive Shadow DOM compact panel.
- **Host Permission (`https://api.gumroad.com/*`):** Used solely to verify an optional user-entered Gumroad Pro purchase license key.

## 5. User Control & Data Deletion

1. **Deactivate License:** Click **Deactivate** inside the TubeNote popup at any time to immediately erase the cached license key from `chrome.storage.local`.
2. **Reset Custom Prompt:** Click **Reset** in the popup custom prompt editor to clear your saved custom template.
3. **Complete Removal:** Uninstalling TubeNote from `chrome://extensions` or `edge://extensions` permanently deletes all locally stored data.

## 6. Contact

For privacy inquiries or support, please contact **CleanParse Lab** via the Chrome Web Store / Microsoft Edge Add-ons support page or your Gumroad purchase receipt.
