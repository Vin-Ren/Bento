// Self-host ghostscript-wasm: copy the vendored files into static/gs/ so they
// serve from our origin (no CDN). Re-run on install; static/gs is gitignored.
import { mkdir, copyFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules/@jspawn/ghostscript-wasm');
const dst = join(root, 'static/gs');
const files = ['gs.mjs', 'gs.js', 'browser.js', 'gs.wasm'];

try {
  await access(src);
} catch {
  // dep not installed yet (e.g. CI without the tool) — skip silently.
  process.exit(0);
}

await mkdir(dst, { recursive: true });
for (const f of files) await copyFile(join(src, f), join(dst, f));
console.log(`vendored ghostscript-wasm → static/gs/ (${files.length} files)`);
