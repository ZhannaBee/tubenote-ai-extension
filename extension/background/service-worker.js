/**
 * TubeNote — Manifest V3 Background Service Worker
 * - Handles Gumroad Pro license verification, periodic re-verification, and deactivation
 * - Tracks Free daily Clean Markdown export quota
 * - Opens supported AI chat destinations (ChatGPT, Claude, Gemini) cleanly on user click
 */
importScripts('../lib/license-manager.js');

const LM = self.TubeNote.LicenseManager;

const ALLOWED_AI_URLS = new Set([
  'https://chatgpt.com/',
  'https://claude.ai/new',
  'https://gemini.google.com/app'
]);

chrome.runtime.onInstalled.addListener(() => {
  LM.reverifyCachedLicense().catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  LM.reverifyCachedLicense().catch(() => {});
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'TUBENOTE_GET_LICENSE_STATUS') {
    LM.reverifyCachedLicense()
      .catch(() => {})
      .then(() => LM.getStatusSnapshot())
      .then((snapshot) => sendResponse({ ok: true, ...snapshot }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'TUBENOTE_VERIFY_LICENSE') {
    LM.verifyLicenseKey(message.licenseKey, {
      incrementUses: message.incrementUses !== false
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: 'unexpected_error', message: err.message }));
    return true;
  }

  if (message.type === 'TUBENOTE_REVERIFY_LICENSE') {
    LM.reverifyCachedLicense({ force: true })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: 'unexpected_error', message: err.message }));
    return true;
  }

  if (message.type === 'TUBENOTE_DEACTIVATE_LICENSE') {
    LM.deactivateLicense()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'TUBENOTE_RECORD_MD_EXPORT') {
    LM.recordDailyMarkdownExport()
      .then((quota) => sendResponse({ ok: true, quota }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'TUBENOTE_OPEN_AI_TAB') {
    const targetUrl = String(message.url || '');
    if (!ALLOWED_AI_URLS.has(targetUrl)) {
      sendResponse({ ok: false, error: 'disallowed_url' });
      return false;
    }
    if (chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url: targetUrl }, () => {
        sendResponse({ ok: true });
      });
      return true;
    }
    sendResponse({ ok: false, error: 'tabs_unavailable' });
    return false;
  }

  return false;
});
