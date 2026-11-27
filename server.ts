import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, {type NextFunction, type Request, type Response} from 'express';
import nodemailer from 'nodemailer';

type UserRole = 'r' | 'h' | 'a';
type KycStatus = 'none' | 'pending' | 'approved' | 'rejected';

interface UserTokenPayload {
  email: string;
  role: UserRole;
  exp: number;
}

interface KycRecord {
  status: Exclude<KycStatus, 'none'>;
  ts: number;
  mode: 'video' | 'demo';
  snapshot?: string;
  videoData?: string;
  challenges?: string[];
  reviewedAt?: number;
  reviewedBy?: string;
  reviewNote?: string;
}

interface AdminCredential {
  email: string;
  salt: string;
  hash: string;
}

interface OtpRecord {
  email: string;
  salt: string;
  hash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

interface StoredListing {
  id: string;
  owner: string;
  title: string;
  area: string;
  rent: number;
  dep: number;
  lock: number;
  extras: string;
  desc: string;
  score: number;
  kyc: boolean;
  photos: string[];
  createdAt: number;
}

interface StoredReport {
  id: string;
  type: 'scam' | 'good';
  area: string;
  flags: string[];
  txt: string;
  listingId?: string;
  listingTitle?: string;
  status?: 'open' | 'removed' | 'dismissed';
  createdAt: number;
}

interface PersistedStore {
  adminCred?: AdminCredential;
  kyc: Record<string, KycRecord>;
  listings: StoredListing[];
  removedSeedIds?: string[];
  reports: StoredReport[];
}

interface AuthedRequest extends Request {
  user?: UserTokenPayload;
}

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const GMAIL_USER = (process.env.GMAIL_USER || 'aloneanimates@gmail.com').trim();
const GMAIL_APP_PASSWORD = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
const ENV_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const ENV_ADMIN_EMAILS = (process.env.ADMIN_EMAIL || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

function isAllowedAdminEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (ENV_ADMIN_EMAILS.length > 0) {
    return ENV_ADMIN_EMAILS.includes(clean);
  }
  if (adminCredStore?.email) {
    return adminCredStore.email.toLowerCase() === clean;
  }
  return true;
}

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'listing-guard-data')
  : path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const otpStore = new Map<string, OtpRecord>();
const kycStore = new Map<string, KycRecord>();
const listingsStore: StoredListing[] = [];
const removedSeedIds = new Set<string>();
const reportsStore: StoredReport[] = [];
let adminCredStore: AdminCredential | null = null;

function loadStoreFromDisk(): void {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedStore>;
    if (parsed.adminCred && parsed.adminCred.salt && parsed.adminCred.hash) {
      adminCredStore = parsed.adminCred;
    }
    if (parsed.kyc && typeof parsed.kyc === 'object') {
      for (const [email, rec] of Object.entries(parsed.kyc)) {
        if (rec && typeof rec.status === 'string') {
          kycStore.set(email, rec);
        }
      }
    }
    if (Array.isArray(parsed.listings)) {
      listingsStore.push(...parsed.listings.slice(0, 50));
    }
    if (Array.isArray(parsed.removedSeedIds)) {
      for (const id of parsed.removedSeedIds) {
        if (typeof id === 'string') removedSeedIds.add(id);
      }
    }
    if (Array.isArray(parsed.reports)) {
      reportsStore.push(...parsed.reports.slice(0, 40));
    }
  } catch (err) {
    console.error(
      'Failed to load store.json:',
      err instanceof Error ? err.message : 'Unknown error',
    );
  }
}

function saveStoreToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, {recursive: true});
    }
    const payload: PersistedStore = {
      adminCred: adminCredStore || undefined,
      kyc: Object.fromEntries(kycStore.entries()),
      listings: listingsStore.slice(0, 50),
      removedSeedIds: Array.from(removedSeedIds),
      reports: reportsStore.slice(0, 40),
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {
    console.error(
      'Failed to save store.json:',
      err instanceof Error ? err.message : 'Unknown error',
    );
  }
}

loadStoreFromDisk();

