import { decodeGifFrames, encodeGifFromFrames } from './gifOptimizer';

export type OutputFormatId =
  | 'webp'
  | 'png'
  | 'apng'
  | 'jpeg'
  | 'gif'
  | 'avif'
  | 'ico'
  | 'bmp'
  | 'tga'
  | 'tiff'
  | 'qoi'
  | 'ppm'
  | 'svg';

export type FormatCategory = 'popular' | 'rare';

export interface FormatDefinition {
  id: OutputFormatId;
  label: string;
  extension: string;
  mimeType: string;
  category: FormatCategory;
  supportsQuality: boolean;
  supportsTransparency: boolean;
  supportsAnimation: boolean;
  shortDesc: string;
}

export const FORMAT_DEFINITIONS: FormatDefinition[] = [
  // Popular formats
  {
    id: 'webp',
    label: 'WebP',
    extension: 'webp',
    mimeType: 'image/webp',
    category: 'popular',
    supportsQuality: true,
    supportsTransparency: true,
    supportsAnimation: true,
    shortDesc: 'Moderno para web. Preserva animación de GIF y canal alfa.',
  },
  {
    id: 'png',
    label: 'PNG (APNG si es GIF)',
    extension: 'png',
    mimeType: 'image/png',
    category: 'popular',
    supportsQuality: false,
    supportsTransparency: true,
    supportsAnimation: true,
    shortDesc: 'Sin pérdidas. Si entra un GIF animado, genera PNG animado (APNG).',
  },
  {
    id: 'apng',
    label: 'APNG (PNG Animado)',
    extension: 'png',
    mimeType: 'image/apng',
    category: 'popular',
    supportsQuality: false,
    supportsTransparency: true,
    supportsAnimation: true,
    shortDesc: 'PNG animado multipágina compatible con navegadores y apps.',
  },
  {
    id: 'jpeg',
    label: 'JPEG / JPG',
    extension: 'jpg',
    mimeType: 'image/jpeg',
    category: 'popular',
    supportsQuality: true,
    supportsTransparency: false,
    supportsAnimation: false,
    shortDesc: 'Estándar fotográfico universal con fondo sólido.',
  },
  {
    id: 'gif',
    label: 'GIF',
    extension: 'gif',
    mimeType: 'image/gif',
    category: 'popular',
    supportsQuality: true,
    supportsTransparency: true,
    supportsAnimation: true,
    shortDesc: 'Paleta indexada (256 colores). Mantiene animación y transparencia.',
  },
  {
    id: 'avif',
    label: 'AVIF',
    extension: 'avif',
    mimeType: 'image/avif',
    category: 'popular',
    supportsQuality: true,
    supportsTransparency: true,
    supportsAnimation: false,
    shortDesc: 'Compresión de nueva generación (requiere soporte del navegador).',
  },
  // Rare / specialized formats
  {
    id: 'ico',
    label: 'ICO (Icono Windows)',
    extension: 'ico',
    mimeType: 'image/x-icon',
    category: 'rare',
    supportsQuality: false,
    supportsTransparency: true,
    supportsAnimation: false,
    shortDesc: 'Contenedor multi-resolución (16, 32, 48 y 256 px) para favicons y apps.',
  },
  {
    id: 'bmp',
    label: 'BMP (Bitmap)',
    extension: 'bmp',
    mimeType: 'image/bmp',
    category: 'rare',
    supportsQuality: false,
    supportsTransparency: true,
    supportsAnimation: false,
    shortDesc: 'Mapa de bits sin compresión para software clásico e industrial.',
  },
  {
    id: 'tga',
    label: 'TGA (Truevision Targa)',
    extension: 'tga',
    mimeType: 'image/x-tga',
    category: 'rare',
    supportsQuality: false,
    supportsTransparency: true,
    supportsAnimation: false,
    shortDesc: 'Texturas 3D de 32 bits con canal alfa usadas en videojuegos y VFX.',
  },
  {
    id: 'tiff',
    label: 'TIFF (Archivístico)',
    extension: 'tiff',
    mimeType: 'image/tiff',
    category: 'rare',
    supportsQuality: false,
    supportsTransparency: true,
    supportsAnimation: false,
    shortDesc: 'Formato sin pérdidas para imprenta, fotografía y sistemas GIS.',
  },
  {
    id: 'qoi',
    label: 'QOI (Quite OK Image)',
    extension: 'qoi',
    mimeType: 'image/qoi',
    category: 'rare',
    supportsQuality: false,
    supportsTransparency: true,
    supportsAnimation: false,
    shortDesc: 'Formato moderno sin pérdidas ultrarrápido para motores y desarrollo.',
  },
  {
    id: 'ppm',
    label: 'PPM (Netpbm P6)',
    extension: 'ppm',
    mimeType: 'image/x-portable-pixmap',
    category: 'rare',
    supportsQuality: false,
    supportsTransparency: false,
    supportsAnimation: false,
    shortDesc: 'Mapa de píxeles binario UNIX/científico para visión artificial.',
  },
  {
    id: 'svg',
    label: 'SVG (Contenedor)',
    extension: 'svg',
    mimeType: 'image/svg+xml',
    category: 'rare',
    supportsQuality: false,
    supportsTransparency: true,
    supportsAnimation: false,
    shortDesc: 'Envuelve la imagen en documento SVG escalable listo para incrustar.',
  },
];

export const FORMAT_MAP: Record<OutputFormatId, FormatDefinition> = FORMAT_DEFINITIONS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<OutputFormatId, FormatDefinition>
);

export interface DecodedFrameData {
  canvas: HTMLCanvasElement;
  delayMs: number;
}

export interface DecodedSourceImage {
  frames: DecodedFrameData[];
  width: number;
  height: number;
  isAnimated: boolean;
  sourceFormatLabel: string;
  rawSvgText?: string;
}

export interface ConversionOptions {
  targetFormat: OutputFormatId;
  quality: number; // 10 - 100
  bgColor: string;
  preserveGifAnimation: boolean;
  onProgress?: (percent: number, stage: string) => void;
}

