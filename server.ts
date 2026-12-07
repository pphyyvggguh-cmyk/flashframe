import 'dotenv/config';
import express from 'express';
import nodemailer from 'nodemailer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireAssetsForThemes, readAssetManifest } from './src/server/assetAcquisition';
import type { ThemeId } from './src/types/photobooth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_ACQUIRE_TARGETS = new Set<string>([
  'all',
  'samples',
  'ferrari',
  'mercedes',
  'mclaren',
  'redbull',
  'frieren',
  'lany',
  'bruno-mars',
  'justin-bieber',
  'classic-photobooth',
  'polaroid',
  'vintage-film',
  'minimal-editorial',
  'scrapbook',
  'romantic-scrapbook',
  'retro-magazine',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/;

function getEmailProviderConfig() {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpPort = Number(process.env.SMTP_PORT || '587');
  const smtpSecure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser;

  if (smtpHost && smtpUser && smtpPass && smtpFrom) {
    return {
      configured: true as const,
      provider: 'smtp' as const,
      smtp: {
        host: smtpHost,
        port: Number.isFinite(smtpPort) ? smtpPort : 587,
        secure: smtpSecure,
        user: smtpUser,
        pass: smtpPass,
        from: smtpFrom,
      },
    };
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const resendFrom = process.env.RESEND_FROM?.trim();
  if (resendApiKey && resendFrom) {
    return {
      configured: true as const,
      provider: 'resend' as const,
      resend: {
        apiKey: resendApiKey,
        from: resendFrom,
      },
    };
  }

  return {
    configured: false as const,
    provider: null,
  };
}

function sanitizeHeaderText(input: unknown, maxLength: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLength);
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'flashframe' });
  });

  app.get('/api/assets/manifest', async (_req, res) => {
    try {
      const manifest = await readAssetManifest();
      res.json(manifest);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load asset manifest',
      });
    }
  });

  app.post('/api/assets/acquire', async (req, res) => {
    const rawTarget = typeof req.body?.themeId === 'string' ? req.body.themeId.trim() : 'all';
    if (!VALID_ACQUIRE_TARGETS.has(rawTarget)) {
      res.status(400).json({ error: 'Invalid theme acquisition target' });
      return;
    }
    const forceRefresh = Boolean(req.body?.forceRefresh);
    try {
      const manifest = await acquireAssetsForThemes({
        themeId: rawTarget as ThemeId | 'samples' | 'all',
        forceRefresh,
      });
      res.json({ ok: true, manifest });
    } catch (error) {
      res.status(502).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Asset acquisition failed',
      });
    }
  });

  app.get('/api/email/status', (_req, res) => {
    const config = getEmailProviderConfig();
    res.json({
      configured: config.configured,
      provider: config.provider,
    });
  });

  app.post('/api/email/send', async (req, res) => {
    const config = getEmailProviderConfig();
    if (!config.configured) {
      res.status(503).json({
        ok: false,
        configured: false,
        error:
          'Email delivery is not configured on this server. Set SMTP (SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM) or Resend (RESEND_API_KEY, RESEND_FROM) environment variables, or use PNG/JPG/PDF download instead.',
      });
      return;
    }

    const to = sanitizeHeaderText(req.body?.to, 254);
    const themeName = sanitizeHeaderText(req.body?.themeName, 80) || 'FLASHFRAME Print';
    const formatLabel = sanitizeHeaderText(req.body?.formatLabel, 40) || 'HD Print';
    const customNote = sanitizeHeaderText(req.body?.note, 400);
    const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';

    if (!EMAIL_REGEX.test(to)) {
      res.status(400).json({
        ok: false,
        configured: true,
        error: 'Please enter a valid recipient email address.',
      });
      return;
    }

    const match = IMAGE_DATA_URL_REGEX.exec(imageDataUrl);
    if (!match) {
      res.status(400).json({
        ok: false,
        configured: true,
        error: 'Invalid or missing photobooth image attachment.',
      });
      return;
    }

    const mimeSubtype = match[1];
    const base64Body = match[2];
    const extension = mimeSubtype === 'png' ? 'png' : 'jpg';
    const filename = `flashframe-${themeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${extension}`;

    const subject = `Your FLASHFRAME Photobooth Print — ${themeName}`;
    const textBody = [
      'Here is your finished FLASHFRAME photobooth design.',
      `Theme: ${themeName}`,
      `Format: ${formatLabel}`,
      customNote ? `Note: ${customNote}` : '',
      '',
      'Captured with FLASHFRAME — Capture. Create. Keep Forever.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (config.provider === 'smtp') {
        const transporter = nodemailer.createTransport({
          host: config.smtp.host,
          port: config.smtp.port,
          secure: config.smtp.secure,
          auth: {
            user: config.smtp.user,
            pass: config.smtp.pass,
          },
        });

        await transporter.sendMail({
          from: config.smtp.from,
          to,
          subject,
          text: textBody,
          attachments: [
            {
              filename,
              content: Buffer.from(base64Body, 'base64'),
              contentType: `image/${mimeSubtype}`,
            },
          ],
        });

        res.json({ ok: true, configured: true, provider: 'smtp', recipient: to });
        return;
      }

      if (config.provider === 'resend') {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.resend.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: config.resend.from,
            to: [to],
            subject,
            text: textBody,
            attachments: [
              {
                filename,
                content: base64Body,
              },
            ],
          }),
        });

        if (!response.ok) {
          const errPayload = await response.text();
          res.status(502).json({
            ok: false,
            configured: true,
            error: `Email provider rejected delivery (${response.status}): ${errPayload.slice(0, 180)}`,
          });
          return;
        }

        res.json({ ok: true, configured: true, provider: 'resend', recipient: to });
        return;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown mail transport error';
      res.status(502).json({
        ok: false,
        configured: true,
        error: `Could not deliver email: ${message}`,
      });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT || '3000');

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`FLASHFRAME studio server running on http://0.0.0.0:${port}`);
    // Automatically discover and cache any missing theme assets in the background
    acquireAssetsForThemes({ themeId: 'all', forceRefresh: false }).catch((err) => {
      console.warn('Background asset auto-acquisition warning:', err instanceof Error ? err.message : err);
    });
  });
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('Failed to start FLASHFRAME server:', err);
    process.exit(1);
  });
}
