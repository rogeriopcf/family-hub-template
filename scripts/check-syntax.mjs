import { readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.wrangler') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (extname(name) === '.js' || extname(name) === '.mjs') out.push(path);
  }
  return out;
}

const failed = [];
for (const path of files(ROOT)) {
  const r = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  if (r.status !== 0) failed.push(path + '\n' + (r.stderr || r.stdout));
}
if (failed.length) {
  console.error(failed.join('\n'));
  process.exit(1);
}
console.log('Syntax check passed (' + files(ROOT).length + ' files).');
