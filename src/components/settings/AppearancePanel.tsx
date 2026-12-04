import { useRef, type ChangeEvent } from 'react';
import { Check, Image as ImageIcon, Sliders, Sparkles, Trash2, Upload, Video } from 'lucide-react';
import { BACKGROUNDS } from '../../data/collections';
import { sanitizeMediaUrl } from '../../lib/progression';
import type { SiteTheme } from '../../store/types';
import { SliderBox } from './SharedControls';

type BgType = 'default' | 'image' | 'video' | 'animated';

const SITE_COLORS = ['#070a12', '#0b0e18', '#121725', '#160f2b', '#061923', '#091f19', '#190b10', '#161309'];

const THEMES: { id: SiteTheme; label: string; detail: string; color: string }[] = [
  { id: 'void', label: 'Void', detail: 'Violet / obsidian', color: '#a78bfa' },
  { id: 'nexus', label: 'Nexus', detail: 'Cyan / deep space', color: '#5cecff' },
  { id: 'eclipse', label: 'Eclipse', detail: 'Amethyst / night', color: '#8b5cf6' },
  { id: 'titan', label: 'Titan', detail: 'Gold / stone', color: '#f4c95d' },
  { id: 'forge', label: 'Forge', detail: 'Ember / graphite', color: '#ff7a18' },
  { id: 'shogun', label: 'Shogun', detail: 'Crimson / lacquer', color: '#f43f5e' },
  { id: 'rogue', label: 'Rogue', detail: 'Emerald / forest', color: '#10b981' },
  { id: 'overdrive', label: 'Overdrive', detail: 'Electric / steel', color: '#3b82f6' },
];

interface AppearancePanelProps {
  theme: SiteTheme;
  customSiteColor: string;
  backgroundType: BgType;
  customBackground: string | null;
  backgroundVideo: string | null;
  selectedBackgroundId: string | null;
  backgroundBrightness: number;
  backgroundBlur: number;
  backgroundDarken: number;
  uploading: boolean;
  onChooseTheme: (theme: SiteTheme) => void;
  onChooseSiteColor: (color: string) => void;
  onSetBackgroundType: (type: BgType) => void;
  onClearBackgroundImage: () => void;
  onClearBackgroundVideo: () => void;
  onUploadMedia: (event: ChangeEvent<HTMLInputElement>, kind: 'image' | 'video') => void;
  onSelectPreset: (id: string) => void;
  onSetBrightness: (v: number) => void;
  onSetBlur: (v: number) => void;
  onSetDarken: (v: number) => void;
}

