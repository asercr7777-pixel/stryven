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
  return (
    <section className="sv-panel p-5 sm:p-6 space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-ink-100">Hunter Personalization</h2>
        <p className="text-xs text-ink-400 mt-0.5">Customize your Hunter codename, emblem, and profile accent colors.</p>
      </div>

      <div className="space-y-2">
        <label htmlFor="hunter-codename" className="eyebrow-label text-ink-300 block">
          Hunter Codename
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onCommitCodename();
          }}
          className="flex flex-wrap items-center gap-2.5 max-w-md"
        >
          <input
            id="hunter-codename"
            className="input flex-1 min-w-[180px]"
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
            className="btn-primary text-xs shrink-0"
          >
            {saveCodenameLabel}
          </button>
        </form>
        {codenameError && <p className="text-xs text-danger-400">{codenameError}</p>}
      </div>

      <div className="space-y-2.5">
        <span className="eyebrow-label block text-ink-300">Avatar Emblem</span>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 max-w-2xl">
          {AVATARS.map((item) => (
            <button
              key={item}
              type="button"
              aria-label={`Avatar ${item}`}
              onClick={() => onSelectAvatar(item)}
              className={`flex h-11 items-center justify-center rounded-xl text-xl transition ${
                avatar === item
                  ? 'border-2 border-accent-sec-400 bg-accent-500/20'
                  : 'border border-white/[0.1] bg-ink-950/70 hover:border-white/30'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="space-y-2.5">
          <span className="eyebrow-label block text-ink-300">Name Highlight Color</span>
          <div className="flex flex-wrap gap-2.5">
            {NAME_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Name color ${color}`}
                onClick={() => onSelectNameColor(color)}
                style={{ background: color }}
                className={`h-9 w-9 rounded-lg border-2 transition ${nameColor === color ? 'scale-110 border-white' : 'border-transparent'}`}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <span className="eyebrow-label block text-ink-300">Banner Accent Color</span>
          <div className="flex flex-wrap gap-2.5">
            {BANNER_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Banner color ${color}`}
                onClick={() => onSelectBannerColor(color)}
                style={{ background: color }}
                className={`h-9 w-9 rounded-lg border-2 transition ${bannerColor === color ? 'scale-110 border-white' : 'border-transparent'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
