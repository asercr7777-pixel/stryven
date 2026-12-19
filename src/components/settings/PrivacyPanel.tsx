import { Eye, EyeOff } from 'lucide-react';
import { ToggleRow } from './SharedControls';

interface PrivacyPanelProps {
  showOnLeaderboard: boolean;
  onToggleLeaderboard: () => void;
}

const EXPOSURE_FIELDS = [
  { field: 'Hunter Codename & Emblem', publicWhenVisible: 'Visible', privateWhenHidden: 'Hidden' },
  { field: 'Current Rank Tier & Level', publicWhenVisible: 'Visible', privateWhenHidden: 'Hidden' },
  { field: 'Total XP & Best Streak', publicWhenVisible: 'Visible', privateWhenHidden: 'Hidden' },
  { field: 'Account Email & Session Keys', publicWhenVisible: 'Never Exposed', privateWhenHidden: 'Never Exposed' },
  { field: 'Personal Code (THE RULES)', publicWhenVisible: 'Private Only', privateWhenHidden: 'Private Only' },
  { field: 'Quest History & Daily Notes', publicWhenVisible: 'Private Only', privateWhenHidden: 'Private Only' },
];

export function PrivacyPanel({ showOnLeaderboard, onToggleLeaderboard }: PrivacyPanelProps) {
  return (
    <div className="divide-y divide-white/[0.08]">
      <section className="p-4 sm:p-6 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="eyebrow-label text-accent-400">Privacy</span>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Standing &amp; Visibility</h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-semibold ${
              showOnLeaderboard
                ? 'border-accent-sec-500/35 bg-accent-sec-500/10 text-accent-sec-400'
                : 'border-white/[0.12] bg-ink-950/75 text-ink-300'
            }`}
          >
            {showOnLeaderboard ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>{showOnLeaderboard ? 'Public Standing Active' : 'Stealth Mode Active'}</span>
          </span>
        </div>
        <p className="text-xs text-ink-400 leading-relaxed max-w-2xl">
          Control whether your progression snapshot syncs to the public STRYVEN leaderboard directory.
        </p>

        <div className="pt-2">
          <ToggleRow
            label="Public Leaderboard Sync"
            description="Publish your codename, rank badge, XP, and active streak to the global standings directory."
            enabled={showOnLeaderboard}
            onToggle={onToggleLeaderboard}
          />
        </div>
      </section>

      <section className="p-4 sm:p-6 space-y-3">
        <div>
          <h3 className="font-display text-base font-bold text-ink-100">Data Visibility Ledger</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            Exact field-level exposure based on your current visibility preference.
          </p>
        </div>

        <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {EXPOSURE_FIELDS.map((row) => {
            const stateText = showOnLeaderboard ? row.publicWhenVisible : row.privateWhenHidden;
            const isPublic = stateText === 'Visible';
            return (
              <div key={row.field} className="py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                <span className="text-xs font-medium text-ink-200 break-words">{row.field}</span>
                <span
                  className={`font-mono text-xs font-semibold shrink-0 ${
                    isPublic ? 'text-accent-sec-400' : 'text-ink-400'
                  }`}
                >
                  {stateText}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
