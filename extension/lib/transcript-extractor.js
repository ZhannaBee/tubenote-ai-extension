/**
 * TubeNote — Local YouTube Transcript & Chapter Extractor
 * - 100% client-side, zero external servers
 * - Supports YouTube caption tracks (JSON3 + Timedtext XML v1 & v3)
 * - Supports YouTube Transcript Panel DOM fallback (ytd-transcript-segment-renderer & newer view-models)
 * - Full UTF-8 support (Korean, English, CJK, multilingual)
 * - SPA-safe (re-fetches watch page metadata cleanly on yt-navigate-finish)
 */
(function (root) {
  'use strict';

  const ns = (root.TubeNote = root.TubeNote || {});

  const NAMED_ENTITIES = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    mdash: '—',
    ndash: '–',
    hellip: '…'
  };

  function decodeHtmlEntities(input) {
    if (!input) return '';
    return String(input).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity) => {
      if (entity[0] === '#') {
        const isHex = entity[1] === 'x' || entity[1] === 'X';
        const code = parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
        if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
          try {
            return String.fromCodePoint(code);
          } catch (_) {
            return match;
          }
        }
        return match;
      }
      const lower = entity.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower)
        ? NAMED_ENTITIES[lower]
        : match;
    });
  }

  function cleanCueText(raw) {
    if (!raw) return '';
    return decodeHtmlEntities(String(raw))
      .replace(/\r\n?/g, '\n')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\n+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function extractVideoIdFromUrl(urlStr) {
    try {
      const parsed = new URL(urlStr || (root.location && root.location.href) || 'https://www.youtube.com/watch');
      if (parsed.hostname.includes('youtu.be')) {
        return parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
      }
      const v = parsed.searchParams.get('v');
      if (v) return v.trim();
      const m = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/);
      return m ? m[1] : '';
    } catch (_) {
      const m = String(urlStr || '').match(/[?&]v=([^&#]+)/);
      return m ? m[1] : '';
    }
  }

  function parseTimestampToSeconds(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return NaN;
    const parts = clean.split(':').map((p) => Number(p.trim()));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return NaN;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return NaN;
  }

  /**
   * Extract a balanced top-level JSON object literal starting after a given marker
   * (e.g. "ytInitialPlayerResponse = ") safely handling string literals & escapes.
   */
  function extractBalancedJson(source, markerPattern) {
    if (!source) return null;
    const regex = markerPattern instanceof RegExp ? markerPattern : new RegExp(markerPattern);
    const match = regex.exec(source);
    if (!match) return null;

    let idx = match.index + match[0].length;
    while (idx < source.length && source[idx] !== '{') {
      if (!/\s/.test(source[idx])) return null;
      idx += 1;
    }
    if (source[idx] !== '{') return null;

    const start = idx;
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < source.length; i += 1) {
      const ch = source[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          const slice = source.slice(start, i + 1);
          try {
            return JSON.parse(slice);
          } catch (_) {
            return null;
          }
        }
      }
    }
    return null;
  }

  function extractPlayerResponseFromHtml(html) {
    if (!html) return null;
    return (
      extractBalancedJson(html, /var\s+ytInitialPlayerResponse\s*=\s*/) ||
      extractBalancedJson(html, /window\[['"]ytInitialPlayerResponse['"]\]\s*=\s*/) ||
      extractBalancedJson(html, /ytInitialPlayerResponse\s*=\s*/)
    );
  }

  function extractInitialDataFromHtml(html) {
    if (!html) return null;
    return (
      extractBalancedJson(html, /var\s+ytInitialData\s*=\s*/) ||
      extractBalancedJson(html, /window\[['"]ytInitialData['"]\]\s*=\s*/) ||
      extractBalancedJson(html, /ytInitialData\s*=\s*/)
    );
  }

  function extractPlayerResponseFromDocument(doc, expectedVideoId) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return null;

    // Optional hook for mock/test DOM environments
    const rootEl = d.documentElement;
    if (rootEl && rootEl.dataset && rootEl.dataset.tubenotePlayerResponse) {
      try {
        const parsed = JSON.parse(rootEl.dataset.tubenotePlayerResponse);
        if (!expectedVideoId || (parsed.videoDetails && parsed.videoDetails.videoId === expectedVideoId)) {
          return parsed;
        }
      } catch (_) {
        // ignore invalid dataset JSON
      }
    }

    if (root.__TUBENOTE_PLAYER_RESPONSE__) {
      const pr = root.__TUBENOTE_PLAYER_RESPONSE__;
      if (!expectedVideoId || (pr.videoDetails && pr.videoDetails.videoId === expectedVideoId)) {
        return pr;
      }
    }

    const scripts = d.scripts ? Array.from(d.scripts) : [];
    for (const script of scripts) {
      const txt = script.textContent || '';
      if (!txt || txt.indexOf('ytInitialPlayerResponse') === -1) continue;
      const parsed = extractPlayerResponseFromHtml(txt);
      if (parsed && (!expectedVideoId || (parsed.videoDetails && parsed.videoDetails.videoId === expectedVideoId))) {
        return parsed;
      }
    }
    return null;
  }

  function extractInitialDataFromDocument(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return null;

    if (root.__TUBENOTE_INITIAL_DATA__) {
      return root.__TUBENOTE_INITIAL_DATA__;
    }

    const scripts = d.scripts ? Array.from(d.scripts) : [];
    for (const script of scripts) {
      const txt = script.textContent || '';
      if (!txt || txt.indexOf('ytInitialData') === -1) continue;
      const parsed = extractInitialDataFromHtml(txt);
      if (parsed) return parsed;
    }
    return null;
  }

  function getTrackName(track) {
    if (!track) return 'Unknown';
    if (track.name) {
      if (typeof track.name === 'string') return track.name;
      if (track.name.simpleText) return track.name.simpleText;
      if (Array.isArray(track.name.runs)) {
        return track.name.runs.map((r) => r.text || '').join('').trim();
      }
    }
    return track.languageCode || 'Unknown';
  }

  function extractCaptionTracks(playerResponse) {
    const list =
      playerResponse &&
      playerResponse.captions &&
      playerResponse.captions.playerCaptionsTracklistRenderer &&
      playerResponse.captions.playerCaptionsTracklistRenderer.captionTracks;

    if (!Array.isArray(list)) return [];

    return list
      .filter((t) => t && t.baseUrl)
      .map((t, index) => {
        const isAuto = t.kind === 'asr';
        const baseName = getTrackName(t);
        const lang = t.languageCode || 'und';
        return {
          id: (t.vssId || lang + '_' + index) + '',
          baseUrl: t.baseUrl,
          languageCode: lang,
          name: baseName,
          label: isAuto && !/auto|자동/i.test(baseName) ? baseName + ' (auto)' : baseName,
          kind: t.kind || 'standard',
          isAuto,
          isTranslatable: Boolean(t.isTranslatable)
        };
      });
  }

  function selectBestTrack(tracks, preferredLang) {
    if (!Array.isArray(tracks) || tracks.length === 0) return null;
    const pref = String(preferredLang || '').toLowerCase().trim();

    function scoreTrack(t) {
      let score = 0;
      const lang = (t.languageCode || '').toLowerCase();
      if (pref) {
        if (lang === pref) score += 100;
        else if (lang.startsWith(pref.split('-')[0])) score += 70;
      }
      // Prefer manual (human-written) captions over auto-generated ASR
      if (!t.isAuto) score += 25;
      // Slight preference for Korean or English when no explicit preference matches
      if (lang.startsWith('ko') || lang.startsWith('en')) score += 5;
      return score;
    }

    return tracks.slice().sort((a, b) => scoreTrack(b) - scoreTrack(a))[0];
  }

  /**
   * Parse YouTube JSON3 caption payload (fmt=json3) into normalized cues.
   */
  function parseJson3Captions(payload) {
    const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
    if (!data || !Array.isArray(data.events)) return [];

    const cues = [];
    for (const ev of data.events) {
      if (!ev || !Array.isArray(ev.segs)) continue;
      const rawText = ev.segs.map((s) => (s && s.utf8 ? s.utf8 : '')).join('');
      const text = cleanCueText(rawText);
      if (!text) continue;

      const startSec = Number(ev.tStartMs || 0) / 1000;
      const durSec = ev.dDurationMs != null ? Number(ev.dDurationMs) / 1000 : 0;

      if (ev.aAppend && cues.length > 0 && Math.abs(startSec - cues[cues.length - 1].startSec) < 0.25) {
        cues[cues.length - 1].text = cleanCueText(cues[cues.length - 1].text + ' ' + text);
        if (durSec > 0) {
          cues[cues.length - 1].durSec = Math.max(cues[cues.length - 1].durSec, durSec);
        }
        continue;
      }

      cues.push({
        startSec: Math.max(0, startSec),
        durSec: Math.max(0, durSec),
        text
      });
    }

    return normalizeCueDurations(cues);
  }

  /**
   * Parse YouTube Timedtext XML (both classic <transcript><text start dur> and v3 <p t d><s>).
   */
  function parseXmlCaptions(xmlString) {
    if (!xmlString || typeof xmlString !== 'string') return [];
    const cues = [];

    if (typeof DOMParser !== 'undefined') {
      try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlString, 'text/xml');
        const parseErr = xmlDoc.querySelector('parsererror');
        if (!parseErr) {
          // Format 1: <transcript><text start="1.23" dur="4.56">...</text></transcript>
          const textNodes = xmlDoc.querySelectorAll('text');
          if (textNodes.length > 0) {
            for (const node of textNodes) {
              const text = cleanCueText(node.textContent || '');
              if (!text) continue;
              const startSec = parseFloat(node.getAttribute('start') || '0');
              const durSec = parseFloat(node.getAttribute('dur') || '0');
              cues.push({
                startSec: Number.isFinite(startSec) ? Math.max(0, startSec) : 0,
                durSec: Number.isFinite(durSec) ? Math.max(0, durSec) : 0,
                text
              });
            }
            return normalizeCueDurations(cues);
          }

          // Format 2: <timedtext format="3"><body><p t="1230" d="4560"><s>...</s></p></body></timedtext>
          const pNodes = xmlDoc.querySelectorAll('p');
          if (pNodes.length > 0) {
            for (const p of pNodes) {
              const sNodes = p.querySelectorAll('s');
              const raw = sNodes.length > 0
                ? Array.from(sNodes).map((s) => s.textContent || '').join('')
                : (p.textContent || '');
              const text = cleanCueText(raw);
              if (!text) continue;
              const tMs = parseFloat(p.getAttribute('t') || '0');
              const dMs = parseFloat(p.getAttribute('d') || '0');
              cues.push({
                startSec: Number.isFinite(tMs) ? Math.max(0, tMs / 1000) : 0,
                durSec: Number.isFinite(dMs) ? Math.max(0, dMs / 1000) : 0,
                text
              });
            }
            return normalizeCueDurations(cues);
          }
        }
      } catch (_) {
        // Fall through to regex parser
      }
    }

    // Regex fallback for malformed XML or non-DOM runtimes
    const textRegex = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
    let m;
    while ((m = textRegex.exec(xmlString)) !== null) {
      const attrs = m[1] || '';
      const body = cleanCueText(m[2] || '');
      if (!body) continue;
      const startMatch = attrs.match(/\bstart=["']([^"']+)["']/i);
      const durMatch = attrs.match(/\bdur=["']([^"']+)["']/i);
      const startSec = startMatch ? parseFloat(startMatch[1]) : 0;
      const durSec = durMatch ? parseFloat(durMatch[1]) : 0;
      cues.push({
        startSec: Number.isFinite(startSec) ? Math.max(0, startSec) : 0,
        durSec: Number.isFinite(durSec) ? Math.max(0, durSec) : 0,
        text: body
      });
    }
    return normalizeCueDurations(cues);
  }

  function normalizeCueDurations(cues) {
    if (!Array.isArray(cues) || cues.length === 0) return [];
    const sorted = cues
      .filter((c) => c && c.text)
      .slice()
      .sort((a, b) => a.startSec - b.startSec);

    for (let i = 0; i < sorted.length; i += 1) {
      const curr = sorted[i];
      const next = sorted[i + 1];
      if (!curr.durSec || curr.durSec <= 0) {
        if (next && next.startSec > curr.startSec) {
          curr.durSec = Math.min(8, Math.max(0.5, next.startSec - curr.startSec));
        } else {
          curr.durSec = 2.5;
        }
      }
      curr.endSec = curr.startSec + curr.durSec;
    }
    return sorted;
  }

  /**
   * Parse chapters from video description lines like "00:00 Intro" or "03:42 - Architecture".
   */
  function parseChaptersFromDescription(descriptionText) {
    if (!descriptionText) return [];
    const lines = String(descriptionText).split(/\r?\n/);
    const chapters = [];
    const seen = new Set();

    const lineRegex = /^\s*(?:\[|\()?(\d{1,2}:\d{2}(?::\d{2})?)(?:\]|\))?\s*[-–—|:]?\s+(.+?)\s*$/;
    for (const line of lines) {
      const m = line.match(lineRegex);
      if (!m) continue;
      const sec = parseTimestampToSeconds(m[1]);
      const title = cleanCueText(m[2]);
      if (!Number.isFinite(sec) || !title || seen.has(sec)) continue;
      seen.add(sec);
      chapters.push({ title, startSec: sec });
    }

    chapters.sort((a, b) => a.startSec - b.startSec);
    // YouTube requires at least 2 chapters starting near 00:00 to be considered true chapters
    if (chapters.length < 2) return [];
    return chapters;
  }

  function extractChaptersFromInitialData(initialData) {
    if (!initialData || typeof initialData !== 'object') return [];
    const chapters = [];
    const seen = new Set();

    function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 18) return;
      if (node.chapterRenderer) {
        const cr = node.chapterRenderer;
        const title = getTrackName({ name: cr.title });
        const startSec = Number(cr.timeRangeStartMillis || 0) / 1000;
        if (title && Number.isFinite(startSec) && !seen.has(startSec)) {
          seen.add(startSec);
          chapters.push({ title: cleanCueText(title), startSec });
        }
      }
      if (node.macroMarkersListItemRenderer) {
        const mr = node.macroMarkersListItemRenderer;
        const title = getTrackName({ name: mr.title });
        const timeStr = getTrackName({ name: mr.timeDescription });
        const startSec = parseTimestampToSeconds(timeStr);
        if (title && Number.isFinite(startSec) && !seen.has(startSec)) {
          seen.add(startSec);
          chapters.push({ title: cleanCueText(title), startSec });
        }
      }
      if (Array.isArray(node)) {
        for (const item of node) walk(item, depth + 1);
      } else {
        const keys = Object.keys(node);
        for (const k of keys) walk(node[k], depth + 1);
      }
    }

    walk(initialData, 0);
    chapters.sort((a, b) => a.startSec - b.startSec);
    return chapters;
  }

  function extractChaptersFromDom(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return [];
    const chapters = [];
    const seen = new Set();

    const items = d.querySelectorAll('ytd-macro-markers-list-item-renderer, ytd-chapter-renderer');
    for (const item of items) {
      const titleEl = item.querySelector('h4, .macro-markers, #details h4, .chapter-title');
      const timeEl = item.querySelector('#time, .time, .chapter-time');
      const title = cleanCueText(titleEl ? titleEl.textContent : '');
      const sec = parseTimestampToSeconds(timeEl ? timeEl.textContent : '');
      if (title && Number.isFinite(sec) && !seen.has(sec)) {
        seen.add(sec);
        chapters.push({ title, startSec: sec });
      }
    }

    if (chapters.length >= 2) {
      chapters.sort((a, b) => a.startSec - b.startSec);
      return chapters;
    }

    // Fallback: description DOM text
    const descEl = d.querySelector(
      '#description-inline-expander, ytd-text-inline-expander, #description .content, #description'
    );
    if (descEl) {
      const parsed = parseChaptersFromDescription(descEl.textContent || '');
      if (parsed.length >= 2) return parsed;
    }

    return [];
  }

  /**
   * DOM Fallback: extract transcript cues (and optional section headers as chapters)
   * directly from YouTube's built-in Transcript panel.
   */
  function extractTranscriptFromDom(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return { cues: [], chapters: [] };

    const cues = [];
    const chapters = [];
    const seenChapterSec = new Set();

    // Support both classic ytd-transcript-segment-renderer and newer transcript-segment-view-model
    const container =
      d.querySelector('ytd-transcript-segment-list-renderer #segments-container') ||
      d.querySelector('ytd-transcript-segment-list-renderer') ||
      d.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"]') ||
      d;

    const nodes = container.querySelectorAll(
      'ytd-transcript-section-header-renderer, ytd-transcript-segment-renderer, transcript-segment-view-model'
    );

    let pendingChapterTitle = '';

    for (const node of nodes) {
      const tag = node.tagName.toLowerCase();
      if (tag === 'ytd-transcript-section-header-renderer') {
        const heading = cleanCueText(node.textContent || '');
        if (heading) pendingChapterTitle = heading;
        continue;
      }

      const tsEl = node.querySelector(
        '.segment-timestamp, .ytwTranscriptSegmentViewModelTimestamp, [class*="timestamp"]'
      );
      const textEl = node.querySelector(
        '.segment-text, yt-formatted-string.segment-text, .yt-core-attributed-string, [class*="segment-text"]'
      );

      const startSec = parseTimestampToSeconds(tsEl ? tsEl.textContent : '');
      const text = cleanCueText(textEl ? textEl.textContent : '');

      if (!Number.isFinite(startSec) || !text) continue;

      if (pendingChapterTitle && !seenChapterSec.has(startSec)) {
        seenChapterSec.add(startSec);
        chapters.push({ title: pendingChapterTitle, startSec });
        pendingChapterTitle = '';
      }

      cues.push({ startSec, durSec: 0, text });
    }

    return {
      cues: normalizeCueDurations(cues),
      chapters: chapters.sort((a, b) => a.startSec - b.startSec)
    };
  }

  function extractVideoMetadataFromDom(doc, urlStr) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    const videoId = extractVideoIdFromUrl(urlStr || (d && d.location && d.location.href));
    let title = '';
    let channel = '';
    let durationSec = 0;

    if (d) {
      const titleEl = d.querySelector(
        'h1.ytd-watch-metadata yt-formatted-string, ytd-watch-metadata h1, #title h1 yt-formatted-string, #container h1.title'
      );
      title = cleanCueText(titleEl ? titleEl.textContent : (d.title || '').replace(/\s*-\s*YouTube\s*$/i, ''));

      const channelEl = d.querySelector(
        'ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a, #upload-info #channel-name a, ytd-channel-name #text'
      );
      channel = cleanCueText(channelEl ? channelEl.textContent : '');

      const videoEl = d.querySelector('video');
      if (videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
        durationSec = Math.round(videoEl.duration);
      }
    }

    return {
      id: videoId,
      title: title || 'YouTube Video',
      channel: channel || 'Unknown Channel',
      url: videoId ? 'https://www.youtube.com/watch?v=' + videoId : (urlStr || ''),
      shortUrl: videoId ? 'https://youtu.be/' + videoId : (urlStr || ''),
      durationSec
    };
  }

  function buildTrackFetchUrl(baseUrl, format) {
    try {
      const u = new URL(baseUrl, 'https://www.youtube.com');
      if (format) {
        u.searchParams.set('fmt', format);
      }
      return u.toString();
    } catch (_) {
      if (!format) return baseUrl;
      return baseUrl + (baseUrl.includes('?') ? '&' : '?') + 'fmt=' + encodeURIComponent(format);
    }
  }

  async function fetchTrackCues(track, fetchFn) {
    if (!track || !track.baseUrl || !fetchFn) return [];

    // 1. Try JSON3 first (richest UTF-8 timing & segment metadata)
    try {
      const json3Url = buildTrackFetchUrl(track.baseUrl, 'json3');
      const res = await fetchFn(json3Url, { credentials: 'same-origin' });
      if (res && res.ok) {
        const bodyText = await res.text();
        if (bodyText && bodyText.trim().startsWith('{')) {
          const parsed = parseJson3Captions(bodyText);
          if (parsed.length > 0) return parsed;
        }
        if (bodyText && bodyText.trim().startsWith('<')) {
          const xmlParsed = parseXmlCaptions(bodyText);
          if (xmlParsed.length > 0) return xmlParsed;
        }
      }
    } catch (_) {
      // Fall through to raw XML track fetch
    }

    // 2. Try raw XML baseUrl
    try {
      const res = await fetchFn(track.baseUrl, { credentials: 'same-origin' });
      if (res && res.ok) {
        const bodyText = await res.text();
        if (bodyText && bodyText.trim().startsWith('{')) {
          return parseJson3Captions(bodyText);
        }
        return parseXmlCaptions(bodyText);
      }
    } catch (_) {
      // Return empty so caller can fall back to DOM
    }

    return [];
  }

  /**
   * Full local transcript extraction pipeline for a YouTube /watch page.
   */
  async function extractFromPage(options) {
    const opts = options || {};
    const doc = opts.document || (typeof document !== 'undefined' ? document : null);
    const urlStr = opts.url || (doc && doc.location && doc.location.href) || (root.location && root.location.href) || '';
    const fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch.bind(root) : null);
    const videoId = extractVideoIdFromUrl(urlStr);

    let playerResponse = opts.playerResponse || extractPlayerResponseFromDocument(doc, videoId);
    let initialData = opts.initialData || extractInitialDataFromDocument(doc);

    // On YouTube SPA navigation, inline <script> tags often still contain the first video's
    // ytInitialPlayerResponse. Fetch same-origin watch HTML if videoId doesn't match.
    if ((!playerResponse || !extractCaptionTracks(playerResponse).length) && videoId && fetchFn && opts.allowWatchFetch !== false) {
      try {
        const watchUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(videoId);
        const res = await fetchFn(watchUrl, { credentials: 'same-origin' });
        if (res && res.ok) {
          const html = await res.text();
          const fetchedPR = extractPlayerResponseFromHtml(html);
          if (fetchedPR) playerResponse = fetchedPR;
          const fetchedData = extractInitialDataFromHtml(html);
          if (fetchedData) initialData = fetchedData;
        }
      } catch (_) {
        // Proceed gracefully to DOM fallback
      }
    }

    const domMeta = extractVideoMetadataFromDom(doc, urlStr);
    const vd = (playerResponse && playerResponse.videoDetails) || {};
    const video = {
      id: vd.videoId || domMeta.id || videoId,
      title: cleanCueText(vd.title || domMeta.title || 'YouTube Video'),
      channel: cleanCueText(vd.author || domMeta.channel || 'Unknown Channel'),
      url: (vd.videoId || domMeta.id || videoId)
        ? 'https://www.youtube.com/watch?v=' + (vd.videoId || domMeta.id || videoId)
        : urlStr,
      shortUrl: (vd.videoId || domMeta.id || videoId)
        ? 'https://youtu.be/' + (vd.videoId || domMeta.id || videoId)
        : urlStr,
      durationSec: Number(vd.lengthSeconds || domMeta.durationSec || 0)
    };

    const tracks = extractCaptionTracks(playerResponse);
    let selectedTrack = null;
    if (opts.trackId) {
      selectedTrack = tracks.find((t) => t.id === opts.trackId || t.languageCode === opts.trackId) || null;
    }
    if (!selectedTrack) {
      selectedTrack = selectBestTrack(tracks, opts.preferredLang);
    }

    // Collect chapters from initialData -> shortDescription -> DOM
    let chapters = extractChaptersFromInitialData(initialData);
    if (chapters.length < 2 && vd.shortDescription) {
      chapters = parseChaptersFromDescription(vd.shortDescription);
    }
    if (chapters.length < 2) {
      chapters = extractChaptersFromDom(doc);
    }

    let cues = [];
    let source = 'none';

    if (selectedTrack) {
      cues = await fetchTrackCues(selectedTrack, fetchFn);
      if (cues.length > 0) {
        source = 'caption_track';
      }
    }

    // Fallback to YouTube Transcript Panel DOM if caption tracks failed or unavailable
    if (cues.length === 0) {
      const domResult = extractTranscriptFromDom(doc);
      if (domResult.cues.length > 0) {
        cues = domResult.cues;
        source = 'dom_transcript_panel';
        if (chapters.length < 2 && domResult.chapters.length >= 2) {
          chapters = domResult.chapters;
        }
      }
    }

    return {
      video,
      tracks,
      selectedTrack,
      chapters,
      cues,
      source
    };
  }

  ns.TranscriptExtractor = {
    decodeHtmlEntities,
    cleanCueText,
    extractVideoIdFromUrl,
    parseTimestampToSeconds,
    extractBalancedJson,
    extractPlayerResponseFromHtml,
    extractInitialDataFromHtml,
    extractPlayerResponseFromDocument,
    extractCaptionTracks,
    selectBestTrack,
    parseJson3Captions,
    parseXmlCaptions,
    parseChaptersFromDescription,
    extractChaptersFromInitialData,
    extractChaptersFromDom,
    extractTranscriptFromDom,
    extractVideoMetadataFromDom,
    fetchTrackCues,
    extractFromPage
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
