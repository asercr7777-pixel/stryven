import { useState, useCallback, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { BACKGROUNDS } from '../data/collections';
import { sanitizeMediaUrl } from '../lib/progression';

export function Background() {
  const { state } = useStore();
  const [imgError, setImgError] = useState(false);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [state.customBackground]);
  useEffect(() => {
    setVideoError(false);
  }, [state.backgroundVideo]);

  const safeImageUrl = sanitizeMediaUrl(state.customBackground, 'image');
  const safeVideoUrl = sanitizeMediaUrl(state.backgroundVideo, 'video');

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
    return null;
  };

  return (
    <>
      <div className="fixed inset-0 pointer-events-none" style={{ background: '#05060B', zIndex: -1 }} />
      {renderBackgroundLayer()}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 76% 46% at 14% -8%, rgba(117, 69, 217, 0.14), transparent 64%), radial-gradient(ellipse 62% 40% at 88% 4%, rgba(57, 117, 232, 0.11), transparent 68%), radial-gradient(ellipse 56% 42% at 50% 108%, rgba(67, 58, 158, 0.08), transparent 72%)',
          zIndex: 2,
        }}
      />
      {state.backgroundDarken > 0 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{ backgroundColor: `rgba(5, 6, 11, ${state.backgroundDarken / 100})`, zIndex: 3 }}
        />
      )}
    </>
  );
}