function hashOtp(otp: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function verifyPasscode(passcode: string, salt: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashPasscode(passcode, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function signToken(payload: UserTokenPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): UserTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8'),
    ) as UserTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function signOtpChallenge(email: string, salt: string, hash: string, expiresAt: number): string {
  const data = Buffer.from(
    JSON.stringify({email, salt, hash, expiresAt}),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`otp:${data}`)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifyOtpChallenge(
  otpToken: string,
): {email: string; salt: string; hash: string; expiresAt: number} | null {
  const parts = otpToken.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`otp:${data}`)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as {
      email?: string;
      salt?: string;
      hash?: string;
      expiresAt?: number;
    };
    if (
      !parsed.email ||
      !parsed.salt ||
      !parsed.hash ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    return {
      email: parsed.email,
      salt: parsed.salt,
      hash: parsed.hash,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

function maskPII(input: string): string {
  let out = input;
  out = out.replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, '[ID masked]');
  out = out.replace(/\+?\d[\d\s-]{8,}\d/g, '[phone masked]');
  out = out.replace(/[\w.+-]+@[\w.-]+/g, '[email/UPI masked]');
  out = out.replace(/\b(Mr|Mrs|Ms|Shri|Smt|Dr)\.?\s+[A-Z][a-z]+/g, '[name masked]');
  return out;
}

function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  const token = auth.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({error: 'Invalid or expired session.'});
    return;
  }
  req.user = payload;
  next();
}

function adminMiddleware(req: AuthedRequest, res: Response, next: NextFunction): void {
  authMiddleware(req, res, () => {
    if (req.user?.role !== 'a') {
      res.status(403).json({error: 'Admin access required.'});
      return;
    }
    next();
  });
}

function buildUserResponse(user: UserTokenPayload) {
  const kyc = user.role === 'h' && user.email ? kycStore.get(user.email) : undefined;
  return {
    email: user.email,
    role: user.role,
    kyc: kyc || null,
  };
}

async function sendOtpEmail(toEmail: string, code: string): Promise<{sent: boolean}> {
  if (!GMAIL_APP_PASSWORD) {
    return {sent: false};
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: GMAIL_USER,
      pass: GMAIL_APP_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: `"Listing Guard" <${GMAIL_USER}>`,
    to: toEmail,
    subject: 'Your Listing Guard verification code',
    text: `Your Listing Guard one-time login code is: ${code}\n\nThis code is valid for 5 minutes. If you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:16px;background:#ffffff;color:#10142b">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px">
          <span style="display:inline-block;width:32px;height:32px;line-height:32px;text-align:center;border-radius:10px;background:#5b4bff;color:#fff;font-size:18px">🛡</span>
          <strong style="font-size:18px">Listing Guard</strong>
        </div>
        <h2 style="margin:0 0 8px;font-size:20px">Your one-time login code</h2>
        <p style="margin:0 0 20px;color:#585f7e;font-size:14px">Enter this 6-digit code in Listing Guard to verify your email address:</p>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:8px;padding:16px 20px;background:#f3f4ff;color:#5b4bff;border-radius:12px;text-align:center;margin-bottom:20px">
          ${code}
        </div>
        <p style="margin:0;color:#585f7e;font-size:12px">This code expires in 5 minutes and can only be used once. Never share your OTP with anyone.</p>
      </div>
    `,
  });

  return {sent: true};
}

export const app = express();
const jsonParser = express.json({limit: '8mb'});
app.use((req, res, next) => {
  if (req.body !== undefined) {
    next();
    return;
  }
  jsonParser(req, res, next);
});

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      emailConfigured: Boolean(GMAIL_APP_PASSWORD),
    });
  });

  // ===== Renter / Host OTP Authentication =====
  app.post('/api/auth/send-otp', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = req.body?.role === 'h' ? 'h' : 'r';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({error: 'Enter a valid email address.'});
      return;
    }

    const existing = otpStore.get(email);
    const now = Date.now();
    if (existing && now - existing.lastSentAt < 25_000) {
      const waitSec = Math.ceil((25_000 - (now - existing.lastSentAt)) / 1000);
      res.status(429).json({error: `Please wait ${waitSec}s before requesting a new code.`});
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashOtp(code, salt);
    const expiresAt = now + 5 * 60_000;
    otpStore.set(email, {
      email,
      salt,
      hash,
      expiresAt,
      attempts: 0,
      lastSentAt: now,
    });
    const otpToken = signOtpChallenge(email, salt, hash, expiresAt);
    void role;

    try {
      const result = await sendOtpEmail(email, code);
      if (result.sent) {
        res.json({
          ok: true,
          delivery: 'email',
          otpToken,
        });
        return;
      }

      res.json({
        ok: true,
        delivery: 'demo',
        demoCode: code,
        otpToken,
      });
    } catch (err) {
      console.error(
        'Failed to send OTP email:',
        err instanceof Error ? err.message : 'Unknown error',
      );
      res.status(502).json({
        error: 'Could not send verification email right now. Please try again shortly.',
      });
    }
  });

  app.post('/api/auth/verify-otp', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';
    const otpToken = typeof req.body?.otpToken === 'string' ? req.body.otpToken : '';
    const role: 'r' | 'h' = req.body?.role === 'h' ? 'h' : 'r';

    if (!email || code.length !== 6) {
      res.status(400).json({error: 'Enter all 6 digits.'});
      return;
    }

    let rec = otpStore.get(email);
    if (!rec && otpToken) {
      const signed = verifyOtpChallenge(otpToken);
      if (signed && signed.email === email) {
        rec = {
          email: signed.email,
          salt: signed.salt,
          hash: signed.hash,
          expiresAt: signed.expiresAt,
          attempts: 0,
          lastSentAt: Date.now(),
        };
        otpStore.set(email, rec);
      }
    }

    if (!rec || Date.now() > rec.expiresAt) {
      otpStore.delete(email);
      res.status(400).json({error: 'Code expired. Request a new one.'});
      return;
    }

    if (rec.attempts >= 3) {
      otpStore.delete(email);
      res.status(429).json({error: 'Too many attempts. Request a new code.'});
      return;
    }

    const candidateHash = hashOtp(code, rec.salt);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(rec.hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      rec.attempts += 1;
      const left = Math.max(0, 3 - rec.attempts);
      res.status(401).json({
        error:
          left > 0
            ? `Incorrect code. Attempts left: ${left}`
            : 'Too many attempts. Request a new code.',
        attemptsLeft: left,
      });
      return;
    }

    otpStore.delete(email);
    const payload: UserTokenPayload = {
      email,
      role,
      exp: Date.now() + 24 * 60 * 60_000,
    };
    const token = signToken(payload);
    res.json({
      ok: true,
      token,
      user: buildUserResponse(payload),
    });
  });

  // ===== Admin Bootstrap & Login =====
  app.get('/api/admin/bootstrap-status', (_req, res) => {
    res.json({
      configured: Boolean(ENV_ADMIN_PASSCODE || adminCredStore),
      usingEnvSecret: Boolean(ENV_ADMIN_PASSCODE),
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    if (ENV_ADMIN_PASSCODE || adminCredStore) {
      res.status(409).json({error: 'Admin passcode is already configured.'});
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({error: 'Enter a valid admin email address.'});
      return;
    }
    if (ENV_ADMIN_EMAILS.length > 0 && !ENV_ADMIN_EMAILS.includes(email)) {
      res.status(403).json({error: 'This email is not authorized for admin setup.'});
      return;
    }
    if (passcode.length < 8) {
      res.status(400).json({error: 'Admin passcode must be at least 8 characters.'});
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    adminCredStore = {
      email,
      salt,
      hash: hashPasscode(passcode, salt),
    };
    saveStoreToDisk();

    const payload: UserTokenPayload = {
      email,
      role: 'a',
      exp: Date.now() + 24 * 60 * 60_000,
    };
    const token = signToken(payload);
    res.status(201).json({
      ok: true,
      token,
      user: buildUserResponse(payload),
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({error: 'Enter a valid admin email address.'});
      return;
    }
    if (!passcode) {
      res.status(400).json({error: 'Enter the admin passcode.'});
      return;
    }

    if (!ENV_ADMIN_PASSCODE && !adminCredStore) {
      res.status(400).json({error: 'Admin passcode has not been set up yet.'});
      return;
    }

    const passcodeValid = ENV_ADMIN_PASSCODE
      ? (() => {
          const a = Buffer.from(passcode);
          const b = Buffer.from(ENV_ADMIN_PASSCODE);
          return a.length === b.length && crypto.timingSafeEqual(a, b);
        })()
      : adminCredStore
        ? verifyPasscode(passcode, adminCredStore.salt, adminCredStore.hash)
        : false;

    if (!passcodeValid || !isAllowedAdminEmail(email)) {
      res.status(401).json({error: 'Invalid admin email or passcode.'});
      return;
    }

    // If ENV_ADMIN_PASSCODE was set without ENV_ADMIN_EMAIL and no admin email was bound yet,
    // bind this first verified admin email so no other email can log in later.
    if (ENV_ADMIN_PASSCODE && ENV_ADMIN_EMAILS.length === 0 && !adminCredStore) {
      const salt = crypto.randomBytes(16).toString('hex');
      adminCredStore = {
        email,
        salt,
        hash: hashPasscode(ENV_ADMIN_PASSCODE, salt),
      };
      saveStoreToDisk();
    }

    const payload: UserTokenPayload = {
      email,
      role: 'a',
      exp: Date.now() + 24 * 60 * 60_000,
    };
    const token = signToken(payload);
    res.json({
      ok: true,
      token,
      user: buildUserResponse(payload),
    });
  });

  app.get('/api/auth/me', authMiddleware, (req: AuthedRequest, res) => {
    res.json({user: buildUserResponse(req.user!)});
  });

  // ===== Host Video KYC Submission =====
  app.post('/api/kyc/submit', authMiddleware, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!user.email || user.role !== 'h') {
      res.status(403).json({error: 'Only signed-in host accounts can submit Video KYC.'});
      return;
    }

    const mode: 'video' | 'demo' = req.body?.mode === 'video' ? 'video' : 'demo';
    const snapshot =
      typeof req.body?.snapshot === 'string' &&
      req.body.snapshot.length <= 450_000 &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(req.body.snapshot)
        ? req.body.snapshot
        : undefined;
    const videoData =
      typeof req.body?.videoData === 'string' &&
      req.body.videoData.length <= 5_500_000 &&
      /^data:video\/(webm|mp4|quicktime|x-matroska)(\s*;\s*codecs=[^;]+)?;base64,[A-Za-z0-9+/=]+$/i.test(
        req.body.videoData,
      )
        ? req.body.videoData
        : undefined;
    const challenges = Array.isArray(req.body?.challenges)
      ? req.body.challenges
          .filter((c: unknown): c is string => typeof c === 'string' && c.length <= 160)
          .slice(0, 3)
      : undefined;

    const rec: KycRecord = {
      status: 'pending',
      ts: Date.now(),
      mode,
      snapshot,
      videoData,
      challenges,
    };
    kycStore.set(user.email, rec);
    saveStoreToDisk();

    res.json({
      ok: true,
      user: buildUserResponse(user),
    });
  });

  app.post('/api/kyc/reset', authMiddleware, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'h') {
      res.status(403).json({error: 'Host account required.'});
      return;
    }
    if (user.email) {
      kycStore.delete(user.email);
      for (const l of listingsStore) {
        if (l.owner === user.email) l.kyc = false;
      }
      saveStoreToDisk();
    }
    res.json({
      ok: true,
      user: buildUserResponse(user),
    });
  });

  // ===== Admin KYC & Report Moderation =====
  app.get('/api/admin/kyc', adminMiddleware, (_req, res) => {
    const order: Record<string, number> = {pending: 0, rejected: 1, approved: 2};
    const requests = Array.from(kycStore.entries())
      .map(([email, rec]) => ({email, ...rec}))
      .sort((a, b) => {
        const rankDiff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
        if (rankDiff !== 0) return rankDiff;
        return b.ts - a.ts;
      });
    res.json({requests});
  });

  app.post('/api/admin/kyc/:email/decision', adminMiddleware, (req: AuthedRequest, res) => {
    const targetEmail = decodeURIComponent(req.params.email || '').trim().toLowerCase();
    const decision =
      req.body?.decision === 'approved'
        ? 'approved'
        : req.body?.decision === 'rejected'
          ? 'rejected'
          : null;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';

    if (!targetEmail || !decision) {
      res
        .status(400)
        .json({error: 'Valid host email and decision (approved/rejected) are required.'});
      return;
    }

    const existing = kycStore.get(targetEmail);
    if (!existing) {
      res.status(404).json({error: 'KYC request not found for this host.'});
      return;
    }

    const updated: KycRecord = {
      ...existing,
      status: decision,
      reviewedAt: Date.now(),
      reviewedBy: req.user?.email || 'admin',
      reviewNote: note || undefined,
    };
    kycStore.set(targetEmail, updated);

    for (const l of listingsStore) {
      if (l.owner === targetEmail) {
        l.kyc = decision === 'approved';
      }
    }

    saveStoreToDisk();
    res.json({ok: true, request: {email: targetEmail, ...updated}});
  });

  app.post('/api/admin/reports/:id/dismiss', adminMiddleware, (req, res) => {
    const report = reportsStore.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({error: 'Report not found.'});
      return;
    }
    report.status = 'dismissed';
    saveStoreToDisk();
    res.json({ok: true, report});
  });

  // ===== Listings & Reports =====
  app.get('/api/listings', (_req, res) => {
    res.json({
      listings: listingsStore,
      removedSeedIds: Array.from(removedSeedIds),
    });
  });

  app.post('/api/listings', authMiddleware, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!user.email || user.role !== 'h') {
      res.status(403).json({error: 'Sign in as a host and complete Video KYC to post a listing.'});
      return;
    }

    const kyc = kycStore.get(user.email);
    if (kyc?.status !== 'approved') {
      res.status(403).json({
        error:
          kyc?.status === 'pending'
            ? 'Your Video KYC is pending admin approval.'
            : 'Complete Video KYC and get admin approval to unlock listing creation.',
      });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const area = typeof req.body?.area === 'string' ? req.body.area.trim().slice(0, 120) : '';
    const rent = Number(req.body?.rent);
    const dep = Math.max(0, Math.min(24, Number(req.body?.dep) || 0));
    const lock = Math.max(0, Math.min(36, Number(req.body?.lock) || 0));
    const extras = typeof req.body?.extras === 'string' ? req.body.extras.trim().slice(0, 180) : '';
    const desc = typeof req.body?.desc === 'string' ? req.body.desc.trim().slice(0, 2000) : '';
    const score = Math.max(0, Math.min(100, Number(req.body?.score) || 0));

    if (!title || !area || !Number.isFinite(rent) || rent <= 0) {
      res.status(400).json({error: 'Add a valid title, area and monthly rent first.'});
      return;
    }

    const rawPhotos = Array.isArray(req.body?.photos) ? req.body.photos : [];
    const photos = rawPhotos
      .filter(
        (p: unknown): p is string =>
          typeof p === 'string' &&
          p.length <= 450_000 &&
          /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(p),
      )
      .slice(0, 3);

    const listing: StoredListing = {
      id: `u${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      owner: user.email,
      title,
      area,
      rent: Math.round(rent),
      dep: Math.round(dep),
      lock: Math.round(lock),
      extras,
      desc,
      score,
      kyc: true,
      photos,
      createdAt: Date.now(),
    };

    listingsStore.unshift(listing);
    if (listingsStore.length > 50) listingsStore.length = 50;
    saveStoreToDisk();

    res.status(201).json({ok: true, listing});
  });

  app.delete('/api/listings/:id', authMiddleware, (req: AuthedRequest, res) => {
    const user = req.user!;
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({error: 'Listing ID required.'});
      return;
    }

    if (user.role !== 'h' && user.role !== 'a') {
      res.status(403).json({error: 'Host or admin account required.'});
      return;
    }

    const idx = listingsStore.findIndex((l) => l.id === targetId);
    if (idx !== -1) {
      if (user.role !== 'a' && listingsStore[idx].owner !== user.email) {
        res.status(403).json({error: 'You can only remove your own listings.'});
        return;
      }
      listingsStore.splice(idx, 1);
      for (const r of reportsStore) {
        if (r.listingId === targetId) r.status = 'removed';
      }
      saveStoreToDisk();
      res.json({ok: true});
      return;
    }

    // Allow Admin to remove demo/seed listings (e.g. when reported via Close Calls)
    if (user.role === 'a' && /^s\d+$/.test(targetId)) {
      removedSeedIds.add(targetId);
      for (const r of reportsStore) {
        if (r.listingId === targetId) r.status = 'removed';
      }
      saveStoreToDisk();
      res.json({ok: true});
      return;
    }

    res.status(404).json({error: 'Listing not found.'});
  });

  app.get('/api/reports', (_req, res) => {
    res.json({reports: reportsStore});
  });

  app.post('/api/reports', (req, res) => {
    const type: 'scam' | 'good' = req.body?.type === 'good' ? 'good' : 'scam';
    const areaRaw = typeof req.body?.area === 'string' ? req.body.area.trim().slice(0, 120) : '';
    const txtRaw = typeof req.body?.txt === 'string' ? req.body.txt.trim().slice(0, 1200) : '';
    const listingId =
      typeof req.body?.listingId === 'string' ? req.body.listingId.trim().slice(0, 80) : undefined;
    const listingTitle =
      typeof req.body?.listingTitle === 'string'
        ? req.body.listingTitle.trim().slice(0, 140)
        : undefined;
    const flags = Array.isArray(req.body?.flags)
      ? req.body.flags
          .filter((f: unknown): f is string => typeof f === 'string' && f.length <= 60)
          .slice(0, 8)
      : [];

    if (!txtRaw) {
      res.status(400).json({error: 'Write what happened first.'});
      return;
    }

    const report: StoredReport = {
      id: `r${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      type,
      area: maskPII(areaRaw),
      flags,
      txt: maskPII(txtRaw),
      listingId: listingId || undefined,
      listingTitle: listingTitle ? maskPII(listingTitle) : undefined,
      status: listingId ? 'open' : undefined,
      createdAt: Date.now(),
    };

    reportsStore.unshift(report);
    if (reportsStore.length > 40) reportsStore.length = 40;
    saveStoreToDisk();
    res.status(201).json({ok: true, report});
  });

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Listing Guard server running on http://0.0.0.0:${PORT}`);
  });
}

if (!IS_VERCEL) {
  startServer().catch((err) => {
    console.error('Server failed to start:', err);
    process.exit(1);
  });
}

export default app;
