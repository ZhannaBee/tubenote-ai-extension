/**
 * TubeNote — AI Summary Prompt Presets & Custom Prompt Template Engine
 * - Free Tier: 1 default AI summary preset ("Key Summary / 핵심 요약")
 * - Pro Tier: "Study Notes / 학습 노트", "Action Items / 실행 항목", and Custom AI Prompt editor
 * - Supports ChatGPT, Claude, and Google Gemini 1-click open + clipboard copy
 */
(function (root) {
  'use strict';

  const ns = (root.TubeNote = root.TubeNote || {});

  const AI_TARGETS = [
    { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/' },
    { id: 'claude', label: 'Claude', url: 'https://claude.ai/new' },
    { id: 'gemini', label: 'Gemini', url: 'https://gemini.google.com/app' }
  ];

  const DEFAULT_CUSTOM_PROMPT = [
    'You are an expert research assistant. Analyze the following YouTube transcript in the same language as the video.',
    '',
    'Video: {{title}}',
    'Channel: {{channel}}',
    'URL: {{url}}',
    '',
    'Please provide:',
    '1. A 3-sentence TL;DR.',
    '2. Top 5 insights with clickable timestamps.',
    '3. Critical questions or counterpoints worth exploring.',
    '',
    '---',
    'Transcript:',
    '{{transcript}}'
  ].join('\n');

  const PRESETS = [
    {
      id: 'key_summary',
      name: 'Key Summary',
      koLabel: '핵심 요약',
      tier: 'free',
      description: 'Executive TL;DR, key takeaways, and notable timestamp highlights.',
      template: [
        'Summarize this YouTube video clearly in the same language as the transcript (keep timestamps clickable).',
        '',
        'Video: {{title}}',
        'Channel: {{channel}}',
        'Link: {{url}}',
        '',
        'Output format:',
        '1. **TL;DR (3 bullet points)**',
        '2. **Key Takeaways (5–7 structured points with [MM:SS] timestamps)**',
        '3. **Notable Quotes / Core Claims**',
        '',
        '---',
        'Transcript:',
        '{{transcript}}'
      ].join('\n')
    },
    {
      id: 'study_notes',
      name: 'Study Notes',
      koLabel: '학습 노트',
      tier: 'pro',
      description: 'Structured study guide with concepts, definitions, and review questions.',
      template: [
        'Turn this YouTube transcript into clean, structured Study Notes in the same language as the transcript.',
        '',
        'Video: {{title}}',
        'Channel: {{channel}}',
        'Link: {{url}}',
        '',
        'Output format:',
        '1. **Core Concepts & Definitions** (with [MM:SS] references)',
        '2. **Step-by-Step Breakdown / Mental Models**',
        '3. **Examples & Case Studies Mentioned**',
        '4. **5 Self-Test Flashcards (Q & A)**',
        '',
        '---',
        'Transcript:',
        '{{transcript}}'
      ].join('\n')
    },
    {
      id: 'action_items',
      name: 'Action Items',
      koLabel: '실행 항목',
      tier: 'pro',
      description: 'Practical checklist, tools/resources mentioned, and next steps.',
      template: [
        'Extract concrete Action Items and an implementation checklist from this YouTube transcript in the same language as the transcript.',
        '',
        'Video: {{title}}',
        'Channel: {{channel}}',
        'Link: {{url}}',
        '',
        'Output format:',
        '1. **Immediate Action Checklist** (`- [ ]` tasks with [MM:SS] timestamps)',
        '2. **Tools, Frameworks, or Links Mentioned**',
        '3. **Pitfalls & Warnings to Avoid**',
        '4. **Suggested 7-Day Execution Plan**',
        '',
        '---',
        'Transcript:',
        '{{transcript}}'
      ].join('\n')
    }
  ];

  function getPresetById(id) {
    return PRESETS.find((p) => p.id === id) || PRESETS[0];
  }

  /**
   * Render a prompt template safely without corrupting '$' replacement sequences.
   */
  function renderSummaryPrompt(template, context) {
    const ctx = context || {};
    const values = {
      title: String(ctx.title || 'YouTube Video'),
      channel: String(ctx.channel || 'Unknown Channel'),
      url: String(ctx.url || ''),
      language: String(ctx.language || ''),
      transcript: String(ctx.transcript || '')
    };

    const src = String(template || PRESETS[0].template);
    let rendered = src.replace(/\{\{\s*(title|channel|url|language|transcript)\s*\}\}/gi, (_, key) => {
      const k = key.toLowerCase();
      return values[k] != null ? values[k] : '';
    });

    // If user wrote a custom prompt without {{transcript}}, append the transcript cleanly
    if (!/\{\{\s*transcript\s*\}\}/i.test(src) && values.transcript) {
      rendered = rendered.trim() + '\n\n---\nTranscript:\n' + values.transcript;
    }
    return rendered;
  }

  ns.PromptPresets = {
    AI_TARGETS,
    PRESETS,
    DEFAULT_CUSTOM_PROMPT,
    getPresetById,
    renderSummaryPrompt
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
