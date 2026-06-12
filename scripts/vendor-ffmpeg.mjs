// Self-host ffmpeg.wasm cores: copy into static/ffmpeg/{st,mt} so they serve
// from our origin (no CDN). st = single-thread (works anywhere), mt = multi-
// thread (needs cross-origin isolation; faster). Re-run on install; gitignored.
import { mkdir, copyFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dst = join(root, 'static/ffmpeg');

const variants = [
  {
    src: 'node_modules/@ffmpeg/core/dist/esm',
    dir: 'st',
    files: ['ffmpeg-core.js', 'ffmpeg-core.wasm']
  },
  {
    src: 'node_modules/@ffmpeg/core-mt/dist/esm',
    dir: 'mt',
    files: ['ffmpeg-core.js', 'ffmpeg-core.wasm', 'ffmpeg-core.worker.js']
  }
];

let copied = 0;
for (const v of variants) {
  const src = join(root, v.src);
  try {
    await access(src);
  } catch {
    continue; // dep not installed (e.g. CI without the tool) — skip silently.
  }
  const out = join(dst, v.dir);
  await mkdir(out, { recursive: true });
  for (const f of v.files) {
    await copyFile(join(src, f), join(out, f));
    copied++;
  }
}

if (copied) console.log(`vendored ffmpeg.wasm → static/ffmpeg/ (${copied} files)`);
