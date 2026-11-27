import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekday, collectEntries, renderDigest } from '../digest-worker/src/digest.js';

const config = { title: 'The Parker Family', hubTitle: 'Leo & Maya' };

test('weekly club lands on its weekday inside the window', () => {
  assert.equal(weekday('2026-12-01'), 'tue');
  const { entries } = collectEntries({
    today: '2026-12-01',
    until: '2026-12-04',
    items: [{
      type: 'club', title: 'Football', child: 'Leo', date: '2026-11-24', time: '16:00',
      recurrence: 'weekly', weekdays: ['tue'], status: 'todo', location: 'Oakwood field',
    }],
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].date, '2026-12-01');
  assert.equal(entries[0].title, 'Football');
  assert.equal(entries[0].child, 'Leo');
});

test('skips events outside the window and keeps homework that is due', () => {
  const today = '2026-11-27';
  const until = addDays(today, 3);
  const { entries, pinned } = collectEntries({
    today, until,
    events: [
      { title: 'Inset day', start_date: '2026-12-07', category: 'school', child: 'Both' },
      { title: 'Winter fair', start_date: '2026-11-28', time: '14:00', category: 'school', child: 'Both', location: 'Hall' },
    ],
    items: [
      { type: 'homework', title: 'Spellings', child: 'Maya', due_date: '2026-11-29', status: 'todo' },
      { type: 'payment', title: 'Trip', child: 'Both', due_date: '2026-11-20', status: 'todo', amount_gbp: 8.5 },
    ],
    notes: [{ title: 'PE kit', body: 'Fridays' }],
    challenges: [{ title: 'Five storybooks', due_date: '2026-11-30', emoji: '📚', prize: 'A picnic' }],
  });
  const titles = entries.map((e) => e.title);
  assert.ok(!titles.includes('Inset day'));
  assert.ok(titles.includes('Winter fair'));
  assert.ok(titles.includes('Spellings'));
  assert.ok(titles.includes('Trip'));
  assert.equal(entries.find((e) => e.title === 'Trip').detail.includes('overdue'), true);
  assert.ok(titles.some((t) => t.includes('Five storybooks')));
  assert.equal(pinned.length, 1);
  const rendered = renderDigest({ config, today, until, entries, pinned });
  assert.match(rendered.subject, /Parker Family/);
  assert.match(rendered.text, /Spellings/);
  assert.match(rendered.html, /PE kit/);
  assert.equal(rendered.html.includes('<script>'), false);
});

test('html escapes titles', () => {
  const { entries, pinned } = collectEntries({
    today: '2026-12-01', until: '2026-12-01',
    events: [{ title: '<script>alert(1)</script>', start_date: '2026-12-01', child: 'Leo' }],
  });
  const rendered = renderDigest({ config, today: '2026-12-01', until: '2026-12-01', entries, pinned });
  assert.match(rendered.html, /&lt;script&gt;/);
  assert.equal(rendered.html.includes('<script>'), false);
});
