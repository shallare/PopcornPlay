import React, { useEffect, useRef } from 'react';
import videojs from 'video.js';
import 'video.js/dist/video-js.css';

export interface VideoJsSubtitleTrack {
  lang: string;
  label: string;
  src: string;
}

export interface VideoJsPlayerProps {
  src: string;
  muted?: boolean;
  subtitleTracks?: VideoJsSubtitleTrack[];
  selectedSubtitleLang?: string;
  /** True strictly when the current user is the room host controlling playback. */
  isController?: boolean;
  /** Ref toggled true while applying remote host sync so Video.js events do not echo back. */
  isRemoteSyncRef?: React.MutableRefObject<boolean>;
  /** Optional className for outer wrapper */
  className?: string;
  onVideoElement?: (el: HTMLVideoElement | null) => void;
  onLoadedMetadata?: (vid: HTMLVideoElement) => void;
  onPlay?: (currentTime: number) => void;
  onPause?: (currentTime: number) => void;
  onSeeked?: (currentTime: number) => void;
  onRateChange?: (rate: number) => void;
  onTimeUpdate?: (currentTime: number, duration: number | undefined) => void;
  onEnded?: () => void;
  onTogglePlay?: () => void;
  onViewerLocalAttempt?: () => void;
  onFatalError?: () => void;
}

type VjsPlayer = ReturnType<typeof videojs>;

export function detectVideoMimeType(url: string): string {
  const lower = url.toLowerCase();
  if (/\.m3u8(\?|&|$)/i.test(lower)) return 'application/x-mpegURL';
  if (lower.includes('/api/autoflix/proxy')) {
    try {
      const qs = new URL(url, 'http://localhost').searchParams;
      const inner = (qs.get('url') || '').toLowerCase();
      if (/\.m3u8(\?|$)/i.test(inner)) return 'application/x-mpegURL';
      if (/\.webm(\?|$)/i.test(inner)) return 'video/webm';
      if (/\.mov(\?|$)/i.test(inner)) return 'video/quicktime';
      if (/\.mp4(\?|$)/i.test(inner)) return 'video/mp4';
    } catch {
      // fall through
    }
  }
  if (/\.webm(\?|&|$)/i.test(lower)) return 'video/webm';
  if (/\.mov(\?|&|$)/i.test(lower)) return 'video/quicktime';
  if (/\.ogg(\?|&|$)/i.test(lower)) return 'video/ogg';
  return 'video/mp4';
}

