// qr-generate fallback process - the tool's real UI is the bespoke Tool.svelte
// (text in, not a file), but the tool page renders a tool only once it has BOTH a
// UI and a process. This provides a genuine one: encode the text content of a
// dropped/ chained file into a QR PNG (default styling).
import type { ProcessFn } from '../types';
import { formatSize } from '$lib/utils/formatSize';

export const process: ProcessFn = async ({ file }, { onProgress }) => {
  console.log('[bento:qr-generate] Starting', { file: file.name, size: file.size });
  const text = (await file.text()).trim();
  if (!text) throw new Error('No text to encode.');
  console.log('[bento:qr-generate] Encoding QR code', { textLength: text.length });
  onProgress?.(0.4, 'Encoding…');
  const QRCode = (await import('qrcode')).default;
  const dataUrl = await QRCode.toDataURL(text, {
    errorCorrectionLevel: 'M',
    width: 512,
    margin: 2
  });
  const blob = await (await fetch(dataUrl)).blob();
  onProgress?.(1);
  console.log('[bento:qr-generate] Done', { output: 'qr.png', size: blob.size });
  return { blob, name: 'qr.png', meta: `QR · ${formatSize(blob.size)}`, cat: 'img' };
};

export default process;