export interface ConversionResult {
  blob: Blob;
  outputName: string;
  width: number;
  height: number;
  frameCount: number;
  isAnimatedOutput: boolean;
  note?: string;
}

// ---------- Low-level binary helpers ----------

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let s1 = 1;
  let s2 = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i++) {
    s1 = (s1 + bytes[i]) % MOD;
    s2 = (s2 + s1) % MOD;
  }
  return ((s2 << 16) | s1) >>> 0;
}

async function deflateZlib(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate');
      const writer = cs.writable.getWriter();
      const inputCopy = new Uint8Array(raw.byteLength);
      inputCopy.set(raw);
      void writer.write(inputCopy);
      void writer.close();
      const compressed = await new Response(cs.readable).arrayBuffer();
      const out = new Uint8Array(compressed);
      if (out.length >= 6) return out;
    } catch {
      // Fallback to stored zlib blocks below
    }
  }

  // Fallback: valid RFC 1950 zlib wrapper with uncompressed DEFLATE stored blocks
  const maxBlock = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / maxBlock));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  let pos = 0;
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let offset = 0;
  for (let b = 0; b < blockCount; b++) {
    const len = Math.min(maxBlock, raw.length - offset);
    const isLast = b === blockCount - 1 ? 1 : 0;
    const nlen = (~len) & 0xffff;
    out[pos++] = isLast;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }

  const adler = adler32(raw);
  out[pos++] = (adler >>> 24) & 0xff;
  out[pos++] = (adler >>> 16) & 0xff;
  out[pos++] = (adler >>> 8) & 0xff;
  out[pos++] = adler & 0xff;
  return out;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const len = data.length;
  const chunk = new Uint8Array(12 + len);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, len, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + len));
  view.setUint32(8 + len, crc, false);
  return chunk;
}

function concatUint8Arrays(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`No se pudo codificar la imagen en formato ${mimeType}.`));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function canvasFromImageData(imageData: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D no disponible.');
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function cloneCanvasWithBackground(source: HTMLCanvasElement, bgColor?: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexto 2D no disponible.');
  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(source, 0, 0);
  return canvas;
}

function hasAnyTransparency(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 255) return true;
  }
  return false;
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 255,
      parseInt(clean.slice(2, 4), 16) || 255,
      parseInt(clean.slice(4, 6), 16) || 255,
    ];
  }
  return [255, 255, 255];
}

// ---------- APNG Encoder ----------

export async function encodeApngFromFrames(
  frames: DecodedFrameData[],
  mimeType: 'image/png' | 'image/apng' = 'image/png',
  onProgress?: (percent: number) => void
): Promise<Blob> {
  if (frames.length === 0) {
    throw new Error('No hay fotogramas para codificar como APNG.');
  }

  const width = frames[0].canvas.width;
  const height = frames[0].canvas.height;
  const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdrData = new Uint8Array(13);
  const ihdrView = new DataView(ihdrData.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type RGBA
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const actlData = new Uint8Array(8);
  const actlView = new DataView(actlData.buffer);
  actlView.setUint32(0, frames.length, false);
  actlView.setUint32(4, 0, false); // infinite loop

  const chunks: Uint8Array[] = [
    PNG_SIGNATURE,
    makePngChunk('IHDR', ihdrData),
    makePngChunk('acTL', actlData),
  ];

  const rowStride = width * 4;
  const scanlines = new Uint8Array((rowStride + 1) * height);
  let seq = 0;

  for (let i = 0; i < frames.length; i++) {
    const { canvas, delayMs } = frames[i];
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Contexto 2D no disponible al generar APNG.');
    const rgba = ctx.getImageData(0, 0, width, height).data;

    for (let y = 0; y < height; y++) {
      const dstRowStart = y * (rowStride + 1);
      scanlines[dstRowStart] = 0; // filter None
      const srcRowStart = y * rowStride;
      scanlines.set(rgba.subarray(srcRowStart, srcRowStart + rowStride), dstRowStart + 1);
    }

    const compressed = await deflateZlib(scanlines);

    const fctlData = new Uint8Array(26);
    const fctlView = new DataView(fctlData.buffer);
    fctlView.setUint32(0, seq++, false);
    fctlView.setUint32(4, width, false);
    fctlView.setUint32(8, height, false);
    fctlView.setUint32(12, 0, false);
    fctlView.setUint32(16, 0, false);
    fctlView.setUint16(20, Math.min(65535, Math.max(10, Math.round(delayMs))), false);
    fctlView.setUint16(22, 1000, false);
    fctlData[24] = 1; // APNG_DISPOSE_OP_BACKGROUND
    fctlData[25] = 0; // APNG_BLEND_OP_SOURCE (overwrite cleanly)
    chunks.push(makePngChunk('fcTL', fctlData));

    if (i === 0) {
      chunks.push(makePngChunk('IDAT', compressed));
    } else {
      const fdatData = new Uint8Array(4 + compressed.length);
      new DataView(fdatData.buffer).setUint32(0, seq++, false);
      fdatData.set(compressed, 4);
      chunks.push(makePngChunk('fdAT', fdatData));
    }

    if (onProgress) {
      onProgress(Math.round(((i + 1) / frames.length) * 100));
    }
    if (i % 3 === 2) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  chunks.push(makePngChunk('IEND', new Uint8Array(0)));
  const blobPart = new Uint8Array(concatUint8Arrays(chunks));
  return new Blob([blobPart], { type: mimeType });
}

// ---------- Animated WebP RIFF Muxer ----------

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function writeAscii(target: Uint8Array, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    target[offset + i] = text.charCodeAt(i);
  }
}

function writeUint24LE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >>> 8) & 0xff;
  target[offset + 2] = (value >>> 16) & 0xff;
}

function makeRiffChunk(fourcc: string, payload: Uint8Array): Uint8Array {
  const paddedLen = payload.length + (payload.length & 1);
  const out = new Uint8Array(8 + paddedLen);
  writeAscii(out, 0, fourcc);
  new DataView(out.buffer).setUint32(4, payload.length, true);
  out.set(payload, 8);
  return out;
}

