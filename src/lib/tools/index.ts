// The modular system's wiring - two import.meta.globs, no hand-maintained list.
//
//  - specs (EAGER): tiny metadata only → builds the catalog with NO tool chunk
//    loaded. spec.ts must import TYPES ONLY (§R4) or it drags processing code
//    into the landing bundle.
//  - modules (LAZY): heavy UI + processing → one Vite chunk per tool, loaded
//    only when the tool opens.
//
// Drop a folder in → it appears everywhere. Delete it → it vanishes. Zero edits.

import type { Cat, ProcessFn, ToolModule, ToolSpec } from './types';

const specModules = import.meta.glob<{ spec: ToolSpec }>('./*/spec.ts', { eager: true });
// `import: 'default'` → each loader resolves to the ToolModule itself, not its
// module namespace (otherwise `mod.load` lives under `mod.default`).
const lazyModules = import.meta.glob<ToolModule>('./*/index.ts', { import: 'default' });

/** Pull the folder id out of a glob key like "./pdf-merge/spec.ts". */
function idFromKey(key: string): string {
  return key.split('/')[1];
}

const CAT_ORDER: Cat[] = ['pdf', 'img', 'vid', 'aud'];

function buildSpecs(): ToolSpec[] {
  const out: ToolSpec[] = [];
  for (const [key, mod] of Object.entries(specModules)) {
    if (!mod?.spec) continue;
    const id = idFromKey(key);
    // The folder name is the canonical id; trust it over a typo'd spec.id.
    out.push({ ...mod.spec, id });
  }
  // Flagships first, then by category (pdf → img → vid), then by name.
  return out.sort((a, b) => {
    if (!!a.flagship !== !!b.flagship) return a.flagship ? -1 : 1;
    // Featured tools cluster into a prominent row right under the flagship.
    if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;
    const c = CAT_ORDER.indexOf(a.cat) - CAT_ORDER.indexOf(b.cat);
    return c !== 0 ? c : a.name.localeCompare(b.name);
  });
}

/** Every tool's spec, in declared order (flagship handled by the launcher). */
export const SPECS: ToolSpec[] = buildSpecs();

/** id → spec lookup. */
export const SPEC_BY_ID: Record<string, ToolSpec> = Object.fromEntries(SPECS.map((s) => [s.id, s]));

/** Map of tool id → lazy module loader. External tiles have no entry. */
const LOADER_BY_ID: Record<string, () => Promise<ToolModule>> = {};
for (const [key, loader] of Object.entries(lazyModules)) {
  LOADER_BY_ID[idFromKey(key)] = loader;
}

/** Tool ids that have a real route (everything minus external tiles). */
export const ROUTABLE_IDS: string[] = SPECS.filter((s) => !s.external).map((s) => s.id);

/** Distinct categories present, in a stable order. */
export const CATS: Record<Cat, { label: string }> = {
  pdf: { label: 'PDF' },
  img: { label: 'Image' },
  vid: { label: 'Video' },
  aud: { label: 'Audio' }
};
export const PRESENT_CATS: Cat[] = CAT_ORDER.filter((c) => SPECS.some((s) => s.cat === c));

/** Lazy-load a tool's module (UI + process). Throws for unknown/external ids. */
export async function loadTool(id: string): Promise<ToolModule> {
  const loader = LOADER_BY_ID[id];
  if (!loader) throw new Error(`No loadable module for tool "${id}"`);
  return loader();
}

/** Convenience: load just the process function for a tool. */
export async function loadProcess(id: string): Promise<ProcessFn> {
  const mod = await loadTool(id);
  if (!mod.process) throw new Error(`Tool "${id}" has no process()`);
  return mod.process;
}

/**
 * Chain targets for a produced media type: tools whose `accepts` includes it,
 * excluding external tiles. Data-driven (replaces the prototype's hard-coded
 * chainTargets(cat)). Adding a tool auto-joins the graph.
 */
export function chainTargets(cat: Cat | null): ToolSpec[] {
  if (!cat) return [];
  return SPECS.filter((s) => !s.external && (s.accepts ?? [s.cat]).includes(cat));
}
