// Plain-text + HTML email through the send_email binding. No copies to anyone
// who is not listed as a parent in family.config.json.
import { EmailMessage } from 'cloudflare:email';

function b64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
const hdr = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + b64(s) + '?=');
const displayName = (n) => (/^[\x20-\x7e]*$/.test(n) ? '"' + n.replace(/["\\]/g, '') + '"' : hdr(n));

function part(type, body) {
  return [
    'Content-Type: ' + type + '; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(body).replace(/.{76}/g, '$&\r\n'),
  ].join('\r\n');
}

export function rawMime({ from, fromName, to, subject, text, html }) {
  const boundary = 'hub_' + crypto.randomUUID().replace(/-/g, '');
  return [
    `From: ${displayName(fromName)} <${from}>`,
    `To: <${to}>`,
    `Subject: ${hdr(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${from.split('@')[1]}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    part('text/plain', text),
    `--${boundary}`,
    part('text/html', html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

export async function sendOne(binding, message) {
  const mime = rawMime(message);
  await binding.send(new EmailMessage(message.from, message.to, mime));
}