function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const VideoJsPlayer: React.FC<VideoJsPlayerProps> = ({
  src,
  muted = false,
  subtitleTracks = [],
  selectedSubtitleLang = 'off',
  isController = false,
  isRemoteSyncRef,
  className = '',
  onVideoElement,
  onLoadedMetadata,
  onPlay,
  onPause,
  onSeeked,
  onRateChange,
  onTimeUpdate,
  onEnded,
  onTogglePlay,
  onViewerLocalAttempt,
  onFatalError,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<VjsPlayer | null>(null);
  const isControllerRef = useRef(isController);
  isControllerRef.current = isController;
  const remoteSyncPropRef = useRef(isRemoteSyncRef);
  remoteSyncPropRef.current = isRemoteSyncRef;
  const callbacksRef = useRef({
    onVideoElement,
    onLoadedMetadata,
    onPlay,
    onPause,
    onSeeked,
    onRateChange,
    onTimeUpdate,
    onEnded,
    onTogglePlay,
    onViewerLocalAttempt,
    onFatalError,
  });

  callbacksRef.current = {
    onVideoElement,
    onLoadedMetadata,
    onPlay,
    onPause,
    onSeeked,
    onRateChange,
    onTimeUpdate,
    onEnded,
    onTogglePlay,
    onViewerLocalAttempt,
    onFatalError,
  };

  // Initialize Video.js player once (React 19 StrictMode safe)
  useEffect(() => {
    const container = containerRef.current;
    if (!container || playerRef.current) return;

    const videoEl = document.createElement('video-js');
    videoEl.classList.add('vjs-big-play-centered', 'vjs-popcornplay');
    videoEl.setAttribute('playsinline', 'true');
    videoEl.setAttribute('preload', 'auto');
    container.replaceChildren();
    container.appendChild(videoEl);

    const player = videojs(videoEl, {
      autoplay: false,
      controls: isController,
      fluid: false,
      fill: true,
      responsive: true,
      preload: 'auto',
      muted,
      playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 2],
      html5: {
        vhs: {
          overrideNative: true,
          enableLowInitialPlaylist: false,
          fastQualityChange: true,
          smoothQualityChange: true,
          bufferBasedABR: true,
          maxPlaylistRetries: 5,
        },
        nativeAudioTracks: false,
        nativeVideoTracks: false,
      },
      controlBar: {
        pictureInPictureToggle: false,
        remainingTimeDisplay: { displayNegative: false },
      },
      userActions: {
        hotkeys: () => {
          // Disable default hotkeys for non-hosts so viewers cannot pause or seek
          return isControllerRef.current;
        },
        click: false,
        doubleClick: true,
      },
    });

    playerRef.current = player;

    const techEl = () => player.el()?.querySelector('video') as HTMLVideoElement | null;
    const isRemote = () => Boolean(remoteSyncPropRef.current?.current);

    player.ready(() => {
      callbacksRef.current.onVideoElement?.(techEl());
    });

    player.on('loadedmetadata', () => {
      const vid = techEl();
      if (vid) {
        callbacksRef.current.onVideoElement?.(vid);
        callbacksRef.current.onLoadedMetadata?.(vid);
      }
    });

    player.on('play', () => {
      if (isRemote()) return;
      if (!isControllerRef.current) {
        callbacksRef.current.onViewerLocalAttempt?.();
        return;
      }
      const ct = player.currentTime() ?? 0;
      callbacksRef.current.onPlay?.(Number.isFinite(ct) ? ct : 0);
    });

    player.on('pause', () => {
      if (isRemote()) return;
      if (!isControllerRef.current) {
        callbacksRef.current.onViewerLocalAttempt?.();
        return;
      }
      const ct = player.currentTime() ?? 0;
      callbacksRef.current.onPause?.(Number.isFinite(ct) ? ct : 0);
    });

    player.on('seeked', () => {
      if (isRemote()) return;
      if (!isControllerRef.current) {
        callbacksRef.current.onViewerLocalAttempt?.();
        return;
      }
      const ct = player.currentTime() ?? 0;
      callbacksRef.current.onSeeked?.(Number.isFinite(ct) ? ct : 0);
    });

    player.on('ratechange', () => {
      if (isRemote()) return;
      if (!isControllerRef.current) {
        callbacksRef.current.onViewerLocalAttempt?.();
        return;
      }
      const r = player.playbackRate() ?? 1;
      callbacksRef.current.onRateChange?.(Number.isFinite(r) && r > 0 ? r : 1);
    });

    player.on('timeupdate', () => {
      const ct = player.currentTime() ?? 0;
      const dur = player.duration();
      callbacksRef.current.onTimeUpdate?.(ct, Number.isFinite(dur) ? dur : undefined);
    });

    player.on('ended', () => {
      callbacksRef.current.onEnded?.();
    });

    let errorCount = 0;
    player.on('error', () => {
      const err = player.error();
      // Ignore user/source-swap abort errors (MEDIA_ERR_ABORTED = 1)
      if (!err || err.code === 1) return;
      errorCount += 1;
      if (errorCount >= 1) {
        callbacksRef.current.onFatalError?.();
      }
    });

    player.on('loadstart', () => {
      errorCount = 0;
    });

    return () => {
      callbacksRef.current.onVideoElement?.(null);
      if (player && !player.isDisposed()) {
        player.dispose();
      }
      playerRef.current = null;
    };
    // Intentionally initialize once and update props via reactive effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update interactive controls when host/guest role changes
  useEffect(() => {
    const player = playerRef.current;
    if (!player || player.isDisposed()) return;
    player.controls(isController);
  }, [isController]);

  // Sync muted state
  useEffect(() => {
    const player = playerRef.current;
    if (!player || player.isDisposed()) return;
    player.muted(muted);
  }, [muted]);

  // Update source URL cleanly
  useEffect(() => {
    const player = playerRef.current;
    if (!player || player.isDisposed() || !isSafeMediaUrl(src)) return;

    const mimeType = detectVideoMimeType(src);
    player.src({ src, type: mimeType });

    // Re-attach remote subtitle tracks after source swap
    const existing = player.remoteTextTracks() as unknown as ArrayLike<TextTrack>;
    for (let i = existing.length - 1; i >= 0; i--) {
      const track = existing[i];
      if (track) player.removeRemoteTextTrack(track as unknown as HTMLTrackElement);
    }

    for (const tr of subtitleTracks) {
      if (!isSafeMediaUrl(tr.src)) continue;
      player.addRemoteTextTrack(
        {
          kind: 'subtitles',
          src: tr.src,
          srclang: tr.lang,
          label: tr.label,
          default: selectedSubtitleLang !== 'off' && tr.lang === selectedSubtitleLang,
        },
        false
      );
    }

    const techVideo = player.el()?.querySelector('video') as HTMLVideoElement | null;
    if (techVideo) {
      callbacksRef.current.onVideoElement?.(techVideo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, JSON.stringify(subtitleTracks)]);

  // Sync selected subtitle language
  useEffect(() => {
    const player = playerRef.current;
    if (!player || player.isDisposed()) return;
    const tracks = player.textTracks() as unknown as ArrayLike<TextTrack>;
    for (let i = 0; i < tracks.length; i++) {
      const tr = tracks[i];
      if (!tr) continue;
      tr.mode =
        selectedSubtitleLang !== 'off' && tr.language === selectedSubtitleLang
          ? 'showing'
          : 'hidden';
    }
  }, [selectedSubtitleLang, src]);

  return (
    <div
      data-vjs-player
      onClick={(e) => {
        // Clicking the video surface toggles play/pause for host ONLY (ignore control bar clicks)
        const target = e.target as HTMLElement | null;
        if (target?.closest('.vjs-control-bar')) return;
        if (isController && target?.tagName.toLowerCase() === 'video') {
          callbacksRef.current.onTogglePlay?.();
        }
      }}
      onContextMenu={(e) => {
        // Prevent viewers from revealing native <video> controls via right-click
        if (!isController) e.preventDefault();
      }}
      onKeyDownCapture={(e) => {
        if (
          !isController &&
          [' ', 'Spacebar', 'k', 'K', 'ArrowLeft', 'ArrowRight', 'j', 'J', 'l', 'L'].includes(e.key)
        ) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={`w-full h-full bg-black relative ${!isController ? 'select-none' : ''} ${className}`}
    >
      <div
        ref={containerRef}
        className={`w-full h-full ${!isController ? 'pointer-events-none' : ''}`}
      />
    </div>
  );
};

export default VideoJsPlayer;
