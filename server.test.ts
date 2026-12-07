import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from './server';

test('email API accurately reports unconfigured status and refuses fake delivery', async () => {
  const savedEnv = {
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
  };
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.RESEND_API_KEY;

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const statusRes = await fetch(`${baseUrl}/api/email/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as { configured: boolean; provider: string | null };
    assert.equal(statusJson.configured, false);
    assert.equal(statusJson.provider, null);

    const sendRes = await fetch(`${baseUrl}/api/email/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: 'test@example.com',
        themeName: 'LANY',
        imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      }),
    });
    assert.equal(sendRes.status, 503);
    const sendJson = (await sendRes.json()) as { ok: boolean; configured: boolean };
    assert.equal(sendJson.ok, false);
    assert.equal(sendJson.configured, false);
  } finally {
    server.close();
    if (savedEnv.SMTP_HOST !== undefined) process.env.SMTP_HOST = savedEnv.SMTP_HOST;
    if (savedEnv.SMTP_USER !== undefined) process.env.SMTP_USER = savedEnv.SMTP_USER;
    if (savedEnv.SMTP_PASS !== undefined) process.env.SMTP_PASS = savedEnv.SMTP_PASS;
    if (savedEnv.RESEND_API_KEY !== undefined) process.env.RESEND_API_KEY = savedEnv.RESEND_API_KEY;
  }
});

test('asset acquisition enforces reusable open licenses, HTTPS host allowlist, and confined storage paths', async () => {
  const { isLicenseReusable, assertAllowedDownloadUrl, resolveConfinedPath } = await import(
    './src/server/assetAcquisition'
  );

  assert.equal(isLicenseReusable('CC BY-SA 4.0'), true);
  assert.equal(isLicenseReusable('Public domain'), true);
  assert.equal(isLicenseReusable('CC BY-NC 4.0'), false);
  assert.equal(isLicenseReusable('Fair use'), false);
  assert.equal(isLicenseReusable('All rights reserved'), false);

  assert.doesNotThrow(() =>
    assertAllowedDownloadUrl('https://upload.wikimedia.org/wikipedia/commons/example.png')
  );
  assert.throws(() => assertAllowedDownloadUrl('http://upload.wikimedia.org/a.png'));
  assert.throws(() => assertAllowedDownloadUrl('https://169.254.169.254/latest/meta-data'));
  assert.throws(() => assertAllowedDownloadUrl('https://evil.example.com/payload.png'));

  const confined = resolveConfinedPath('/tmp/flashframe-assets', 'ferrari', 'logo.png');
  assert.ok(confined.startsWith('/tmp/flashframe-assets/'));
});

test('assets manifest API returns ready theme assets and rejects invalid acquire targets', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const manifestRes = await fetch(`${baseUrl}/api/assets/manifest`);
    assert.equal(manifestRes.status, 200);
    const manifestJson = (await manifestRes.json()) as {
      assets: Record<string, { status: string; localUrl?: string }>;
    };
    assert.equal(manifestJson.assets['ferrari:logo']?.status, 'ready');
    assert.equal(manifestJson.assets['frieren:frieren']?.status, 'ready');
    assert.equal(manifestJson.assets['bruno-mars:vinyl']?.status, 'ready');

    const badAcquire = await fetch(`${baseUrl}/api/assets/acquire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeId: '../../etc/passwd' }),
    });
    assert.equal(badAcquire.status, 400);
  } finally {
    server.close();
  }
});

