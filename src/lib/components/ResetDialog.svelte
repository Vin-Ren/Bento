<script lang="ts">
  let {
    open = $bindable(),
    onConfirm
  }: {
    open: boolean;
    onConfirm: () => void;
  } = $props();

  let dialogEl = $state<HTMLElement | null>(null);

  function close() {
    open = false;
  }

  function confirm() {
    open = false;
    onConfirm();
  }

  $effect(() => {
    if (open && dialogEl) {
      dialogEl.querySelector<HTMLElement>('button')?.focus();
    }
  });

  function onKeydown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab' && dialogEl) {
      const f = Array.from(dialogEl.querySelectorAll<HTMLElement>('button:not([disabled])')).filter(
        (el) => el.offsetParent !== null
      );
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
  <button class="rd-scrim" aria-label="Cancel reset" onclick={close}></button>
  <div
    bind:this={dialogEl}
    class="rd"
    role="alertdialog"
    aria-modal="true"
    aria-label="Reset Bento"
  >
    <div class="rd-head">
      <div class="rd-kicker mono">Reset</div>
      <button class="bench-close" onclick={close} title="Close" aria-label="Close">×</button>
    </div>
    <div class="rd-body">
      <p class="rd-msg">
        Clears all cached data (bench items, service worker, storage) and reloads. Use this when
        something is broken.
      </p>
      <p class="rd-warn mono">Your current bench items will be lost.</p>
      <p class="rd-hint mono">
        If the problem persists after reload, file a report via the feedback link.
      </p>
      <div class="btn-row rd-btns">
        <button class="btn btn-danger" onclick={confirm}>Reset & reload</button>
        <button class="btn" onclick={close}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .rd-scrim {
    position: fixed;
    inset: 0;
    z-index: 80;
    appearance: none;
    border: none;
    padding: 0;
    cursor: default;
    background: rgba(26, 26, 26, 0.34);
  }
  .rd {
    position: fixed;
    z-index: 81;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(400px, calc(100vw - 32px));
    background: var(--surface);
    border: var(--border);
    box-shadow: 0 18px 50px rgba(26, 26, 26, 0.3);
  }
  .rd-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 18px;
    border-bottom: var(--border);
  }
  .rd-kicker {
    font-size: 11px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .rd-body {
    padding: 18px 18px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .rd-msg {
    font-size: 14px;
    color: var(--ink);
    margin: 0;
    line-height: 1.5;
  }
  .rd-warn {
    font-size: 12px;
    color: var(--state-error, #c0392b);
    margin: 0;
  }
  .rd-hint {
    font-size: 11px;
    color: var(--muted);
    margin: 0;
    line-height: 1.5;
  }
  .rd-btns {
    margin-top: 6px;
  }
  .btn-danger {
    background: var(--ink);
    color: var(--cream);
    border-color: var(--ink);
  }
  .btn-danger:hover {
    opacity: 0.85;
  }
</style>
