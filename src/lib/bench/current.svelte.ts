// The current tool's latest result, surfaced so the page-level "Next" rail can
// carry it into the next tool without a popover living inside the result strip.
// Set by ToolScaffold whenever a result exists; cleared when it unmounts.
import type { Cat } from '$lib/tools/types';

export interface CurrentResult {
  name: string;
  cat: Cat | null;
  blob: Blob;
  /** File the result onto the bench (idempotent) before a chain handoff. */
  commit: () => Promise<void>;
}

class CurrentStore {
  result = $state<CurrentResult | null>(null);

  set(r: CurrentResult | null) {
    this.result = r;
  }

  clear() {
    this.result = null;
  }
}

export const current = new CurrentStore();