function extractWebpFrameBitstreamChunks(webpBytes: Uint8Array): { chunks: Uint8Array[]; hasAlpha: boolean } {
  if (
    webpBytes.length < 12 ||
    readAscii(webpBytes, 0, 4) !== 'RIFF' ||
    readAscii(webpBytes, 8, 4) !== 'WEBP'
  ) {
    throw new Error('Contenedor WebP de fotograma inválido.');
  }

  const chunks: Uint8Array[] = [];
  let hasAlpha = false;
  let offset = 12;

  while (offset + 8 <= webpBytes.length) {
    const tag = readAscii(webpBytes, offset, 4);
    const size = new DataView(webpBytes.buffer, webpBytes.byteOffset + offset + 4, 4).getUint32(0, true);
    const payloadStart = offset + 8;
    const payloadEnd = Math.min(webpBytes.length, payloadStart + size);
    const payload = webpBytes.subarray(payloadStart, payloadEnd);

    if (tag === 'ALPH') {
      hasAlpha = true;
      chunks.push(makeRiffChunk('ALPH', payload));
    } else if (tag === 'VP8 ' || tag === 'VP8L') {
      if (tag === 'VP8L') {
        hasAlpha = true;
      }
      chunks.push(makeRiffChunk(tag, payload));
    }

    offset = payloadStart + size + (size & 1);
  }

  if (chunks.length === 0) {
    throw new Error('No se encontró bitstream VP8/VP8L en el fotograma WebP.');
  }

  return { chunks, hasAlpha };
}

