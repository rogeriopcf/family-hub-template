// Pure helpers for family.config.json. Pages Functions bind these to the file
// they import; the browser copy in public/assets/hub.js follows the same kidKey rules.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requiredString(value, label, max) {
  const s = String(value ?? '').trim();
  if (!s) throw new Error(label + ' is required');
  if (s.length > max) throw new Error(label + ' is too long');
  return s;
}

function optionalString(value, fallback, max) {
  const s = String(value ?? '').trim();
  if (!s) return fallback;
  if (s.length > max) throw new Error('A config value is too long');
  return s;
}

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isInteger(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normaliseConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('family.config.json must be a JSON object');
  const title = requiredString(raw.title, 'title', 80);
  const hubTitle = optionalString(raw.hubTitle, title, 80);
  const school = optionalString(raw.school, '', 120);
  const timezone = optionalString(raw.timezone, 'Europe/London', 80);
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: timezone }).format(new Date());
  } catch {
    throw new Error('timezone must be an IANA name such as Europe/London');
  }
  const siteName = optionalString(raw.siteName, 'family.example', 120);
  const publicBaseUrl = optionalString(raw.publicBaseUrl, 'https://' + siteName, 200).replace(/\/$/, '');
  if (!/^https:\/\//.test(publicBaseUrl)) throw new Error('publicBaseUrl must start with https://');

  const parentsIn = Array.isArray(raw.parents) ? raw.parents : [];
  if (!parentsIn.length) throw new Error('Add at least one parent');
  const seenEmail = new Set();
  const parents = parentsIn.map((p, i) => {
    if (!p || typeof p !== 'object') throw new Error('Parent ' + (i + 1) + ' is not an object');
    const name = requiredString(p.name, 'Parent name', 40);
    const email = requiredString(p.email, 'Parent email', 200).toLowerCase();
    if (!EMAIL_RE.test(email)) throw new Error('Parent email is not valid: ' + email);
    if (seenEmail.has(email)) throw new Error('Duplicate parent email: ' + email);
    seenEmail.add(email);
    const initial = optionalString(p.initial, name.charAt(0).toUpperCase(), 4);
    return { name, email, initial };
  });

  const kidsIn = Array.isArray(raw.kids) ? raw.kids : [];
  if (kidsIn.length < 1 || kidsIn.length > 4) throw new Error('Add between 1 and 4 children');
  const seenKid = new Set();
  const kids = kidsIn.map((k, i) => {
    if (!k || typeof k !== 'object') throw new Error('Child ' + (i + 1) + ' is not an object');
    const name = requiredString(k.name, 'Child name', 40);
    if (seenKid.has(name.toLowerCase())) throw new Error('Duplicate child name: ' + name);
    if (/^(both|all|everyone)$/i.test(name)) throw new Error('Child name cannot be Both');
    seenKid.add(name.toLowerCase());
    return {
      name,
      initial: optionalString(k.initial, name.charAt(0).toUpperCase(), 4),
      emoji: optionalString(k.emoji, '⭐', 8),
      color: optionalString(k.color, '#64748b', 20),
      ink: optionalString(k.ink, '#1c1917', 20),
    };
  });

  const featuresIn = raw.features && typeof raw.features === 'object' ? raw.features : {};
  const features = {
    parentChatWall: featuresIn.parentChatWall !== false,
    bookPhotoAI: featuresIn.bookPhotoAI !== false,
  };
  const digestIn = raw.digest && typeof raw.digest === 'object' ? raw.digest : {};
  const digest = {
    lookAheadDays: clamp(digestIn.lookAheadDays, 1, 14, 3),
    fromEmail: optionalString(digestIn.fromEmail, 'digest@' + siteName, 200).toLowerCase(),
    fromName: optionalString(digestIn.fromName, title, 80),
  };
  if (!EMAIL_RE.test(digest.fromEmail)) throw new Error('digest.fromEmail is not a valid email');
  return { title, hubTitle, school, timezone, siteName, publicBaseUrl, parents, kids, features, digest };
}

export function allKidNames(config) {
  return config.kids.map((k) => k.name);
}

export function canonChild(config, name) {
  const c = String(name || '').trim().toLowerCase();
  const hit = config.kids.find((k) => k.name.toLowerCase() === c);
  return hit ? hit.name : null;
}

export function parentByEmail(config, email) {
  const e = String(email || '').trim().toLowerCase();
  return config.parents.find((p) => p.email === e) || null;
}

export function readerInitial(config, email) {
  const parent = parentByEmail(config, email);
  return parent ? parent.initial : '';
}

/** 'both', a slot '0'..'3', or '' when the text is not a known child. */
export function kidKey(config, childText) {
  if (!childText) return 'both';
  const names = config.kids.map((k) => k.name.toLowerCase());
  const parts = String(childText).toLowerCase().split(/\s*(?:,|&|\+|\band\b)\s*/).filter(Boolean);
  if (parts.some((p) => p === 'both' || p === 'all' || p === 'everyone')) return 'both';
  if (names.length && names.every((n) => parts.includes(n))) return 'both';
  for (const p of parts) {
    const i = names.indexOf(p);
    if (i >= 0) return String(i);
  }
  return '';
}
