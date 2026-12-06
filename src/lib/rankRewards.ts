import {
  getAuraById,
  getShieldById,
  getTitleById,
  getWeaponById,
  RARITY_META,
  type Rarity,
} from '../data/collections';
import { RANKS, type Rank, type RankId, type RankReward } from '../data/ranks';

export interface ResolvedRankReward {
  type: RankReward['type'];
  itemId: string;
  name: string;
  rarity: Rarity;
  rarityLabel: string;
  rarityColor: string;
  boostPercent?: number;
  description?: string;
}

export type RankRewardStatus = 'claimed' | 'claimable' | 'locked';

export interface RankRewardRow {
  rank: Rank;
  status: RankRewardStatus;
  unlocked: boolean;
  claimed: boolean;
  xpRemaining: number;
  rewards: ResolvedRankReward[];
}

export function resolveRankRewardItem(reward: RankReward): ResolvedRankReward {
  if (reward.type === 'aura') {
    const aura = getAuraById(reward.itemId);
    const rarity = aura?.rarity ?? 'common';
    return {
      type: 'aura',
      itemId: reward.itemId,
      name: aura?.name ?? reward.label,
      rarity,
      rarityLabel: RARITY_META[rarity].label,
      rarityColor: aura?.color ?? RARITY_META[rarity].color,
      description: aura?.description,
    };
  }
  if (reward.type === 'weapon') {
    const weapon = getWeaponById(reward.itemId);
    const rarity = weapon?.rarity ?? 'common';
    return {
      type: 'weapon',
      itemId: reward.itemId,
      name: weapon?.name ?? reward.label,
      rarity,
      rarityLabel: RARITY_META[rarity].label,
      rarityColor: RARITY_META[rarity].color,
      boostPercent: weapon?.boost,
    };
  }
  if (reward.type === 'shield') {
    const shield = getShieldById(reward.itemId);
    const rarity = shield?.rarity ?? 'common';
    return {
      type: 'shield',
      itemId: reward.itemId,
      name: shield?.name ?? reward.label,
      rarity,
      rarityLabel: RARITY_META[rarity].label,
      rarityColor: RARITY_META[rarity].color,
    };
  }
  const title = getTitleById(reward.itemId);
  const rarity = title?.rarity ?? 'common';
  return {
    type: 'title',
    itemId: reward.itemId,
    name: title?.name ?? reward.label,
    rarity,
    rarityLabel: RARITY_META[rarity].label,
    rarityColor: RARITY_META[rarity].color,
  };
}

export function buildRankRewardRoadmap(
  xp: number,
  claimedRankIds: ReadonlyArray<string>,
): RankRewardRow[] {
  const claimedSet = new Set(claimedRankIds);
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;

  return RANKS.map((rank) => {
    const unlocked = safeXp >= rank.xpRequired;
    const claimed = claimedSet.has(rank.id);
    const status: RankRewardStatus = claimed ? 'claimed' : unlocked ? 'claimable' : 'locked';
    return {
      rank,
      status,
      unlocked,
      claimed,
      xpRemaining: Math.max(0, rank.xpRequired - safeXp),
      rewards: rank.rewards.map(resolveRankRewardItem),
    };
  });
}

export function getClaimableRankIds(
  xp: number,
  claimedRankIds: ReadonlyArray<string>,
): RankId[] {
  const claimedSet = new Set(claimedRankIds);
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  return RANKS.filter((rank) => safeXp >= rank.xpRequired && !claimedSet.has(rank.id)).map(
    (rank) => rank.id,
  );
}