export async function encodeAnimatedWebpFromFrames(
  frames: DecodedFrameData[],
  quality: number,
  onProgress?: (percent: number) => void
): Promise<Blob> {
  if (frames.length === 0) {
    throw new Error('No hay fotogramas para codificar en WebP animado.');
  }

  const width = frames[0].canvas.width;
  const height = frames[0].canvas.height;
  const q = Math.min(1, Math.max(0.1, quality / 100));

  const frameChunks: Uint8Array[] = [];
  let anyAlpha = false;

  for (let i = 0; i < frames.length; i++) {
    const frameBlob = await canvasToBlob(frames[i].canvas, 'image/webp', q);
    const frameBytes = new Uint8Array(await frameBlob.arrayBuffer());
    const extracted = extractWebpFrameBitstreamChunks(frameBytes);
    if (extracted.hasAlpha) anyAlpha = true;

    const anmfHeader = new Uint8Array(16);
    // X=0, Y=0 (bytes 0..5)
    writeUint24LE(anmfHeader, 6, width - 1);
    writeUint24LE(anmfHeader, 9, height - 1);
    writeUint24LE(anmfHeader, 12, Math.max(10, Math.round(frames[i].delayMs)));
    anmfHeader[15] = 0x03; // Dispose to background (1) + Do not blend (2)

    const anmfPayload = concatUint8Arrays([anmfHeader, ...extracted.chunks]);
    frameChunks.push(makeRiffChunk('ANMF', anmfPayload));

    if (onProgress) {
      onProgress(Math.round(((i + 1) / frames.length) * 100));
    }
    if (i % 4 === 3) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const vp8xPayload = new Uint8Array(10);
  vp8xPayload[0] = (anyAlpha ? 0x10 : 0x00) | 0x02; // Alpha bit + Animation bit
  writeUint24LE(vp8xPayload, 4, width - 1);
  writeUint24LE(vp8xPayload, 7, height - 1);

  const animPayload = new Uint8Array(6); // BGRA = 0, loopCount = 0 (infinite)

  const body = concatUint8Arrays([
    makeRiffChunk('VP8X', vp8xPayload),
    makeRiffChunk('ANIM', animPayload),
    ...frameChunks,
  ]);

  const riff = new Uint8Array(12 + body.length);
  writeAscii(riff, 0, 'RIFF');
  new DataView(riff.buffer).setUint32(4, 4 + body.length, true);
  writeAscii(riff, 8, 'WEBP');
  riff.set(body, 12);

  return new Blob([riff], { type: 'image/webp' });
}

// ---------- Rare Encoders (BMP, TGA, TIFF, QOI, PPM, ICO, SVG) ----------

export function encodeBmp(canvas: HTMLCanvasElement, bgColor: string): Blob {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexto 2D no disponible.');
  const { width, height } = canvas;
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const useAlpha = hasAnyTransparency(rgba);

  if (useAlpha) {
    // 32-bit BGRA BITMAPINFOHEADER
    const pixelBytes = width * height * 4;
    const fileSize = 54 + pixelBytes;
    const buf = new Uint8Array(fileSize);
    const view = new DataView(buf.buffer);

    buf[0] = 0x42; // 'B'
    buf[1] = 0x4d; // 'M'
    view.setUint32(2, fileSize, true);
    view.setUint32(10, 54, true);

    view.setUint32(14, 40, true); // BITMAPINFOHEADER size
    view.setInt32(18, width, true);
    view.setInt32(22, height, true); // positive = bottom-up
    view.setUint16(26, 1, true); // planes
    view.setUint16(28, 32, true); // bpp
    view.setUint32(30, 0, true); // BI_RGB
    view.setUint32(34, pixelBytes, true);

    let dst = 54;
    for (let y = height - 1; y >= 0; y--) {
      for (let x = 0; x < width; x++) {
        const src = (y * width + x) * 4;
        buf[dst++] = rgba[src + 2]; // B
        buf[dst++] = rgba[src + 1]; // G
        buf[dst++] = rgba[src];     // R
        buf[dst++] = rgba[src + 3]; // A
      }
    }
    return new Blob([buf], { type: 'image/bmp' });
  }

  // 24-bit BGR padded to 4-byte rows (universal compatibility)
  const [bgR, bgG, bgB] = parseHexColor(bgColor);
  const rowSize = (width * 3 + 3) & ~3;
  const pixelBytes = rowSize * height;
  const fileSize = 54 + pixelBytes;
  const buf = new Uint8Array(fileSize);
  const view = new DataView(buf.buffer);

  buf[0] = 0x42;
  buf[1] = 0x4d;
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(30, 0, true);
  view.setUint32(34, pixelBytes, true);

  for (let y = height - 1; y >= 0; y--) {
    let dst = 54 + (height - 1 - y) * rowSize;
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const a = rgba[src + 3] / 255;
      buf[dst++] = Math.round(rgba[src + 2] * a + bgB * (1 - a));
      buf[dst++] = Math.round(rgba[src + 1] * a + bgG * (1 - a));
      buf[dst++] = Math.round(rgba[src] * a + bgR * (1 - a));
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

export function encodeTga(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexto 2D no disponible.');
  const { width, height } = canvas;
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const useAlpha = hasAnyTransparency(rgba);
  const bpp = useAlpha ? 4 : 3;

  const buf = new Uint8Array(18 + width * height * bpp);
  const view = new DataView(buf.buffer);
  buf[2] = 2; // Uncompressed true-color
  view.setUint16(12, width, true);
  view.setUint16(14, height, true);
  buf[16] = useAlpha ? 32 : 24;
  buf[17] = 0x20 | (useAlpha ? 8 : 0); // Top-left origin + alpha bits

  let dst = 18;
  for (let i = 0; i < rgba.length; i += 4) {
    buf[dst++] = rgba[i + 2]; // B
    buf[dst++] = rgba[i + 1]; // G
    buf[dst++] = rgba[i];     // R
    if (useAlpha) {
      buf[dst++] = rgba[i + 3];
    }
  }
  return new Blob([buf], { type: 'image/x-tga' });
}

export function encodeTiff(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexto 2D no disponible.');
  const { width, height } = canvas;
  const rgba = ctx.getImageData(0, 0, width, height).data;

  // Layout:
  // 0..7: TIFF LE header ('II', 42, ifdOffset=8)
  // 8..: IFD (2 bytes count + 11*12 bytes entries + 4 bytes nextIFD=0) = 138 bytes -> ends at 146
  // 146..153: BitsPerSample [8,8,8,8] (8 bytes)
  // 154..: Raw RGBA pixel data
  const ifdEntries = 11;
  const ifdOffset = 8;
  const bitsOffset = ifdOffset + 2 + ifdEntries * 12 + 4;
  const pixelOffset = bitsOffset + 8;
  const pixelByteCount = width * height * 4;

  const buf = new Uint8Array(pixelOffset + pixelByteCount);
  const view = new DataView(buf.buffer);

  // Header
  buf[0] = 0x49; // 'I'
  buf[1] = 0x49; // 'I'
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);

  let pos = ifdOffset;
  view.setUint16(pos, ifdEntries, true);
  pos += 2;

  const writeTag = (tag: number, type: number, count: number, valueOrOffset: number) => {
    view.setUint16(pos, tag, true);
    view.setUint16(pos + 2, type, true);
    view.setUint32(pos + 4, count, true);
    view.setUint32(pos + 8, valueOrOffset, true);
    pos += 12;
  };

  // Tags MUST be sorted strictly by ascending tag ID per TIFF 6.0 spec
  writeTag(256, 4, 1, width);          // ImageWidth (LONG)
  writeTag(257, 4, 1, height);         // ImageLength (LONG)
  writeTag(258, 3, 4, bitsOffset);     // BitsPerSample (SHORT x4 -> offset)
  writeTag(259, 3, 1, 1);              // Compression = 1 (None)
  writeTag(262, 3, 1, 2);              // PhotometricInterpretation = 2 (RGB)
  writeTag(273, 4, 1, pixelOffset);    // StripOffsets
  writeTag(277, 3, 1, 4);              // SamplesPerPixel = 4
  writeTag(278, 4, 1, height);         // RowsPerStrip
  writeTag(279, 4, 1, pixelByteCount); // StripByteCounts
  writeTag(284, 3, 1, 1);              // PlanarConfiguration = 1 (Chunky)
  writeTag(338, 3, 1, 2);              // ExtraSamples = 2 (Unassociated alpha)

  view.setUint32(pos, 0, true); // next IFD = 0

  // BitsPerSample [8, 8, 8, 8]
  view.setUint16(bitsOffset, 8, true);
  view.setUint16(bitsOffset + 2, 8, true);
  view.setUint16(bitsOffset + 4, 8, true);
  view.setUint16(bitsOffset + 6, 8, true);

  buf.set(rgba, pixelOffset);
  return new Blob([buf], { type: 'image/tiff' });
}

export function encodeQoi(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexto 2D no disponible.');
  const { width, height } = canvas;
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const numPixels = width * height;

  const maxSize = 14 + numPixels * 5 + 8;
  const out = new Uint8Array(maxSize);
  const view = new DataView(out.buffer);

  // Header
  writeAscii(out, 0, 'qoif');
  view.setUint32(4, width, false);
  view.setUint32(8, height, false);
  out[12] = 4; // RGBA
  out[13] = 0; // sRGB with linear alpha

  const indexR = new Uint8Array(64);
  const indexG = new Uint8Array(64);
  const indexB = new Uint8Array(64);
  const indexA = new Uint8Array(64);

  let pr = 0;
  let pg = 0;
  let pb = 0;
  let pa = 255;
  let run = 0;
  let p = 14;

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];

    if (r === pr && g === pg && b === pb && a === pa) {
      run++;
      if (run === 62 || i + 4 >= rgba.length) {
        out[p++] = 0xc0 | (run - 1);
        run = 0;
      }
    } else {
      if (run > 0) {
        out[p++] = 0xc0 | (run - 1);
        run = 0;
      }
      const idx = (r * 3 + g * 5 + b * 7 + a * 11) & 63;
      if (indexR[idx] === r && indexG[idx] === g && indexB[idx] === b && indexA[idx] === a) {
        out[p++] = idx;
      } else {
        indexR[idx] = r;
        indexG[idx] = g;
        indexB[idx] = b;
        indexA[idx] = a;

        if (a === pa) {
          const vr = ((r - pr) << 24) >> 24;
          const vg = ((g - pg) << 24) >> 24;
          const vb = ((b - pb) << 24) >> 24;
          const vgR = vr - vg;
          const vgB = vb - vg;

          if (vr > -3 && vr < 2 && vg > -3 && vg < 2 && vb > -3 && vb < 2) {
            out[p++] = 0x40 | ((vr + 2) << 4) | ((vg + 2) << 2) | (vb + 2);
          } else if (vgR > -9 && vgR < 8 && vg > -33 && vg < 32 && vgB > -9 && vgB < 8) {
            out[p++] = 0x80 | (vg + 32);
            out[p++] = ((vgR + 8) << 4) | (vgB + 8);
          } else {
            out[p++] = 0xfe;
            out[p++] = r;
            out[p++] = g;
            out[p++] = b;
          }
        } else {
          out[p++] = 0xff;
          out[p++] = r;
          out[p++] = g;
          out[p++] = b;
          out[p++] = a;
        }
      }
      pr = r;
      pg = g;
      pb = b;
      pa = a;
    }
  }

  // 8-byte end marker
  for (let k = 0; k < 7; k++) out[p++] = 0;
  out[p++] = 1;

  return new Blob([out.subarray(0, p)], { type: 'image/qoi' });
}

