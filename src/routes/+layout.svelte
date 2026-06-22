<script lang="ts">
  import '../app.css';
  // Self-hosted IBM Plex (no Google <link>) - keeps the "nothing leaves the origin" story.
  import '@fontsource/ibm-plex-sans/300.css';
  import '@fontsource/ibm-plex-sans/400.css';
  import '@fontsource/ibm-plex-sans/500.css';
  import '@fontsource/ibm-plex-mono/400.css';
  import '@fontsource/ibm-plex-mono/500.css';
  import '@fontsource/ibm-plex-mono/600.css';

  import { page } from '$app/stores';
  import { afterNavigate, goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { search } from '$lib/nav/search.svelte';
  import { dev } from '$app/environment';
  import { onMount } from 'svelte';
  import { REPO_URL, PORTFOLIO_URL } from '$lib/config';
  import { bootstrapCOI } from '$lib/coi';
  import Header from '$lib/components/Header.svelte';
  import BenchDrawer from '$lib/components/BenchDrawer.svelte';
  import ResetDialog from '$lib/components/ResetDialog.svelte';
  import { bench } from '$lib/bench/store.svelte';

  let { children } = $props();

  let resetOpen = $state(false);
  let updateReady = $state(false);

  // Production only: register the PWA service worker (SvelteKit auto-registration is
  // off — see svelte.config.js). It injects COOP/COEP so the static host becomes
  // cross-origin isolated; bootstrapCOI then reloads once to pick that up. In dev the
  // SW is skipped — Vite server headers already provide isolation.
  onMount(() => {
    if (!dev && 'serviceWorker' in navigator) {
      // When the user accepts the update the SW calls skipWaiting(), which fires
      // controllerchange — we reload then so the new SW serves fresh chunks.
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });

      navigator.serviceWorker
        .register('/service-worker.js')
        .then((reg) => {
          // A SW was already waiting before this page load.
          if (reg.waiting) {
            updateReady = true;
            return;
          }
          // Watch for a newly found SW update.
          reg.addEventListener('updatefound', () => {
            reg.installing?.addEventListener('statechange', function () {
              if (this.state === 'installed' && navigator.serviceWorker.controller) {
                updateReady = true;
              }
            });
          });
        })
        .catch((err) => {
          console.warn('[sw] registration failed', err);
        });
    }
    bootstrapCOI();
  });

  async function applyUpdate() {
    const reg = await navigator.serviceWorker.getRegistration();
    reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    // Reload happens via the controllerchange listener above.
  }

  async function resetState() {
    try {
      localStorage.clear();
    } catch {
      /* blocked */
    }
    try {
      sessionStorage.clear();
    } catch {
      /* blocked */
    }
    // Clear all cookies for this origin.
    for (const c of document.cookie.split(';')) {
      const key = c.split('=')[0].trim();
      document.cookie = `${key}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
    }
    // Wipe all Cache API entries (service worker caches, ffmpeg.wasm, etc).
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    // Unregister the service worker so the next load fetches fresh.
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    window.location.reload();
  }

  const path = $derived($page.url.pathname);
  const atFeedback = $derived(path.endsWith('/feedback'));
  const inWork = $derived(path.includes('/t/') || atFeedback);

  // a11y (§R5): move focus to the panel/landing heading on client navigation —
  // but never yank the caret out of an input the user is typing in (the global
  // search routes home as you type, and that navigation must not steal focus).
  afterNavigate(() => {
    const ae = document.activeElement;
    if (ae && ['INPUT', 'TEXTAREA'].includes(ae.tagName)) return;
    const h = document.querySelector<HTMLElement>('[data-focus-target]');
    h?.focus();
  });

  const focusSearch = () => document.querySelector<HTMLInputElement>('.hdr-search')?.focus();

  // Global keyboard map (works on every page):
  //  - "/" or any printable key  → focus the search box
  //  - Escape                    → clear an active query, else blur a field,
  //                                else go back to the grid (keyboard "back")
  function onKeydown(e: KeyboardEvent) {
    const ae = document.activeElement as HTMLElement | null;
    const inField = !!ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName);

    if (e.key === 'Escape') {
      if (bench.drawerOpen) return; // BenchDrawer handles its own Escape
      if (inField) {
        if (ae!.classList.contains('hdr-search') && search.q) search.q = '';
        else ae!.blur();
        return;
      }
      if (search.q) {
        search.q = ''; // clear an active query from anywhere
        return;
      }
      if (inWork) void goto(`${base}/`); // keyboard "back" to the grid
      return;
    }

    if (inField) return; // never hijack typing inside a field

    if (e.key === '/') {
      e.preventDefault();
      focusSearch();
      return;
    }
    // Type-to-search: focus the box and let the character land in it (no
    // preventDefault, so the keystroke still inserts once focus has moved).
    if (e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      focusSearch();
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<!-- Locked tweak defaults (dev Tweaks panel dropped): density balanced,
     index numbers on, mono category labels on. -->
{#if updateReady}
  <div class="update-banner" role="status">
    <span>A new version is ready.</span>
    <button type="button" onclick={applyUpdate}>Reload to update</button>
  </div>
{/if}

<div class="tb-shell" data-density="balanced" style="--show-index:1">
  <div class="tb-stage {inWork ? 'is-work' : 'is-launch'}">
    <Header {inWork} {atFeedback} />

    {@render children()}

    <footer class="tb-footer">
      <span class="tb-foot-mark">Bento<span class="dot">.</span></span>
      <span class="tb-foot-note mono">
        Everything runs in your browser - nothing is uploaded.
      </span>
      <span class="tb-foot-links" style="display:flex;gap:16px;align-items:baseline">
        <a class="tb-foot-link" href={PORTFOLIO_URL} target="_blank" rel="noopener">portfolio ↗</a>
        <a class="tb-foot-link" href={REPO_URL} target="_blank" rel="noopener">source ↗</a>
        <button class="tb-foot-link tb-foot-reset" type="button" onclick={() => (resetOpen = true)}
          >reset</button
        >
      </span>
    </footer>
  </div>

  <BenchDrawer />
</div>

<ResetDialog bind:open={resetOpen} onConfirm={resetState} />
