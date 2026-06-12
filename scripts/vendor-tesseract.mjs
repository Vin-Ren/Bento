// Self-host tesseract.js (OCR): copy the worker + LSTM wasm cores into
// static/tesseract/ and download the English language data, so everything serves
// from our own origin — no runtime CDN (matches the ghostscript approach).
// Re-run on install; static/tesseract is gitignored.
import { mkdir, copyFile, access, writeFile, stat, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dst = join(root, 'static/tesseract');

// tesseract.js must be installed for any of this to make sense.
const tessDir = join(root, 'node_modules/tesseract.js');
try {
  await access(tessDir);
} catch {
  process.exit(0); // dep not installed (e.g. CI without the tool) — skip silently.
}

// Locate tesseract.js-core across package layouts: hoisted (npm) or nested (pnpm's
// .pnpm/tesseract.js-core@<ver>/node_modules/tesseract.js-core).
async function resolveCoreDir() {
  const hoisted = join(root, 'node_modules/tesseract.js-core');
  try {
    await access(join(hoisted, 'package.json'));
    return hoisted;
  } catch {
    /* try pnpm */
  }
  const pnpm = join(root, 'node_modules/.pnpm');
  const dirs = await readdir(pnpm).catch(() => []);
  const match = dirs.find((d) => d.startsWith('tesseract.js-core@'));
  if (match) return join(pnpm, match, 'node_modules/tesseract.js-core');
  throw new Error('tesseract.js-core not found');
}
const coreDir = await resolveCoreDir();

// Only the LSTM cores are needed (OEM 1). Three SIMD tiers cover every browser;
// tesseract feature-detects relaxed-simd > simd > base at runtime.
const CORE_FILES = [
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-lstm.wasm',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm',
  'tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm'
];

await mkdir(join(dst, 'core'), { recursive: true });
await mkdir(join(dst, 'lang'), { recursive: true });

await copyFile(join(tessDir, 'dist/worker.min.js'), join(dst, 'worker.min.js'));
for (const f of CORE_FILES) await copyFile(join(coreDir, f), join(dst, 'core', f));

// Language data isn't shipped in node_modules — fetch the English LSTM model once
// (the same host/version tesseract.js targets). Skip if already present.
const langFile = join(dst, 'lang', 'eng.traineddata.gz');
let haveLang = false;
try {
  haveLang = (await stat(langFile)).size > 1_000_000;
} catch {
  /* not there yet */
}
if (!haveLang) {
  const url = 'https://tessdata.projectnaptha.com/4.0.0/eng.traineddata.gz';
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(langFile, Buffer.from(await res.arrayBuffer()));
  } catch (e) {
    console.warn(
      `vendor-tesseract: could not fetch eng.traineddata.gz (${e}) — OCR will be unavailable until this succeeds.`
    );
    process.exit(0);
  }
}

console.log(
  `vendored tesseract.js → static/tesseract/ (worker + ${CORE_FILES.length} core files + eng lang)`
);
