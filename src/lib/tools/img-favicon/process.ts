// img-favicon - render a source image to the standard favicon sizes, pack the
// small ones into a real .ico (PNG-in-ICO, supported everywhere since IE11), and
// bundle PNGs + a site.webmanifest + a paste-ready HTML snippet into one zip.
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';
import { decodeBitmap, makeCanvas, canvasToBlob } from '../_shared/canvas';
import { zip, blobBytes, type ZipEntry } from '../_shared/zip';

// name → square size in px. The .ico bundles the first three.
const PNG_OUTPUTS: { name: string; size: number }[] = [
  { name: 'favicon-16.png', size: 16 },
  { name: 'favicon-32.png', size: 32 },
  { name: 'favicon-48.png', size: 48 },
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 }
];
const ICO_SIZES = [16, 32, 48];

// Pack PNG payloads into an ICO container (PNG-compressed entries).
function packIco(pngs: { size: number; data: Uint8Array }[]): Uint8Array {
  const header = 6 + pngs.length * 16;
  const total = header + pngs.reduce((s, p) => s + p.data.length, 0);
  const buf = new Uint8Array(total);
  const dv = new DataView(buf.buffer);
  dv.setUint16(0, 0, true); // reserved
  dv.setUint16(2, 1, true); // type: icon
  dv.setUint16(4, pngs.length, true); // count
  let entry = 6;
  let dataOff = header;
  for (const p of pngs) {
    buf[entry] = p.size >= 256 ? 0 : p.size; // width (0 = 256)
    buf[entry + 1] = p.size >= 256 ? 0 : p.size; // height
    buf[entry + 2] = 0; // palette
    buf[entry + 3] = 0; // reserved
    dv.setUint16(entry + 4, 1, true); // color planes
    dv.setUint16(entry + 6, 32, true); // bits per pixel
    dv.setUint32(entry + 8, p.data.length, true); // payload size
    dv.setUint32(entry + 12, dataOff, true); // payload offset
    buf.set(p.data, dataOff);
    dataOff += p.data.length;
    entry += 16;
  }
  return buf;
}

const MANIFEST = JSON.stringify(
  {
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }
    ]
  },
  null,
  2
);

const SNIPPET = `<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/site.webmanifest" />
`;

export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  console.log('[bento:img-favicon] Starting', { file: file.name, size: file.size, values });
  const fit = String(values.fit ?? 'contain');
  const white = String(values.bg ?? 'transparent') === 'white';

  onProgress?.(0.1, 'Decoding…');
  const bmp = await decodeBitmap(file);

  async function renderPng(size: number): Promise<Uint8Array> {
    const { canvas, ctx } = makeCanvas(size, size);
    if (white) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
    }
    ctx.imageSmoothingQuality = 'high';
    const scale =
      fit === 'cover'
        ? Math.max(size / bmp.width, size / bmp.height)
        : Math.min(size / bmp.width, size / bmp.height);
    const w = bmp.width * scale;
    const h = bmp.height * scale;
    ctx.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
    return blobBytes(await canvasToBlob(canvas, 'image/png'));
  }

  const entries: ZipEntry[] = [];
  const icoParts: { size: number; data: Uint8Array }[] = [];
  for (let i = 0; i < PNG_OUTPUTS.length; i++) {
    const { name, size } = PNG_OUTPUTS[i];
    onProgress?.(0.15 + (i / PNG_OUTPUTS.length) * 0.7, `Rendering ${size}×${size}…`);
    console.log(`[bento:img-favicon] Rendering ${size}×${size} (${name})`);
    const data = await renderPng(size);
    entries.push({ name, data });
    if (ICO_SIZES.includes(size)) icoParts.push({ size, data });
  }
  bmp.close?.();

  onProgress?.(0.9, 'Packing .ico + manifest…');
  entries.push({ name: 'favicon.ico', data: packIco(icoParts) });
  entries.push({ name: 'site.webmanifest', data: new TextEncoder().encode(MANIFEST) });
  entries.push({ name: 'snippet.html', data: new TextEncoder().encode(SNIPPET) });

  const blob = await zip(entries, 0);
  onProgress?.(1);
  const base = file.name.replace(/\.[^.]+$/, '');
  console.log('[bento:img-favicon] Done', {
    output: `${base}-favicon.zip`,
    sizes: PNG_OUTPUTS.length,
    zipSize: blob.size
  });
  return {
    blob,
    name: `${base}-favicon.zip`,
    meta: `${PNG_OUTPUTS.length} PNGs + .ico · ${formatSize(blob.size)}`,
    cat: null
  };
};

export default process;
