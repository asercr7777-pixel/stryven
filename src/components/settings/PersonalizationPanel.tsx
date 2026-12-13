import { sanitizeCssHexColor, sanitizeMediaUrl } from '../../lib/progression';

const AVATARS = ['🐺', '😈', '👑', '🔥', '⚡', '🌑', '🗡️', '🛡️', '⚔️', '🐉', '👻', '🦅', '🦁', '🐍', '🦊', '🐲', '💀', '🤴', '🥷', '🧙'];
const NAME_COLORS = ['#f4c95d', '#a78bfa', '#5cecff', '#76f5bd', '#fb7185', '#38bdf8', '#fbbf24', '#ec4899'];
const BANNER_COLORS = ['#1e1b4b', '#0c4a6e', '#14532d', '#4c1d95', '#0f172a', '#7f1d1d', '#78350f', '#831843'];

interface PersonalizationPanelProps {
  username: string;
  avatar: string;
  nameColor: string;
  bannerColor: string;
  codenameDraft: string;
  codenameError: string | null;
  onCodenameDraftChange: (v: string) => void;
  onCommitCodename: () => void;
  saveCodenameLabel?: string;
  onSelectAvatar: (avatar: string) => void;
  onSelectNameColor: (color: string) => void;
  onSelectBannerColor: (color: string) => void;
}

export function PersonalizationPanel({
  username,
  avatar,
  nameColor,
  bannerColor,
  codenameDraft,
  codenameError,
  onCodenameDraftChange,
  onCommitCodename,
  saveCodenameLabel = 'Save Codename',
  onSelectAvatar,
  onSelectNameColor,
  onSelectBannerColor,
}: PersonalizationPanelProps) {
  const safeBanner = sanitizeCssHexColor(bannerColor, '#1e1b4b');
  const safeName = nameColor ? sanitizeCssHexColor(nameColor, '') || undefined : undefined;
  const safeAvatarImg = /^(?:https?:|data:|blob:)/i.test(avatar.trim()) ? sanitizeMediaUrl(avatar, 'image') : null;

  return (
    <div className="divide-y divide-white/[0.08]">
      {/* Live Identity Preview Strip */}
      <section className="p-4 sm:p-6 space-y-4">
        <div>
          <span className="eyebrow-label text-accent-sec-400">Personalization</span>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Hunter Identity</h2>
          <p className="text-xs text-ink-400 mt-0.5">
            Changes sync directly to your Hunter Profile, Command Deck, and Leaderboard row.
          </p>
        </div>

        <div
          className="rounded-lg border border-white/[0.1] p-4 flex items-center gap-4"
          style={{
            background: `linear-gradient(120deg, ${safeBanner}99, rgb(var(--bg-canvas)))`,
          }}
        >
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-white/20 bg-ink-950/75 text-2xl shrink-0">
            {safeAvatarImg ? (
              <img
                src={safeAvatarImg}
                alt="Uploaded Hunter portrait"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              avatar || '🐺'
            )}
          </div>
          <div className="min-w-0">
            <span className="eyebrow-label block">Live Identity Preview</span>
            <strong className="font-display text-lg font-bold truncate block" style={{ color: safeName }}>
              {codenameDraft.trim() || username || 'Hunter'}
            </strong>
          </div>
        </div>
      </section>

      {/* Codename Field */}
      <section className="p-4 sm:p-6 space-y-2.5">
        <label htmlFor="hunter-codename" className="font-display text-base font-bold text-ink-100 block">
          Hunter Codename
        </label>
        <p className="text-xs text-ink-400">3 to 20 characters displayed across your workspace and public standings.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onCommitCodename();
          }}
          className="flex flex-col sm:flex-row sm:items-center gap-2.5 max-w-md pt-1"
        >
          <input
            id="hunter-codename"
            className="input flex-1 min-w-0"
            value={codenameDraft}
            maxLength={20}
            placeholder="Hunter name"
            onChange={(e) => onCodenameDraftChange(e.target.value)}
            onBlur={() => {
              const normalized = codenameDraft.trim().replace(/\s+/g, ' ').slice(0, 20);
              if (normalized.length >= 3 && normalized !== username) {
                onCommitCodename();
              }
            }}
          />
          <button
            type="submit"
            disabled={codenameDraft.trim().replace(/\s+/g, ' ').slice(0, 20) === username}
            className="btn-primary text-xs shrink-0 w-full sm:w-auto"
          >
            {saveCodenameLabel}
          </button>
        </form>
        {codenameError && <p className="text-xs text-danger-400">{codenameError}</p>}
      </section>

      {/* Avatar Emblem Grid */}
      <section className="p-4 sm:p-6 space-y-3">
        <div>
          <h3 className="font-display text-base font-bold text-ink-100">Avatar Emblem</h3>
          <p className="text-xs text-ink-400 mt-0.5">Select your default emblem symbol (custom portraits can be uploaded in Hunter Profile).</p>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 max-w-2xl">
          {AVATARS.map((item) => (
            <button
              key={item}
              type="button"
              aria-label={`Avatar ${item}`}
              onClick={() => onSelectAvatar(item)}
              className={`flex h-11 items-center justify-center rounded-lg text-xl transition ${
                avatar === item
                  ? 'border-2 border-accent-sec-400 bg-accent-500/20'
                  : 'border border-white/[0.1] bg-ink-950/60 hover:border-white/30'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {/* Highlight & Banner Presets */}
      <section className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
        <div className="p-4 sm:p-6 space-y-3">
          <h3 className="font-display text-sm font-bold text-ink-100">Name Highlight Color</h3>
          <div className="flex flex-wrap gap-2">
            {NAME_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Name color ${color}`}
                onClick={() => onSelectNameColor(color)}
                style={{ background: color }}
                className={`h-11 w-11 rounded-[4px] border-2 transition ${nameColor === color ? 'scale-105 border-white' : 'border-transparent hover:scale-105'}`}
              />
            ))}
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-3">
          <h3 className="font-display text-sm font-bold text-ink-100">Profile Banner Accent</h3>
          <div className="flex flex-wrap gap-2">
            {BANNER_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Banner color ${color}`}
                onClick={() => onSelectBannerColor(color)}
                style={{ background: color }}
                className={`h-11 w-11 rounded-[4px] border-2 transition ${bannerColor === color ? 'scale-105 border-white' : 'border-transparent hover:scale-105'}`}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
