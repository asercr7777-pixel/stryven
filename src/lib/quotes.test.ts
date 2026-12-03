import test from 'node:test';
import assert from 'node:assert/strict';
import { getDailyQuote, getDailyQuoteIndex, HUNTER_QUOTES } from './quotes';

test('getDailyQuote is deterministic for the same calendar date', () => {
  const first = getDailyQuote('2026-11-14');
  const second = getDailyQuote('2026-11-14');
  assert.equal(first.index, second.index);
  assert.equal(first.quote.id, second.quote.id);
  assert.equal(first.total, HUNTER_QUOTES.length);
});

test('getDailyQuote rotates cleanly with offset and wraps negative or large offsets', () => {
  const base = getDailyQuote('2026-11-14', 0);
  const next = getDailyQuote('2026-11-14', 1);
  const wrapped = getDailyQuote('2026-11-14', HUNTER_QUOTES.length);
  const negative = getDailyQuote('2026-11-14', -1);

  assert.equal(next.index, (base.index + 1) % HUNTER_QUOTES.length);
  assert.equal(wrapped.index, base.index);
  assert.equal(negative.index, (base.index - 1 + HUNTER_QUOTES.length) % HUNTER_QUOTES.length);
});

test('getDailyQuote changes across distinct dates and every quote has valid copy', () => {
  const seen = new Set<string>();
  for (let day = 1; day <= 28; day++) {
    const key = `2026-11-${String(day).padStart(2, '0')}`;
    seen.add(getDailyQuote(key).quote.id);
  }
  assert.ok(seen.size >= 5, 'Expected daily rotation across multiple distinct quotes');
  assert.equal(getDailyQuoteIndex('2026-11-14', 0, 2), 0);

  for (const quote of HUNTER_QUOTES) {
    assert.ok(quote.text.trim().length > 10);
    assert.ok(quote.author.trim().length > 0);
  }
});
