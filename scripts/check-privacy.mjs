// Fail if the template contains a personal name, place, domain, or email from the
// original site. Patterns are stored encoded so this file does not itself match.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const TEXT = new Set(['.js', '.mjs', '.json', '.md', '.sql', '.toml', '.html', '.css', '.txt', '.example']);
const ENCODED = [
  'cm9nZXI=', 'ZGlhbmU=', 'XGJtaWFcYg==', 'XGJyb3NhXGI=', 'd2VzdFxzKnBhcms=', 'd29ydGhpbmc=',
  'XGJhbG1vbmRcYg==', 'Zmx1aWRvbmU=', 'cm9nZXJpbw==', 'Z3Jva2JvdA==', 'XGJhbml0YVxi',
  'Z21haWxcLmNvbQ==', 'c29saXRhcnktaGVhcnQ=', 'ZGlhbmV3aWxzb24=', 'cm9nZXJpb3BjZg==',
  'YW5pdGFmY2Y=', 'aGFycnkgcG90dGVy',
];

function patterns() {
  return ENCODED.map((b) => new RegExp(Buffer.from(b, 'base64').toString('utf8'), 'i'));
}

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.wrangler') continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) files(path, out);
    else if (TEXT.has(extname(name)) || name.endsWith('.example') || name === '.gitignore') out.push(path);
  }
  return out;
}

export function scan(root = ROOT) {
  const hits = [];
  const regs = patterns();
  for (const path of files(root)) {
    const text = readFileSync(path, 'utf8');
    const lines = text.split(/\n/);
    lines.forEach((line, i) => {
      for (const re of regs) {
        if (re.test(line)) hits.push(path.slice(root.length + 1) + ':' + (i + 1));
      }
    });
  }
  return hits;
}

if (process.argv[1] && process.argv[1].endsWith('check-privacy.mjs')) {
  const hits = scan();
  if (hits.length) {
    console.error('Privacy check failed:\n' + hits.join('\n'));
    process.exit(1);
  }
  console.log('Privacy check passed (' + files(ROOT).length + ' text files).');
}
