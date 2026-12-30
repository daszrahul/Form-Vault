import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';

export interface PdfOptions {
  minKB?: number;
  maxKB?: number;
}

export async function imagesToPdf(
  imageBuffers: Buffer[],
  opts: PdfOptions = {}
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();

  for (const imgBuf of imageBuffers) {
    // If input is already a PDF, load & re-save (with optional minKB padding)
    if (Buffer.from(imgBuf).subarray(0, 1024).toString('latin1').includes('%PDF')) {
      const existing = await PDFDocument.load(imgBuf, { ignoreEncryption: true });
      let outBytes = Buffer.from(await existing.save({ useObjectStreams: true }));
      const minBytes = (opts.minKB ?? 0) * 1024;
      if (minBytes > 0 && outBytes.length < minBytes) {
        const padLen = minBytes - outBytes.length;
        const comment = Buffer.from('\n% ' + '0'.repeat(Math.max(0, padLen - 3)), 'utf-8');
        outBytes = Buffer.concat([outBytes, comment]);
      }
      return outBytes;
    }

    // Normalize to JPEG (or PNG) via sharp so any format works cleanly
    const jpegBuf = await sharp(imgBuf)
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: opts.maxKB ? 75 : 88 })
      .toBuffer();

    const embedded = await pdfDoc.embedJpg(jpegBuf);
    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
  }

  let bytes = Buffer.from(await pdfDoc.save());

  const minBytes = (opts.minKB ?? 0) * 1024;
  if (minBytes > 0 && bytes.length < minBytes) {
    const padLen = minBytes - bytes.length;
    const comment = Buffer.from('\n% ' + '0'.repeat(Math.max(0, padLen - 3)), 'utf-8');
    bytes = Buffer.concat([bytes, comment]);
  }

  return bytes;
}
