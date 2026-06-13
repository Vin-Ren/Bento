<script lang="ts">
  import type { Cat } from '$lib/tools/types';
  import type { PdfThumb } from '$lib/tools/_shared/pdfThumb';
  import Lightbox from './Lightbox.svelte';

  let {
    blob,
    cat = null,
    name = '',
    label,
    spin = 0,
    flipH = false,
    flipV = false
  }: {
    blob: Blob;
    cat?: Cat | null | 'archive';
    name?: string;
    label?: string;
    /** Live orientation preview (degrees). Non-zero uses a square envelope. */
    spin?: number;
    flipH?: boolean;
    flipV?: boolean;
  } = $props();

  const live = $derived(spin !== 0 || flipH || flipV);
  const transform = $derived(`rotate(${spin}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`);

  const isImage = $derived(
    cat === 'img' || /\.(png|jpe?g|webp|avif|gif)$/i.test(name) || blob.type.startsWith('image/')
  );
  const isPdf = $derived(cat === 'pdf' || /\.pdf$/i.test(name) || blob.type === 'application/pdf');
  const isVideo = $derived(
    cat === 'vid' ||
      /\.(mp4|webm|mov|m4v|mkv|avi|ogv)$/i.test(name) ||
      blob.type.startsWith('video/')
  );
  const isAudio = $derived(
    !isVideo &&
      (cat === 'aud' ||
        /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus)$/i.test(name) ||
        blob.type.startsWith('audio/'))
  );

  let imgUrl = $state<string | null>(null);
  let mediaUrl = $state<string | null>(null);
  let thumbs = $state<PdfThumb[]>([]);
  let total = $state(0);
  let loading = $state(false);
  let failed = $state(false);

  let lbOpen = $state(false);
  let lbSrc = $state<string | null>(null);
  function zoom(src: string) {
    lbSrc = src;
    lbOpen = true;
  }

  $effect(() => {
    const b = blob;
    let urls: string[] = [];
    failed = false;
    thumbs = [];
    imgUrl = null;
    mediaUrl = null;

    if (isImage) {
      const u = URL.createObjectURL(b);
      imgUrl = u;
      urls = [u];
    } else if (isVideo || isAudio) {
      const u = URL.createObjectURL(b);
      mediaUrl = u;
      urls = [u];
    } else if (isPdf) {
      loading = true;
      import('$lib/tools/_shared/pdfThumb')
        .then((m) => m.renderPdfThumbs(b, { pages: 3, width: 480 }))
        .then((res) => {
          thumbs = res.thumbs;
          total = res.total;
          urls = res.thumbs.map((t) => t.url);
        })
        .catch(() => (failed = true))
        .finally(() => (loading = false));
    }

    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  });
</script>

<div class="mp">
  {#if label}<div class="mp-label mono">{label}</div>{/if}

  {#if isImage && imgUrl}
    <button
      class="mp-img ph checker"
      class:live
      onclick={() => zoom(imgUrl!)}
      aria-label="Zoom {name || 'image'}"
    >
      <img src={imgUrl} alt={name || 'preview'} style={live ? `transform:${transform}` : ''} />
      <span class="mp-zoom mono">⤢ zoom</span>
    </button>
  {:else if isVideo && mediaUrl}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video class="mp-video" src={mediaUrl} controls playsinline preload="metadata"></video>
  {:else if isAudio && mediaUrl}
    <audio class="mp-audio" src={mediaUrl} controls preload="metadata"></audio>
  {:else if isPdf}
    {#if loading}
      <div class="mp-loading mono">rendering preview…</div>
    {:else if failed || thumbs.length === 0}
      <div class="mp-fallback mono">PDF · {name}</div>
    {:else}
      <div class="mp-pages">
        {#each thumbs as t (t.url)}
          <button class="mp-page" onclick={() => zoom(t.url)} aria-label="Zoom page {t.label}">
            <img src={t.url} alt={t.label} />
            <span class="mp-page-tag mono">{t.label}</span>
          </button>
        {/each}
        {#if total > thumbs.length}
          <div class="mp-more mono">+{total - thumbs.length}<br />more</div>
        {/if}
      </div>
    {/if}
  {:else}
    <div class="mp-fallback mono">{name || 'file'}</div>
  {/if}
</div>

<Lightbox bind:open={lbOpen} src={lbSrc} alt={name} />

<style>
  .mp {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .mp-label {
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .mp-img {
    appearance: none;
    border: 2px solid var(--ink);
    padding: 10px;
    max-height: 320px;
    overflow: hidden;
    cursor: zoom-in;
    position: relative;
    width: 100%;
  }
  .mp-img img {
    max-width: 100%;
    max-height: 300px;
    object-fit: contain;
    display: block;
    margin: 0 auto;
  }
  /* Square envelope so a 90°/270° turn doesn't clip or overflow the layout. */
  .mp-img.live {
    display: flex;
    height: 320px;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .mp-img.live img {
    max-width: 280px;
    max-height: 280px;
    margin: 0;
    transition: transform 200ms cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .mp-zoom {
    position: absolute;
    bottom: 8px;
    right: 8px;
    font-size: 10px;
    background: var(--ink);
    color: var(--cream);
    padding: 2px 7px;
    opacity: 0;
    transition: opacity 120ms;
  }
  .mp-img:hover .mp-zoom {
    opacity: 1;
  }
  .mp-video {
    width: 100%;
    max-height: 320px;
    border: 2px solid var(--ink);
    background: #000;
    display: block;
  }
  .mp-audio {
    width: 100%;
    border: 2px solid var(--ink);
    padding: 10px;
    background: var(--surface);
  }
  .mp-pages {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .mp-page {
    appearance: none;
    position: relative;
    border: 2px solid var(--ink);
    background: var(--surface);
    line-height: 0;
    padding: 0;
    cursor: zoom-in;
  }
  .mp-page img {
    width: 120px;
    height: auto;
    display: block;
  }
  .mp-page-tag {
    position: absolute;
    bottom: 4px;
    right: 4px;
    font-size: 9px;
    background: var(--ink);
    color: var(--cream);
    padding: 1px 5px;
    line-height: 1.4;
  }
  .mp-more {
    align-self: center;
    font-size: 10px;
    color: var(--muted);
    text-align: center;
    line-height: 1.4;
  }
  .mp-loading,
  .mp-fallback {
    border: 2px dashed var(--ink);
    padding: 24px;
    text-align: center;
    font-size: 12px;
    color: var(--muted);
  }
</style>
