/**
 * TubeNote — Transcript Exporters (.md, .srt, .txt, .json) & Raw Copy Formatter
 * - UTF-8 clean output for Korean, English, CJK & multilingual captions
 * - Clickable timestamp links [MM:SS](https://youtu.be/<id>?t=<sec>)
 * - Optional Pro Chapter Table of Contents + section headings in Markdown
 * - Strict SubRip (.srt) HH:MM:SS,mmm --> HH:MM:SS,mmm timecodes
 */
(function (root) {
  'use strict';

  const ns = (root.TubeNote = root.TubeNote || {});

  function getMerger() {
    return ns.ParagraphMerger;
  }

  function pad2(n) {
    return String(Math.floor(n)).padStart(2, '0');
  }

  function pad3(n) {
    return String(Math.floor(n)).padStart(3, '0');
  }

  /**
   * Format seconds to strict SubRip timecode: HH:MM:SS,mmm
   */
  function formatSrtTimecode(seconds) {
    const safeMs = Math.max(0, Math.round((Number(seconds) || 0) * 1000));
    const hrs = Math.floor(safeMs / 3600000);
    const mins = Math.floor((safeMs % 3600000) / 60000);
    const secs = Math.floor((safeMs % 60000) / 1000);
    const ms = safeMs % 1000;
    return pad2(hrs) + ':' + pad2(mins) + ':' + pad2(secs) + ',' + pad3(ms);
  }

  function buildRawText(paragraphs, cues) {
    if (Array.isArray(paragraphs) && paragraphs.length > 0) {
      return paragraphs.map((p) => p.text).join('\n\n');
    }
    if (Array.isArray(cues) && cues.length > 0) {
      return cues.map((c) => c.text).join('\n');
    }
    return '';
  }

  function buildTimestampedBody(paragraphs) {
    if (!Array.isArray(paragraphs) || paragraphs.length === 0) return '';
    return paragraphs
      .map((p) => p.markdownLink + ' ' + p.text)
      .join('\n\n');
  }

  function buildTxtDocument(data, paragraphs) {
    const video = (data && data.video) || {};
    const lines = [
      video.title || 'YouTube Transcript',
      'Channel: ' + (video.channel || 'Unknown Channel'),
      'URL: ' + (video.url || ''),
      '========================================',
      ''
    ];

    for (const p of paragraphs || []) {
      lines.push('[' + p.timestamp + '] ' + p.text);
      lines.push('');
    }
    return lines.join('\n').trim() + '\n';
  }

  /**
   * Clean timestamped Markdown export.
   * When options.includeChapterToc is true (Pro) and chapters exist, prepends
   * a clickable Chapter Table of Contents and groups paragraphs under ## headings.
   */
  function buildMarkdownDocument(data, paragraphs, options) {
    const opts = options || {};
    const video = (data && data.video) || {};
    const chapters = Array.isArray(data && data.chapters) ? data.chapters : [];
    const track = data && data.selectedTrack;
    const merger = getMerger();

    const lines = [
      '# ' + (video.title || 'YouTube Transcript'),
      '',
      '- **Channel:** ' + (video.channel || 'Unknown Channel'),
      '- **URL:** ' + (video.url || ''),
      '- **Language:** ' + (track ? track.label : 'Transcript')
    ];

    if (opts.exportedDate) {
      lines.push('- **Exported:** ' + opts.exportedDate);
    }

    lines.push('');

    const useChapters = Boolean(opts.includeChapterToc) && chapters.length >= 2;
    if (useChapters) {
      lines.push('## Table of Contents');
      lines.push('');
      for (const ch of chapters) {
        const tsLink = merger
          ? merger.buildMarkdownTimestampLink(video.id, ch.startSec)
          : '[' + ch.startSec + 's]';
        lines.push('- ' + tsLink + ' ' + ch.title);
      }
      lines.push('');
    }

    lines.push('## Transcript');
    lines.push('');

    let lastChapterHeading = null;
    for (const p of paragraphs || []) {
      if (useChapters && p.chapterTitle && p.chapterTitle !== lastChapterHeading) {
        const chLink = merger && p.chapterStartSec != null
          ? ' (' + merger.buildMarkdownTimestampLink(video.id, p.chapterStartSec) + ')'
          : '';
        lines.push('### ' + p.chapterTitle + chLink);
        lines.push('');
        lastChapterHeading = p.chapterTitle;
      }
      lines.push(p.markdownLink + ' ' + p.text);
      lines.push('');
    }

    return lines.join('\n').trim() + '\n';
  }

  /**
   * Standards-compliant SubRip (.srt) subtitle builder.
   */
  function buildSrtDocument(cues) {
    if (!Array.isArray(cues) || cues.length === 0) return '';
    const blocks = [];

    for (let i = 0; i < cues.length; i += 1) {
      const cue = cues[i];
      const next = cues[i + 1];
      const startSec = Math.max(0, Number(cue.startSec) || 0);
      let endSec = cue.endSec != null
        ? Number(cue.endSec)
        : startSec + Math.max(0.5, Number(cue.durSec) || 2.0);

      if (next && Number.isFinite(next.startSec) && next.startSec > startSec + 0.1) {
        endSec = Math.min(endSec, next.startSec);
      }
      if (!Number.isFinite(endSec) || endSec <= startSec + 0.05) {
        endSec = startSec + 0.5;
      }

      blocks.push(
        String(i + 1) + '\n' +
        formatSrtTimecode(startSec) + ' --> ' + formatSrtTimecode(endSec) + '\n' +
        String(cue.text || '').trim()
      );
    }

    return blocks.join('\n\n') + '\n';
  }

  function buildJsonDocument(data, paragraphs, options) {
    const opts = options || {};
    const video = (data && data.video) || {};
    const track = data && data.selectedTrack;
    const payload = {
      app: 'TubeNote',
      vendor: 'CleanParse Lab',
      schemaVersion: 1,
      exportedAt: opts.exportedAt || new Date().toISOString(),
      source: (data && data.source) || 'unknown',
      video: {
        id: video.id || '',
        title: video.title || '',
        channel: video.channel || '',
        url: video.url || '',
        shortUrl: video.shortUrl || '',
        durationSec: Number(video.durationSec || 0),
        language: track ? track.languageCode : '',
        languageLabel: track ? track.label : '',
        isAutoGenerated: track ? Boolean(track.isAuto) : false
      },
      chapters: Array.isArray(data && data.chapters) ? data.chapters : [],
      paragraphs: Array.isArray(paragraphs) ? paragraphs : [],
      cues: Array.isArray(data && data.cues) ? data.cues : []
    };
    return JSON.stringify(payload, null, 2);
  }

  function sanitizeFilename(title, videoId, ext) {
    const clean = String(title || 'tubenote-transcript')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    const base = clean || ('youtube_' + (videoId || 'transcript'));
    const suffix = videoId ? '_' + videoId : '';
    const dotExt = ext.startsWith('.') ? ext : '.' + ext;
    return base + suffix + dotExt;
  }

  function triggerFileDownload(content, filename, mimeType) {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof document === 'undefined') {
      return false;
    }
    const blob = new Blob([content], { type: (mimeType || 'text/plain') + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
        a.remove();
      } catch (_) {
        // ignore cleanup error
      }
    }, 1000);
    return true;
  }

  async function copyTextToClipboard(text) {
    const str = String(text || '');
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(str);
        return true;
      } catch (_) {
        // Fallback below
      }
    }
    if (typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = str;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return Boolean(ok);
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  ns.Exporter = {
    formatSrtTimecode,
    buildRawText,
    buildTimestampedBody,
    buildTxtDocument,
    buildMarkdownDocument,
    buildSrtDocument,
    buildJsonDocument,
    sanitizeFilename,
    triggerFileDownload,
    copyTextToClipboard
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
