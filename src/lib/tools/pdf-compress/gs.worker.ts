// Ghostscript runs single-threaded in this worker (no SharedArrayBuffer → no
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

self.onmessage = async (e: MessageEvent<RunMsg>) => {
  const { gsBase, inputBytes, args } = e.data;
  try {
    const mod = await import(/* @vite-ignore */ `${gsBase}/gs.mjs`);
    const init = mod.default as (opts: Record<string, unknown>) => Promise<GsModule>;
    const gs = await init({
      locateFile: (f: string) => `${gsBase}/${f}`,
      print: (text: string) => {
        const m = /Page\s+(\d+)/i.exec(text);
        if (m) post({ type: 'page', page: parseInt(m[1], 10) });
      },
      printErr: () => {}
    });

    // Engine + wasm are now downloaded and initialised. Signal this explicitly so the
    // UI can leave the "loading" stage even if Ghostscript prints no parseable "Page N"
    // lines for this document (the page parsing above is best-effort, not guaranteed).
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
