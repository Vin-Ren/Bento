<script lang="ts">
  import { feedback } from '$lib/feedback';

  let {
    open = $bindable(),
    target,
    targetLabel
  }: {
    open: boolean;
    target: string;
    targetLabel: string;
  } = $props();

  let type = $state<'bug' | 'feature'>('bug');
  let title = $state('');
  let desc = $state('');
  let submitting = $state(false);
  let done = $state(false);
  let error = $state<string | null>(null);
  let dialogEl = $state<HTMLElement | null>(null);

  function close() {
    open = false;
    setTimeout(() => {
      title = '';
      desc = '';
      type = 'bug';
      done = false;
      error = null;
    }, 200);
  }

  $effect(() => {
    if (open && dialogEl) {
      dialogEl.querySelector<HTMLElement>('input, button')?.focus();
    }
  });

  async function submit() {
    if (!title.trim() || submitting) return;
    submitting = true;
    error = null;
    try {
      await feedback.submit({ type, target, title: title.trim(), description: desc.trim() });
      done = true;
      setTimeout(close, 1400);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Submit failed - try again.';
    } finally {
      submitting = false;
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab' && dialogEl) {
      const f = Array.from(
        dialogEl.querySelectorAll<HTMLElement>('button:not([disabled]), input, textarea')
      ).filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if open}
  <button class="fbm-scrim" aria-label="Close feedback" onclick={close}></button>
  <div
    bind:this={dialogEl}
    class="fbm"
    role="dialog"
    aria-modal="true"
    aria-label="Feedback for {targetLabel}"
  >
    <div class="fbm-head">
      <div>
        <div class="fbm-kicker mono">Feedback</div>
        <div class="fbm-target mono">about {targetLabel}</div>
      </div>
      <button class="bench-close" onclick={close} title="Close" aria-label="Close">×</button>
    </div>

    {#if done}
      <div class="fbm-done mono">✓ Thanks - filed under {targetLabel}.</div>
    {:else}
      <div class="fbm-body">
        <div class="fb-form-head">
          <button class="fb-seg" class:on={type === 'bug'} onclick={() => (type = 'bug')}>
            Report a bug
          </button>
          <button class="fb-seg" class:on={type === 'feature'} onclick={() => (type = 'feature')}>
            Request a feature
          </button>
        </div>
        <div class="fbm-fields">
          <div class="fb-field">
            <div class="fb-label">{type === 'bug' ? 'What broke?' : 'What would you like?'}</div>
            <input
              class="fb-input"
              bind:value={title}
              placeholder={type === 'bug' ? 'e.g. fails on landscape pages' : 'e.g. add a preset'}
              onkeydown={(e) => {
                if (e.key === 'Enter') submit();
              }}
            />
          </div>
          <div class="fb-field">
            <div class="fb-label">Detail (optional)</div>
            <textarea
              class="fb-textarea"
              rows="3"
              bind:value={desc}
              placeholder="Steps, or why it matters."
            ></textarea>
          </div>
          {#if error}<p class="tool-warn" role="alert">{error}</p>{/if}
          <div class="btn-row" style="margin-top:2px">
            <button class="btn btn-primary" disabled={!title.trim() || submitting} onclick={submit}>
              {submitting ? 'Submitting…' : 'Submit'}
            </button>
            <span class="btn-note mono">goes to the shared inbox</span>
          </div>
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .fbm-scrim {
    position: fixed;
    inset: 0;
    z-index: 80;
    appearance: none;
    border: none;
    padding: 0;
    cursor: default;
    background: rgba(26, 26, 26, 0.34);
  }
  .fbm {
    position: fixed;
    z-index: 81;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(480px, calc(100vw - 32px));
    max-height: calc(100vh - 32px);
    overflow: auto;
    background: var(--surface);
    border: var(--border);
    box-shadow: 0 18px 50px rgba(26, 26, 26, 0.3);
  }
  .fbm-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 16px 18px;
    border-bottom: var(--border);
  }
  .fbm-kicker {
    font-size: 11px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .fbm-target {
    font-size: 15px;
    color: var(--ink);
    margin-top: 4px;
  }
  .fbm-body {
    padding: 0;
  }
  .fbm-fields {
    padding: 16px 18px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .fbm-done {
    padding: 40px 18px;
    text-align: center;
    font-size: 14px;
    color: var(--state-shipped);
  }
</style>
