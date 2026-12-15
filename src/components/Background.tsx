import { useEffect, useState, useCallback } from 'react';
import { useStore } from '../store/useStore';
import { useAuth } from '../lib/auth';
import { BACKGROUNDS } from '../data/collections';
import { readScopedCustomBgColor, sanitizeCssHexColor, sanitizeMediaUrl } from '../lib/progression';

export function Background() {
  const { state } = useStore();
  const { user } = useAuth();
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [customColor, setCustomColor] = useState<string>(() =>
    readScopedCustomBgColor(localStorage, user?.id),
  );

  useEffect(() => {
    setImgError(false);
  }, [state.customBackground]);
  useEffect(() => {
    setVideoError(false);
  }, [state.backgroundVideo]);
  useEffect(() => {
    const syncColor = () => setCustomColor(readScopedCustomBgColor(localStorage, user?.id));
    syncColor();
    window.addEventListener('stryven-background-change', syncColor);
    window.addEventListener('storage', syncColor);
    return () => {
      window.removeEventListener('stryven-background-change', syncColor);
      window.removeEventListener('storage', syncColor);
    };
  }, [user?.id]);

  const safeImageUrl = sanitizeMediaUrl(state.customBackground, 'image');
  const safeVideoUrl = sanitizeMediaUrl(state.backgroundVideo, 'video');
  const safeCustomColor = customColor ? sanitizeCssHexColor(customColor, '') : '';

  const brightness = Math.max(0.35, Math.min(1.6, state.backgroundBrightness / 100));
  const blur = Math.min(Math.max(state.backgroundBlur, 0), 4);
  const blurFilter = blur > 0 ? `blur(${blur}px)` : 'none';
  const transform = blur > 0 ? 'scale(1.01)' : 'none';
  const handleVideoError = useCallback(() => setVideoError(true), []);

  const renderBackgroundLayer = () => {
    if (state.backgroundType === 'video' && safeVideoUrl && !videoError) {
      return (
        <video
          autoPlay
          muted
          loop
          playsInline
          preload="none"
          className="fixed inset-0 w-full h-full object-cover pointer-events-none"
          style={{ filter: `brightness(${brightness}) ${blurFilter}`, transform, zIndex: 0 }}
          src={safeVideoUrl}
          onError={handleVideoError}
          aria-hidden="true"
        />
      );
    }
    if (state.backgroundType === 'image' && safeImageUrl && !imgError) {
      return (
        <div
          className="fixed inset-0 pointer-events-none bg-cover bg-center bg-no-repeat"
          style={{
            backgroundImage: `url("${safeImageUrl}")`,
            filter: `brightness(${brightness}) ${blurFilter}`,
            transform,
            zIndex: 0,
          }}
          role="img"
          aria-label="Custom background"
        />
      );
    }
    if (state.backgroundType === 'animated' && state.selectedBackgroundId) {
      const bg = BACKGROUNDS.find((item) => item.id === state.selectedBackgroundId);
      if (bg) {
        return (
          <div
            className="fixed inset-0 pointer-events-none"
            style={{ background: bg.css, filter: `brightness(${brightness}) ${blurFilter}`, transform, zIndex: 0 }}
          />
        );
      }
    }
    if (safeCustomColor) {
      return (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{ background: safeCustomColor, zIndex: 0 }}
          aria-hidden="true"
        />
      );
    }
    return null;
  };

  return (
    <>
      <div className="fixed inset-0 pointer-events-none" style={{ background: 'rgb(var(--site-bg))', zIndex: -1 }} />
      {renderBackgroundLayer()}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{ background: 'var(--theme-background-overlay)', zIndex: 2 }}
      />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 68% 42% at 82% 0%, rgb(var(--rank-primary) / 0.11), transparent 64%), radial-gradient(ellipse 52% 38% at 10% 100%, rgb(var(--rank-secondary) / 0.06), transparent 70%)',
          zIndex: 2,
        }}
      />
      {state.backgroundDarken > 0 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{ backgroundColor: `rgb(var(--site-bg) / ${state.backgroundDarken / 100})`, zIndex: 3 }}
        />
      )}
    </>
  );
}