export function encodePpm(canvas: HTMLCanvasElement, bgColor: string): Blob {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexto 2D no disponible.');
  const { width, height } = canvas;
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const [bgR, bgG, bgB] = parseHexColor(bgColor);

  const header = new TextEncoder().encode(`P6\n${width} ${height}\n255\n`);
  const out = new Uint8Array(header.length + width * height * 3);
  out.set(header, 0);

  let dst = header.length;
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    out[dst++] = Math.round(rgba[i] * a + bgR * (1 - a));
    out[dst++] = Math.round(rgba[i + 1] * a + bgG * (1 - a));
    out[dst++] = Math.round(rgba[i + 2] * a + bgB * (1 - a));
  }

  return new Blob([out], { type: 'image/x-portable-pixmap' });
}

export async function encodeIco(canvas: HTMLCanvasElement): Promise<Blob> {
  const sizes = [256, 48, 32, 16];
  const entries: Array<{ size: number; pngBytes: Uint8Array }> = [];

  for (const size of sizes) {
    const iconCanvas = document.createElement('canvas');
    iconCanvas.width = size;
    iconCanvas.height = size;
    const ctx = iconCanvas.getContext('2d');
    if (!ctx) continue;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const scale = Math.min(size / canvas.width, size / canvas.height);
    const drawW = canvas.width * scale;
    const drawH = canvas.height * scale;
    const drawX = (size - drawW) / 2;
    const drawY = (size - drawH) / 2;
    ctx.drawImage(canvas, drawX, drawY, drawW, drawH);

    const pngBlob = await canvasToBlob(iconCanvas, 'image/png');
    entries.push({ size, pngBytes: new Uint8Array(await pngBlob.arrayBuffer()) });
  }

  const headerSize = 6 + entries.length * 16;
  let totalPayload = 0;
  for (const e of entries) totalPayload += e.pngBytes.length;

  const out = new Uint8Array(headerSize + totalPayload);
  const view = new DataView(out.buffer);

  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, entries.length, true);

  let dataOffset = headerSize;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const dirPos = 6 + i * 16;
    out[dirPos] = e.size === 256 ? 0 : e.size;
    out[dirPos + 1] = e.size === 256 ? 0 : e.size;
    out[dirPos + 2] = 0;
    out[dirPos + 3] = 0;
    view.setUint16(dirPos + 4, 1, true);
    view.setUint16(dirPos + 6, 32, true);
    view.setUint32(dirPos + 8, e.pngBytes.length, true);
    view.setUint32(dirPos + 12, dataOffset, true);

    out.set(e.pngBytes, dataOffset);
    dataOffset += e.pngBytes.length;
  }

  return new Blob([out], { type: 'image/x-icon' });
}

export async function encodeSvg(canvas: HTMLCanvasElement, rawSvgText?: string): Promise<Blob> {
  if (rawSvgText && rawSvgText.trim().startsWith('<')) {
    return new Blob([rawSvgText], { type: 'image/svg+xml' });
  }
  const pngBlob = await canvasToBlob(canvas, 'image/png');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo codificar PNG para SVG.'));
    reader.readAsDataURL(pngBlob);
  });

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">`,
    `  <image width="${canvas.width}" height="${canvas.height}" href="${dataUrl}" />`,
    `</svg>`,
  ].join('\n');
  return new Blob([svg], { type: 'image/svg+xml' });
}

// ---------- Rare Input Decoders (QOI, PPM/PGM/PBM, TGA, ICO) ----------

