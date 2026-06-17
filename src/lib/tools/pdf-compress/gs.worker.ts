// Ghostscript runs single-threaded in this worker (no SharedArrayBuffer -> no
// COOP/COEP). The module + wasm are loaded at runtime from our own /gs/ origin.
interface RunMsg {
  gsBase: string;
  inputBytes: ArrayBuffer;
  args: string[];
}

type GsModule = {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
  };
  callMain(args: string[]): void;
  print?: (t: string) => void;
};

const post = (msg: unknown, transfer?: Transferable[]) =>
  (self as unknown as { postMessage(m: unknown, t?: Transferable[]): void }).postMessage(
    msg,
    transfer
  );

/** Fetch a URL and stream download progress as {type:'download', frac:0..1} messages. */
async function fetchWithProgress(url: string): Promise<ArrayBuffer> {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to fetch ${url}: ${resp.status}`);
  const total = Number(resp.headers.get('content-length') ?? 0);
  if (!resp.body || total === 0) return resp.arrayBuffer();

  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    post({ type: 'download', frac: received / total });
  }

  const out = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out.buffer;
}

self.onmessage = async (e: MessageEvent<RunMsg>) => {
  const { gsBase, inputBytes, args } = e.data;
  try {
    // Pre-fetch the WASM with progress so the bar reflects real download progress.
    // gs.mjs + gs.js are tiny (<130 KB total) so they don't need progress tracking.
    const wasmBinary = await fetchWithProgress(`${gsBase}/gs.wasm`);

    const mod = await import(/* @vite-ignore */ `${gsBase}/gs.mjs`);
    const init = mod.default as (opts: Record<string, unknown>) => Promise<GsModule>;
    const gs = await init({
      wasmBinary,
      locateFile: (f: string) => `${gsBase}/${f}`,
      print: (text: string) => {
        const m = /Page\s+(\d+)/i.exec(text);
        if (m) post({ type: 'page', page: parseInt(m[1], 10) });
        // GS emits "Processing pages 1 through N." before the first Page event —
        // capture it so the UI can update totalPages if pdf-lib parsing failed.
        const t = /Processing pages \d+ through (\d+)/i.exec(text);
        if (t) post({ type: 'pages_total', total: parseInt(t[1], 10) });
      },
      printErr: () => {}
    });

    // Engine + wasm are now initialised. Signal this explicitly so the UI can leave
    // the "loading" stage even if Ghostscript prints no parseable "Page N" lines.
    post({ type: 'loaded' });

    gs.FS.writeFile('/input.pdf', new Uint8Array(inputBytes));
    gs.callMain(args);
    const out = gs.FS.readFile('/output.pdf');
    try {
      gs.FS.unlink('/input.pdf');
      gs.FS.unlink('/output.pdf');
    } catch {
      /* ignore */
    }
    const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
    post({ type: 'done', out: buf }, [buf as ArrayBuffer]);
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};

export {};
