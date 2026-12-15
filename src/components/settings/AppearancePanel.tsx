import { useRef, type ChangeEvent } from 'react';
import { Check, Image as ImageIcon, Sliders, Sparkles, Trash2, Upload, Video } from 'lucide-react';
import { BACKGROUNDS } from '../../data/collections';
import { sanitizeMediaUrl } from '../../lib/progression';
import type { SiteTheme } from '../../store/types';
import { SliderBox } from './SharedControls';

type BgType = 'default' | 'image' | 'video' | 'animated';

const SITE_COLORS = ['#050609', '#0b0d12', '#12151d', '#150f24', '#06161d', '#091a16', '#190b10', '#161309'];

const THEMES: { id: SiteTheme; label: string; detail: string; primary: string; secondary: string }[] = [
  { id: 'void', label: 'Void', detail: 'Indigo / obsidian', primary: '#6366f1', secondary: '#38bdf8' },
  { id: 'nexus', label: 'Nexus', detail: 'Cyan / slate', primary: '#38bdf8', secondary: '#60a5fa' },
  { id: 'eclipse', label: 'Eclipse', detail: 'Plum / midnight', primary: '#c084fc', secondary: '#f472b6' },
  { id: 'titan', label: 'Titan', detail: 'Amber / bronze', primary: '#facc15', secondary: '#fb923c' },
  { id: 'forge', label: 'Forge', detail: 'Ember / graphite', primary: '#fb923c', secondary: '#fbbf24' },
  { id: 'shogun', label: 'Shogun', detail: 'Crimson / lacquer', primary: '#fb7185', secondary: '#fbbf24' },
  { id: 'rogue', label: 'Rogue', detail: 'Emerald / carbon', primary: '#34d399', secondary: '#a3e635' },
  { id: 'overdrive', label: 'Overdrive', detail: 'Cobalt / alloy', primary: '#60a5fa', secondary: '#38bdf8' },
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
    <div className="divide-y divide-white/[0.08]">
      {/* Section 1: Theme Palette */}
      <section className="p-4 sm:p-6 space-y-4">
        <div>
          <span className="text-xs font-medium text-accent-400">Appearance</span>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Interface Theme</h2>
          <p className="text-xs text-ink-400 mt-0.5">
            Select the STRYVEN obsidian accent system applied across navigation, controls, charts, and surfaces.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {THEMES.map((item) => {
            const selected = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChooseTheme(item.id)}
                className={`relative rounded-lg border p-3.5 text-left transition min-h-[84px] ${
                  selected
                    ? 'border-accent-400 bg-accent-500/[0.12]'
                    : 'border-white/[0.1] bg-ink-950/60 hover:border-white/25'
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-sm border border-white/25" style={{ background: item.primary }} />
                    <span className="h-3.5 w-3.5 rounded-sm border border-white/20" style={{ background: item.secondary }} />
                  </div>
                  {selected && <Check size={14} className="text-accent-sec-400 shrink-0" />}
                </div>
                <strong className="block text-sm font-bold text-ink-100">{item.label}</strong>
                <span className="mt-0.5 block text-xs text-ink-400">{item.detail}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: Backdrop Surface Tint */}
      <section className="p-4 sm:p-6 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-ink-100">Backdrop Base Tint</h3>
            <p className="text-xs text-ink-400 mt-0.5">Override the base obsidian canvas hue if desired.</p>
          </div>
          {customSiteColor && (
            <button
              type="button"
              onClick={() => onChooseTheme(theme)}
              className="text-xs font-semibold text-accent-sec-400 hover:underline min-h-[44px]"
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
              className={`h-11 w-11 rounded-lg border-2 transition ${
                customSiteColor.toLowerCase() === color.toLowerCase()
                  ? 'scale-105 border-accent-sec-400'
                  : 'border-white/20 hover:border-white/40'
              }`}
            />
          ))}
          <label className="flex cursor-pointer items-center gap-2 rounded-[4px] border border-white/15 bg-ink-950/75 px-3.5 min-h-[44px] text-xs text-ink-200 hover:border-white/30">
            <input
              type="color"
              aria-label="Pick custom backdrop color"
              value={customSiteColor || '#050609'}
              onChange={(e) => onChooseSiteColor(e.target.value)}
              className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
            />
            <span>Custom</span>
          </label>
        </div>
      </section>

      {/* Section 3: Background Engine */}
      <section className="p-4 sm:p-6 space-y-5">
        <div>
          <h3 className="font-display text-base font-bold text-ink-100">Background Mode</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            Switch between the obsidian grid canvas, animated presets, custom image, or looping video backdrop.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'default', label: 'Obsidian Default', icon: Sparkles },
              { id: 'animated', label: 'Animated Presets', icon: Sliders },
              { id: 'image', label: 'Custom Image', icon: ImageIcon },
              { id: 'video', label: 'Custom Video', icon: Video },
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

        {/* Clean Hairline Upload Columns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border border-white/[0.08] rounded-[4px] bg-ink-950/50">
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="eyebrow-label text-ink-300">Image Backdrop</span>
              {customBackground && (
                <button
                  type="button"
                  onClick={onClearBackgroundImage}
                  className="flex items-center gap-1 text-xs text-danger-400 hover:underline min-h-[40px]"
                >
                  <Trash2 size={13} /> Remove
                </button>
              )}
            </div>
            {safeBgImagePreview && (
              <img src={safeBgImagePreview} alt="Custom background preview" className="h-24 w-full rounded-[4px] object-cover border border-white/[0.1]" />
            )}
            <button type="button" disabled={uploading} onClick={() => imageRef.current?.click()} className="btn-ghost w-full text-xs">
              <Upload size={14} />
              <span>{uploading ? 'Processing…' : customBackground ? 'Replace Image' : 'Upload Image (max 10MB)'}</span>
            </button>
            <input ref={imageRef} hidden type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => onUploadMedia(e, 'image')} />
          </div>

          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="eyebrow-label text-ink-300">Video Backdrop</span>
              {backgroundVideo && (
                <button
                  type="button"
                  onClick={onClearBackgroundVideo}
                  className="flex items-center gap-1 text-xs text-danger-400 hover:underline min-h-[36px]"
                >
                  <Trash2 size={13} /> Remove
                </button>
              )}
            </div>
            {safeBgVideoPreview && (
              <video src={safeBgVideoPreview} muted loop playsInline autoPlay className="h-24 w-full rounded-[4px] object-cover border border-white/[0.1]" />
            )}
            <button type="button" disabled={uploading} onClick={() => videoRef.current?.click()} className="btn-ghost w-full text-xs">
              <Upload size={14} />
              <span>{uploading ? 'Processing…' : backgroundVideo ? 'Replace Video' : 'Upload Video (max 50MB)'}</span>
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
                  className={`relative flex h-16 flex-col justify-end rounded-[4px] border p-2.5 text-left transition ${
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2 border-t border-white/[0.08]">
          <SliderBox label="Brightness" value={`${backgroundBrightness}%`} min={20} max={150} current={backgroundBrightness} onChange={onSetBrightness} />
          <SliderBox label="Blur" value={`${clampedBlur}px`} min={0} max={4} current={clampedBlur} onChange={onSetBlur} />
          <SliderBox label="Dark Overlay" value={`${backgroundDarken}%`} min={0} max={90} current={backgroundDarken} onChange={onSetDarken} />
        </div>
      </section>
    </div>
  );
}
