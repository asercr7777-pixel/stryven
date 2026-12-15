import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS } from '../data/ranks';
import { RANK_THEMES, getRankCssVars, getRankTheme } from '../data/rankThemes';

test('RANK_THEMES defines a complete distinct visual identity for all 20 ranks', () => {
  assert.equal(RANKS.length, 20);
  const seenTierCodes = new Set<string>();
  const seenColorPairs = new Set<string>();

  for (const rank of RANKS) {
    const theme = RANK_THEMES[rank.id];
    assert.ok(theme, `Missing rank theme for ${rank.id}`);
    assert.equal(theme.id, rank.id);
    assert.match(theme.primaryRgb, /^\d+\s+\d+\s+\d+$/);
    assert.match(theme.secondaryRgb, /^\d+\s+\d+\s+\d+$/);
    assert.match(theme.highlightRgb, /^\d+\s+\d+\s+\d+$/);
    assert.ok(theme.tierCode.length > 0);
    seenTierCodes.add(theme.tierCode);
    seenColorPairs.add(`${theme.primaryHex}:${theme.secondaryHex}`);
  }

  assert.equal(seenTierCodes.size, 20, 'Each rank should have a unique tier designation');
  assert.equal(seenColorPairs.size, 20, 'Each rank should have a distinct primary+secondary color pair');
});

test('getRankCssVars returns CSS custom properties matching the requested rank', () => {
  const vars = getRankCssVars('SYSTEM_OVERLORD') as Record<string, string>;
  const spec = getRankTheme('SYSTEM_OVERLORD');
  assert.equal(vars['--rank-primary'], spec.primaryRgb);
  assert.equal(vars['--rank-secondary'], spec.secondaryRgb);
  assert.equal(vars['--rank-highlight'], spec.highlightRgb);
  assert.equal(vars['--rank-glow'], spec.glowRgba);
  assert.equal(vars['--rank-tint'], spec.tintRgba);
});
