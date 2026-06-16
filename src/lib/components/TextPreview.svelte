<script lang="ts">
  // Preview for text results (OCR / Extract Text). Shows the literal text, and for
  // Markdown offers a rendered view via a small, escape-first renderer (no deps).
  let { blob, name = '', label }: { blob: Blob; name?: string; label?: string } = $props();

  const isMd = $derived(/\.(md|markdown)$/i.test(name) || blob.type === 'text/markdown');

  let text = $state('');
  let loading = $state(true);
  let view = $state<'raw' | 'rendered'>('raw');
  let copied = $state(false);

  async function copyText() {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    copied = true;
    setTimeout(() => (copied = false), 1800);
  }

  $effect(() => {
    const b = blob;
    loading = true;
    b.text().then((t) => {
      text = t;
      loading = false;
    });
  });

  const lineCount = $derived(text ? text.split('\n').length : 0);
  const rendered = $derived(isMd && view === 'rendered' ? renderMarkdown(text) : '');

  function escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Inline spans on already-escaped text: code, bold, italic, links (http(s) only).
  function inline(s: string): string {
    return s
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
      .replace(/\b_([^_]+)_\b/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, t, url) => {
        const safe = /^https?:\/\//i.test(url) ? url : '#';
        return `<a href="${safe}" target="_blank" rel="noopener">${t}</a>`;
      });
  }

  // Minimal, safe Markdown -> HTML (headings, lists, rules, paragraphs, hard breaks).
  function renderMarkdown(src: string): string {
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    let html = '';
    let list: 'ul' | 'ol' | null = null;
    let para: string[] = [];
    const flushPara = () => {
      if (para.length) html += `<p>${para.map(inline).join('<br>')}</p>`;
      para = [];
    };
    const closeList = () => {
      if (list) html += `</${list}>`;
      list = null;
    };
    for (const raw of lines) {
      const t = raw.trim();
      if (t === '') {
        flushPara();
        closeList();
        continue;
      }
      const h = /^(#{1,6})\s+(.*)$/.exec(t);
      if (h) {
        flushPara();
        closeList();
        html += `<h${h[1].length}>${inline(escapeHtml(h[2]))}</h${h[1].length}>`;
        continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
        flushPara();
        closeList();
        html += '<hr>';
        continue;
      }
      const ul = /^[-*+]\s+(.*)$/.exec(t);
      const ol = /^\d+\.\s+(.*)$/.exec(t);
      if (ul || ol) {
        flushPara();
        const want = ul ? 'ul' : 'ol';
        if (list !== want) {
          closeList();
          html += `<${want}>`;
          list = want;
        }
        html += `<li>${inline(escapeHtml((ul ? ul[1] : ol![1]).trim()))}</li>`;
        continue;
      }
      closeList();
      para.push(escapeHtml(t));
    }
    flushPara();
    closeList();
    return html;
  }
</script>

<div class="tp">
  <div class="tp-head">
    {#if label}<span class="tp-label mono">{label}</span>{/if}
    {#if !loading}<span class="tp-meta mono">{lineCount} line{lineCount === 1 ? '' : 's'}</span
      >{/if}
    <div class="tp-actions">
      {#if isMd && !loading}
        <div class="tp-seg">
          <button
            type="button"
            class="tp-seg-btn"
            class:on={view === 'raw'}
            onclick={() => (view = 'raw')}>Raw</button
          >
          <button
            type="button"
            class="tp-seg-btn"
            class:on={view === 'rendered'}
            onclick={() => (view = 'rendered')}>Rendered</button
          >
        </div>
      {/if}
      {#if !loading && text}
        <button type="button" class="tp-copy mono" onclick={copyText}>
          {copied ? 'copied' : 'copy'}
        </button>
      {/if}
    </div>
  </div>

  {#if loading}
    <div class="tp-body tp-loading mono">reading text...</div>
  {:else if isMd && view === 'rendered'}
    <!-- renderMarkdown escapes all input and only emits a safe tag subset -->
    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
    <div class="tp-body tp-md">{@html rendered}</div>
  {:else}
    <pre class="tp-body tp-raw mono">{text}</pre>
  {/if}
</div>

<style>
  .tp {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .tp-head {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .tp-label {
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .tp-meta {
    font-size: 10px;
    color: var(--muted);
  }
  .tp-actions {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .tp-seg {
    display: flex;
    border: 2px solid var(--ink);
  }
  .tp-copy {
    appearance: none;
    background: var(--surface);
    border: 2px solid var(--ink);
    font-size: 10.5px;
    letter-spacing: 0.04em;
    padding: 4px 10px;
    cursor: pointer;
    color: var(--ink);
    transition:
      background 100ms,
      color 100ms;
  }
  .tp-copy:hover {
    background: var(--ink);
    color: var(--cream);
  }
  .tp-seg-btn {
    appearance: none;
    background: var(--surface);
    border: none;
    border-right: 2px solid var(--ink);
    font-family: 'IBM Plex Mono', monospace;
    font-size: 10.5px;
    letter-spacing: 0.04em;
    padding: 4px 10px;
    cursor: pointer;
    color: var(--ink);
  }
  .tp-seg-btn:last-child {
    border-right: none;
  }
  .tp-seg-btn.on {
    background: var(--ink);
    color: var(--cream);
  }
  .tp-body {
    border: 2px solid var(--ink);
    background: var(--surface);
    max-height: 360px;
    overflow: auto;
    padding: 14px 16px;
  }
  .tp-loading {
    font-size: 12px;
    color: var(--muted);
  }
  .tp-raw {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.55;
    white-space: pre-wrap;
    word-break: break-word;
    color: var(--ink);
  }
  .tp-md {
    font-size: 14px;
    line-height: 1.6;
    color: var(--ink);
  }
  .tp-md :global(h1),
  .tp-md :global(h2),
  .tp-md :global(h3),
  .tp-md :global(h4) {
    font-weight: 500;
    line-height: 1.25;
    margin: 14px 0 6px;
  }
  .tp-md :global(h1) {
    font-size: 22px;
  }
  .tp-md :global(h2) {
    font-size: 18px;
  }
  .tp-md :global(h3) {
    font-size: 15px;
  }
  .tp-md :global(*:first-child) {
    margin-top: 0;
  }
  .tp-md :global(p) {
    margin: 0 0 10px;
  }
  .tp-md :global(ul),
  .tp-md :global(ol) {
    margin: 0 0 10px;
    padding-left: 22px;
  }
  .tp-md :global(li) {
    margin: 2px 0;
  }
  .tp-md :global(code) {
    font-family: 'IBM Plex Mono', monospace;
    font-size: 0.88em;
    background: #efece6;
    padding: 1px 5px;
  }
  .tp-md :global(hr) {
    border: none;
    border-top: 1px solid var(--divider);
    margin: 14px 0;
  }
  .tp-md :global(a) {
    color: var(--ink);
    text-underline-offset: 2px;
  }
</style>
