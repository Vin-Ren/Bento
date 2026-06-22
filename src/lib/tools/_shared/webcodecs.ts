// WebCodecs video pipeline (via mediabunny): the fast path for video compression.
//
// Why this exists: ffmpeg.wasm's multi-thread core hangs on Chromium and Safari
// (upstream ffmpegwasm/ffmpeg.wasm #772, #654 - only Firefox is reliable), so it
// effectively runs single-threaded and is slow on desktop and unusable on mobile.
// WebCodecs hands encoding to the device's hardware media engine instead: fast on
// both desktop and mobile, and it needs no SharedArrayBuffer / cross-origin
// isolation / pthreads. We use it when available and fall back to ffmpeg.wasm.
import {
  Input,
  Output,
  Conversion,
  BlobSource,
  BufferTarget,
  Mp4OutputFormat,
  ALL_FORMATS,
  canEncodeVideo,
  QUALITY_HIGH,
  QUALITY_MEDIUM,
  QUALITY_LOW,
  type Quality,
  type ConversionVideoOptions,
  type ConversionAudioOptions
} from 'mediabunny';
import type { ProgressFn } from '../types';

// A compressor should shrink the file at *every* quality level. WebCodecs targets
// an absolute bitrate (not an x264 CRF), and fixed targets are content-limited:
// e.g. 6 Mbps "High" exceeds a typical phone clip's own bitrate, so the encoder
// can't fill it and "High"/"Balanced" come out the same size as the source. So
// we target a *fraction of the source's own bitrate* instead - this guarantees a
// reduction and keeps the levels clearly separated whatever the input.
const QUALITY_FACTOR: Record<string, number> = { high: 0.6, balanced: 0.4, small: 0.22 };

// Floor so a tiny/low-bitrate source still yields a playable file.
const MIN_VIDEO_BITRATE = 150_000;

// Fallback to mediabunny's subjective targets only when we can't read the
// source's duration (and thus can't compute its bitrate).
const QUALITY: Record<string, Quality> = {
  high: QUALITY_HIGH,
  balanced: QUALITY_MEDIUM,
  small: QUALITY_LOW
};

export interface WebCodecsCompressOpts {
  /** 'high' | 'balanced' | 'small' */
  quality: string;
  /** 'keep' or a max height in px, e.g. '720'. */
  resolution: string;
  mute: boolean;
  onProgress?: ProgressFn;
}

/**
 * Whether this browser can encode H.264 via WebCodecs. Cheap to call: it probes
 * the encoder config without touching the input file. Returns false (rather than
 * throwing) when WebCodecs is absent so callers can fall back to ffmpeg.wasm.
 */
export async function canWebCodecsCompress(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return false;
  try {
    // 'avc' = H.264; supported by every WebCodecs browser and the only codec
    // we mux into MP4 here. Typical 720p settings stand in for "can it encode".
    return await canEncodeVideo('avc', { width: 1280, height: 720, bitrate: 1_000_000 });
  } catch {
    return false;
  }
}

/**
 * Compress `file` to an H.264 MP4 using the hardware encoder. Throws if the input
 * can't be decoded or the conversion is invalid - the caller is expected to fall
 * back to the ffmpeg.wasm path in that case.
 */
export async function webcodecsCompress(file: Blob, opts: WebCodecsCompressOpts): Promise<Blob> {
  const { quality, resolution, mute, onProgress } = opts;
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();
  const natural = track?.displayHeight ?? 0;

  // Cap height without upscaling; width is deduced from aspect ratio. Skipping
  // the resize when the source is already smaller mirrors the ffmpeg `min(...)`.
  let height: number | undefined;
  if (resolution !== 'keep') {
    const target = parseInt(resolution, 10);
    if (natural && target && target < natural) height = target;
  }

  // Target a fraction of the source's own bitrate so every level actually
  // shrinks the file (see QUALITY_FACTOR). Scale the budget by the pixel-area
  // ratio when downscaling, since fewer pixels need fewer bits. Fall back to the
  // subjective ladder if the duration (hence source bitrate) is unknown.
  const factor = QUALITY_FACTOR[quality] ?? QUALITY_FACTOR.balanced;
  const duration = await input.computeDuration().catch(() => 0);
  const sourceBitrate = duration > 0 ? (file.size * 8) / duration : 0;
  const areaRatio = height && natural ? Math.min(1, (height / natural) ** 2) : 1;
  const bitrate: number | Quality =
    sourceBitrate > 0
      ? Math.max(MIN_VIDEO_BITRATE, Math.round(sourceBitrate * factor * areaRatio))
      : (QUALITY[quality] ?? QUALITY_MEDIUM);

  const video: ConversionVideoOptions = {
    codec: 'avc',
    bitrate,
    // bitrate already forces a transcode, but be explicit: never stream-copy, or
    // the quality/resolution settings would be silently ignored.
    forceTranscode: true,
    // Bake any source rotation (portrait phone clips carry a 90° flag, not rotated
    // pixels) into the frames instead of leaving a rotation matrix in the MP4.
    // Desktop players honor the matrix, but stricter mobile decoders — notably
    // WhatsApp's — reject such files ("something's wrong with this video"). Baking
    // it in keeps the hardware encoder; only the pre-encode frames are rotated.
    allowRotationMetadata: false,
    ...(height ? { height } : {})
  };
  // Match the ffmpeg path: AAC 128 kbps, or drop audio entirely when muted.
  const audio: ConversionAudioOptions = mute
    ? { discard: true }
    : { codec: 'aac', bitrate: 128_000 };

  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const conversion = await Conversion.init({ input, output, video, audio });
  if (!conversion.isValid) {
    throw new Error('WebCodecs cannot convert this input; falling back.');
  }
  if (onProgress) conversion.onProgress = (p) => onProgress(Math.max(0, Math.min(1, p)));

  await conversion.execute();

  const buf = output.target.buffer;
  if (!buf) throw new Error('WebCodecs conversion produced no output.');
  return new Blob([buf], { type: 'video/mp4' });
}
