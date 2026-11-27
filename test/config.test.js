import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normaliseConfig, canonChild, kidKey, parentByEmail, allKidNames } from '../shared/config.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sample = JSON.parse(readFileSync(join(root, 'family.config.json'), 'utf8'));

test('sample config normalises the fictional family', () => {
  const cfg = normaliseConfig(sample);
  assert.equal(cfg.title, 'The Parker Family');
  assert.deepEqual(allKidNames(cfg), ['Leo', 'Maya']);
  assert.equal(canonChild(cfg, 'leo'), 'Leo');
  assert.equal(canonChild(cfg, 'Both'), null);
  assert.equal(kidKey(cfg, 'Maya'), '1');
  assert.equal(kidKey(cfg, 'Leo & Maya'), 'both');
  assert.equal(kidKey(cfg, ''), 'both');
  assert.equal(parentByEmail(cfg, 'Sam@family.example').name, 'Sam');
  assert.equal(cfg.features.parentChatWall, true);
  assert.equal(cfg.features.bookPhotoAI, true);
  assert.equal(cfg.digest.lookAheadDays, 3);
});

test('toggles can be turned off', () => {
  const cfg = normaliseConfig({ ...sample, features: { parentChatWall: false, bookPhotoAI: false } });
  assert.equal(cfg.features.parentChatWall, false);
  assert.equal(cfg.features.bookPhotoAI, false);
});

test('rejects an empty family', () => {
  assert.throws(() => normaliseConfig({ title: 'X', parents: [], kids: [{ name: 'A' }] }), /parent/i);
});
