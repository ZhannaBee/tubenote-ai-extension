/**
 * TubeNote — Popup UI Controller (Strict MV3 CSP)
 * - Communicates with active YouTube /watch tab to retrieve locally extracted transcript & chapters
 * - Supports 1-click Raw Copy, Clean Timestamped Markdown, .txt, .srt (Pro), .json (Pro), Chapter TOC (Pro)
 * - Supports AI Summary presets ("Key Summary" Free, "Study Notes" / "Action Items" / Custom Prompt Pro)
 *   plus 1-click copy & open in ChatGPT, Claude, or Gemini
 * - Manages serverless Gumroad $9 Pro license activation, re-verification & deactivation
 */
(function (root) {
  'use strict';

  const ns = root.TubeNote;
  const Presets = ns.PromptPresets;
  const Exporter = ns.Exporter;
  const LM = ns.LicenseManager;
  const storage = LM.createDefaultStorageAdapter();

  const state = {
    tabId: null,
    pageData: null,
    paragraphs: [],
    snapshot: {
      tier: 'free',
      isPro: false,
      license: { tier: 'free', active: false, maskedKey: '' },
      quota: { used: 0, limit: 3, remaining: 3 }
    },
    customPrompt: Presets.DEFAULT_CUSTOM_PROMPT
  };

  function $(id) {
    return document.getElementById(id);
  }

  let bannerTimer = null;
  function showBanner(message, type) {
    const el = $('status-banner');
    if (!el) return;
    el.textContent = message;
    el.className = 'banner ' + (type || 'info');
    el.classList.remove('hidden');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 4500);
  }

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', resolved);
    const btn = $('theme-toggle');
    if (btn) btn.textContent = resolved === 'dark' ? '☀' : '☾';
  }

  async function initTheme() {
    try {
      const data = await storage.get([LM.CONFIG.STORAGE_KEYS.THEME]);
      const saved = data[LM.CONFIG.STORAGE_KEYS.THEME];
      if (saved === 'dark' || saved === 'light') {
        applyTheme(saved);
        return;
      }
    } catch (_) {
      // fall through
    }
    const prefersDark = root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(prefersDark ? 'dark' : 'light');
  }

  async function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      await storage.set({ [LM.CONFIG.STORAGE_KEYS.THEME]: next });
    } catch (_) {
      // ignore
    }
  }

  function sendRuntimeMessage(payload) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(payload, (resp) => {
          if (chrome.runtime.lastError) resolve(null);
          else resolve(resp);
        });
      } else {
        resolve(null);
      }
    });
  }

  function queryActiveTab() {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (chrome.runtime && chrome.runtime.lastError) resolve(null);
          else resolve((tabs && tabs[0]) || null);
        });
      } else {
        resolve(null);
      }
    });
  }

  function sendTabMessage(tabId, payload) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.sendMessage && tabId != null) {
        chrome.tabs.sendMessage(tabId, payload, (resp) => {
          if (chrome.runtime && chrome.runtime.lastError) resolve(null);
          else resolve(resp);
        });
      } else {
        resolve(null);
      }
    });
  }

  async function loadLicenseSnapshot() {
    const resp = await sendRuntimeMessage({ type: 'TUBENOTE_GET_LICENSE_STATUS' });
    if (resp && resp.ok) {
      state.snapshot = resp;
    } else {
      state.snapshot = await LM.getStatusSnapshot();
    }
    renderLicenseUi();
  }

  async function loadCustomPrompt() {
    try {
      const data = await storage.get([LM.CONFIG.STORAGE_KEYS.CUSTOM_PROMPT]);
      if (data[LM.CONFIG.STORAGE_KEYS.CUSTOM_PROMPT]) {
        state.customPrompt = data[LM.CONFIG.STORAGE_KEYS.CUSTOM_PROMPT];
      }
    } catch (_) {
      // keep default
    }
    const ta = $('custom-prompt-input');
    if (ta) ta.value = state.customPrompt;
  }

  function renderLicenseUi() {
    const isPro = Boolean(state.snapshot && state.snapshot.isPro);
    const quota = (state.snapshot && state.snapshot.quota) || { used: 0, limit: 3, remaining: 3 };
    const license = (state.snapshot && state.snapshot.license) || {};

    const tierBadge = $('tier-badge');
    if (tierBadge) {
      tierBadge.textContent = isPro ? 'PRO' : 'FREE';
      tierBadge.className = 'badge ' + (isPro ? 'badge-pro' : 'badge-free');
    }

    const quotaLabel = $('quota-label');
    const quotaFill = $('quota-bar-fill');
    if (quotaLabel && quotaFill) {
      if (isPro) {
        quotaLabel.textContent = 'TubeNote Pro · Unlimited exports & AI prompts';
        quotaFill.style.width = '100%';
      } else {
        quotaLabel.textContent = quota.used + ' / ' + quota.limit + ' Free Clean MD exports today';
        const pct = Math.min(100, Math.round((quota.used / Math.max(1, quota.limit)) * 100));
        quotaFill.style.width = pct + '%';
      }
    }

    // Hide/show PRO badges on buttons
    const proBadges = document.querySelectorAll('.pro-only-badge, #toc-pro-pill');
    for (const el of proBadges) {
      el.classList.toggle('hidden', isPro);
    }

    // Update preset dropdown labels cleanly
    const presetSelect = $('preset-select');
    if (presetSelect) {
      const opts = presetSelect.options;
      for (let i = 0; i < opts.length; i += 1) {
        const o = opts[i];
        if (o.value === 'study_notes') {
          o.textContent = isPro ? 'Study Notes (학습 노트)' : 'Study Notes (학습 노트) — PRO';
        } else if (o.value === 'action_items') {
          o.textContent = isPro ? 'Action Items (실행 항목)' : 'Action Items (실행 항목) — PRO';
        } else if (o.value === 'custom') {
          o.textContent = isPro ? 'Custom AI Prompt (커스텀)' : 'Custom AI Prompt (커스텀) — PRO';
        }
      }
    }

    const freePanel = $('license-free-panel');
    const proPanel = $('license-pro-panel');
    const upgradeLink = $('upgrade-link');
    if (freePanel && proPanel) {
      freePanel.classList.toggle('hidden', isPro);
      proPanel.classList.toggle('hidden', !isPro);
    }
    if (upgradeLink) {
      upgradeLink.classList.toggle('hidden', isPro);
    }

    if (isPro) {
      const keyDisp = $('pro-key-display');
      const noteDisp = $('pro-status-note');
      if (keyDisp) keyDisp.textContent = license.maskedKey || 'PRO-ACTIVE';
      if (noteDisp) {
        noteDisp.textContent = license.offlineGrace
          ? 'Offline grace (' + (license.offlineDaysRemaining || 0) + 'd left)'
          : 'Verified via Gumroad';
      }
    }
  }

  function renderVideoUi() {
    const titleEl = $('video-title');
    const metaEl = $('video-meta');
    const statsEl = $('export-stats');
    const trackRow = $('track-row');
    const trackSelect = $('track-select');

    if (!state.pageData || !state.pageData.video || !state.pageData.video.id) {
      if (titleEl) titleEl.textContent = 'Open a YouTube watch page';
      if (metaEl) metaEl.textContent = 'Visit youtube.com/watch?v=... to extract clean transcripts locally.';
      if (statsEl) statsEl.textContent = 'Waiting for YouTube';
      if (trackRow) trackRow.classList.add('hidden');
      return;
    }

    const { video, tracks, selectedTrack, chapters, cues } = state.pageData;
    if (titleEl) titleEl.textContent = video.title || 'YouTube Video';

    const chPart = chapters && chapters.length >= 2 ? ' · ' + chapters.length + ' chapters' : '';
    if (metaEl) {
      metaEl.textContent = (video.channel || 'YouTube') + ' · ' + state.paragraphs.length + ' paragraphs' + chPart;
    }
    if (statsEl) {
      statsEl.textContent = cues && cues.length > 0
        ? cues.length + ' cues → ' + state.paragraphs.length + ' paragraphs'
        : 'No captions detected';
    }

    if (trackRow && trackSelect) {
      if (Array.isArray(tracks) && tracks.length > 0) {
        trackSelect.textContent = '';
        for (const t of tracks) {
          const opt = document.createElement('option');
          opt.value = t.id;
          opt.textContent = t.label;
          if (selectedTrack && selectedTrack.id === t.id) opt.selected = true;
          trackSelect.appendChild(opt);
        }
        trackRow.classList.remove('hidden');
      } else {
        trackRow.classList.add('hidden');
      }
    }
  }

  async function fetchActiveYouTubeData(force) {
    const tab = await queryActiveTab();
    if (!tab || !tab.id || !/^https:\/\/www\.youtube\.com\/watch/i.test(tab.url || '')) {
      state.tabId = null;
      state.pageData = null;
      state.paragraphs = [];
      renderVideoUi();
      return;
    }

    state.tabId = tab.id;
    const resp = await sendTabMessage(tab.id, { type: 'TUBENOTE_GET_PAGE_DATA', force: Boolean(force) });
    if (resp && resp.ok && resp.data) {
      state.pageData = resp.data;
      state.paragraphs = resp.paragraphs || [];
    } else {
      state.pageData = null;
      state.paragraphs = [];
      showBanner('Reload the YouTube watch tab once so TubeNote can connect.', 'warn');
    }
    renderVideoUi();
  }

  function ensureTranscriptReady() {
    if (!state.pageData || !state.paragraphs || state.paragraphs.length === 0) {
      showBanner('No YouTube transcript loaded. Open a YouTube /watch video with captions.', 'warn');
      return false;
    }
    return true;
  }

  async function handleCopyRaw() {
    if (!ensureTranscriptReady()) return;
    const raw = Exporter.buildRawText(state.paragraphs, state.pageData.cues);
    await Exporter.copyTextToClipboard(raw);
    showBanner('Copied clean raw transcript (' + state.paragraphs.length + ' paragraphs).', 'success');
  }

  async function handleExportMarkdown() {
    if (!ensureTranscriptReady()) return;
    const access = await LM.checkFeatureAccess('markdown_export');
    if (!access.allowed) {
      showBanner(access.message, 'warn');
      return;
    }

    const wantToc = Boolean($('chapter-toc-checkbox') && $('chapter-toc-checkbox').checked);
    if (wantToc) {
      const tocAccess = await LM.checkFeatureAccess('chapter_toc');
      if (!tocAccess.allowed) {
        showBanner(tocAccess.message, 'warn');
        return;
      }
    }

    const md = Exporter.buildMarkdownDocument(state.pageData, state.paragraphs, {
      includeChapterToc: wantToc,
      exportedDate: LM.getLocalDateKey()
    });
    const fname = Exporter.sanitizeFilename(state.pageData.video.title, state.pageData.video.id, '.md');
    Exporter.triggerFileDownload(md, fname, 'text/markdown');

    if (!state.snapshot.isPro) {
      const rec = await sendRuntimeMessage({ type: 'TUBENOTE_RECORD_MD_EXPORT' });
      if (!rec || !rec.ok) {
        await LM.recordDailyMarkdownExport();
      }
      await loadLicenseSnapshot();
    }

    showBanner('Exported Clean Markdown (' + fname + ').', 'success');
  }

  async function handleExportTxt() {
    if (!ensureTranscriptReady()) return;
    const txt = Exporter.buildTxtDocument(state.pageData, state.paragraphs);
    const fname = Exporter.sanitizeFilename(state.pageData.video.title, state.pageData.video.id, '.txt');
    Exporter.triggerFileDownload(txt, fname, 'text/plain');
    showBanner('Downloaded .txt transcript.', 'success');
  }

  async function handleExportSrt() {
    if (!ensureTranscriptReady()) return;
    const access = await LM.checkFeatureAccess('srt_export');
    if (!access.allowed) {
      showBanner(access.message, 'warn');
      return;
    }
    const srt = Exporter.buildSrtDocument(state.pageData.cues);
    const fname = Exporter.sanitizeFilename(state.pageData.video.title, state.pageData.video.id, '.srt');
    Exporter.triggerFileDownload(srt, fname, 'application/x-subrip');
    showBanner('Downloaded SubRip (.srt) subtitles.', 'success');
  }

  async function handleExportJson() {
    if (!ensureTranscriptReady()) return;
    const access = await LM.checkFeatureAccess('json_export');
    if (!access.allowed) {
      showBanner(access.message, 'warn');
      return;
    }
    const jsonStr = Exporter.buildJsonDocument(state.pageData, state.paragraphs);
    const fname = Exporter.sanitizeFilename(state.pageData.video.title, state.pageData.video.id, '.json');
    Exporter.triggerFileDownload(jsonStr, fname, 'application/json');
    showBanner('Downloaded structured .json transcript.', 'success');
  }

  async function buildAndCopyAiSummary(openTargetUrl, targetName) {
    if (!ensureTranscriptReady()) return;
    const presetId = ($('preset-select') && $('preset-select').value) || 'key_summary';

    let template = '';
    if (presetId === 'custom') {
      const access = await LM.checkFeatureAccess('custom_prompt');
      if (!access.allowed) {
        showBanner(access.message, 'warn');
        return;
      }
      template = ($('custom-prompt-input') && $('custom-prompt-input').value.trim()) || state.customPrompt;
    } else {
      const preset = Presets.getPresetById(presetId);
      if (preset.tier === 'pro') {
        const access = await LM.checkFeatureAccess('ai_preset_pro');
        if (!access.allowed) {
          showBanner(access.message, 'warn');
          return;
        }
      }
      template = preset.template;
    }

    const promptText = Presets.renderSummaryPrompt(template, {
      title: state.pageData.video.title,
      channel: state.pageData.video.channel,
      url: state.pageData.video.url,
      language: state.pageData.selectedTrack ? state.pageData.selectedTrack.label : '',
      transcript: Exporter.buildTimestampedBody(state.paragraphs)
    });

    await Exporter.copyTextToClipboard(promptText);

    if (openTargetUrl) {
      const opened = await sendRuntimeMessage({ type: 'TUBENOTE_OPEN_AI_TAB', url: openTargetUrl });
      if (!opened || !opened.ok) {
        root.open(openTargetUrl, '_blank', 'noopener,noreferrer');
      }
      showBanner('Copied AI prompt! Opening ' + (targetName || 'AI') + ' — press Ctrl+V.', 'success');
    } else {
      showBanner('Copied AI Summary prompt + clean transcript!', 'success');
    }
  }

  async function handleSaveCustomPrompt() {
    const access = await LM.checkFeatureAccess('custom_prompt');
    if (!access.allowed) {
      showBanner(access.message, 'warn');
      return;
    }
    const ta = $('custom-prompt-input');
    const val = ta ? ta.value.trim() : '';
    if (!val) {
      showBanner('Custom prompt cannot be empty.', 'warn');
      return;
    }
    state.customPrompt = val;
    await storage.set({ [LM.CONFIG.STORAGE_KEYS.CUSTOM_PROMPT]: val });
    showBanner('Saved custom AI summary prompt locally.', 'success');
  }

  async function handleLicenseSubmit(e) {
    e.preventDefault();
    const input = $('license-key-input');
    const key = input ? input.value.trim() : '';
    if (!key) {
      showBanner('Please enter your Gumroad license key.', 'warn');
      return;
    }

    const btn = $('activate-btn');
    if (btn) btn.disabled = true;
    try {
      let res = await sendRuntimeMessage({ type: 'TUBENOTE_VERIFY_LICENSE', licenseKey: key });
      if (!res) {
        res = await LM.verifyLicenseKey(key);
      }
      if (res && res.ok) {
        if (input) input.value = '';
        await loadLicenseSnapshot();
        if (state.tabId != null) {
          sendTabMessage(state.tabId, { type: 'TUBENOTE_LICENSE_UPDATED' });
        }
        showBanner(res.message || 'TubeNote Pro activated!', 'success');
      } else {
        showBanner((res && res.message) || 'License verification failed.', 'warn');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleReverify() {
    let res = await sendRuntimeMessage({ type: 'TUBENOTE_REVERIFY_LICENSE' });
    if (!res) res = await LM.reverifyCachedLicense({ force: true });
    await loadLicenseSnapshot();
    if (state.tabId != null) {
      sendTabMessage(state.tabId, { type: 'TUBENOTE_LICENSE_UPDATED' });
    }
    if (res && res.ok) {
      showBanner(res.message || 'Pro license verified.', 'success');
    } else {
      showBanner((res && res.message) || 'Could not re-verify license.', 'warn');
    }
  }

  async function handleDeactivate() {
    let res = await sendRuntimeMessage({ type: 'TUBENOTE_DEACTIVATE_LICENSE' });
    if (!res) res = await LM.deactivateLicense();
    await loadLicenseSnapshot();
    if (state.tabId != null) {
      sendTabMessage(state.tabId, { type: 'TUBENOTE_LICENSE_UPDATED' });
    }
    showBanner('License deactivated. Switched back to Free tier.', 'info');
  }

  function bindUiEvents() {
    $('theme-toggle').addEventListener('click', toggleTheme);
    $('refresh-btn').addEventListener('click', () => fetchActiveYouTubeData(true));
    $('copy-raw-btn').addEventListener('click', handleCopyRaw);
    $('export-md-btn').addEventListener('click', handleExportMarkdown);
    $('export-txt-btn').addEventListener('click', handleExportTxt);
    $('export-srt-btn').addEventListener('click', handleExportSrt);
    $('export-json-btn').addEventListener('click', handleExportJson);
    $('copy-ai-btn').addEventListener('click', () => buildAndCopyAiSummary(null));

    const trackSelect = $('track-select');
    if (trackSelect) {
      trackSelect.addEventListener('change', async () => {
        if (state.tabId == null) return;
        const resp = await sendTabMessage(state.tabId, {
          type: 'TUBENOTE_SELECT_TRACK',
          trackId: trackSelect.value
        });
        if (resp && resp.ok) {
          state.pageData = resp.data;
          state.paragraphs = resp.paragraphs || [];
          renderVideoUi();
          showBanner('Switched caption language.', 'info');
        }
      });
    }

    const aiButtons = document.querySelectorAll('[data-ai-url]');
    for (const btn of aiButtons) {
      btn.addEventListener('click', () => {
        buildAndCopyAiSummary(btn.dataset.aiUrl, btn.dataset.aiName);
      });
    }

    $('toggle-custom-btn').addEventListener('click', () => {
      const panel = $('custom-prompt-panel');
      if (panel) panel.classList.toggle('hidden');
    });

    $('preset-select').addEventListener('change', (e) => {
      const panel = $('custom-prompt-panel');
      if (panel && e.target.value === 'custom') {
        panel.classList.remove('hidden');
      }
    });

    $('save-custom-btn').addEventListener('click', handleSaveCustomPrompt);
    $('reset-custom-btn').addEventListener('click', () => {
      const ta = $('custom-prompt-input');
      if (ta) ta.value = Presets.DEFAULT_CUSTOM_PROMPT;
    });

    $('license-form').addEventListener('submit', handleLicenseSubmit);
    $('reverify-btn').addEventListener('click', handleReverify);
    $('deactivate-btn').addEventListener('click', handleDeactivate);
  }

  async function boot() {
    bindUiEvents();
    await initTheme();
    await Promise.all([loadLicenseSnapshot(), loadCustomPrompt(), fetchActiveYouTubeData(false)]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
