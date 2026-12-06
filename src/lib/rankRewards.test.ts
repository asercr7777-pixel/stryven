import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS } from '../data/ranks.ts';
import { getAuraById, getShieldById, getTitleById, getWeaponById } from '../data/collections.ts';
import { buildRankRewardRoadmap, getClaimableRankIds, resolveRankRewardItem } from './rankRewards.ts';

test('Every rank reward in RANKS resolves to an existing catalog item without duplicates or missing IDs', () => {
  const seenRewards = new Set<string>();

  for (const rank of RANKS) {
    assert.ok(rank.rewards.length > 0, `Rank ${rank.id} must define rewards`);
    for (const reward of rank.rewards) {
      const key = `${reward.type}:${reward.itemId}`;
      assert.equal(seenRewards.has(key), false, `Duplicate rank reward mapping: ${key}`);
      seenRewards.add(key);

      if (reward.type === 'aura') assert.ok(getAuraById(reward.itemId), `Missing aura ${reward.itemId}`);
      else if (reward.type === 'weapon') assert.ok(getWeaponById(reward.itemId), `Missing weapon ${reward.itemId}`);
      else if (reward.type === 'shield') assert.ok(getShieldById(reward.itemId), `Missing shield ${reward.itemId}`);
      else if (reward.type === 'title') assert.ok(getTitleById(reward.itemId), `Missing title ${reward.itemId}`);

      const resolved = resolveRankRewardItem(reward);
      assert.ok(resolved.name.length > 0);
      assert.ok(resolved.rarityLabel.length > 0);
    }
  }
});

test('buildRankRewardRoadmap marks E-Rank claimable at 0 XP and preserves weapon/shield/aura/title rewards', () => {
  const roadmap = buildRankRewardRoadmap(500, []);
  const eRank = roadmap.find((r) => r.rank.id === 'E')!;
  const fRank = roadmap.find((r) => r.rank.id === 'F')!;
  const dRank = roadmap.find((r) => r.rank.id === 'D')!;
  const cRank = roadmap.find((r) => r.rank.id === 'C')!;

  assert.equal(eRank.status, 'claimable');
  assert.equal(fRank.status, 'claimable');
  assert.equal(fRank.rewards.some((rw) => rw.type === 'shield' && rw.itemId === 'guardian_shield'), true);
  assert.equal(dRank.status, 'locked');
  assert.equal(dRank.xpRemaining, 700);
  assert.equal(cRank.rewards.some((rw) => rw.type === 'weapon' && rw.itemId === 'iron_sword'), true);

  assert.deepEqual(getClaimableRankIds(500, ['E']), ['F']);
});
