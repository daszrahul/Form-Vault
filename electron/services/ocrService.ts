import { createWorker } from 'tesseract.js';

export interface ParsedDocFields {
  rollNumber?: string;
  certificateNumber?: string;
  yearOfPassing?: string;
  percentage?: string;
  rawText: string;
}

export function parseFieldsFromText(text: string): ParsedDocFields {
  const rollMatch = text.match(
    /(?:roll\s*(?:no|number)?|reg(?:istration)?\s*no\.?)\s*[:.\-\r\n]*\s*([A-Z0-9/-]{4,20})/i
  );
  const certMatch = text.match(
    /(?:cert(?:ificate)?\s*(?:no|number)?|s[li]\.?\s*no\.?|sr\.?\s*no\.?|s\.?\s*no\.?|serial\s*no\.?)\s*[:.\-\r\n]*\s*([A-Z0-9/-]{4,20})/i
  );
  const yearMatch = text.match(/\b(19\d{2}|20[0-3]\d)\b/);
  const pctMatch = text.match(/(\d{2}(?:\.\d{1,2})?)\s*%/);

  return {
    rollNumber: rollMatch?.[1]?.trim(),
    certificateNumber: certMatch?.[1]?.trim(),
    yearOfPassing: yearMatch?.[1],
    percentage: pctMatch?.[1],
    rawText: text,
  };
}

export async function extractFieldsFromImage(buffer: Buffer): Promise<ParsedDocFields> {
  const worker = await createWorker('eng');
  try {
    const {
      data: { text },
    } = await worker.recognize(buffer);
    return parseFieldsFromText(text);
  } finally {
    await worker.terminate();
  }
}