function decodeQoiBytes(bytes: Uint8Array): ImageData {
  if (bytes.length < 22 || readAscii(bytes, 0, 4) !== 'qoif') {
    throw new Error('Archivo QOI inválido.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(4, false);
  const height = view.getUint32(8, false);
  if (width === 0 || height === 0 || width > 16384 || height > 16384) {
    throw new Error('Dimensiones QOI fuera de rango.');
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  const indexR = new Uint8Array(64);
  const indexG = new Uint8Array(64);
  const indexB = new Uint8Array(64);
  const indexA = new Uint8Array(64);

  let r = 0;
  let g = 0;
  let b = 0;
  let a = 255;
  let run = 0;
  let p = 14;
  const endLimit = bytes.length - 8;

  for (let px = 0; px < rgba.length; px += 4) {
    if (run > 0) {
      run--;
    } else if (p < endLimit) {
      const b1 = bytes[p++];
      if (b1 === 0xfe) {
        r = bytes[p++];
        g = bytes[p++];
        b = bytes[p++];
      } else if (b1 === 0xff) {
        r = bytes[p++];
        g = bytes[p++];
        b = bytes[p++];
        a = bytes[p++];
      } else if ((b1 & 0xc0) === 0x00) {
        const idx = b1;
        r = indexR[idx];
        g = indexG[idx];
        b = indexB[idx];
        a = indexA[idx];
      } else if ((b1 & 0xc0) === 0x40) {
        r = (r + ((b1 >> 4) & 3) - 2) & 0xff;
        g = (g + ((b1 >> 2) & 3) - 2) & 0xff;
        b = (b + (b1 & 3) - 2) & 0xff;
      } else if ((b1 & 0xc0) === 0x80) {
        const b2 = bytes[p++];
        const vg = (b1 & 0x3f) - 32;
        r = (r + vg - 8 + ((b2 >> 4) & 0x0f)) & 0xff;
        g = (g + vg) & 0xff;
        b = (b + vg - 8 + (b2 & 0x0f)) & 0xff;
      } else if ((b1 & 0xc0) === 0xc0) {
        run = b1 & 0x3f;
      }
      const idx = (r * 3 + g * 5 + b * 7 + a * 11) & 63;
      indexR[idx] = r;
      indexG[idx] = g;
      indexB[idx] = b;
      indexA[idx] = a;
    }

    rgba[px] = r;
    rgba[px + 1] = g;
    rgba[px + 2] = b;
    rgba[px + 3] = a;
  }

  return new ImageData(rgba, width, height);
}

function decodeNetpbmBytes(bytes: Uint8Array): ImageData {
  let pos = 0;
  const nextToken = (): string => {
    while (pos < bytes.length) {
      const c = bytes[pos];
      if (c === 35) {
        // '#' comment until newline
        while (pos < bytes.length && bytes[pos] !== 10) pos++;
      } else if (c === 32 || c === 9 || c === 10 || c === 13) {
        pos++;
      } else {
        break;
      }
    }
    const start = pos;
    while (pos < bytes.length) {
      const c = bytes[pos];
      if (c === 32 || c === 9 || c === 10 || c === 13 || c === 35) break;
      pos++;
    }
    return readAscii(bytes, start, pos - start);
  };

  const magic = nextToken();
  const width = Number(nextToken());
  const height = Number(nextToken());
  const maxVal = magic === 'P1' || magic === 'P4' ? 1 : Number(nextToken());

  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Cabecera Netpbm (PPM/PGM) inválida.');
  }
  if (pos < bytes.length && (bytes[pos] === 32 || bytes[pos] === 10 || bytes[pos] === 13 || bytes[pos] === 9)) {
    pos++;
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  const scale = maxVal > 0 ? 255 / maxVal : 1;

  if (magic === 'P6') {
    const twoBytes = maxVal > 255;
    for (let i = 0; i < width * height; i++) {
      const r = twoBytes ? ((bytes[pos++] << 8) | bytes[pos++]) : bytes[pos++];
      const g = twoBytes ? ((bytes[pos++] << 8) | bytes[pos++]) : bytes[pos++];
      const b = twoBytes ? ((bytes[pos++] << 8) | bytes[pos++]) : bytes[pos++];
      const px = i * 4;
      rgba[px] = Math.round((r ?? 0) * scale);
      rgba[px + 1] = Math.round((g ?? 0) * scale);
      rgba[px + 2] = Math.round((b ?? 0) * scale);
      rgba[px + 3] = 255;
    }
  } else if (magic === 'P5') {
    for (let i = 0; i < width * height; i++) {
      const v = Math.round((bytes[pos++] ?? 0) * scale);
      const px = i * 4;
      rgba[px] = v;
      rgba[px + 1] = v;
      rgba[px + 2] = v;
      rgba[px + 3] = 255;
    }
  } else if (magic === 'P3') {
    for (let i = 0; i < width * height; i++) {
      const px = i * 4;
      rgba[px] = Math.round(Number(nextToken() || 0) * scale);
      rgba[px + 1] = Math.round(Number(nextToken() || 0) * scale);
      rgba[px + 2] = Math.round(Number(nextToken() || 0) * scale);
      rgba[px + 3] = 255;
    }
  } else {
    throw new Error(`Formato Netpbm ${magic} no soportado.`);
  }

  return new ImageData(rgba, width, height);
}

function decodeTgaBytes(bytes: Uint8Array): ImageData {
  if (bytes.length < 18) throw new Error('Archivo TGA inválido.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const idLength = bytes[0];
  const colorMapType = bytes[1];
  const imageType = bytes[2];
  const colorMapLen = view.getUint16(5, true);
  const colorMapEntryBits = bytes[7];
  const width = view.getUint16(12, true);
  const height = view.getUint16(14, true);
  const pixelDepth = bytes[16];
  const descriptor = bytes[17];
  const topToBottom = (descriptor & 0x20) !== 0;

  if (width === 0 || height === 0) throw new Error('Dimensiones TGA inválidas.');
  if (![2, 3, 10, 11].includes(imageType)) {
    throw new Error(`Tipo TGA ${imageType} no soportado (admite RGB/RGBA o escala de grises).`);
  }

  const bytesPerPixel = pixelDepth / 8;
  if (![1, 3, 4].includes(bytesPerPixel)) {
    throw new Error(`Profundidad TGA ${pixelDepth} bits no soportada.`);
  }

  let offset = 18 + idLength;
  if (colorMapType === 1) {
    offset += colorMapLen * Math.ceil(colorMapEntryBits / 8);
  }

  const totalPixels = width * height;
  const rawPixels = new Uint8ClampedArray(totalPixels * 4);
  const isRle = imageType === 10 || imageType === 11;

  const readOnePixel = (): [number, number, number, number] => {
    if (bytesPerPixel === 1) {
      const v = bytes[offset++];
      return [v, v, v, 255];
    }
    const b = bytes[offset++];
    const g = bytes[offset++];
    const r = bytes[offset++];
    const a = bytesPerPixel === 4 ? bytes[offset++] : 255;
    return [r, g, b, a];
  };

  if (!isRle) {
    for (let i = 0; i < totalPixels; i++) {
      const [r, g, b, a] = readOnePixel();
      const idx = i * 4;
      rawPixels[idx] = r;
      rawPixels[idx + 1] = g;
      rawPixels[idx + 2] = b;
      rawPixels[idx + 3] = a;
    }
  } else {
    let pxIndex = 0;
    while (pxIndex < totalPixels && offset < bytes.length) {
      const header = bytes[offset++];
      const count = (header & 0x7f) + 1;
      if ((header & 0x80) !== 0) {
        const [r, g, b, a] = readOnePixel();
        for (let k = 0; k < count && pxIndex < totalPixels; k++) {
          const idx = pxIndex * 4;
          rawPixels[idx] = r;
          rawPixels[idx + 1] = g;
          rawPixels[idx + 2] = b;
          rawPixels[idx + 3] = a;
          pxIndex++;
        }
      } else {
        for (let k = 0; k < count && pxIndex < totalPixels; k++) {
          const [r, g, b, a] = readOnePixel();
          const idx = pxIndex * 4;
          rawPixels[idx] = r;
          rawPixels[idx + 1] = g;
          rawPixels[idx + 2] = b;
          rawPixels[idx + 3] = a;
          pxIndex++;
        }
      }
    }
  }

  if (topToBottom) {
    return new ImageData(rawPixels, width, height);
  }

  const flipped = new Uint8ClampedArray(totalPixels * 4);
  for (let y = 0; y < height; y++) {
    const srcStart = (height - 1 - y) * width * 4;
    const dstStart = y * width * 4;
    flipped.set(rawPixels.subarray(srcStart, srcStart + width * 4), dstStart);
  }
  return new ImageData(flipped, width, height);
}

function decodeImageElementFromBlob(blob: Blob): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const w = img.naturalWidth || 512;
      const h = img.naturalHeight || 512;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Contexto 2D no disponible.'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo decodificar la imagen en el navegador.'));
    };
    img.src = url;
  });
}

