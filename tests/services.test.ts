import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { toPixels, processImage } from '../electron/services/imageProcessor';
import { imagesToPdf } from '../electron/services/pdfProcessor';
import { VaultStore, createEmptyProfile } from '../electron/services/vaultStore';
import { exportVaultZip, importVaultZip } from '../electron/services/backupService';

describe('ExamVault Core Services', () => {
  it('converts cm and mm to pixels using DPI', () => {
    expect(toPixels(350, 'px', 200)).toBe(350);
    expect(toPixels(3.5, 'cm', 200)).toBe(Math.round((3.5 / 2.54) * 200));
    expect(toPixels(25.4, 'mm', 300)).toBe(300);
  });

  it('shrinks and increases image size to target KB range', async () => {
    const sampleImg = await sharp({
      create: {
        width: 800,
        height: 800,
        channels: 3,
        background: { r: 60, g: 120, b: 200 },
      },
    })
      .jpeg({ quality: 95 })
      .toBuffer();

    const shrunk = await processImage(sampleImg, {
      format: 'jpg',
      width: 200,
      height: 200,
      unit: 'px',
      maxKB: 25,
    });
    expect(shrunk.sizeBytes).toBeLessThanOrEqual(25 * 1024);
    expect(shrunk.width).toBe(200);

    const increased = await processImage(shrunk.buffer, {
      format: 'jpg',
      width: 200,
      height: 200,
      unit: 'px',
      minKB: 60,
    });
    expect(increased.sizeBytes).toBeGreaterThanOrEqual(60 * 1024);
  });

  it('creates PDF from image and respects minKB', async () => {
    const img = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .png()
      .toBuffer();

    const pdf = await imagesToPdf([img], { minKB: 50 });
    expect(pdf.length).toBeGreaterThanOrEqual(50 * 1024);
    expect(pdf.subarray(0, 4).toString('utf-8')).toBe('%PDF');
  });

  it('exports and imports encrypted vault zip identically', async () => {
    const tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-src-'));
    const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-dst-'));
    const zipPath = path.join(os.tmpdir(), `ev-backup-${Date.now()}.zip`);

    const store = new VaultStore(tmp1);
    const data = store.load();
    const profile = createEmptyProfile('Rahul');
    profile.personal.fullName = 'Rahul Das';
    data.profiles[profile.id] = profile;
    store.save(data);
    store.saveFile(profile.id, 'photo.jpg', Buffer.from('fake-jpg'), 'image/jpeg');

    const exp = await exportVaultZip(tmp1, zipPath, 'secret123');
    expect(exp.encrypted).toBe(true);

    importVaultZip(zipPath, tmp2, 'secret123');
    const restoredStore = new VaultStore(tmp2);
    const restored = restoredStore.load();
    expect(restored.profiles[profile.id].personal.fullName).toBe('Rahul Das');
    expect(Object.keys(restored.profiles[profile.id].files).length).toBe(1);

    fs.rmSync(tmp1, { recursive: true, force: true });
    fs.rmSync(tmp2, { recursive: true, force: true });
    fs.unlinkSync(zipPath);
  });
});
