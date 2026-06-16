// The modular tool system contracts (FULLY-FUNCTIONAL-PLAN §1).
//
// A tool is a self-contained folder under src/lib/tools/<id>/:
//   spec.ts     - metadata ONLY (TYPES-ONLY imports; §R4 guardrail). Eager-globbed.
//   process.ts  - pure async process(input, opts) => Promise<ToolResult>. Lazy.
//   Tool.svelte - UI (usually <ToolScaffold spec={…}>). Lazy.
//   index.ts    - default export ToolModule { spec, load, process }. Lazy.
//
// Adding a tool = drop a folder. Removing = delete it. No registry edits.

import type { Component } from 'svelte';

export type Cat = 'pdf' | 'img' | 'vid' | 'aud';

/** What a tool's result feeds next in the chain graph. `null` = terminal. */
export type Produces = Cat | 'archive' | null;

/** A spec-driven control primitive (the generic ToolScaffold renders these). */
export type Control =
  | {
      key: string;
      type: 'seg';
      label: string;
      hint?: string;
      stack?: boolean;
      options: SegOption[];
    }
  | {
      key: string;
      type: 'select';
      label: string;
      hint?: string;
      stack?: boolean;
      options: SegOption[];
    }
  | {
      key: string;
      type: 'range';
      label: string;
      hint?: string;
      stack?: boolean;
      min: number;
      max: number;
      step?: number;
      unit?: string;
    }
  | { key: string; type: 'toggle'; label: string; hint?: string; stack?: boolean }
  | {
      key: string;
      type: 'text';
      label: string;
      hint?: string;
      stack?: boolean;
      placeholder?: string;
    }
  | { key: string; type: 'dim'; label: string; hint?: string; stack?: boolean };

export type SegOption = string | { v: string; l: string };

/** A built-in sample file a tool can offer for trying it without your own file. */
export interface SampleFile {
  /** Path under static/, e.g. "/samples/report.pdf". */
  url: string;
  name: string;
}

export interface ToolSpec {
  id: string;
  cat: Cat;
  name: string;
  desc: string;
  flagship?: boolean;
  /** Curated highlight - sorts into the featured row and shows a marker. */
  featured?: boolean;
  span?: 1 | 2;
  /** Set => external tile (e.g. SPLICE). No route, no process, excluded from chains. */
  external?: string;
  /** Human brand / product name shown as a subtitle on the tile (e.g. "Splice"). */
  brand?: string;
  /** PWA deep-link: if set and the PWA is installed, prefer this over `external`. */
  pwaUrl?: string;
  /** Chain IN: media types this tool ingests. */
  accepts?: Cat[];
  /** Chain OUT: what its result feeds next (null = terminal). */
  produces?: Produces;
  samples?: SampleFile[];

  // --- spec-driven UI (optional; bespoke tools ship their own Tool.svelte) ---
  /** Drop-zone copy. */
  drop?: { label: string; sub?: string; glyph?: string };
  /** Tag shown on the file chip, e.g. "PDF". */
  chipTag?: string;
  /** Accept attribute / extension allowlist for the file input, e.g. ".pdf". */
  accept?: string;
  /** Default control values. */
  defaults?: Record<string, unknown>;
  controls?: Control[];
  /** Primary action button label, e.g. "Compress PDF". */
  action?: string;
  /**
   * Cheap, instant tools (Canvas etc.): debounce-run process() on file-add and
   * control changes so the result previews live — no button press. The output is
   * filed to the bench only on an explicit Download / Send-to, not every tweak.
   * Leave off for heavy engines (ghostscript/OCR/remove-bg/ffmpeg).
   */
  live?: boolean;
  /** Allow more than one input file (e.g. merge). */
  multiple?: boolean;
  /** Optional dynamic button note. Pure function, no heavy imports (§R4). */
  note?: (values: Record<string, unknown>) => string;
  /** Optional linked-control derivation (e.g. resize aspect lock). Pure. */
  derive?: (key: string, value: unknown, next: Record<string, unknown>) => Record<string, unknown>;
}

/** The real input to a process() call: actual File/Blob bytes. */
export interface ToolInput {
  /** Primary file (single-file tools). */
  file: File;
  /** All files (multi-file tools like merge); includes `file` as [0]. */
  files: File[];
}

/** Progress callback (0..1) tools may invoke during long work. */
export type ProgressFn = (fraction: number, note?: string) => void;

export interface ProcessOpts {
  values: Record<string, unknown>;
  onProgress?: ProgressFn;
  signal?: AbortSignal;
}

export interface ToolResult {
  blob: Blob;
  name: string;
  /** Human meta line, e.g. "12 pages · 1.2 MB" or "−58% · 320 KB". */
  meta: string;
  /** Resulting media type for chaining; null = not re-feedable (archives). */
  cat: Cat | null;
}

export type ProcessFn = (input: ToolInput, opts: ProcessOpts) => Promise<ToolResult>;

/** Props every tool UI (ToolScaffold or a bespoke Tool.svelte) accepts. */
export interface ToolUIProps {
  spec: ToolSpec;
  process: ProcessFn;
  initialFile?: File | null;
}

export type ToolUI = Component<ToolUIProps>;

export interface ToolModule {
  spec: ToolSpec;
  /** The Svelte UI for the work column. */
  load: () => Promise<ToolUI>;
  /** The real operation. Absent for external tiles. */
  process?: ProcessFn;
}
