/**
 * TubeNote — YouTube Watch Page Content Script
 * - Non-intrusive Shadow DOM compact panel injected into YouTube's sidebar (#secondary-inner) or below player (#below)
 * - Automatic YouTube Dark/Light mode adaptation
 * - SPA-safe: responds cleanly to yt-navigate-finish, yt-page-data-updated, popstate, and videoId changes
 * - 1-click Raw Copy, Clean Timestamped Markdown, AI Summary Copy + ChatGPT/Claude/Gemini open, and .md/.srt/.txt/.json export
 */
(function (root) {
  'use strict';

  const ns = (root.TubeNote = root.TubeNote || {});
  const Extractor = ns.TranscriptExtractor;
  const Merger = ns.ParagraphMerger;
  const Presets = ns.PromptPresets;
  const Exporter = ns.Exporter;
  const LM = ns.LicenseManager;

  const HOST_ID = 'tubenote-shadow-host';

  function createShadowStyles() {
    return `
      :host {
        --tn-bg: #ffffff;
        --tn-surface: #f8fafc;
        --tn-border: #e2e8f0;
        --tn-text: #0f172a;
        --tn-muted: #64748b;
        --tn-accent: #e11d48;
        --tn-accent-hover: #be123c;
        --tn-accent-soft: #fff1f2;
        --tn-btn-bg: #f1f5f9;
        --tn-btn-hover: #e2e8f0;
        --tn-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
        --tn-pro-bg: linear-gradient(135deg, #e11d48, #f97316);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans KR", sans-serif;
        color: var(--tn-text);
      }

      :host([data-theme="dark"]) {
        --tn-bg: #18181b;
        --tn-surface: #222226;
        --tn-border: #323238;
        --tn-text: #f4f4f5;
        --tn-muted: #a1a1aa;
        --tn-accent: #f43f5e;
        --tn-accent-hover: #e11d48;
        --tn-accent-soft: rgba(244, 63, 94, 0.14);
        --tn-btn-bg: #27272a;
        --tn-btn-hover: #3f3f46;
        --tn-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
      }

      * { box-sizing: border-box; }

      .tn-card {
        background: var(--tn-bg);
        border: 1px solid var(--tn-border);
        border-radius: 12px;
        box-shadow: var(--tn-shadow);
        overflow: hidden;
        font-size: 12.5px;
        line-height: 1.45;
      }

      .tn-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        border-bottom: 1px solid var(--tn-border);
      }

      .tn-brand {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
      }

      .tn-logo-dot {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        background: linear-gradient(135deg, #e11d48, #f43f5e);
        color: #fff;
        font-weight: 800;
        font-size: 11px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .tn-title-wrap {
        min-width: 0;
      }

      .tn-title {
        font-weight: 700;
        font-size: 13px;
        color: var(--tn-text);
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .tn-meta {
        font-size: 11px;
        color: var(--tn-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .tn-badge {
        font-size: 9.5px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 999px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }

      .tn-badge-free {
        background: var(--tn-btn-bg);
        color: var(--tn-muted);
      }

      .tn-badge-pro {
        background: var(--tn-pro-bg);
        color: #ffffff;
      }

      .tn-head-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      .tn-select {
        background: var(--tn-surface);
        color: var(--tn-text);
        border: 1px solid var(--tn-border);
        border-radius: 7px;
        padding: 4px 7px;
        font-size: 11.5px;
        max-width: 122px;
        outline: none;
      }

      .tn-btn {
        appearance: none;
        border: 1px solid var(--tn-border);
        background: var(--tn-btn-bg);
        color: var(--tn-text);
        border-radius: 7px;
        padding: 5px 9px;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        transition: background 0.14s ease, border-color 0.14s ease;
        white-space: nowrap;
      }

      .tn-btn:hover {
        background: var(--tn-btn-hover);
      }

      .tn-btn-primary {
        background: var(--tn-accent);
        border-color: var(--tn-accent);
        color: #ffffff;
      }

      .tn-btn-primary:hover {
        background: var(--tn-accent-hover);
        border-color: var(--tn-accent-hover);
      }

      .tn-btn-ghost {
        background: transparent;
        border-color: transparent;
        color: var(--tn-muted);
        padding: 4px 6px;
      }

      .tn-btn-ghost:hover {
        background: var(--tn-btn-bg);
        color: var(--tn-text);
      }

      .tn-bar {
        padding: 9px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .tn-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }

      .tn-ai-row {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        padding-top: 6px;
        border-top: 1px dashed var(--tn-border);
      }

      .tn-ai-pill {
        font-size: 11px;
        padding: 4px 8px;
        border-radius: 999px;
      }

      .tn-pro-tag {
        font-size: 9px;
        font-weight: 800;
        padding: 0 4px;
        border-radius: 4px;
        background: var(--tn-accent-soft);
        color: var(--tn-accent);
      }

      .tn-toast {
        padding: 6px 10px;
        border-radius: 7px;
        font-size: 11.5px;
        background: var(--tn-accent-soft);
        color: var(--tn-accent);
        font-weight: 600;
      }

      .tn-toast.hidden {
        display: none;
      }

      .tn-drawer {
        border-top: 1px solid var(--tn-border);
        background: var(--tn-surface);
        padding: 10px 12px;
      }

      .tn-drawer.hidden {
        display: none;
      }

      .tn-drawer-controls {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 8px;
      }

      .tn-checkbox-label {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11.5px;
        color: var(--tn-text);
        cursor: pointer;
      }

      .tn-preview {
        max-height: 260px;
        overflow-y: auto;
        background: var(--tn-bg);
        border: 1px solid var(--tn-border);
        border-radius: 8px;
        padding: 8px 10px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .tn-chapter-heading {
        font-size: 11px;
        font-weight: 700;
        color: var(--tn-accent);
        text-transform: uppercase;
        letter-spacing: 0.03em;
        margin-top: 4px;
      }

      .tn-para {
        font-size: 12px;
        line-height: 1.5;
        color: var(--tn-text);
      }

      .tn-ts-link {
        display: inline-block;
        color: var(--tn-accent);
        background: var(--tn-accent-soft);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        font-weight: 700;
        text-decoration: none;
        padding: 1px 5px;
        border-radius: 5px;
        margin-right: 6px;
      }

      .tn-ts-link:hover {
        text-decoration: underline;
      }

      .tn-empty {
        text-align: center;
        padding: 14px 8px;
        color: var(--tn-muted);
        font-size: 12px;
      }
    `;
  }

  function createTubeNoteController(deps) {
    const opts = deps || {};
    const doc = opts.document || document;
    const win = opts.window || root;
    const fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch.bind(win) : null);
    const licenseManager = opts.licenseManager || LM;

    const state = {
      videoId: '',
      loading: false,
      expanded: false,
      includeChapterToc: false,
      selectedPresetId: 'key_summary',
      data: null,
      paragraphs: [],
      statusSnapshot: { tier: 'free', isPro: false, quota: { used: 0, limit: 3, remaining: 3 } },
      customPrompt: Presets.DEFAULT_CUSTOM_PROMPT,
      hostEl: null,
      shadowRoot: null,
      toastTimer: null,
      themeObserver: null,
      navCheckTimer: null
    };

    function isWatchPage(urlStr) {
      try {
        const u = new URL(urlStr || (doc.location && doc.location.href) || (win.location && win.location.href) || '');
        return u.pathname === '/watch' && Boolean(u.searchParams.get('v'));
      } catch (_) {
        return /\/watch\?.*v=/.test(String(urlStr || ''));
      }
    }

    function detectYouTubeTheme() {
      const htmlEl = doc.documentElement;
      if (htmlEl && (htmlEl.hasAttribute('dark') || htmlEl.getAttribute('data-theme') === 'dark')) {
        return 'dark';
      }
      const appEl = doc.querySelector('ytd-app');
      if (appEl && appEl.hasAttribute('dark')) return 'dark';
      if (win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
      return 'light';
    }

    function syncTheme() {
      if (!state.hostEl) return;
      state.hostEl.setAttribute('data-theme', detectYouTubeTheme());
    }

    async function refreshLicenseSnapshot() {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage && !opts.licenseManager) {
          const resp = await new Promise((resolve) => {
            chrome.runtime.sendMessage({ type: 'TUBENOTE_GET_LICENSE_STATUS' }, (r) => {
              if (chrome.runtime.lastError) resolve(null);
              else resolve(r);
            });
          });
          if (resp && resp.ok) {
            state.statusSnapshot = resp;
          }
        } else {
          state.statusSnapshot = await licenseManager.getStatusSnapshot();
        }
      } catch (_) {
        state.statusSnapshot = await licenseManager.getStatusSnapshot();
      }

      // Load saved custom prompt if any
      try {
        const storage = LM.createDefaultStorageAdapter();
        const stored = await storage.get([LM.CONFIG.STORAGE_KEYS.CUSTOM_PROMPT]);
        if (stored[LM.CONFIG.STORAGE_KEYS.CUSTOM_PROMPT]) {
          state.customPrompt = stored[LM.CONFIG.STORAGE_KEYS.CUSTOM_PROMPT];
        }
      } catch (_) {
        // keep default custom prompt
      }
    }

    function findMountTarget() {
      const candidates = [
        '#secondary-inner',
        '#secondary #related',
        '#secondary',
        '#below',
        '#above-the-fold',
        '#primary-inner'
      ];
      for (const sel of candidates) {
        const el = doc.querySelector(sel);
        if (el) return { container: el, floating: false };
      }
      return { container: doc.body || doc.documentElement, floating: true };
    }

    function ensureMounted() {
      if (!state.hostEl || !doc.contains(state.hostEl)) {
        const existing = doc.getElementById(HOST_ID);
        if (existing) existing.remove();

        const host = doc.createElement('div');
        host.id = HOST_ID;
        host.setAttribute('data-tubenote-version', '1.0.0');
        const shadow = host.attachShadow({ mode: 'open' });

        const style = doc.createElement('style');
        style.textContent = createShadowStyles();
        shadow.appendChild(style);

        const wrapper = doc.createElement('div');
        wrapper.className = 'tn-card';
        wrapper.id = 'tn-root';
        shadow.appendChild(wrapper);

        state.hostEl = host;
        state.shadowRoot = shadow;
      }

      const target = findMountTarget();
      if (target.floating) {
        state.hostEl.classList.add('tubenote-floating');
        if (state.hostEl.parentNode !== target.container) {
          target.container.appendChild(state.hostEl);
        }
      } else {
        state.hostEl.classList.remove('tubenote-floating');
        if (state.hostEl.parentNode !== target.container) {
          target.container.insertBefore(state.hostEl, target.container.firstChild);
        }
      }
      syncTheme();
      state.hostEl.style.display = 'block';
    }

    function hideWidget() {
      if (state.hostEl) {
        state.hostEl.style.display = 'none';
      }
    }

    function showToast(msg) {
      if (!state.shadowRoot) return;
      const toastEl = state.shadowRoot.getElementById('tn-toast');
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.classList.remove('hidden');
      if (state.toastTimer) clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => {
        toastEl.classList.add('hidden');
      }, 3600);
    }

    function seekVideo(seconds) {
      const videoEl = doc.querySelector('video');
      if (videoEl) {
        videoEl.currentTime = Math.max(0, Number(seconds) || 0);
        if (videoEl.paused && typeof videoEl.play === 'function') {
          videoEl.play().catch(() => {});
        }
        return true;
      }
      return false;
    }

    function openAiTab(url) {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage && !opts.disableChromeTabs) {
        chrome.runtime.sendMessage({ type: 'TUBENOTE_OPEN_AI_TAB', url }, (resp) => {
          if (chrome.runtime.lastError || !resp || !resp.ok) {
            win.open(url, '_blank', 'noopener,noreferrer');
          }
        });
      } else if (typeof win.open === 'function') {
        win.open(url, '_blank', 'noopener,noreferrer');
      }
    }

    async function handleCopyRaw() {
      if (!state.paragraphs.length) {
        showToast('No transcript loaded yet.');
        return { ok: false, error: 'empty' };
      }
      const raw = Exporter.buildRawText(state.paragraphs, state.data && state.data.cues);
      await Exporter.copyTextToClipboard(raw);
      showToast('Copied clean raw transcript (' + state.paragraphs.length + ' paragraphs).');
      return { ok: true, text: raw };
    }

    async function handleExportMarkdown(downloadFile) {
      if (!state.paragraphs.length || !state.data) {
        showToast('No transcript loaded yet.');
        return { ok: false, error: 'empty' };
      }

      const access = await licenseManager.checkFeatureAccess('markdown_export');
      if (!access.allowed) {
        showToast(access.message);
        return { ok: false, reason: access.reason, message: access.message };
      }

      let useToc = false;
      if (state.includeChapterToc) {
        const tocAccess = await licenseManager.checkFeatureAccess('chapter_toc');
        if (!tocAccess.allowed) {
          showToast(tocAccess.message);
          return { ok: false, reason: tocAccess.reason, message: tocAccess.message };
        }
        useToc = true;
      }

      const md = Exporter.buildMarkdownDocument(state.data, state.paragraphs, {
        includeChapterToc: useToc,
        exportedDate: LM.getLocalDateKey()
      });

      if (downloadFile) {
        const fname = Exporter.sanitizeFilename(state.data.video.title, state.data.video.id, '.md');
        Exporter.triggerFileDownload(md, fname, 'text/markdown');
      } else {
        await Exporter.copyTextToClipboard(md);
      }

      if (!state.statusSnapshot.isPro) {
        await licenseManager.recordDailyMarkdownExport();
        await refreshLicenseSnapshot();
        render();
      }

      const rem = state.statusSnapshot.isPro
        ? 'Pro Unlimited'
        : (state.statusSnapshot.quota.remaining + '/' + state.statusSnapshot.quota.limit + ' free left today');
      showToast((downloadFile ? 'Exported .md' : 'Copied Clean Markdown') + ' (' + rem + ').');
      return { ok: true, content: md };
    }

    async function handleExportTxt() {
      if (!state.paragraphs.length || !state.data) {
        showToast('No transcript loaded yet.');
        return { ok: false, error: 'empty' };
      }
      const txt = Exporter.buildTxtDocument(state.data, state.paragraphs);
      const fname = Exporter.sanitizeFilename(state.data.video.title, state.data.video.id, '.txt');
      Exporter.triggerFileDownload(txt, fname, 'text/plain');
      showToast('Downloaded .txt transcript.');
      return { ok: true, content: txt };
    }

    async function handleExportSrt() {
      if (!state.data || !state.data.cues.length) {
        showToast('No transcript loaded yet.');
        return { ok: false, error: 'empty' };
      }
      const access = await licenseManager.checkFeatureAccess('srt_export');
      if (!access.allowed) {
        showToast(access.message);
        return { ok: false, reason: access.reason, message: access.message };
      }
      const srt = Exporter.buildSrtDocument(state.data.cues);
      const fname = Exporter.sanitizeFilename(state.data.video.title, state.data.video.id, '.srt');
      Exporter.triggerFileDownload(srt, fname, 'application/x-subrip');
      showToast('Downloaded SubRip (.srt) subtitles.');
      return { ok: true, content: srt };
    }

    async function handleExportJson() {
      if (!state.data || !state.paragraphs.length) {
        showToast('No transcript loaded yet.');
        return { ok: false, error: 'empty' };
      }
      const access = await licenseManager.checkFeatureAccess('json_export');
      if (!access.allowed) {
        showToast(access.message);
        return { ok: false, reason: access.reason, message: access.message };
      }
      const jsonStr = Exporter.buildJsonDocument(state.data, state.paragraphs);
      const fname = Exporter.sanitizeFilename(state.data.video.title, state.data.video.id, '.json');
      Exporter.triggerFileDownload(jsonStr, fname, 'application/json');
      showToast('Downloaded structured .json transcript.');
      return { ok: true, content: jsonStr };
    }

    async function handleAiSummaryCopy(targetUrl, targetLabel) {
      if (!state.data || !state.paragraphs.length) {
        showToast('No transcript loaded yet.');
        return { ok: false, error: 'empty' };
      }

      const presetId = state.selectedPresetId;
      let template = '';
      if (presetId === 'custom') {
        const access = await licenseManager.checkFeatureAccess('custom_prompt');
        if (!access.allowed) {
          showToast(access.message);
          return { ok: false, reason: access.reason, message: access.message };
        }
        template = state.customPrompt || Presets.DEFAULT_CUSTOM_PROMPT;
      } else {
        const preset = Presets.getPresetById(presetId);
        if (preset.tier === 'pro') {
          const access = await licenseManager.checkFeatureAccess('ai_preset_pro');
          if (!access.allowed) {
            showToast(access.message);
            return { ok: false, reason: access.reason, message: access.message };
          }
        }
        template = preset.template;
      }

      const promptText = Presets.renderSummaryPrompt(template, {
        title: state.data.video.title,
        channel: state.data.video.channel,
        url: state.data.video.url,
        language: state.data.selectedTrack ? state.data.selectedTrack.label : '',
        transcript: Exporter.buildTimestampedBody(state.paragraphs)
      });

      await Exporter.copyTextToClipboard(promptText);
      if (targetUrl) {
        openAiTab(targetUrl);
        showToast('Copied AI prompt! Opening ' + (targetLabel || 'AI chat') + ' — press Ctrl+V to paste.');
      } else {
        showToast('Copied AI Summary prompt + clean transcript to clipboard.');
      }
      return { ok: true, prompt: promptText };
    }

    function render() {
      if (!state.shadowRoot) return;
      const rootEl = state.shadowRoot.getElementById('tn-root');
      if (!rootEl) return;
      rootEl.textContent = '';

      const isPro = Boolean(state.statusSnapshot && state.statusSnapshot.isPro);
      const hasData = Boolean(state.data && state.paragraphs.length > 0);
      const chapterCount = (state.data && state.data.chapters && state.data.chapters.length) || 0;

      // Header
      const header = doc.createElement('div');
      header.className = 'tn-header';

      const brand = doc.createElement('div');
      brand.className = 'tn-brand';

      const logo = doc.createElement('span');
      logo.className = 'tn-logo-dot';
      logo.textContent = '▶';

      const titleWrap = doc.createElement('div');
      titleWrap.className = 'tn-title-wrap';

      const title = doc.createElement('div');
      title.className = 'tn-title';
      title.textContent = 'TubeNote ';

      const badge = doc.createElement('span');
      badge.className = 'tn-badge ' + (isPro ? 'tn-badge-pro' : 'tn-badge-free');
      badge.textContent = isPro ? 'PRO' : 'FREE';
      title.appendChild(badge);

      const meta = doc.createElement('div');
      meta.className = 'tn-meta';
      meta.id = 'tn-meta-line';
      if (state.loading) {
        meta.textContent = 'Extracting local transcript...';
      } else if (hasData) {
        const chPart = chapterCount >= 2 ? ' · ' + chapterCount + ' chapters' : '';
        meta.textContent = state.paragraphs.length + ' clean paragraphs · ' + state.data.cues.length + ' cues' + chPart;
      } else {
        meta.textContent = 'No captions found yet — click Refresh or open YT transcript';
      }

      titleWrap.appendChild(title);
      titleWrap.appendChild(meta);
      brand.appendChild(logo);
      brand.appendChild(titleWrap);

      const headActions = doc.createElement('div');
      headActions.className = 'tn-head-actions';

      if (state.data && state.data.tracks && state.data.tracks.length > 0) {
        const langSelect = doc.createElement('select');
        langSelect.className = 'tn-select';
        langSelect.id = 'tn-lang-select';
        langSelect.setAttribute('aria-label', 'Caption track language');
        for (const t of state.data.tracks) {
          const opt = doc.createElement('option');
          opt.value = t.id;
          opt.textContent = t.label;
          if (state.data.selectedTrack && state.data.selectedTrack.id === t.id) {
            opt.selected = true;
          }
          langSelect.appendChild(opt);
        }
        langSelect.addEventListener('change', () => {
          loadCurrentVideo({ trackId: langSelect.value, force: true });
        });
        headActions.appendChild(langSelect);
      }

      const toggleBtn = doc.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'tn-btn tn-btn-ghost';
      toggleBtn.id = 'tn-toggle-drawer';
      toggleBtn.textContent = state.expanded ? 'Hide ▲' : 'Transcript ▼';
      toggleBtn.addEventListener('click', () => {
        state.expanded = !state.expanded;
        render();
      });
      headActions.appendChild(toggleBtn);

      header.appendChild(brand);
      header.appendChild(headActions);
      rootEl.appendChild(header);

      // Compact Action Bar
      const bar = doc.createElement('div');
      bar.className = 'tn-bar';

      const mainRow = doc.createElement('div');
      mainRow.className = 'tn-row';

      const copyRawBtn = doc.createElement('button');
      copyRawBtn.type = 'button';
      copyRawBtn.className = 'tn-btn';
      copyRawBtn.id = 'tn-copy-raw';
      copyRawBtn.textContent = 'Copy Text';
      copyRawBtn.addEventListener('click', () => handleCopyRaw());

      const copyMdBtn = doc.createElement('button');
      copyMdBtn.type = 'button';
      copyMdBtn.className = 'tn-btn tn-btn-primary';
      copyMdBtn.id = 'tn-export-md';
      copyMdBtn.textContent = 'Clean .md';
      copyMdBtn.addEventListener('click', () => handleExportMarkdown(true));

      const refreshBtn = doc.createElement('button');
      refreshBtn.type = 'button';
      refreshBtn.className = 'tn-btn';
      refreshBtn.id = 'tn-refresh';
      refreshBtn.textContent = '↻';
      refreshBtn.title = 'Refresh transcript (includes YT transcript panel fallback)';
      refreshBtn.addEventListener('click', () => loadCurrentVideo({ force: true }));

      mainRow.appendChild(copyRawBtn);
      mainRow.appendChild(copyMdBtn);
      mainRow.appendChild(refreshBtn);

      // AI Summary Row
      const aiRow = doc.createElement('div');
      aiRow.className = 'tn-ai-row';

      const presetSelect = doc.createElement('select');
      presetSelect.className = 'tn-select';
      presetSelect.id = 'tn-preset-select';
      presetSelect.setAttribute('aria-label', 'AI Summary Preset');
      for (const p of Presets.PRESETS) {
        const opt = doc.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name + (p.tier === 'pro' && !isPro ? ' [PRO]' : '');
        if (state.selectedPresetId === p.id) opt.selected = true;
        presetSelect.appendChild(opt);
      }
      const customOpt = doc.createElement('option');
      customOpt.value = 'custom';
      customOpt.textContent = 'Custom Prompt' + (!isPro ? ' [PRO]' : '');
      if (state.selectedPresetId === 'custom') customOpt.selected = true;
      presetSelect.appendChild(customOpt);
      presetSelect.addEventListener('change', () => {
        state.selectedPresetId = presetSelect.value;
      });

      const copyAiBtn = doc.createElement('button');
      copyAiBtn.type = 'button';
      copyAiBtn.className = 'tn-btn';
      copyAiBtn.id = 'tn-copy-ai';
      copyAiBtn.textContent = 'Copy AI';
      copyAiBtn.addEventListener('click', () => handleAiSummaryCopy(null));

      aiRow.appendChild(presetSelect);
      aiRow.appendChild(copyAiBtn);

      for (const target of Presets.AI_TARGETS) {
        const aiBtn = doc.createElement('button');
        aiBtn.type = 'button';
        aiBtn.className = 'tn-btn tn-ai-pill';
        aiBtn.dataset.aiTarget = target.id;
        aiBtn.textContent = target.label + ' ↗';
        aiBtn.title = 'Copy AI summary prompt + transcript and open ' + target.label;
        aiBtn.addEventListener('click', () => handleAiSummaryCopy(target.url, target.label));
        aiRow.appendChild(aiBtn);
      }

      const toast = doc.createElement('div');
      toast.className = 'tn-toast hidden';
      toast.id = 'tn-toast';
      toast.setAttribute('role', 'status');

      bar.appendChild(mainRow);
      bar.appendChild(aiRow);
      bar.appendChild(toast);
      rootEl.appendChild(bar);

      // Expandable Drawer
      const drawer = doc.createElement('div');
      drawer.className = 'tn-drawer' + (state.expanded ? '' : ' hidden');
      drawer.id = 'tn-drawer';

      const drawerControls = doc.createElement('div');
      drawerControls.className = 'tn-drawer-controls';

      const dlGroup = doc.createElement('div');
      dlGroup.className = 'tn-row';

      const txtBtn = doc.createElement('button');
      txtBtn.type = 'button';
      txtBtn.className = 'tn-btn';
      txtBtn.textContent = '.txt';
      txtBtn.addEventListener('click', () => handleExportTxt());

      const srtBtn = doc.createElement('button');
      srtBtn.type = 'button';
      srtBtn.className = 'tn-btn';
      srtBtn.textContent = '.srt';
      if (!isPro) {
        const tag = doc.createElement('span');
        tag.className = 'tn-pro-tag';
        tag.textContent = 'PRO';
        srtBtn.appendChild(tag);
      }
      srtBtn.addEventListener('click', () => handleExportSrt());

      const jsonBtn = doc.createElement('button');
      jsonBtn.type = 'button';
      jsonBtn.className = 'tn-btn';
      jsonBtn.textContent = '.json';
      if (!isPro) {
        const tag = doc.createElement('span');
        tag.className = 'tn-pro-tag';
        tag.textContent = 'PRO';
        jsonBtn.appendChild(tag);
      }
      jsonBtn.addEventListener('click', () => handleExportJson());

      dlGroup.appendChild(txtBtn);
      dlGroup.appendChild(srtBtn);
      dlGroup.appendChild(jsonBtn);

      const tocLabel = doc.createElement('label');
      tocLabel.className = 'tn-checkbox-label';
      const tocCb = doc.createElement('input');
      tocCb.type = 'checkbox';
      tocCb.checked = state.includeChapterToc;
      tocCb.addEventListener('change', () => {
        state.includeChapterToc = tocCb.checked;
      });
      tocLabel.appendChild(tocCb);
      const tocText = doc.createElement('span');
      tocText.textContent = 'Chapter TOC';
      tocLabel.appendChild(tocText);
      if (!isPro) {
        const tag = doc.createElement('span');
        tag.className = 'tn-pro-tag';
        tag.textContent = 'PRO';
        tocLabel.appendChild(tag);
      }

      drawerControls.appendChild(dlGroup);
      drawerControls.appendChild(tocLabel);
      drawer.appendChild(drawerControls);

      const preview = doc.createElement('div');
      preview.className = 'tn-preview';
      preview.id = 'tn-preview';

      if (hasData) {
        let lastCh = '';
        for (const p of state.paragraphs) {
          if (p.chapterTitle && p.chapterTitle !== lastCh) {
            const chEl = doc.createElement('div');
            chEl.className = 'tn-chapter-heading';
            chEl.textContent = p.chapterTitle;
            preview.appendChild(chEl);
            lastCh = p.chapterTitle;
          }
          const paraEl = doc.createElement('div');
          paraEl.className = 'tn-para';

          const tsLink = doc.createElement('a');
          tsLink.className = 'tn-ts-link';
          tsLink.href = p.url;
          tsLink.textContent = p.timestamp;
          tsLink.title = 'Jump to ' + p.timestamp;
          tsLink.addEventListener('click', (e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
              e.preventDefault();
              seekVideo(p.startSec);
            }
          });

          const textSpan = doc.createElement('span');
          textSpan.textContent = p.text;

          paraEl.appendChild(tsLink);
          paraEl.appendChild(textSpan);
          preview.appendChild(paraEl);
        }
      } else {
        const empty = doc.createElement('div');
        empty.className = 'tn-empty';
        empty.textContent = 'No captions detected on this video yet. Open YouTube\'s "Show transcript" panel and click Refresh (↻).';
        preview.appendChild(empty);
      }

      drawer.appendChild(preview);
      rootEl.appendChild(drawer);
    }

    async function loadCurrentVideo(loadOpts) {
      const lOpts = loadOpts || {};
      const currentUrl = lOpts.url || (doc.location && doc.location.href) || (win.location && win.location.href) || '';
      if (!isWatchPage(currentUrl)) {
        state.videoId = '';
        state.data = null;
        state.paragraphs = [];
        hideWidget();
        return null;
      }

      const nextVideoId = Extractor.extractVideoIdFromUrl(currentUrl);
      if (!lOpts.force && nextVideoId && nextVideoId === state.videoId && state.data && state.paragraphs.length > 0) {
        ensureMounted();
        return state.data;
      }

      state.videoId = nextVideoId;
      state.loading = true;
      ensureMounted();
      render();

      await refreshLicenseSnapshot();

      const extracted = await Extractor.extractFromPage({
        document: doc,
        url: currentUrl,
        fetchFn,
        trackId: lOpts.trackId,
        preferredLang: lOpts.preferredLang,
        allowWatchFetch: lOpts.allowWatchFetch
      });

      const paragraphs = Merger.mergeTranscriptToParagraphs(extracted.cues, {
        videoId: extracted.video.id,
        chapters: extracted.chapters
      });

      state.data = extracted;
      state.paragraphs = paragraphs;
      state.loading = false;
      render();

      return {
        ...extracted,
        paragraphs
      };
    }

    function handleSpaNavigation(customUrl) {
      const targetUrl = typeof customUrl === 'string'
        ? customUrl
        : ((doc.location && doc.location.href) || (win.location && win.location.href) || '');
      if (!isWatchPage(targetUrl)) {
        state.videoId = '';
        state.data = null;
        state.paragraphs = [];
        hideWidget();
        return Promise.resolve(null);
      }
      const nextId = Extractor.extractVideoIdFromUrl(targetUrl);
      if (nextId !== state.videoId) {
        state.data = null;
        state.paragraphs = [];
        return loadCurrentVideo({ url: targetUrl, force: true });
      }
      return Promise.resolve(state.data);
    }

    function bindEvents() {
      // YouTube SPA navigation events
      win.addEventListener('yt-navigate-finish', () => {
        handleSpaNavigation();
      });
      win.addEventListener('yt-page-data-updated', () => {
        handleSpaNavigation();
      });
      win.addEventListener('popstate', () => {
        handleSpaNavigation();
      });
      doc.addEventListener('yt-navigate-finish', () => {
        handleSpaNavigation();
      });

      // Theme sync observer on <html dark>
      if (typeof MutationObserver !== 'undefined' && doc.documentElement) {
        state.themeObserver = new MutationObserver(() => syncTheme());
        state.themeObserver.observe(doc.documentElement, {
          attributes: true,
          attributeFilter: ['dark', 'data-theme']
        });
      }

      // Listen for Popup messages
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
          if (!message || !message.type) return false;

          if (message.type === 'TUBENOTE_GET_PAGE_DATA') {
            loadCurrentVideo({ force: Boolean(message.force) })
              .then(() => {
                sendResponse({
                  ok: true,
                  isWatchPage: isWatchPage(),
                  data: state.data,
                  paragraphs: state.paragraphs
                });
              })
              .catch((err) => sendResponse({ ok: false, error: err.message }));
            return true;
          }

          if (message.type === 'TUBENOTE_SELECT_TRACK') {
            loadCurrentVideo({ trackId: message.trackId, force: true })
              .then(() => {
                sendResponse({
                  ok: true,
                  data: state.data,
                  paragraphs: state.paragraphs
                });
              })
              .catch((err) => sendResponse({ ok: false, error: err.message }));
            return true;
          }

          if (message.type === 'TUBENOTE_SEEK_VIDEO') {
            sendResponse({ ok: seekVideo(message.seconds) });
            return false;
          }

          if (message.type === 'TUBENOTE_LICENSE_UPDATED') {
            refreshLicenseSnapshot().then(() => render());
            sendResponse({ ok: true });
            return false;
          }

          return false;
        });
      }
    }

    function init(initOpts) {
      bindEvents();
      return loadCurrentVideo(initOpts);
    }

    return {
      state,
      init,
      loadCurrentVideo,
      handleSpaNavigation,
      handleCopyRaw,
      handleExportMarkdown,
      handleExportTxt,
      handleExportSrt,
      handleExportJson,
      handleAiSummaryCopy,
      seekVideo,
      render,
      hideWidget,
      ensureMounted
    };
  }

  ns.createController = createTubeNoteController;

  // Auto-boot only on real YouTube watch pages (skipped cleanly in test harnesses)
  if (
    typeof document !== 'undefined' &&
    typeof location !== 'undefined' &&
    /(?:^|\.)youtube\.com$/i.test(location.hostname) &&
    location.pathname === '/watch'
  ) {
    const controller = createTubeNoteController();
    ns.Controller = controller;
    controller.init().catch(() => {});
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
