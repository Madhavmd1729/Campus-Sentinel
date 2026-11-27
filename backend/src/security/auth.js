import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import { promisify } from 'node:util';
import { User } from './models.js';

const scrypt = promisify(scryptCb);
const BEARER_TTL = 12 * 3600;

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) throw bad(400, 'Password must be between 12 and 128 characters');
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}
export async function passwordMatches(password, stored) {
  try {
    const [salt, hex] = stored.split(':');
    const hash = await scrypt(password, salt, 64);
    const expected = Buffer.from(hex, 'hex');
    return expected.length === hash.length && timingSafeEqual(hash, expected);
  } catch { return false; }
}
export function bad(status, message) { const err = new Error(message); err.status = status; return err; }
function secret() {
  if (!process.env.SECURITY_SESSION_SECRET || process.env.SECURITY_SESSION_SECRET.length < 32) throw Error('SECURITY_SESSION_SECRET must be at least 32 characters');
  return process.env.SECURITY_SESSION_SECRET;
}
export function identityKey() {
  const raw = process.env.SECURITY_IDENTITY_KEY || '';
  if (!/^[a-f\d]{64}$/i.test(raw)) throw Error('SECURITY_IDENTITY_KEY must be 64 hex characters');
  return Buffer.from(raw, 'hex');
}
const encode = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
export function signToken(user) {
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ sub: String(user._id), role: user.role, exp: Math.floor(Date.now()/1000)+BEARER_TTL });
  const message = `${header}.${payload}`;
  return `${message}.${createHmac('sha256', secret()).update(message).digest('base64url')}`;
}
export function verifyToken(token) {
  try {
    if (!token || token.length > 2048) return null;
    const [h,p,s,extra] = token.split('.');
    if (!h || !p || !s || extra) return null;
    const check = createHmac('sha256', secret()).update(`${h}.${p}`).digest();
    const got = Buffer.from(s,'base64url');
    if (check.length !== got.length || !timingSafeEqual(got, check)) return null;
    const hdr = JSON.parse(Buffer.from(h,'base64url').toString());
    const obj = JSON.parse(Buffer.from(p,'base64url').toString());
    if (hdr.alg !== 'HS256' || obj.exp < Date.now()/1000 || typeof obj.sub !== 'string') return null;
    return obj;
  } catch { return null; }
}
function cookieValue(req, name) {
  const pair = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x=>x.startsWith(`${name}=`));
  return pair?.slice(name.length + 1);
}
export const COOKIE_NAME = 'campus_session';
export function setSession(res, user) {
  res.cookie(COOKIE_NAME, signToken(user), { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: BEARER_TTL*1000, path: '/' });
}
export function clearSession(res) { res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite:'strict', secure: process.env.NODE_ENV === 'production', path:'/' }); }
export async function maybeUser(req) {
  const decoded = verifyToken(cookieValue(req, COOKIE_NAME));
  if (!decoded) return null;
  const user = await User.findById(decoded.sub).lean();
  return user?.active && user.role === decoded.role ? user : null;
}
export async function authenticate(req, _res, next) {
  try { req.user = await maybeUser(req); if (!req.user) throw bad(401, 'Authentication required'); next(); } catch (e) { next(e); }
}
export function allow(...roles) { return (req, _res, next)=>req.user && roles.includes(req.user.role) ? next() : next(bad(403, 'Insufficient permissions')); }
export function encryptIdentity(text) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', identityKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(text,'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url');
}
export function decryptIdentity(value) {
  const data = Buffer.from(value, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', identityKey(), data.subarray(0,12));
  decipher.setAuthTag(data.subarray(12,28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}
export function safeUser(u) { return { id: String(u._id), name: u.name, role: u.role, email: u.email, phone: u.phone, guardId: u.guardId, availability: u.availability, officeLocation: u.officeLocation, canViewConfidential: Boolean(u.canViewConfidential) }; }
export function sameOriginWrite(req, _res, next) {
  if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  // Reverse proxies preserve the browser-facing host in X-Forwarded-Host while
  // connecting to the service's own Host (for example, Vercel -> Render).
  // Use only the first value because forwarding headers can be comma-separated.
  const forwardedHost = String(req.get('x-forwarded-host') || '').split(',')[0].trim();
  const allowedHosts = new Set([req.get('host'), forwardedHost].filter(Boolean));

  // Local dev: Vite proxy uses same browser origin. Non-browser PowerShell/CLI calls have no Origin.
  if (origin) {
    try { const url = new URL(origin); if (!allowedHosts.has(url.host) && !(['localhost:5173','127.0.0.1:5173'].includes(url.host) && process.env.NODE_ENV !== 'production')) throw Error('invalid origin'); }
    catch { return next(bad(403, 'Cross-origin write rejected')); }
  }
  next();
}
