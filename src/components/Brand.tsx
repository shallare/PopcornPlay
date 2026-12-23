import React from 'react';
import {
  getBackgroundPreset,
  isVideoBackgroundUrl,
  type BackgroundThemeId,
} from '../data/backgrounds';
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

const EXPLODING_KERNELS: {
  x: string;
  y: string;
  rot: string;
  delay: string;
  size: number;
}[] = [
  { x: '-118px', y: '-110px', rot: '-210deg', delay: '0.16s', size: 22 },
  { x: '-72px', y: '-148px', rot: '-140deg', delay: '0.18s', size: 26 },
  { x: '-22px', y: '-164px', rot: '-65deg', delay: '0.15s', size: 28 },
  { x: '34px', y: '-156px', rot: '85deg', delay: '0.17s', size: 25 },
  { x: '84px', y: '-136px', rot: '165deg', delay: '0.19s', size: 24 },
  { x: '126px', y: '-96px', rot: '220deg', delay: '0.21s', size: 21 },
  { x: '-142px', y: '-56px', rot: '-260deg', delay: '0.24s', size: 19 },
  { x: '144px', y: '-48px', rot: '245deg', delay: '0.25s', size: 19 },
  { x: '-96px', y: '-92px', rot: '-120deg', delay: '0.28s', size: 22 },
  { x: '-44px', y: '-120px', rot: '-45deg', delay: '0.26s', size: 24 },
  { x: '10px', y: '-132px', rot: '35deg', delay: '0.22s', size: 26 },
  { x: '62px', y: '-104px', rot: '115deg', delay: '0.27s', size: 22 },
  { x: '106px', y: '-74px', rot: '195deg', delay: '0.30s', size: 20 },
  { x: '-62px', y: '-76px', rot: '-180deg', delay: '0.32s', size: 18 },
  { x: '48px', y: '-78px', rot: '145deg', delay: '0.33s', size: 18 },
];

