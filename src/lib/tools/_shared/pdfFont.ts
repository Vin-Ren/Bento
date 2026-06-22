// Embed IBM Plex Sans (Latin) into a PDF so text tools (sign / watermark) can
// draw accented names and common punctuation — é, ñ, ü, “smart quotes”, em-dashes
// — that the built-in WinAnsi StandardFonts can't encode (they throw on them).
//
// The .woff files are already vendored as a dependency (@fontsource, used for the
// app UI); `?url` ships each as a hashed asset that loads lazily only when one of
// these tools runs. The Latin subset covers European scripts + symbols, not CJK
// — `unsupportedChars` lets callers warn instead of emitting tofu boxes.
import fontkit from '@pdf-lib/fontkit';
import type { PDFDocument, PDFFont } from 'pdf-lib';

import regularUrl from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff?url';
import boldUrl from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-700-normal.woff?url';
import italicUrl from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-italic.woff?url';

export type FontStyle = 'regular' | 'bold' | 'italic';

const URLS: Record<FontStyle, string> = {
  regular: regularUrl,
  bold: boldUrl,
  italic: italicUrl
};

const cache = new Map<FontStyle, Uint8Array>();

async function fontBytes(style: FontStyle): Promise<Uint8Array> {
  let b = cache.get(style);
  if (!b) {
    b = new Uint8Array(await (await fetch(URLS[style])).arrayBuffer());
    cache.set(style, b);
  }
  return b;
}

/**
 * Embed (and subset) IBM Plex Sans into `doc` at the given style. Registers
 * fontkit on first use — required before pdf-lib can embed a custom font.
 */
export async function embedTextFont(doc: PDFDocument, style: FontStyle): Promise<PDFFont> {
  doc.registerFontkit(fontkit);
  return doc.embedFont(await fontBytes(style), { subset: true });
}

/**
 * The distinct characters in `text` the Latin font has no glyph for (e.g. CJK,
 * emoji). Empty array = fully drawable. Callers throw a clear message instead of
 * silently stamping `.notdef` tofu boxes.
 */
export async function unsupportedChars(
  text: string,
  style: FontStyle = 'regular'
): Promise<string[]> {
  const fk = fontkit.create(await fontBytes(style)) as {
    hasGlyphForCodePoint(cp: number): boolean;
  };
  const bad = new Set<string>();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    // Skip control chars / whitespace; flag any printable glyph the font lacks.
    if (cp !== undefined && cp > 32 && !fk.hasGlyphForCodePoint(cp)) bad.add(ch);
  }
  return [...bad];
}