async function decodeIcoLargestEntry(bytes: Uint8Array, originalFile: File): Promise<HTMLCanvasElement> {
  if (bytes.length >= 6) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const type = view.getUint16(2, true);
    const count = view.getUint16(4, true);
    if (type === 1 && count > 0 && bytes.length >= 6 + count * 16) {
      let bestOffset = 0;
      let bestSize = 0;
      let bestDim = -1;
      for (let i = 0; i < count; i++) {
        const p = 6 + i * 16;
        const w = bytes[p] === 0 ? 256 : bytes[p];
        const h = bytes[p + 1] === 0 ? 256 : bytes[p + 1];
        const byteSize = view.getUint32(p + 8, true);
        const offset = view.getUint32(p + 12, true);
        if (w * h > bestDim && offset + byteSize <= bytes.length) {
          bestDim = w * h;
          bestOffset = offset;
          bestSize = byteSize;
        }
      }
      if (bestSize > 8) {
        const slice = bytes.subarray(bestOffset, bestOffset + bestSize);
        // Check PNG signature inside ICO entry
        if (slice[0] === 0x89 && slice[1] === 0x50 && slice[2] === 0x4e && slice[3] === 0x47) {
          return decodeImageElementFromBlob(new Blob([slice], { type: 'image/png' }));
        }
      }
    }
  }
  return decodeImageElementFromBlob(originalFile);
}

// ---------- Unified Source Decoder ----------

export async function decodeSourceFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<DecodedSourceImage> {
  const lower = file.name.toLowerCase();

  // 1. GIF (static or animated)
  if (file.type === 'image/gif' || lower.endsWith('.gif')) {
    const buf = await file.arrayBuffer();
    const decoded = await decodeGifFrames(buf, onProgress);
    const isAnimated = decoded.frames.length > 1;
    return {
      frames: decoded.frames,
      width: decoded.width,
      height: decoded.height,
      isAnimated,
      sourceFormatLabel: isAnimated ? `GIF Animado (${decoded.frames.length} fotogramas)` : 'GIF Estático',
    };
  }

  // 2. QOI
  if (lower.endsWith('.qoi') || file.type === 'image/qoi') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const canvas = canvasFromImageData(decodeQoiBytes(bytes));
    return {
      frames: [{ canvas, delayMs: 100 }],
      width: canvas.width,
      height: canvas.height,
      isAnimated: false,
      sourceFormatLabel: 'QOI',
    };
  }

  // 3. PPM / PGM
  if (lower.endsWith('.ppm') || lower.endsWith('.pgm') || lower.endsWith('.pnm')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const canvas = canvasFromImageData(decodeNetpbmBytes(bytes));
    return {
      frames: [{ canvas, delayMs: 100 }],
      width: canvas.width,
      height: canvas.height,
      isAnimated: false,
      sourceFormatLabel: 'Netpbm (PPM/PGM)',
    };
  }

  // 4. TGA
  if (lower.endsWith('.tga')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const canvas = canvasFromImageData(decodeTgaBytes(bytes));
    return {
      frames: [{ canvas, delayMs: 100 }],
      width: canvas.width,
      height: canvas.height,
      isAnimated: false,
      sourceFormatLabel: 'TGA (Targa)',
    };
  }

  // 5. ICO
  if (lower.endsWith('.ico') || file.type === 'image/x-icon' || file.type === 'image/vnd.microsoft.icon') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const canvas = await decodeIcoLargestEntry(bytes, file);
    return {
      frames: [{ canvas, delayMs: 100 }],
      width: canvas.width,
      height: canvas.height,
      isAnimated: false,
      sourceFormatLabel: 'ICO',
    };
  }

  // 6. SVG
  if (file.type === 'image/svg+xml' || lower.endsWith('.svg')) {
    const rawSvgText = await file.text();
    const canvas = await decodeImageElementFromBlob(file);
    return {
      frames: [{ canvas, delayMs: 100 }],
      width: canvas.width,
      height: canvas.height,
      isAnimated: false,
      sourceFormatLabel: 'SVG Vectorial',
      rawSvgText,
    };
  }

  // 7. Standard browser-decodable formats (PNG, JPG, WebP, AVIF, BMP)
  const canvas = await decodeImageElementFromBlob(file);
  const ext = lower.includes('.') ? lower.split('.').pop()?.toUpperCase() || 'IMAGEN' : 'IMAGEN';
  return {
    frames: [{ canvas, delayMs: 100 }],
    width: canvas.width,
    height: canvas.height,
    isAnimated: false,
    sourceFormatLabel: ext,
  };
}

