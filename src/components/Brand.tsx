import React from 'react';
import { getBackgroundPreset, type BackgroundThemeId } from '../data/backgrounds';
import { usePopcorn } from '../store/usePopcornStore';
import type { ReactionType } from '../types';
import iconProjector from '../assets/images/icon_3d_projector_1796873893509.jpg';
import iconPopcorn from '../assets/images/icon_3d_popcorn_1796873890470.jpg';
import iconScreen from '../assets/images/icon_3d_screen_1796873890490.jpg';
import iconAudio from '../assets/images/icon_3d_audio_1796873890715.jpg';
import iconReel from '../assets/images/icon_3d_reel_1796873891018.jpg';
import popcornCinemaDaytime from '../assets/images/popcorn_cinema_wide_daytime.jpg';
import popcornCinemaInterior from '../assets/images/popcorn_cinema_interior.png';

export { popcornCinemaDaytime, popcornCinemaInterior };

export type Studio3DIconName = 'projector' | 'popcorn' | 'screen' | 'audio' | 'reel';

const STUDIO_3D_ICONS: Record<Studio3DIconName, string> = {
  projector: iconProjector,
  popcorn: iconPopcorn,
  screen: iconScreen,
  audio: iconAudio,
  reel: iconReel,
};

export function Icon3D({
  name,
  size = 36,
  blend = false,
  className = '',
}: {
  name: Studio3DIconName;
  size?: number;
  blend?: boolean;
  className?: string;
}) {
  return (
    <img
      src={STUDIO_3D_ICONS[name]}
      alt=""
      style={{ width: size, height: size }}
      className={`object-cover select-none pointer-events-none shrink-0 ${
        blend ? 'mix-blend-lighten rounded-2xl' : 'rounded-xl border border-white/10 bg-[#0B0C10]'
      } ${className}`}
      draggable={false}
    />
  );
}

const popcornIconSvg = '/popcornplay-icon.svg';
const popcornLockupSvg = '/popcornplay-lockup.svg';

export function Logo({
  size = 44,
  glow = true,
  variant = 'mark',
  showWordmark = false,
}: {
  size?: number;
  glow?: boolean;
  variant?: 'mark' | 'lockup';
  showWordmark?: boolean;
}) {
  if (variant === 'lockup' || showWordmark) {
    const height = Math.round(size);
    const width = Math.round((height * 965) / 250);
    return (
      <div
        className="relative inline-flex items-center justify-center select-none shrink-0 group"
        style={{ width, height }}
      >
        {glow && (
          <div
            className="absolute inset-1 rounded-3xl blur-2xl opacity-55 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(245,218,191,0.5) 0%, rgba(108,21,30,0.45) 60%, transparent 82%)',
            }}
          />
        )}
        <img
          src={popcornLockupSvg}
          alt="PopcornPlay"
          draggable={false}
          className="relative w-full h-full object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.55)]"
        />
      </div>
    );
  }

  const iconWidth = Math.round((size * 260) / 280);
  return (
    <div className="relative inline-flex items-center justify-center select-none shrink-0 group">
      <div
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: iconWidth, height: size }}
      >
        {glow && (
          <div
            className="absolute inset-0 rounded-2xl blur-xl opacity-50 pointer-events-none transition-opacity group-hover:opacity-80"
            style={{
              background:
                'radial-gradient(circle, rgba(245,218,191,0.75) 0%, rgba(108,21,30,0.5) 60%, transparent 80%)',
            }}
          />
        )}
        <img
          src={popcornIconSvg}
          alt="PopcornPlay"
          draggable={false}
          className="relative w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)]"
        />
      </div>
    </div>
  );
}

export function AnimatedLogo({ size = 148 }: { size?: number }) {
  const height = Math.round(size);
  const width = Math.round((height * 260) / 280);
  return (
    <div
      className="relative inline-flex items-center justify-center select-none group"
      style={{ width, height }}
    >
      <div
        className="absolute inset-0 rounded-full blur-2xl opacity-65 pointer-events-none animate-pulse"
        style={{
          background:
            'radial-gradient(circle, rgba(108,21,30,0.75) 0%, rgba(245,218,191,0.45) 55%, transparent 82%)',
        }}
      />
      <img
        src={popcornIconSvg}
        alt="PopcornPlay"
        draggable={false}
        className="relative w-full h-full object-contain drop-shadow-[0_12px_30px_rgba(0,0,0,0.65)]"
      />
    </div>
  );
}

export function Emoji3D({ name, size = 28 }: { name: ReactionType | string; size?: number }) {
  return (
    <img
      src={`/images/3d/${name}.png`}
      alt={name}
      style={{ width: size, height: size }}
      className="object-contain select-none pointer-events-none"
      draggable={false}
    />
  );
}

export function Ambient({
  cinema = false,
  themeId,
}: {
  cinema?: boolean;
  themeId?: BackgroundThemeId;
}) {
  const { backgroundTheme, customBackgroundUrl } = usePopcorn();
  const preset = getBackgroundPreset(themeId ?? backgroundTheme);
  const [customFailed, setCustomFailed] = React.useState(false);

  React.useEffect(() => {
    setCustomFailed(false);
  }, [customBackgroundUrl]);

  const activeImageUrl =
    customBackgroundUrl && !customFailed ? customBackgroundUrl : preset.imageUrl;

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 transition-all duration-500">
      {!cinema && (
        <>
          <img
            key={activeImageUrl}
            src={activeImageUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => {
              if (customBackgroundUrl && !customFailed) {
                setCustomFailed(true);
              }
            }}
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.03] blur-[2px] brightness-[0.88] saturate-[1.08]"
            draggable={false}
          />
          <div
            className="absolute inset-0 transition-all duration-500"
            style={{ background: preset.overlayCss }}
          />
        </>
      )}
      {cinema && (
        <>
          <img
            src={popcornCinemaInterior}
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-center"
            draggable={false}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 40%, rgba(14,15,18,0.45) 0%, rgba(14,15,18,0.85) 100%)',
            }}
          />
        </>
      )}
    </div>
  );
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${m}:${String(rem).padStart(2, '0')}`;
}
