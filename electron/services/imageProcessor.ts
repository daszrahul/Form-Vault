import sharp from 'sharp';
import type { DimensionUnit, OutputFormat } from '../../src/types/vault';

export interface ImageProcessOptions {
  format: Exclude<OutputFormat, 'pdf'>;
  width?: number;
  height?: number;
  unit?: DimensionUnit;
  dpi?: number;
  fit?: 'fill' | 'contain' | 'cover';
  minKB?: number;
  maxKB?: number;
  rotate?: number;
  crop?: { left: number; top: number; width: number; height: number };
  cleanup?: 'none' | 'signature' | 'enhance';
}

export interface ImageProcessResult {
  buffer: Buffer;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
}

export function toPixels(value: number, unit: DimensionUnit = 'px', dpi = 200): number {
  if (!value || value <= 0) return 0;
  if (unit === 'px') return Math.round(value);
  if (unit === 'cm') return Math.round((value / 2.54) * dpi);
  if (unit === 'mm') return Math.round((value / 25.4) * dpi);
  return Math.round(value);
}

function padBufferToMinBytes(buf: Buffer, minBytes: number): Buffer {
  if (buf.length >= minBytes) return buf;
  const padLen = minBytes - buf.length;
  const pad = Buffer.alloc(padLen, 0x20);
  return Buffer.concat([buf, pad]);
}

export async function processImage(
  inputBuffer: Buffer,
  opts: ImageProcessOptions
): Promise<ImageProcessResult> {
  const dpi = opts.dpi && opts.dpi > 0 ? opts.dpi : 200;
  const unit = opts.unit ?? 'px';
  let targetW = toPixels(opts.width ?? 0, unit, dpi);
  let targetH = toPixels(opts.height ?? 0, unit, dpi);

  let base = sharp(inputBuffer).rotate(opts.rotate ?? 0);

  if (opts.crop && opts.crop.width > 0 && opts.crop.height > 0) {
    base = base.extract({
      left: Math.max(0, Math.round(opts.crop.left)),
      top: Math.max(0, Math.round(opts.crop.top)),
      width: Math.round(opts.crop.width),
      height: Math.round(opts.crop.height),
    });
  }

  if (opts.cleanup === 'signature') {
    base = base
      .grayscale()
      .linear(1.6, -50)
      .normalise();
  } else if (opts.cleanup === 'enhance') {
    base = base.normalise().sharpen();
  }

  const renderWithSize = async (w: number, h: number, quality: number): Promise<Buffer> => {
    let pipeline = base.clone();
    if (w > 0 && h > 0) {
      pipeline = pipeline.resize(w, h, {
        fit: opts.fit ?? 'fill',
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      });
    }
    pipeline = pipeline.withMetadata({ density: dpi });

    if (opts.format === 'jpg') {
      return pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
    }
    if (opts.format === 'webp') {
      return pipeline.webp({ quality }).toBuffer();
    }
    return pipeline.png({ compressionLevel: 9, palette: quality < 80 }).toBuffer();
  };

  const minBytes = (opts.minKB ?? 0) * 1024;
  const maxBytes = (opts.maxKB ?? 0) * 1024;

  let out = await renderWithSize(targetW, targetH, 90);

  // Shrink if above maxBytes
  if (maxBytes > 0 && out.length > maxBytes) {
    let low = 10;
    let high = 95;
    let best = out;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const candidate = await renderWithSize(targetW, targetH, mid);
      if (candidate.length <= maxBytes) {
        best = candidate;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    out = best;

    // If still above maxBytes, gently scale down dimensions
    if (out.length > maxBytes) {
      const meta = await sharp(out).metadata();
      let curW = targetW || meta.width || 800;
      let curH = targetH || meta.height || 800;
      for (let i = 0; i < 6 && out.length > maxBytes; i++) {
        curW = Math.max(32, Math.round(curW * 0.85));
        curH = Math.max(32, Math.round(curH * 0.85));
        out = await renderWithSize(curW, curH, 65);
      }
    }
  }

  // Increase if below minBytes
  if (minBytes > 0 && out.length < minBytes) {
    const highQ = await renderWithSize(targetW, targetH, 100);
    out = highQ.length >= out.length ? highQ : out;
    if (out.length < minBytes) {
      out = padBufferToMinBytes(out, minBytes);
    }
  }

  const finalMeta = await sharp(out).metadata();
  return {
    buffer: out,
    width: finalMeta.width ?? targetW,
    height: finalMeta.height ?? targetH,
    sizeBytes: out.length,
    format: opts.format,
  };
}
