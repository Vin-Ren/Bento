// "The Bench" - a rune-based store (Svelte 5) that captures every output you
// create and lets you pipe a result straight into the next compatible tool.
//
// Persistence (§R3): metadata in sessionStorage (strings, ~5MB cap), the actual
// output Blobs in IndexedDB. On load we prune metadata whose Blob is missing.
import type { Cat } from '$lib/tools/types';
import { catFromName } from './media';
import { putBlob, getBlob, delBlob, clearBlobs, blobIds } from '$lib/utils/idb';

const KEY = 'bento.bench.v1';
const CAP = 20;

export interface BenchItem {
  id: string;
  ts: number;
  name: string;
  meta: string;
  cat: Cat | null;
  size: number;
  fromTool?: string;
  fromToolId?: string;
  /** True once the real Blob has been written to IDB. */
  hasBlob: boolean;
}

/** A file handed to a tool via chaining (resolved from IDB before navigation). */
export interface PendingChain {
  toolId: string;
  file: File;
}

const isBrowser = typeof window !== 'undefined';

function load(): BenchItem[] {
  if (!isBrowser) return [];
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || '[]') as BenchItem[];
  } catch {
    return [];
  }
}

class BenchStore {
  items = $state<BenchItem[]>(load());
  drawerOpen = $state(false);
  /** Set by the launcher layout; consumed by /t/[toolId] on mount. */
  pending = $state<PendingChain | null>(null);

  constructor() {
    if (isBrowser) void this.#pruneOrphans();
  }

  get count(): number {
    return this.items.length;
  }

  #save() {
    if (!isBrowser) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(this.items));
    } catch {
      /* quota - metadata only, unlikely */
    }
  }

  /** Drop metadata whose Blob vanished from IDB (e.g. across reloads). */
  async #pruneOrphans() {
    const present = new Set(await blobIds());
    const kept = this.items.filter((i) => !i.hasBlob || present.has(i.id));
    if (kept.length !== this.items.length) {
      this.items = kept;
      this.#save();
    }
  }

  /**
   * File a result onto the bench. Pass the real Blob to persist bytes (Phase 2);
   * omit it for metadata-only (Phase 1 mock).
   */
  async add(item: {
    name: string;
    meta: string;
    cat?: Cat | null;
    size: number;
    fromTool?: string;
    fromToolId?: string;
    blob?: Blob;
  }): Promise<void> {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const it: BenchItem = {
      id,
      ts: Date.now(),
      name: item.name,
      meta: item.meta,
      cat: item.cat !== undefined ? item.cat : catFromName(item.name),
      size: item.size,
      fromTool: item.fromTool,
      fromToolId: item.fromToolId,
      hasBlob: false
    };
    if (item.blob) {
      try {
        await putBlob(id, item.blob);
        it.hasBlob = true;
      } catch {
        /* IDB unavailable - keep metadata only */
      }
    }
    // newest first, capped; evict overflow Blobs from IDB too.
    const next = [it, ...this.items];
    const overflow = next.slice(CAP);
    this.items = next.slice(0, CAP);
    for (const o of overflow) if (o.hasBlob) void delBlob(o.id);
    this.#save();
  }

  async remove(id: string): Promise<void> {
    const it = this.items.find((i) => i.id === id);
    this.items = this.items.filter((i) => i.id !== id);
    if (it?.hasBlob) await delBlob(id);
    this.#save();
  }

  async clear(): Promise<void> {
    this.items = [];
    await clearBlobs();
    this.#save();
  }

  setOpen(v: boolean) {
    this.drawerOpen = v;
  }
  toggle() {
    this.drawerOpen = !this.drawerOpen;
  }

  /** Resolve an item's Blob from IDB (for download / chaining). */
  getBlob(id: string): Promise<Blob | undefined> {
    return getBlob(id);
  }

  /**
   * Stage a bench item as a pending file for a target tool, then the caller
   * navigates to /t/<toolId>. Returns false if the Blob is gone.
   */
  async chain(toolId: string, item: BenchItem): Promise<boolean> {
    const blob = await this.getBlob(item.id);
    if (!blob) return false;
    const file = new File([blob], item.name, { type: blob.type });
    this.pending = { toolId, file };
    this.drawerOpen = false;
    return true;
  }

  /** Consume the pending chain file if it targets `toolId`. */
  takePending(toolId: string): File | null {
    if (this.pending && this.pending.toolId === toolId) {
      const f = this.pending.file;
      this.pending = null;
      return f;
    }
    return null;
  }
}

export const bench = new BenchStore();
