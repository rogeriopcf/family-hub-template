// Cloudflare Access for the family hub. Humans only: verify the Access JWT,
// then allow the email if it is one of the parents in family.config.json.
// Local dev: DEV_AUTH_BYPASS=1 on localhost uses DEV_USER_EMAIL (or X-Dev-User).

import { CONFIG, parentByEmail } from './config.js';

export const SECTIONS = ['family'];
const enc = new TextEncoder();

export function timingSafeEqual(a, b) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function parseList(v) {
  return String(v || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export function sectionsForEmail(email) {
  return parentByEmail(email) ? ['family'] : [];
}

export function isDevBypass(request, env) {
  if (String(env.DEV_AUTH_BYPASS || '') !== '1') return false;
  const host = new URL(request.url).hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

let jwksCache = { domain: null, keys: null, fetchedAt: 0 };

function b64urlToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getKeys(teamDomain, force = false) {
  const fresh = Date.now() - jwksCache.fetchedAt < 60 * 60 * 1000;
  if (!force && jwksCache.domain === teamDomain && jwksCache.keys && fresh) return jwksCache.keys;
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error('Could not fetch Access certs');
  const { keys } = await res.json();
  jwksCache = { domain: teamDomain, keys, fetchedAt: Date.now() };
  return keys;
}

export async function verifyAccessJwt(token, env) {
  const teamDomain = String(env.ACCESS_TEAM_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const auds = parseList(env.ACCESS_AUD);
  if (!teamDomain || !auds.length || teamDomain.startsWith('your-team')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  } catch { return null; }
  if (header.alg !== 'RS256') return null;
  let keys = await getKeys(teamDomain);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) { keys = await getKeys(teamDomain, true); jwk = keys.find((k) => k.kid === header.kid); }
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
  if (!ok) return null;
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now - 30) return null;
  if (payload.nbf && payload.nbf > now + 30) return null;
  if (payload.iss !== `https://${teamDomain}`) return null;
  const tokenAuds = (Array.isArray(payload.aud) ? payload.aud : [payload.aud]).map((a) => String(a).toLowerCase());
  if (!tokenAuds.some((a) => auds.includes(a))) return null;
  return payload.email ? String(payload.email).toLowerCase() : null;
}

export async function humanFromRequest(request, env) {
  if (isDevBypass(request, env)) {
    const email = (request.headers.get('X-Dev-User') || env.DEV_USER_EMAIL || '').toLowerCase();
    if (!email || !parentByEmail(email)) return null;
    return principal(email, true);
  }
  const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!jwt) return null;
  let email = null;
  try { email = await verifyAccessJwt(jwt, env); } catch { email = null; }
  if (!email || !parentByEmail(email)) return null;
  // Access also sends this header. When it is present it must match the JWT.
  const headerEmail = (request.headers.get('Cf-Access-Authenticated-User-Email') || '').trim().toLowerCase();
  if (headerEmail && headerEmail !== email) return null;
  return principal(email, false);
}

function principal(email, dev) {
  const parent = parentByEmail(email);
  return {
    type: 'human',
    id: email,
    email,
    name: parent ? parent.name : email,
    sections: ['family'],
    label: email,
    dev,
  };
}

export async function authenticate(request, env) {
  return humanFromRequest(request, env);
}

export function parentNames() {
  return CONFIG.parents.map((p) => p.name);
}
