import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatCompactNumber, formatDuration, formatMinutesLabel } from './format.ts';

describe('formatDuration', () => {
  it('formats under one hour as MM:SS', () => {
    assert.equal(formatDuration(0), '00:00');
    assert.equal(formatDuration(65), '01:05');
    assert.equal(formatDuration(3599), '59:59');
  });

  it('formats one hour or more as H:MM:SS', () => {
    assert.equal(formatDuration(3600), '1:00:00');
    assert.equal(formatDuration(3665), '1:01:05');
  });

  it('clamps negative and non-finite inputs cleanly', () => {
    assert.equal(formatDuration(-10), '00:00');
    assert.equal(formatDuration(Number.NaN), '00:00');
  });
});

describe('formatMinutesLabel', () => {
  it('formats short and multi-hour durations cleanly', () => {
    assert.equal(formatMinutesLabel(0), '0m');
    assert.equal(formatMinutesLabel(1800), '30m');
    assert.equal(formatMinutesLabel(3600), '1h');
    assert.equal(formatMinutesLabel(5400), '1h 30m');
  });
});

describe('formatCompactNumber', () => {
  it('formats standard, thousands, and millions cleanly', () => {
    assert.equal(formatCompactNumber(850), '850');
    assert.equal(formatCompactNumber(12500), '12.5k');
    assert.equal(formatCompactNumber(20000), '20k');
    assert.equal(formatCompactNumber(1_500_000), '1.5M');
  });
});
