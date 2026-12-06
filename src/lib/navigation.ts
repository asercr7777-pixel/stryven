import {
  BookOpen,
  Dumbbell,
  LayoutDashboard,
  Medal,
  Settings,
  Target,
  UserRound,
} from 'lucide-react';

export type ViewId =
  | 'dashboard'
  | 'quests'
  | 'workout'
  | 'study'
  | 'leaderboard'
  | 'profile'
  | 'settings';

export interface NavItem {
  id: ViewId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'quests', label: 'Quests', shortLabel: 'Quests', icon: Target },
  { id: 'workout', label: 'Training', shortLabel: 'Train', icon: Dumbbell },
  { id: 'study', label: 'Study', shortLabel: 'Study', icon: BookOpen },
  { id: 'leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', icon: Medal },
  { id: 'profile', label: 'Hunter Profile', shortLabel: 'Profile', icon: UserRound },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];
