export type RankId =
  | 'E'
  | 'F'
  | 'D'
  | 'C'
  | 'B'
  | 'A'
  | 'S'
  | 'SS'
  | 'SS_DARK'
  | 'SS_SHADOW_DARK'
  | 'SHADOW_HUNTER'
  | 'SHADOW_MONARCH'
  | 'ELITE_SLAYER'
  | 'NIGHTMARE_BRINGER'
  | 'DOOM_BRINGER'
  | 'EXECUTIONER'
  | 'MYTHIC_ONE'
  | 'IMMORTAL_WARRIOR'
  | 'SHADOW_KING'
  | 'SYSTEM_OVERLORD';

export interface RankReward {
  type: 'aura' | 'weapon' | 'shield' | 'title';
  itemId: string;
  label: string;
}

export interface RankDungeon {
  name: string;
  xpReward: number;
}

export interface Rank {
  id: RankId;
  name: string;
  emoji: string;
  color: string;
  glow: string;
  xpRequired: number;
  description: string;
  dungeon: RankDungeon;
  rewards: RankReward[];
  tier: 'bronze' | 'silver' | 'green' | 'blue' | 'purple' | 'gold' | 'fire' | 'lightning' | 'shadow' | 'monarch';
}

export const RANKS: Rank[] = [
  { id: 'E', name: 'E-Rank', emoji: '◈', color: '#707991', glow: 'rgba(112,121,145,0.45)', xpRequired: 0, description: 'The beginning of the awakening.', dungeon: { name: 'Novice Hollow', xpReward: 30 }, rewards: [{ type: 'aura', itemId: 'stone', label: 'Stone Aura' }, { type: 'title', itemId: 'rookie', label: 'Rookie Title' }], tier: 'silver' },
  { id: 'F', name: 'F-Rank', emoji: '◆', color: '#8490AD', glow: 'rgba(132,144,173,0.48)', xpRequired: 400, description: 'A flicker of willpower.', dungeon: { name: 'Apprentice Cave', xpReward: 50 }, rewards: [{ type: 'aura', itemId: 'mist', label: 'Mist Aura' }, { type: 'shield', itemId: 'guardian_shield', label: 'Guardian Shield' }], tier: 'silver' },
  { id: 'D', name: 'D-Rank', emoji: '⬢', color: '#94A3C8', glow: 'rgba(148,163,200,0.5)', xpRequired: 1200, description: 'The path reveals itself.', dungeon: { name: 'Goblin Cave', xpReward: 80 }, rewards: [{ type: 'aura', itemId: 'bronze', label: 'Bronze Aura' }, { type: 'title', itemId: 'wanderer', label: 'Wanderer Title' }], tier: 'blue' },
  { id: 'C', name: 'C-Rank', emoji: '✦', color: '#2856B8', glow: 'rgba(40,86,184,0.52)', xpRequired: 2400, description: 'Discipline takes root.', dungeon: { name: 'Stone Crypt', xpReward: 140 }, rewards: [{ type: 'aura', itemId: 'frost', label: 'Frost Aura' }, { type: 'weapon', itemId: 'iron_sword', label: 'Iron Sword' }], tier: 'blue' },
  { id: 'B', name: 'B-Rank', emoji: '✧', color: '#3975E8', glow: 'rgba(57,117,232,0.55)', xpRequired: 4000, description: 'A hunter in the making.', dungeon: { name: 'Frozen Hollow', xpReward: 220 }, rewards: [{ type: 'aura', itemId: 'storm', label: 'Storm Aura' }, { type: 'title', itemId: 'elite_hunter', label: 'Elite Hunter Title' }], tier: 'blue' },
  { id: 'A', name: 'A-Rank', emoji: '✪', color: '#4C86FF', glow: 'rgba(76,134,255,0.56)', xpRequired: 6000, description: 'Elite of the awakened.', dungeon: { name: 'Inferno Spire', xpReward: 320 }, rewards: [{ type: 'aura', itemId: 'solar', label: 'Solar Aura' }, { type: 'shield', itemId: 'shadow_aegis', label: 'Shadow Aegis' }], tier: 'blue' },
  { id: 'S', name: 'S-Rank', emoji: '⚔', color: '#433A9E', glow: 'rgba(67,58,158,0.6)', xpRequired: 8500, description: 'A force to be reckoned with.', dungeon: { name: "Demon's Lair", xpReward: 460 }, rewards: [{ type: 'aura', itemId: 'crimson', label: 'Crimson Aura' }, { type: 'title', itemId: 'demon_hunter', label: 'Demon Hunter Title' }], tier: 'purple' },
  { id: 'SS', name: 'SS-Rank', emoji: 'ϟ', color: '#5046BA', glow: 'rgba(80,70,186,0.65)', xpRequired: 11500, description: 'Lightning courses through you.', dungeon: { name: 'Void Sanctum', xpReward: 600 }, rewards: [{ type: 'aura', itemId: 'azure', label: 'Azure Aura' }, { type: 'weapon', itemId: 'storm_spear', label: 'Storm Spear' }], tier: 'purple' },
  { id: 'SS_DARK', name: 'SS Dark', emoji: '◉', color: '#5C54D6', glow: 'rgba(92,84,214,0.7)', xpRequired: 15000, description: 'Shadow begins to bend to your will.', dungeon: { name: 'Dark Cathedral', xpReward: 780 }, rewards: [{ type: 'aura', itemId: 'phantom', label: 'Phantom Aura' }, { type: 'weapon', itemId: 'shadow_bow', label: 'Shadow Bow' }], tier: 'shadow' },
  { id: 'SS_SHADOW_DARK', name: 'SS Shadow Dark', emoji: '◐', color: '#635AE0', glow: 'rgba(99,90,224,0.72)', xpRequired: 19000, description: 'The abyss acknowledges you.', dungeon: { name: 'Shadow Abyss', xpReward: 960 }, rewards: [{ type: 'aura', itemId: 'abyss', label: 'Abyss Aura' }, { type: 'weapon', itemId: 'abyss_greatsword', label: 'Abyss Greatsword' }], tier: 'shadow' },
  { id: 'SHADOW_HUNTER', name: 'Shadow Hunter', emoji: '⟐', color: '#7545D9', glow: 'rgba(117,69,217,0.78)', xpRequired: 23500, description: 'You hunt in the dark.', dungeon: { name: "Wolf King's Domain", xpReward: 1200 }, rewards: [{ type: 'aura', itemId: 'void', label: 'Void Aura' }, { type: 'weapon', itemId: 'void_blade', label: 'Void Blade' }], tier: 'shadow' },
  { id: 'SHADOW_MONARCH', name: 'Shadow Monarch', emoji: '♛', color: '#8C5CFF', glow: 'rgba(140,92,255,0.82)', xpRequired: 28500, description: 'The monarch of shadows awakens.', dungeon: { name: "Monarch's Throne", xpReward: 1500 }, rewards: [{ type: 'aura', itemId: 'genesis', label: 'Genesis Aura' }, { type: 'weapon', itemId: 'monarchs_blade', label: "Monarch's Blade" }], tier: 'monarch' },
  { id: 'ELITE_SLAYER', name: 'Elite Slayer', emoji: '✠', color: '#6844C7', glow: 'rgba(104,68,199,0.8)', xpRequired: 34000, description: 'A slayer of legends.', dungeon: { name: "Slayer's Coliseum", xpReward: 1800 }, rewards: [{ type: 'aura', itemId: 'inferno', label: 'Inferno Aura' }, { type: 'weapon', itemId: 'dragon_slayer', label: 'Dragon Executioner' }], tier: 'purple' },
  { id: 'NIGHTMARE_BRINGER', name: 'Nightmare Bringer', emoji: '☾', color: '#5939B8', glow: 'rgba(89,57,184,0.82)', xpRequired: 40000, description: 'You bring nightmares to the unworthy.', dungeon: { name: 'Nightmare Sanctum', xpReward: 2100 }, rewards: [{ type: 'aura', itemId: 'blood_moon', label: 'Blood Moon Aura' }, { type: 'weapon', itemId: 'nightmare_spear', label: 'Nightmare Spear' }], tier: 'shadow' },
  { id: 'DOOM_BRINGER', name: 'Doom Bringer', emoji: '✹', color: '#7E4EE6', glow: 'rgba(126,78,230,0.85)', xpRequired: 46500, description: 'The harbinger of doom.', dungeon: { name: 'Doom Crucible', xpReward: 2500 }, rewards: [{ type: 'aura', itemId: 'ragnarok', label: 'Ragnarok Aura' }, { type: 'weapon', itemId: 'ragnarok_axe', label: 'Ragnarok Axe' }], tier: 'shadow' },
  { id: 'EXECUTIONER', name: 'Executioner', emoji: '†', color: '#4E7CFF', glow: 'rgba(78,124,255,0.85)', xpRequired: 53500, description: 'The final judgment falls.', dungeon: { name: "Executioner's Block", xpReward: 2900 }, rewards: [{ type: 'aura', itemId: 'dragon', label: 'Dragon Aura' }, { type: 'weapon', itemId: 'dragon_kings_spear', label: "Dragon King's Spear" }], tier: 'blue' },
  { id: 'MYTHIC_ONE', name: 'Mythic One', emoji: '✺', color: '#8C5CFF', glow: 'rgba(140,92,255,0.88)', xpRequired: 60500, description: 'Beyond mortal limits.', dungeon: { name: 'Mythic Sanctuary', xpReward: 3400 }, rewards: [{ type: 'aura', itemId: 'celestial', label: 'Celestial Aura' }, { type: 'weapon', itemId: 'infinity_blade', label: 'Infinity Blade' }], tier: 'monarch' },
  { id: 'IMMORTAL_WARRIOR', name: 'Immortal Warrior', emoji: '∞', color: '#9A6FFF', glow: 'rgba(154,111,255,0.9)', xpRequired: 65500, description: 'Death cannot claim you.', dungeon: { name: 'Hall of the Immortal', xpReward: 4000 }, rewards: [{ type: 'aura', itemId: 'divine', label: 'Divine Aura' }, { type: 'weapon', itemId: 'eternal_blade', label: 'Eternal Blade' }], tier: 'purple' },
  { id: 'SHADOW_KING', name: 'Shadow King', emoji: '♜', color: '#7545D9', glow: 'rgba(117,69,217,0.92)', xpRequired: 70500, description: 'King of all shadows.', dungeon: { name: "Shadow King's Court", xpReward: 4700 }, rewards: [{ type: 'aura', itemId: 'eclipse', label: 'Eclipse Aura' }, { type: 'weapon', itemId: 'crimson_eclipse', label: 'Crimson Eclipse' }], tier: 'shadow' },
  { id: 'SYSTEM_OVERLORD', name: 'The System Overlord', emoji: '◉', color: '#A78BFA', glow: 'rgba(167,139,250,0.95)', xpRequired: 75000, description: 'The apex. The overlord of the System.', dungeon: { name: 'System Overlord Citadel', xpReward: 5500 }, rewards: [{ type: 'aura', itemId: 'ascended_shadow', label: 'Ascended Shadow Aura' }, { type: 'weapon', itemId: 'last_monarch_blade', label: 'Last Monarch Blade' }], tier: 'monarch' },
];

export function getRankByXp(xp: number): Rank {
  let current = RANKS[0];
  for (const r of RANKS) {
    if (xp >= r.xpRequired) current = r;
    else break;
  }
  return current;
}

export function getNextRank(xp: number): Rank | null {
  for (const r of RANKS) {
    if (xp < r.xpRequired) return r;
  }
  return null;
}

export function getRankIndex(rankId: RankId): number {
  return RANKS.findIndex((r) => r.id === rankId);
}

export function isAtOrAbove(xp: number, rankId: RankId): boolean {
  const target = RANKS.find((r) => r.id === rankId);
  if (!target) return false;
  return xp >= target.xpRequired;
}