// ---------- Main Conversion Entry Point ----------

export async function convertImageFile(
  file: File,
  options: ConversionOptions
): Promise<ConversionResult> {
  const { targetFormat, quality, bgColor, preserveGifAnimation, onProgress } = options;
  const def = FORMAT_MAP[targetFormat];
  const extIdx = file.name.lastIndexOf('.');
  const baseName = extIdx > -1 ? file.name.slice(0, extIdx) : file.name;
  const outputName = `${baseName}.${def.extension}`;

  onProgress?.(10, 'Decodificando archivo fuente...');
  const decoded = await decodeSourceFile(file, (p) => {
    onProgress?.(Math.round(10 + p * 0.35), 'Extrayendo fotogramas...');
  });

  const shouldAnimate = decoded.isAnimated && preserveGifAnimation && def.supportsAnimation;
  const firstCanvas = decoded.frames[0].canvas;

  // Animated GIF -> APNG (.png)
  if ((targetFormat === 'png' || targetFormat === 'apng') && shouldAnimate) {
    onProgress?.(50, `Codificando PNG animado (APNG, ${decoded.frames.length} fotogramas)...`);
    const blob = await encodeApngFromFrames(decoded.frames, 'image/png', (p) => {
      onProgress?.(Math.round(50 + p * 0.48), `Comprimiendo fotogramas APNG (${p}%)...`);
    });
    return {
      blob,
      outputName,
      width: decoded.width,
      height: decoded.height,
      frameCount: decoded.frames.length,
      isAnimatedOutput: true,
      note: `Animación GIF preservada en APNG (${decoded.frames.length} fotogramas)`,
    };
  }

  // Animated GIF -> Animated WebP
  if (targetFormat === 'webp' && shouldAnimate) {
    onProgress?.(50, `Codificando WebP animado (${decoded.frames.length} fotogramas)...`);
    const blob = await encodeAnimatedWebpFromFrames(decoded.frames, quality, (p) => {
      onProgress?.(Math.round(50 + p * 0.48), `Ensamblando WebP animado (${p}%)...`);
    });
    return {
      blob,
      outputName,
      width: decoded.width,
      height: decoded.height,
      frameCount: decoded.frames.length,
      isAnimatedOutput: true,
      note: `Animación GIF preservada en WebP (${decoded.frames.length} fotogramas)`,
    };
  }

  // GIF output (animated or static)
  if (targetFormat === 'gif') {
    const framesToEncode = shouldAnimate ? decoded.frames : [decoded.frames[0]];
    const maxColors = Math.max(32, Math.min(256, Math.round((quality / 100) * 256)));
    onProgress?.(50, `Cuantizando paleta GIF (${maxColors} colores)...`);
    const blob = await encodeGifFromFrames(framesToEncode, {
      maxColors,
      onProgress: (p) => onProgress?.(Math.round(50 + p * 0.48), `Codificando GIF (${p}%)...`),
    });
    return {
      blob,
      outputName,
      width: decoded.width,
      height: decoded.height,
      frameCount: framesToEncode.length,
      isAnimatedOutput: shouldAnimate,
      note: shouldAnimate
        ? `GIF animado re-codificado (${framesToEncode.length} fotogramas)`
        : undefined,
    };
  }

  onProgress?.(70, `Generando ${def.label}...`);
  let blob: Blob;

  switch (targetFormat) {
    case 'webp':
      blob = await canvasToBlob(firstCanvas, 'image/webp', quality / 100);
      break;
    case 'png':
    case 'apng':
      blob = await canvasToBlob(firstCanvas, 'image/png');
      break;
    case 'jpeg': {
      const solidCanvas = cloneCanvasWithBackground(firstCanvas, bgColor);
      blob = await canvasToBlob(solidCanvas, 'image/jpeg', quality / 100);
      break;
    }
    case 'avif': {
      blob = await canvasToBlob(firstCanvas, 'image/avif', quality / 100);
      if (blob.type !== 'image/avif') {
        throw new Error(
          'Tu navegador actual no soporta codificación AVIF nativa. Prueba WebP o PNG, o usa Chrome/Edge actualizado.'
        );
      }
      break;
    }
    case 'bmp':
      blob = encodeBmp(firstCanvas, bgColor);
      break;
    case 'tga':
      blob = encodeTga(firstCanvas);
      break;
    case 'tiff':
      blob = encodeTiff(firstCanvas);
      break;
    case 'qoi':
      blob = encodeQoi(firstCanvas);
      break;
    case 'ppm':
      blob = encodePpm(firstCanvas, bgColor);
      break;
    case 'ico':
      blob = await encodeIco(firstCanvas);
      break;
    case 'svg':
      blob = await encodeSvg(firstCanvas, decoded.rawSvgText);
      break;
  }

  onProgress?.(100, 'Completado');

  const staticNote =
    decoded.isAnimated && !shouldAnimate
      ? def.supportsAnimation
        ? 'Exportado solo el primer fotograma (animación desactivada)'
        : `Solo fotograma 1 (${def.label} es formato estático)`
      : undefined;

  return {
    blob,
    outputName,
    width: decoded.width,
    height: decoded.height,
    frameCount: 1,
    isAnimatedOutput: false,
    note: staticNote,
  };
}

export const SUPPORTED_INPUT_ACCEPT =
  'image/*,.webp,.png,.apng,.jpg,.jpeg,.gif,.avif,.bmp,.ico,.tga,.tiff,.tif,.qoi,.ppm,.pgm,.pnm,.svg';
