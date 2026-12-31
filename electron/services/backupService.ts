import fs from 'fs';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import archiver from 'archiver';
import AdmZip from 'adm-zip';
import { shell } from 'electron';
import { google } from 'googleapis';
import type { GoogleDriveConfig } from '../../src/types/vault';

const MAGIC = Buffer.from('EVAULT1', 'utf-8'); // 7 bytes

function encryptBuffer(plain: Buffer, password: string): Buffer {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, salt, iv, tag, encrypted]);
}

function decryptBuffer(data: Buffer, password: string): Buffer {
  const salt = data.subarray(7, 23);
  const iv = data.subarray(23, 35);
  const tag = data.subarray(35, 51);
  const encrypted = data.subarray(51);
  const key = crypto.scryptSync(password, salt, 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

export async function exportVaultZip(
  vaultRoot: string,
  outputPath: string,
  password?: string
): Promise<{ path: string; sizeBytes: number; encrypted: boolean }> {
  const zipBuffer = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const archive = archiver('zip', { zlib: { level: 9 } });

    archive.on('data', (chunk: Buffer) => chunks.push(chunk));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.on('error', reject);

    const vaultJson = path.join(vaultRoot, 'vault.json');
    if (fs.existsSync(vaultJson)) {
      archive.file(vaultJson, { name: 'vault.json' });
    }
    const filesDir = path.join(vaultRoot, 'files');
    if (fs.existsSync(filesDir)) {
      archive.directory(filesDir, 'files');
    }
    archive.finalize();
  });

  const finalBuf = password ? encryptBuffer(zipBuffer, password) : zipBuffer;
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, finalBuf);

  return {
    path: outputPath,
    sizeBytes: finalBuf.length,
    encrypted: Boolean(password),
  };
}

export function importVaultZip(
  inputPath: string,
  vaultRoot: string,
  password?: string
): { restored: boolean } {
  let raw: Buffer = fs.readFileSync(inputPath);
  if (raw.subarray(0, MAGIC.length).equals(MAGIC)) {
    if (!password) {
      throw new Error('This backup is encrypted. Please enter the backup password.');
    }
    try {
      raw = decryptBuffer(raw, password);
    } catch {
      throw new Error('Incorrect backup password or corrupted backup file.');
    }
  }

  const zip = new AdmZip(raw);
  fs.mkdirSync(vaultRoot, { recursive: true });
  zip.extractAllTo(vaultRoot, true);
  return { restored: true };
}

export async function uploadToGoogleDrive(
  filePath: string,
  config: GoogleDriveConfig
): Promise<{ fileId: string; name: string }> {
  if (!config.clientId || !config.clientSecret || !config.refreshToken) {
    throw new Error('Google Drive OAuth credentials (Client ID, Secret, Refresh Token) are required.');
  }

  const oauth2Client = new google.auth.OAuth2(
    config.clientId,
    config.clientSecret,
    'http://localhost'
  );
  oauth2Client.setCredentials({ refresh_token: config.refreshToken });

  const drive = google.drive({ version: 'v3', auth: oauth2Client });
  const fileName = path.basename(filePath);

  const res = await drive.files.create({
    requestBody: {
      name: fileName,
      mimeType: 'application/zip',
    },
    media: {
      mimeType: 'application/zip',
      body: fs.createReadStream(filePath),
    },
    fields: 'id, name',
  });

  return {
    fileId: res.data.id ?? '',
    name: res.data.name ?? fileName,
  };
}

export async function signInWithGoogle(
  clientId: string,
  clientSecret: string
): Promise<{ refreshToken: string }> {
  if (!clientId || !clientSecret) {
    throw new Error('Please enter your Google OAuth Client ID and Client Secret first.');
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        if (!req.url || !req.url.startsWith('/oauth2callback')) {
          res.writeHead(404);
          res.end();
          return;
        }

        const address = server.address();
        const port = typeof address === 'object' && address ? address.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
        const url = new URL(req.url, `http://127.0.0.1:${port}`);
        const code = url.searchParams.get('code');
        const error = url.searchParams.get('error');

        if (error || !code) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<h2>Google Sign-In cancelled or failed.</h2><p>You can close this tab.</p>');
          server.close();
          reject(new Error(error ? `Google OAuth error: ${error}` : 'No authorization code received.'));
          return;
        }

        const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
        const { tokens } = await oauth2Client.getToken(code);

        if (!tokens.refresh_token) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<h2>No refresh token received.</h2><p>Please revoke app access in your Google Account and try again.</p>');
          server.close();
          reject(new Error('No refresh token returned by Google.'));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<h2>Signed in to Google Drive!</h2><p>You can close this tab and return to ExamVault.</p>');
        server.close();
        resolve({ refreshToken: tokens.refresh_token });
      } catch (err) {
        server.close();
        reject(err);
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
      const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
      const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: ['https://www.googleapis.com/auth/drive.file'],
      });
      shell.openExternal(authUrl);
    });

    server.on('error', (err) => reject(err));
  });
}
