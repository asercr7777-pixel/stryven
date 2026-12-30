import type { ShadowPresenceState } from '../../lib/shadow/types';
import { ShadowCore } from './ShadowCore';

interface ShadowLauncherProps {
  state: ShadowPresenceState;
  open: boolean;
  unreadCount: number;
  reducedMotion?: boolean;
  onToggle: () => void;
}

export function ShadowLauncher({
  state,
  open,
  unreadCount,
  reducedMotion = false,
  onToggle,
}: ShadowLauncherProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={open ? 'Minimize Shadow companion' : 'Open Shadow companion'}
      aria-expanded={open}
      data-testid="shadow-launcher"
      className="fixed bottom-[4.75rem] right-3.5 sm:right-5 md:bottom-5 z-[65] flex h-12 w-12 items-center justify-center rounded-full border border-[#8C5CFF]/50 bg-[#0A0E1B]/92 shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur-md transition hover:border-[#8C5CFF] hover:bg-[#11162A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8C5CFF]"
    >
      <ShadowCore state={state} size="sm" reducedMotion={reducedMotion} />
      {!open && unreadCount > 0 && (
        <span
          aria-label={`${unreadCount} unread Shadow updates`}
          className="absolute -top-1 -right-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full border border-[#05060B] bg-[#3975E8] px-1 font-mono text-[10px] font-bold text-white"
        >
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  );
}
