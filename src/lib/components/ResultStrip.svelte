<script lang="ts">
  import { download } from '$lib/utils/download';

  let {
    name,
    meta,
    blob,
    onUse
  }: {
    name: string;
    meta?: string;
    /** The real output bytes. */
    blob: Blob;
    /** Live tools defer bench capture to here — called when the user acts on the result. */
    onUse?: () => void;
  } = $props();

  function downloadResult() {
    onUse?.();
    download(blob, name);
  }
</script>

<div class="result">
  <div>
    <div class="res-main">{name} <span style="opacity:0.55">ready</span></div>
    {#if meta}<div class="mono">{meta}</div>{/if}
  </div>
  <div class="res-btns">
    <button class="btn" onclick={downloadResult}>↓ Download</button>
  </div>
</div>