export function AppearancePanel({
  theme,
  customSiteColor,
  backgroundType,
  customBackground,
  backgroundVideo,
  selectedBackgroundId,
  backgroundBrightness,
  backgroundBlur,
  backgroundDarken,
  uploading,
  onChooseTheme,
  onChooseSiteColor,
  onSetBackgroundType,
  onClearBackgroundImage,
  onClearBackgroundVideo,
  onUploadMedia,
  onSelectPreset,
  onSetBrightness,
  onSetBlur,
  onSetDarken,
}: AppearancePanelProps) {
  const imageRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  const safeBgImagePreview = sanitizeMediaUrl(customBackground, 'image');
  const safeBgVideoPreview = sanitizeMediaUrl(backgroundVideo, 'video');
  const clampedBlur = Math.min(Math.max(backgroundBlur, 0), 4);

  return (
    <div className="space-y-5">
      <section className="sv-panel p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-ink-100">Interface Theme</h2>
          <p className="text-xs text-ink-400 mt-0.5">Select the atmosphere and accent palette across all 8 pages.</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {THEMES.map((item) => {
            const selected = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChooseTheme(item.id)}
                className={`rounded-xl border p-3.5 text-left transition min-h-[82px] ${
                  selected ? 'border-accent-400 bg-accent-500/15' : 'border-white/[0.1] bg-ink-950/60 hover:border-white/25'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="h-3.5 w-3.5 rounded-sm border border-white/25" style={{ background: item.color }} />
                  {selected && <span className="font-mono text-xs font-bold text-accent-sec-400">ACTIVE</span>}
                </div>
                <b className="block text-sm font-bold text-ink-100">{item.label}</b>
                <small className="mt-0.5 block text-xs text-ink-400">{item.detail}</small>
              </button>
            );
          })}
        </div>

        <div className="space-y-3 sv-divider pt-4">
          <div className="flex items-center justify-between gap-3">
            <span className="eyebrow-label text-ink-300">Custom Backdrop Tint</span>
            {customSiteColor && (
              <button
                type="button"
                onClick={() => onChooseTheme(theme)}
                className="text-xs font-semibold text-accent-sec-400 hover:underline"
              >
                Reset to theme default
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {SITE_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Backdrop color ${color}`}
                onClick={() => onChooseSiteColor(color)}
                style={{ background: color }}
                className={`h-8 w-8 rounded-lg border-2 transition ${
                  customSiteColor.toLowerCase() === color.toLowerCase() ? 'scale-110 border-accent-sec-400' : 'border-white/20'
                }`}
              />
            ))}
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-ink-950 px-3 min-h-[38px] text-xs text-ink-300">
              <input
                type="color"
                aria-label="Pick custom backdrop color"
                value={customSiteColor || '#070a12'}
                onChange={(e) => onChooseSiteColor(e.target.value)}
                className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
              />
              <span>Custom</span>
            </label>
          </div>
        </div>
      </section>

      <section className="sv-panel p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-ink-100">Visual Background Engine</h2>
          <p className="text-xs text-ink-400 mt-0.5">Configure animated presets, custom images, or looping video backdrop.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'default', label: 'Default', icon: Sparkles },
              { id: 'image', label: 'Custom Image', icon: ImageIcon },
              { id: 'video', label: 'Custom Video', icon: Video },
              { id: 'animated', label: 'Animated Presets', icon: Sliders },
            ] as { id: BgType; label: string; icon: typeof Sparkles }[]
          ).map((opt) => {
            const Icon = opt.icon;
            const selected = backgroundType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetBackgroundType(opt.id)}
                className={`btn-ghost text-xs ${selected ? '!border-accent-400 !bg-accent-500/20 text-ink-100' : ''}`}
              >
                <Icon size={14} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sv-well p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="eyebrow-label text-ink-300">Custom Image</span>
              {customBackground && (
                <button
                  type="button"
                  onClick={onClearBackgroundImage}
                  className="flex items-center gap-1 text-xs text-danger-400 hover:underline"
                >
                  <Trash2 size={13} /> Remove
                </button>
              )}
            </div>
            {safeBgImagePreview && (
              <img src={safeBgImagePreview} alt="Custom background preview" className="h-24 w-full rounded-lg object-cover border border-white/[0.1]" />
            )}
            <button type="button" disabled={uploading} onClick={() => imageRef.current?.click()} className="btn-ghost w-full text-xs">
              <Upload size={14} />
              <span>{uploading ? 'Processing…' : customBackground ? 'Replace Image' : 'Select Image (max 10MB)'}</span>
            </button>
            <input ref={imageRef} hidden type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => onUploadMedia(e, 'image')} />
          </div>

          <div className="sv-well p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="eyebrow-label text-ink-300">Custom Video</span>
              {backgroundVideo && (
                <button
                  type="button"
                  onClick={onClearBackgroundVideo}
                  className="flex items-center gap-1 text-xs text-danger-400 hover:underline"
                >
                  <Trash2 size={13} /> Remove
                </button>
              )}
            </div>
            {safeBgVideoPreview && (
              <video src={safeBgVideoPreview} muted loop playsInline autoPlay className="h-24 w-full rounded-lg object-cover border border-white/[0.1]" />
            )}
            <button type="button" disabled={uploading} onClick={() => videoRef.current?.click()} className="btn-ghost w-full text-xs">
              <Upload size={14} />
              <span>{uploading ? 'Processing…' : backgroundVideo ? 'Replace Video' : 'Select Video (max 50MB)'}</span>
            </button>
            <input ref={videoRef} hidden type="file" accept="video/mp4,video/webm,video/ogg" onChange={(e) => onUploadMedia(e, 'video')} />
          </div>
        </div>

        <div className="space-y-2.5">
          <span className="eyebrow-label block text-ink-300">Atmosphere Presets</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {BACKGROUNDS.map((bg) => {
              const selected = selectedBackgroundId === bg.id;
              return (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => onSelectPreset(bg.id)}
                  style={{ background: bg.css }}
                  className={`relative flex h-16 flex-col justify-end rounded-xl border p-2.5 text-left transition ${
                    selected ? 'border-accent-sec-400 ring-2 ring-accent-sec-400/40' : 'border-white/15 hover:border-white/30'
                  }`}
                >
                  <span className="text-xs font-bold text-white drop-shadow">{bg.name}</span>
                  {selected && <Check size={14} className="absolute right-2 top-2 text-accent-sec-400" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
          <SliderBox label="Brightness" value={`${backgroundBrightness}%`} min={20} max={150} current={backgroundBrightness} onChange={onSetBrightness} />
          <SliderBox label="Blur" value={`${clampedBlur}px`} min={0} max={4} current={clampedBlur} onChange={onSetBlur} />
          <SliderBox label="Dark Overlay" value={`${backgroundDarken}%`} min={0} max={90} current={backgroundDarken} onChange={onSetDarken} />
        </div>
      </section>
    </div>
  );
}
