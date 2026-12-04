import { LogOut, Shield } from 'lucide-react';
import { ToggleRow } from './SharedControls';

interface PrivacyPanelProps {
  cloudConfigured: boolean;
  userEmail: string | null;
  showOnLeaderboard: boolean;
  sendingReset: boolean;
  signingOut: boolean;
  onToggleLeaderboard: () => void;
  onSendPasswordReset: () => void;
  onRequestSignOut: () => void;
}

export function PrivacyPanel({
  cloudConfigured,
  userEmail,
  showOnLeaderboard,
  sendingReset,
  signingOut,
  onToggleLeaderboard,
  onSendPasswordReset,
  onRequestSignOut,
}: PrivacyPanelProps) {
  return (
    <section className="sv-panel p-5 sm:p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent-500/30 bg-accent-500/10 text-accent-400">
          <Shield size={20} />
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-ink-100">Privacy &amp; Security</h2>
          <p className="text-xs text-ink-400">Manage leaderboard visibility, password recovery, and active session controls.</p>
        </div>
      </div>

      <ToggleRow
        label="Public Leaderboard Sync"
        description="Allow your codename, rank, and XP summary to sync to the Supabase leaderboard table."
        enabled={showOnLeaderboard}
        onToggle={onToggleLeaderboard}
      />

      <div className="sv-well p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <strong className="block text-xs font-bold text-ink-100">Password Recovery</strong>
          <span className="text-xs text-ink-400">
            {cloudConfigured ? 'Send a password reset link to your registered email.' : 'Requires Supabase cloud configuration.'}
          </span>
        </div>
        <button
          type="button"
          disabled={sendingReset || !userEmail || !cloudConfigured}
          onClick={onSendPasswordReset}
          className="btn-ghost text-xs"
        >
          {sendingReset ? 'Sending…' : 'Request Password Reset'}
        </button>
      </div>

      <div className="rounded-xl border border-danger-500/30 bg-danger-500/10 p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <strong className="block text-xs font-bold text-danger-400">Sign Out</strong>
          <span className="text-xs text-ink-300">End your current session on this device. Saved data remains intact.</span>
        </div>
        <button type="button" disabled={signingOut} onClick={onRequestSignOut} className="btn-danger text-xs">
          <LogOut size={14} />
          <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
        </button>
      </div>
    </section>
  );
}
