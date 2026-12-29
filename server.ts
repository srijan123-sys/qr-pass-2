import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import Stripe from 'stripe';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

const ALLOWED_CURRENCIES = new Set(['USD', 'INR', 'EUR', 'GBP']);
const ALLOWED_CADENCES = new Set(['one_time', 'monthly']);
const ALLOWED_GATEWAYS = new Set(['stripe', 'razorpay', 'sandbox']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Ephemeral in-memory signing key for sandbox payment verification
const SANDBOX_SIGNING_SECRET = crypto.randomBytes(32);

interface SandboxIntentRecord {
  intentId: string;
  amount: number;
  currency: string;
  cadence: string;
  cause: string;
  donorName: string;
  donorEmail: string;
  message: string;
  isAnonymous: boolean;
  expiresAt: number;
  used: boolean;
}

const sandboxIntents = new Map<string, SandboxIntentRecord>();

function pruneExpiredIntents(): void {
  const now = Date.now();
  for (const [key, rec] of sandboxIntents.entries()) {
    if (rec.expiresAt < now) {
      sandboxIntents.delete(key);
    }
  }
}

function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return new Stripe(secretKey);
}

function getRazorpayConfig(): { keyId: string; keySecret: string } | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

function resolveBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fall back to request host
    }
  }
  const proto = req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function signPayload(payload: string): string {
  return crypto
    .createHmac('sha256', SANDBOX_SIGNING_SECRET)
    .update(payload)
    .digest('hex');
}

function safeCompareHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function generateReceiptNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RCP-${datePart}-${randPart}`;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  // Payment gateway capability status (no secrets returned)
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
    );
    res.json({
      stripeConfigured,
      razorpayConfigured,
      sandboxAvailable: true,
      mode: stripeConfigured || razorpayConfigured ? 'live' : 'sandbox',
    });
  });

  // Create payment checkout session / order / signed sandbox intent
  app.post('/api/payments/create-checkout', async (req: Request, res: Response) => {
    try {
      pruneExpiredIntents();

      const body = req.body as Record<string, unknown>;
      const rawAmount = Number(body.amount);
      const currency = sanitizeText(body.currency, 8).toUpperCase();
      const cadence = sanitizeText(body.cadence, 20);
      const gateway = sanitizeText(body.gateway, 20);
      const cause = sanitizeText(body.cause, 80) || 'QR Pass Infrastructure';
      const donorName = sanitizeText(body.donorName, 100);
      const donorEmail = sanitizeText(body.donorEmail, 150);
      const message = sanitizeText(body.message, 240);
      const isAnonymous = Boolean(body.isAnonymous);

      if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 100000) {
        res.status(400).json({ error: 'Donation amount must be between 1 and 100,000.' });
        return;
      }
      const amount = Math.round(rawAmount * 100) / 100;

      if (!ALLOWED_CURRENCIES.has(currency)) {
        res.status(400).json({ error: 'Unsupported currency selected.' });
        return;
      }
      if (!ALLOWED_CADENCES.has(cadence)) {
        res.status(400).json({ error: 'Invalid donation cadence.' });
        return;
      }
      if (!ALLOWED_GATEWAYS.has(gateway)) {
        res.status(400).json({ error: 'Unsupported payment gateway.' });
        return;
      }
      if (donorName.length < 1) {
        res.status(400).json({ error: 'Please provide your name for the receipt.' });
        return;
      }
      if (!EMAIL_REGEX.test(donorEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address for the receipt.' });
        return;
      }

      const unitAmount = Math.round(amount * 100);

      // 1. Live Stripe Checkout Session
      if (gateway === 'stripe') {
        const stripe = getStripeClient();
        if (stripe) {
          const baseUrl = resolveBaseUrl(req);
          const session = await stripe.checkout.sessions.create({
            mode: cadence === 'monthly' ? 'subscription' : 'payment',
            customer_email: donorEmail,
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency: currency.toLowerCase(),
                  unit_amount: unitAmount,
                  ...(cadence === 'monthly' ? { recurring: { interval: 'month' } } : {}),
                  product_data: {
                    name: `QR Pass Donation — ${cause}`,
                    description:
                      cadence === 'monthly'
                        ? 'Monthly recurring contribution supporting QR Pass operations'
                        : 'One-time contribution supporting QR Pass operations',
                  },
                },
              },
            ],
            metadata: {
              donorName,
              cause,
              cadence,
              isAnonymous: String(isAnonymous),
              message: message.slice(0, 200),
            },
            success_url: `${baseUrl}/?view=donate&stripe_session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${baseUrl}/?view=donate&payment=cancelled`,
          });

          res.json({
            provider: 'stripe',
            mode: 'live',
            sessionId: session.id,
            checkoutUrl: session.url,
          });
          return;
        }
      }

      // 2. Live Razorpay Order Creation
      if (gateway === 'razorpay') {
        const rzp = getRazorpayConfig();
        if (rzp) {
          const authHeader = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');
          const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authHeader}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              amount: unitAmount,
              currency,
              receipt: generateReceiptNumber(),
              notes: {
                donorName,
                donorEmail,
                cause,
                cadence,
              },
            }),
          });

          if (!orderRes.ok) {
            const errText = await orderRes.text();
            res.status(502).json({
              error: `Razorpay order creation failed (${orderRes.status}). ${errText.slice(0, 120)}`,
            });
            return;
          }

          const orderData = (await orderRes.json()) as { id: string; amount: number; currency: string };
          res.json({
            provider: 'razorpay',
            mode: 'live',
            orderId: orderData.id,
            keyId: rzp.keyId,
            amount: orderData.amount,
            currency: orderData.currency,
          });
          return;
        }
      }

      // 3. Server-Signed Sandbox Gateway Intent (when live credentials are not yet configured)
      const intentId = `pi_sbx_${crypto.randomBytes(8).toString('hex')}`;
      const expiresAt = Date.now() + 15 * 60 * 1000;
      const record: SandboxIntentRecord = {
        intentId,
        amount,
        currency,
        cadence,
        cause,
        donorName,
        donorEmail,
        message,
        isAnonymous,
        expiresAt,
        used: false,
      };
      sandboxIntents.set(intentId, record);

      const signature = signPayload(`${intentId}:${amount}:${currency}:${donorEmail}:${expiresAt}`);

      res.json({
        provider: 'sandbox',
        requestedGateway: gateway,
        mode: 'sandbox',
        intentId,
        signature,
        expiresAt,
        amount,
        currency,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to initialize payment checkout.';
      res.status(500).json({ error: msg });
    }
  });

  // Verify completed checkout and issue canonical receipt
  app.post('/api/payments/verify', async (req: Request, res: Response) => {
    try {
      pruneExpiredIntents();
      const body = req.body as Record<string, unknown>;
      const provider = sanitizeText(body.provider, 20);

      if (provider === 'stripe') {
        const stripe = getStripeClient();
        const sessionId = sanitizeText(body.sessionId, 120);
        if (!stripe || !sessionId) {
          res.status(400).json({ error: 'Stripe verification requires an active session ID.' });
          return;
        }
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (session.payment_status !== 'paid') {
          res.status(402).json({ error: 'Stripe payment has not been settled yet.' });
          return;
        }
        const amountMajor = (session.amount_total ?? 0) / 100;
        const currency = (session.currency || 'usd').toUpperCase();
        const meta = session.metadata || {};
        res.json({
          verified: true,
          gateway: 'stripe',
          transactionId: String(session.payment_intent || session.id).replace(/[^a-zA-Z0-9_-]/g, '_'),
          receiptNumber: generateReceiptNumber(),
          amount: amountMajor,
          currency,
          cadence: meta.cadence === 'monthly' ? 'monthly' : 'one_time',
          cause: meta.cause || 'QR Pass Infrastructure',
          donorName: meta.donorName || session.customer_details?.name || 'Supporter',
          donorEmail: session.customer_details?.email || session.customer_email || '',
          message: meta.message || '',
          isAnonymous: meta.isAnonymous === 'true',
          verifiedAt: new Date().toISOString(),
        });
        return;
      }

      if (provider === 'razorpay') {
        const rzp = getRazorpayConfig();
        const orderId = sanitizeText(body.razorpayOrderId, 120);
        const paymentId = sanitizeText(body.razorpayPaymentId, 120);
        const signature = sanitizeText(body.razorpaySignature, 160);
        if (!rzp || !orderId || !paymentId || !signature) {
          res.status(400).json({ error: 'Incomplete Razorpay verification payload.' });
          return;
        }
        const expectedSig = crypto
          .createHmac('sha256', rzp.keySecret)
          .update(`${orderId}|${paymentId}`)
          .digest('hex');
        if (!safeCompareHex(expectedSig, signature)) {
          res.status(403).json({ error: 'Razorpay payment signature verification failed.' });
          return;
        }
        res.json({
          verified: true,
          gateway: 'razorpay',
          transactionId: paymentId.replace(/[^a-zA-Z0-9_-]/g, '_'),
          receiptNumber: generateReceiptNumber(),
          verifiedAt: new Date().toISOString(),
        });
        return;
      }

      if (provider === 'sandbox') {
        const intentId = sanitizeText(body.intentId, 80);
        const signature = sanitizeText(body.signature, 160);
        const paymentMethod = sanitizeText(body.paymentMethod, 30) || 'card';
        const record = sandboxIntents.get(intentId);

        if (!record) {
          res.status(404).json({ error: 'Checkout session expired or not found. Please try again.' });
          return;
        }
        if (record.used) {
          res.status(409).json({ error: 'This checkout session has already been completed.' });
          return;
        }
        const expectedSig = signPayload(
          `${record.intentId}:${record.amount}:${record.currency}:${record.donorEmail}:${record.expiresAt}`
        );
        if (!safeCompareHex(expectedSig, signature)) {
          res.status(403).json({ error: 'Invalid checkout session signature.' });
          return;
        }

        record.used = true;
        const receiptNumber = generateReceiptNumber();

        res.json({
          verified: true,
          gateway: 'sandbox',
          paymentMethod,
          transactionId: record.intentId,
          receiptNumber,
          amount: record.amount,
          currency: record.currency,
          cadence: record.cadence,
          cause: record.cause,
          donorName: record.donorName,
          donorEmail: record.donorEmail,
          message: record.message,
          isAnonymous: record.isAnonymous,
          verifiedAt: new Date().toISOString(),
        });
        return;
      }

      res.status(400).json({ error: 'Unsupported payment verification provider.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Payment verification error.';
      res.status(500).json({ error: msg });
    }
  });

  // Mount Vite middleware in development, or static dist bundle in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QR Pass server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