export function PopcornExplosionLoader({ message = 'Chargement de votre salle...' }: { message?: string }) {
  return (
    <div
      className="fixed inset-0 z-[200] bg-[#08070B] text-white flex flex-col items-center justify-center px-6 overflow-hidden select-none"
      role="status"
      aria-live="polite"
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(108,21,30,0.34) 0%, rgba(28,12,16,0.28) 38%, rgba(8,7,11,0.98) 76%)',
        }}
      />

      <div className="relative flex flex-col items-center">
        {/* Bursting Bucket & Kernels Stage */}
        <div className="relative w-[220px] h-[200px] flex items-end justify-center pb-2">
          <div
            className="animate-popcorn-glow absolute inset-x-4 top-2 bottom-4 rounded-full blur-2xl pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(242,196,94,0.45) 0%, rgba(217,65,84,0.38) 52%, transparent 78%)',
            }}
          />

          {/* Exploding Golden-Cream Kernels */}
          <div className="absolute left-1/2 bottom-[76px] -translate-x-1/2 pointer-events-none">
            {EXPLODING_KERNELS.map((k, idx) => (
              <svg
                key={idx}
                viewBox="0 0 36 36"
                width={k.size}
                height={k.size}
                className="animate-popcorn-kernel absolute -left-3 -top-3 drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]"
                style={
                  {
                    '--px': k.x,
                    '--py': k.y,
                    '--pr': k.rot,
                    animationDelay: k.delay,
                  } as React.CSSProperties
                }
              >
                <defs>
                  <linearGradient id={`pk-${idx}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFF9DF" />
                    <stop offset="100%" stopColor="#F2BD65" />
                  </linearGradient>
                </defs>
                <g stroke="#572B22" strokeWidth="2.5">
                  <circle cx="13" cy="14" r="7.5" fill={`url(#pk-${idx})`} />
                  <circle cx="23" cy="13" r="6.8" fill={`url(#pk-${idx})`} />
                  <circle cx="18" cy="22" r="7.8" fill={`url(#pk-${idx})`} />
                </g>
              </svg>
            ))}
          </div>

          {/* Official PopcornPlay Striped Bucket */}
          <div className="animate-popcorn-bucket relative w-[128px] h-[138px]">
            <img
              src={popcornIconSvg}
              alt="PopcornPlay"
              draggable={false}
              className="w-full h-full object-contain drop-shadow-[0_14px_32px_rgba(0,0,0,0.72)]"
            />
          </div>
        </div>

        {/* PopcornPlay Wordmark matching public/popcornplay-lockup.svg */}
        <div className="animate-popcorn-wordmark mt-3 flex flex-col items-center gap-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 720 120"
            className="w-[260px] sm:w-[320px] h-auto drop-shadow-[0_6px_20px_rgba(0,0,0,0.65)]"
            role="img"
            aria-label="PopcornPlay"
          >
            <g fontFamily="Lexend, Arial, sans-serif" fontSize="92" fontWeight="800">
              <text x="20" y="92" fill="#F2C45E" textLength="360" lengthAdjust="spacingAndGlyphs">
                Popcorn
              </text>
              <text x="388" y="92" fill="#D94154" textLength="96" lengthAdjust="spacingAndGlyphs">
                Pl
              </text>
              <path
                d="M498 33q0-5 5-2l50 28q5 3 0 6l-50 28q-5 3-5-2z"
                fill="#D94154"
                stroke="#6E1529"
                strokeLinejoin="round"
                strokeWidth="6.5"
              />
              <path
                d="M509 41v14"
                fill="none"
                stroke="#FFE6B9"
                strokeLinecap="round"
                strokeWidth="4"
                opacity="0.92"
              />
              <text x="564" y="92" fill="#D94154" textLength="88" lengthAdjust="spacingAndGlyphs">
                y
              </text>
            </g>
          </svg>

          {/* Smooth GPU progress bar sweep */}
          <div className="w-44 h-1 rounded-full bg-white/12 overflow-hidden">
            <div className="animate-popcorn-sweep w-20 h-full rounded-full bg-gradient-to-r from-[#D94154] via-[#F2C45E] to-[#9DE8FF]" />
          </div>
          <p className="text-[11px] font-medium tracking-wide text-white/65">{message}</p>
        </div>
      </div>
    </div>
  );
}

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
  const {
    backgroundTheme,
    customBackgroundUrl,
    canUseLiveBg,
    isLivePreviewActive,
    livePreviewRemainingSec,
    setActiveTab,
  } = usePopcorn();
  const preset = getBackgroundPreset(themeId ?? backgroundTheme);
  const [customFailed, setCustomFailed] = React.useState(false);

  React.useEffect(() => {
    setCustomFailed(false);
  }, [customBackgroundUrl]);

  const hasValidCustom = Boolean(customBackgroundUrl && !customFailed);
  const customIsVideo = hasValidCustom && isVideoBackgroundUrl(customBackgroundUrl);
  const liveAllowed = canUseLiveBg || isLivePreviewActive;
  const activeVideoUrl = liveAllowed
    ? customIsVideo
      ? customBackgroundUrl!
      : !hasValidCustom && preset.mediaType === 'video' && preset.videoUrl
        ? preset.videoUrl
        : null
    : null;

  const activeImageUrl = hasValidCustom && !customIsVideo ? customBackgroundUrl! : preset.imageUrl;

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 transition-opacity duration-300">
      {!cinema && (
        <>
          {activeVideoUrl ? (
            <video
              key={activeVideoUrl}
              src={activeVideoUrl}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              onError={() => {
                if (customBackgroundUrl && !customFailed) {
                  setCustomFailed(true);
                }
              }}
              className="absolute inset-0 w-full h-full object-cover object-center scale-[1.03] brightness-[0.86] saturate-[1.06]"
            />
          ) : (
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
          )}
          <div
            className="absolute inset-0"
            style={{ background: preset.overlayCss }}
          />
          {activeVideoUrl && isLivePreviewActive && (
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="pointer-events-auto fixed left-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:left-auto md:right-4 md:bottom-4 z-50 px-3 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-amber-300/40 text-[11px] font-semibold text-[#F5DABF] hover:bg-black/85 flex items-center gap-2 cursor-pointer transition-colors shadow-lg"
            >
              <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse" />
              <span className="tabular-nums">Aperçu Live · {livePreviewRemainingSec}s</span>
              <span className="hidden sm:inline text-white/75">· Débloquer</span>
            </button>
          )}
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
