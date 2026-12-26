import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Check, Image as ImageIcon, Shield, Sliders, Sparkles, Trash2, Upload, Video } from 'lucide-react';
import { BACKGROUNDS } from '../../data/collections';
import { sanitizeMediaUrl } from '../../lib/progression';
import { getBackgroundObjectPath, getBackgroundUrl } from '../../lib/backgroundUpload';
import { SliderBox } from './SharedControls';

type BgType = 'default' | 'image' | 'video' | 'animated';

interface AppearancePanelProps {
  backgroundType: BgType;
  customBackground: string | null;
  backgroundVideo: string | null;
  selectedBackgroundId: string | null;
  backgroundBrightness: number;
  backgroundBlur: number;
  backgroundDarken: number;
  uploading: boolean;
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
  backgroundType,
  customBackground,
  backgroundVideo,
  selectedBackgroundId,
  backgroundBrightness,
  backgroundBlur,
  backgroundDarken,
  uploading,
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
  const [safeBgImagePreview, setSafeBgImagePreview] = useState<string | null>(null);
  const [safeBgVideoPreview, setSafeBgVideoPreview] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const resolve = async () => {
      const path = getBackgroundObjectPath(customBackground);
      const signedUrl = path ? await getBackgroundUrl(path) : null;
      if (!cancelled) setSafeBgImagePreview(signedUrl ?? sanitizeMediaUrl(customBackground, 'image'));
    };
    void resolve();
    return () => { cancelled = true; };
  }, [customBackground]);

  useEffect(() => {
    let cancelled = false;
    const resolve = async () => {
      const path = getBackgroundObjectPath(backgroundVideo);
      const signedUrl = path ? await getBackgroundUrl(path) : null;
      if (!cancelled) setSafeBgVideoPreview(signedUrl ?? sanitizeMediaUrl(backgroundVideo, 'video'));
    };
    void resolve();
    return () => { cancelled = true; };
  }, [backgroundVideo]);

  const clampedBlur = Math.min(Math.max(backgroundBlur, 0), 4);

  return (
    <div className="divide-y divide-white/[0.08]">
      {/* Unified Dark Hunter OS System Header */}
      <section className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="eyebrow-label text-accent-400">Appearance</span>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Dark Hunter OS Atmosphere</h2>
            <p className="text-xs text-ink-400 mt-0.5 max-w-xl leading-relaxed">
              STRYVEN enforces a single high-contrast obsidian, deep navy, electric blue, and royal purple command interface across all workspaces.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-md border border-[#39306E] bg-[#0B1020] px-3 py-2">
            <Shield size={14} className="text-accent-400" />
            <span className="font-mono text-xs text-ink-200">DARK HUNTER OS</span>
          </div>
        </div>
      </section>

      {/* Background Engine */}
      <section className="p-4 sm:p-6 space-y-5">
        <div>
          <h3 className="font-display text-base font-bold text-ink-100">Background Mode</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            Switch between the obsidian ambient canvas, dark atmosphere presets, custom image, or looping video backdrop.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'default', label: 'Obsidian Default', icon: Sparkles },
              { id: 'animated', label: 'Atmosphere Presets', icon: Sliders },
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
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border border-white/[0.08] rounded-[6px] bg-ink-950/50">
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
              <img src={safeBgImagePreview} alt="Custom background preview" className="h-24 w-full rounded-[6px] object-cover border border-white/[0.1]" />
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
              <video src={safeBgVideoPreview} muted loop playsInline autoPlay className="h-24 w-full rounded-[6px] object-cover border border-white/[0.1]" />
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
                  className={`relative flex h-16 flex-col justify-end rounded-[6px] border p-2.5 text-start transition ${
                    selected ? 'border-accent-sec-400 ring-2 ring-accent-sec-400/40' : 'border-white/15 hover:border-white/30'
                  }`}
                >
                  <span className="text-xs font-bold text-ink-100 drop-shadow">{bg.name}</span>
                  {selected && <Check size={14} className="absolute end-2 top-2 text-accent-sec-400" />}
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
