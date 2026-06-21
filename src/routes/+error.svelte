<script lang="ts">
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { page } from '$app/stores';

  const status = $derived($page.status);
  const message = $derived($page.error?.message ?? 'Something went wrong.');

  // 404s are almost always a stale link or a tool id that no longer exists;
  // everything else is treated as an unexpected client error.
  const isNotFound = $derived(status === 404);

  function reload() {
    location.reload();
  }
</script>

<svelte:head>
  <title>Bento — {status}</title>
</svelte:head>

<div class="err fade-in">
  <div class="err-code mono">{status}</div>
  <h1 class="err-title" data-focus-target tabindex="-1" style="outline:none">
    {isNotFound ? 'That tool went missing' : 'A hiccup, not your fault'}
  </h1>
  <p class="err-msg">
    {#if isNotFound}
      The page or tool you were after isn’t here — it may have been renamed, retired, or the link is
      out of date.
    {:else}
      {message}
    {/if}
  </p>
  <p class="err-note mono">
    Nothing you were working on was uploaded — everything stays in your browser.
  </p>
  <div class="err-actions">
    <button class="btn btn-primary" onclick={() => goto(`${base}/`)}>← Back to tools</button>
    {#if !isNotFound}
      <button class="btn" onclick={reload}>Reload</button>
    {/if}
  </div>
</div>

<style>
  .err {
    max-width: 34rem;
    padding: 64px 0 80px;
  }
  .err-code {
    font-size: 13px;
    letter-spacing: 0.14em;
    color: var(--muted);
  }
  .err-title {
    font-size: clamp(28px, 5vw, 42px);
    font-weight: 300;
    line-height: 1.08;
    letter-spacing: -0.01em;
    margin: 10px 0 18px;
  }
  .err-msg {
    font-size: 16px;
    font-weight: 300;
    line-height: 1.45;
    color: #55524c;
    max-width: 46ch;
  }
  .err-note {
    font-size: 11px;
    letter-spacing: 0.04em;
    color: var(--muted);
    margin-top: 16px;
  }
  .err-actions {
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    margin-top: 30px;
  }
</style>
