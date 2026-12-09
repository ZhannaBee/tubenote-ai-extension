/**
 * TubeNote — Clean Paragraph Merging Engine
 * - Merges choppy auto-generated YouTube caption lines into readable paragraphs
 * - Splits intelligently by:
 *   1. Chapter boundaries
 *   2. Time pauses / gaps (default >= 2.0s)
 *   3. Sentence-ending punctuation (English, Korean, CJK) + target/max length
 * - Generates clickable YouTube timestamp links: [03:42](https://youtu.be/<id>?t=222)
 */
(function (root) {
  'use strict';

  const ns = (root.TubeNote = root.TubeNote || {});

  const DEFAULT_OPTIONS = {
    gapThresholdSec: 2.0,
    minCharsForSentenceBreak: 110,
    targetChars: 260,
    maxChars: 440,
    maxDurationSec: 45,
    dedupeRollingOverlap: true
  };

  function formatTimestamp(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    if (hrs > 0) {
      return hrs + ':' + mm + ':' + ss;
    }
    return mm + ':' + ss;
  }

  function buildTimestampUrl(videoId, seconds) {
    const t = Math.max(0, Math.floor(Number(seconds) || 0));
    const cleanId = String(videoId || '').trim();
    if (!cleanId) return '#t=' + t;
    return 'https://youtu.be/' + encodeURIComponent(cleanId) + '?t=' + t;
  }

  function buildMarkdownTimestampLink(videoId, seconds) {
    return '[' + formatTimestamp(seconds) + '](' + buildTimestampUrl(videoId, seconds) + ')';
  }

  /**
   * Detect sentence-ending punctuation across English, Korean, Japanese, Chinese, etc.
   */
  function endsWithSentenceBoundary(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return false;
    // Standard Western & CJK sentence terminators (optionally followed by closing quote/bracket)
    if (/[.!?。！？]["'”’)\]]*$/.test(trimmed)) {
      // Avoid breaking on common English abbreviations like "Dr.", "Mr.", "e.g.", "U.S."
      if (/\b(?:Mr|Mrs|Ms|Dr|Prof|Jr|Sr|vs|etc|e\.g|i\.e|U\.S)\.$/.test(trimmed)) {
        return false;
      }
      return true;
    }
    // Korean polite/formal unpunctuated auto-caption sentence endings
    if (/(?:습니다|입니다|됩니다|했습니다|겠습니다|할게요|하세요|있어요|없어요|같아요|거든요|잖아요|네요|군요|까요)$/.test(trimmed)) {
      return true;
    }
    return false;
  }

  /**
   * Smart join between previous text and next cue text:
   * - Deduplicates overlapping rolling-caption suffixes/prefixes
   * - Inserts spaces cleanly for Latin/Korean words while avoiding extra space before punctuation
   */
  function smartJoin(prev, next, dedupe) {
    const a = String(prev || '').trim();
    const b = String(next || '').trim();
    if (!a) return b;
    if (!b) return a;

    let cleanNext = b;
    if (dedupe) {
      // Exact duplicate cue
      if (a.endsWith(b) && b.length >= 4) {
        return a;
      }
      // Rolling caption overlap: check if suffix of `a` matches prefix of `b`
      const maxOverlap = Math.min(a.length, b.length, 60);
      for (let len = maxOverlap; len >= 6; len -= 1) {
        if (a.slice(-len) === b.slice(0, len)) {
          cleanNext = b.slice(len).trim();
          break;
        }
      }
      if (!cleanNext) return a;
    }

    // No leading space before closing punctuation or CJK-to-CJK continuation
    if (/^[,.;:!?。、！？)\]}]/.test(cleanNext)) {
      return a + cleanNext;
    }
    const lastChar = a[a.length - 1];
    const firstChar = cleanNext[0];
    const isCjkNoSpace = /[\u3040-\u30FF\u4E00-\u9FFF]/.test(lastChar) && /[\u3040-\u30FF\u4E00-\u9FFF]/.test(firstChar);
    return isCjkNoSpace ? a + cleanNext : a + ' ' + cleanNext;
  }

  function findChapterForTime(chapters, startSec) {
    if (!Array.isArray(chapters) || chapters.length === 0) return null;
    let active = null;
    for (const ch of chapters) {
      if (ch.startSec <= startSec + 0.35) {
        active = ch;
      } else {
        break;
      }
    }
    return active;
  }

  function mergeTranscriptToParagraphs(cues, options) {
    if (!Array.isArray(cues) || cues.length === 0) return [];
    const opts = Object.assign({}, DEFAULT_OPTIONS, options || {});
    const videoId = opts.videoId || '';
    const chapters = Array.isArray(opts.chapters)
      ? opts.chapters.slice().sort((a, b) => a.startSec - b.startSec)
      : [];

    const paragraphs = [];
    let current = null;

    function flushCurrent() {
      if (!current || !current.text.trim()) return;
      const startSec = current.startSec;
      const endSec = current.endSec;
      paragraphs.push({
        index: paragraphs.length,
        startSec,
        endSec,
        timestamp: formatTimestamp(startSec),
        url: buildTimestampUrl(videoId, startSec),
        markdownLink: buildMarkdownTimestampLink(videoId, startSec),
        chapterTitle: current.chapter ? current.chapter.title : '',
        chapterStartSec: current.chapter ? current.chapter.startSec : null,
        text: current.text.trim(),
        cueCount: current.cueCount
      });
      current = null;
    }

    for (let i = 0; i < cues.length; i += 1) {
      const cue = cues[i];
      if (!cue || !cue.text || !cue.text.trim()) continue;

      const cueStart = Math.max(0, Number(cue.startSec) || 0);
      const cueEnd = cue.endSec != null
        ? Math.max(cueStart, Number(cue.endSec))
        : cueStart + Math.max(0, Number(cue.durSec) || 0);
      const cueChapter = findChapterForTime(chapters, cueStart);

      if (!current) {
        current = {
          startSec: cueStart,
          endSec: cueEnd,
          chapter: cueChapter,
          text: cue.text.trim(),
          cueCount: 1
        };
        continue;
      }

      const gapSec = cueStart - current.endSec;
      const currentChapterStart = current.chapter ? current.chapter.startSec : null;
      const nextChapterStart = cueChapter ? cueChapter.startSec : null;
      const chapterChanged = currentChapterStart !== nextChapterStart;

      const currTextLen = current.text.length;
      const currDuration = cueStart - current.startSec;
      const prevEndedSentence = endsWithSentenceBoundary(current.text);

      let shouldBreak = false;
      if (chapterChanged) {
        shouldBreak = true;
      } else if (gapSec >= opts.gapThresholdSec) {
        shouldBreak = true;
      } else if (prevEndedSentence && currTextLen >= opts.minCharsForSentenceBreak) {
        shouldBreak = true;
      } else if (currTextLen >= opts.targetChars && prevEndedSentence) {
        shouldBreak = true;
      } else if (currTextLen >= opts.maxChars || currDuration >= opts.maxDurationSec) {
        shouldBreak = true;
      }

      if (shouldBreak) {
        flushCurrent();
        current = {
          startSec: cueStart,
          endSec: cueEnd,
          chapter: cueChapter,
          text: cue.text.trim(),
          cueCount: 1
        };
      } else {
        current.text = smartJoin(current.text, cue.text, opts.dedupeRollingOverlap);
        current.endSec = Math.max(current.endSec, cueEnd);
        current.cueCount += 1;
      }
    }

    flushCurrent();
    return paragraphs;
  }

  ns.ParagraphMerger = {
    DEFAULT_OPTIONS,
    formatTimestamp,
    buildTimestampUrl,
    buildMarkdownTimestampLink,
    endsWithSentenceBoundary,
    smartJoin,
    mergeTranscriptToParagraphs
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
