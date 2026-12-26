import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Crown,
  Ear,
  Eye,
  Flag,
  HelpCircle,
  KeyRound,
  ListPlus,
  ListVideo,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Power,
  RotateCcw,
  RotateCw,
  Server,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { resolveCharacterByAvatarUrl } from '../data/characters';
import { useRoomVoice } from '../hooks/useRoomVoice';
import { hasPlan, planCapacity } from '../i18n';
import { usePopcorn } from '../store/usePopcornStore';
import type {
  AudioMode,
  ReactionBurst,
  ReactionType,
  ResolvedSourceOption,
  RoomMember,
} from '../types';
import { Ambient, Emoji3D, formatTime } from './Brand';
import { CharacterAvatar } from './CharacterAvatar';
import { CinemaSeats3D } from './CinemaSeats3D';
import { RoomQueueAndQuizModal } from './RoomQueueAndQuiz';
import { SketchfabLiveViewport } from './SketchfabViewport';
import { VideoJsPlayer } from './VideoJsPlayer';

const REACTIONS: { type: ReactionType; minPlan?: 'loge' }[] = [
  { type: 'popcorn' },
  { type: 'heart' },
  { type: 'laugh' },
  { type: 'clap' },
  { type: 'fire' },
  { type: 'wow' },
  { type: 'sparkles', minPlan: 'loge' },
  { type: 'bee', minPlan: 'loge' },
  { type: 'clapper', minPlan: 'loge' },
];

function extractYoutubeEmbed(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
  if (!m) return null;
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : '';
  return `https://www.youtube.com/embed/${m[1]}?autoplay=1&enablejsapi=1&rel=0&playsinline=1${origin}`;
}

export function CinemaRoom({ roomCode }: { roomCode: string }) {
  const {
    t,
    profile,
    isAdmin,
    canUse3DChars,
    friends,
    inviteFriendToRoom,
    rooms,
    catalog,
    joinRequests,
    leaveRoom,
    endRoom,
    setRoomCapacity,
    updateRoomSource,
    updatePlayback,
    toggleMic,
    hostMuteMember,
    hostMuteAll,
    toggleCohost,
    kickMember,
    moveSeat,
    respondJoinRequest,
    scheduleSequel,
    updateWatchProgress,
    consumeResumePrefs,
    resolveWatchSources,
    preferredAudioLang,
    setPreferredAudioLang,
    preferredQuality,
    setPreferredQuality,
    autoplayNext,
  } = usePopcorn();

  const room = rooms.find((r) => r.code.toUpperCase() === roomCode.toUpperCase());

  const [simulateViewer, setSimulateViewer] = useState(false);
  const [audioMode, setAudioMode] = useState<AudioMode>('all');
  const [audioTargets, setAudioTargets] = useState<string[]>([]);
  const [deafened, setDeafened] = useState(false);
  const [listenSheetOpen, setListenSheetOpen] = useState(false);
  const [capacityOpen, setCapacityOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitedFriendMap, setInvitedFriendMap] = useState<Record<string, boolean>>({});
  const [selectedMember, setSelectedMember] = useState<RoomMember | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [hostExitOpen, setHostExitOpen] = useState(false);
  const [hostClosing, setHostClosing] = useState(false);
  const [hostExitError, setHostExitError] = useState<string | null>(null);
  const hostExitOpenedAtRef = useRef(0);
  const roomMenuRef = useRef<HTMLDivElement>(null);
  const [reportSent, setReportSent] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [endingLeft, setEndingLeft] = useState<number | null>(null);
  const [sequelScheduled, setSequelScheduled] = useState(false);

  // Video & source switching state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const screenBoxRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(room?.playback_state.status === 'playing');
  const [videoMuted, setVideoMuted] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [resolvedSources, setResolvedSources] = useState<ResolvedSourceOption[]>([]);
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false);
  const [sourceLangFilter, setSourceLangFilter] = useState<'all' | 'fr' | 'en' | 'other'>('all');
  const [playerPrefsOpen, setPlayerPrefsOpen] = useState(false);
  const [episodePanelOpen, setEpisodePanelOpen] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [socialModalTab, setSocialModalTab] = useState<'queue' | 'quiz' | null>(null);
  const [autoMarathon, setAutoMarathon] = useState<boolean>(autoplayNext);
  const [tvSeasons, setTvSeasons] = useState<{ seasonNumber: number; name: string; episodeCount: number }[]>([]);
  const [pickerSeason, setPickerSeason] = useState<number>(room?.season ?? 1);
  const [seasonEpisodes, setSeasonEpisodes] = useState<
    { episodeNumber: number; name: string; overview: string; runtime: number | null; stillUrl: string | null }[]
  >([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [switchingEpisode, setSwitchingEpisode] = useState(false);
  const [animeVersion, setAnimeVersion] = useState<'vostfr' | 'vf'>(
    preferredAudioLang === 'fr' ? 'vf' : 'vostfr'
  );
  const [resolvingAnime, setResolvingAnime] = useState(false);
  const [resolvingPopcornMp4, setResolvingPopcornMp4] = useState(false);
  const [resolvingPopcornPremium, setResolvingPopcornPremium] = useState(false);
  const [popcornMp4Error, setPopcornMp4Error] = useState<string | null>(null);
  const autoResolveAttemptedRef = useRef<string | null>(null);
  const failedStreamUrlsRef = useRef<Set<string>>(new Set());
  const seasonsCacheRef = useRef<Record<string, { seasonNumber: number; name: string; episodeCount: number }[]>>({});
  const episodesCacheRef = useRef<
    Record<string, { episodeNumber: number; name: string; overview: string; runtime: number | null; stillUrl: string | null }[]>
  >({});
  const [selectedAudioLang, setSelectedAudioLang] = useState<'fr' | 'en' | 'es'>(preferredAudioLang);
  const [selectedSubtitleLang, setSelectedSubtitleLang] = useState<'off' | 'fr' | 'en' | 'es'>('off');
  const [selectedQuality, setSelectedQuality] = useState<'1080p' | '720p' | '480p'>(preferredQuality);
  const [adBlockEnabled, setAdBlockEnabled] = useState(true);
  const [blockedAdsCount, setBlockedAdsCount] = useState(0);
  const pendingQualitySeekRef = useRef<{ time: number; shouldPlay: boolean } | null>(null);
  const initializedVideoUrlRef = useRef<string | null>(null);
  const lastAppliedSyncTsRef = useRef<number>(room?.playback_state.updatedAt ?? 0);

  const scrubInputRef = useRef<HTMLInputElement>(null);
  const timeDisplayRef = useRef<HTMLSpanElement>(null);
  const playbackPosRef = useRef<number>(room?.playback_state.position ?? 0);
  const playbackDurRef = useRef<number>(room?.playback_state.duration ?? 600);
  const lastIframeKnownPosRef = useRef<number>(0);
  const lastIframeKnownAtRef = useRef<number>(0);
  const lastIframeStatusRef = useRef<'playing' | 'paused' | null>(null);

  const syncTimeDom = useCallback((pos?: number, dur?: number) => {
    if (typeof dur === 'number' && Number.isFinite(dur) && dur > 0) {
      playbackDurRef.current = dur;
    }
    if (typeof pos === 'number' && Number.isFinite(pos) && pos >= 0) {
      playbackPosRef.current = pos;
    }
    const curPos = playbackPosRef.current;
    const curDur = Math.max(1, playbackDurRef.current);
    if (scrubInputRef.current) {
      scrubInputRef.current.max = String(curDur);
      scrubInputRef.current.value = String(Math.min(curPos, curDur));
    }
    if (timeDisplayRef.current) {
      timeDisplayRef.current.textContent = `${formatTime(curPos)} / ${formatTime(playbackDurRef.current)}`;
    }
  }, []);

  const isFullscreen = nativeFullscreen || fallbackFullscreen;

  // Reactions & Live WebSocket / Voice state
  const [bursts, setBursts] = useState<ReactionBurst[]>([]);
  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({});
  const [wsOpenVersion, setWsOpenVersion] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const notifyPeerJoinedRef = useRef<(peerUid: string) => void>(() => {});
  const isControllerRef = useRef(false);
  const isRemoteSyncRef = useRef(false);
  const remoteSyncTimerRef = useRef<number | null>(null);
  const serverOffsetMsRef = useRef<number>(0);
  const lastAppliedSeqRef = useRef<number>(0);
  const lastAuthoritativePbRef = useRef<{
    status: 'playing' | 'paused';
    position: number;
    duration?: number;
    rate?: number;
    updatedAt: number;
  } | null>(null);
  const lastFirestoreCmdAtRef = useRef<number>(0);
  const handleNextEpisodeRef = useRef<() => void>(() => {});
  const roomRef = useRef(room);
  roomRef.current = room;
  const resolvedSourcesRef = useRef(resolvedSources);
  resolvedSourcesRef.current = resolvedSources;
  const selectedAudioLangRef = useRef(selectedAudioLang);
  selectedAudioLangRef.current = selectedAudioLang;
  const selectedSubtitleLangRef = useRef(selectedSubtitleLang);
  selectedSubtitleLangRef.current = selectedSubtitleLang;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const lastIframeSyncBroadcastAtRef = useRef(0);
  const broadcastPlaybackRef = useRef<
    (patch: {
      status?: 'playing' | 'paused';
      position?: number;
      duration?: number;
      rate?: number;
      forceSeek?: boolean;
      skipFirestore?: boolean;
    }) => void
  >(() => {});
  const handleWsSignalRef = useRef<
    (
      fromUid: string,
      kind: 'offer' | 'answer' | 'ice',
      rawPayload: unknown,
      remoteSessionId?: string
    ) => Promise<void>
  >(async () => {});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const updateRoomSourceRef = useRef(updateRoomSource);
  updateRoomSourceRef.current = updateRoomSource;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const openHostExit = useCallback(() => {
    setHostExitError(null);
    hostExitOpenedAtRef.current = Date.now();
    setHostExitOpen(true);
  }, []);

  useEffect(() => {
    if (!roomMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (roomMenuRef.current && !roomMenuRef.current.contains(e.target as Node)) {
        setRoomMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRoomMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [roomMenuOpen]);

  useEffect(() => {
    if (!hostExitOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !hostClosing) {
        setHostExitOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hostExitOpen, hostClosing]);

  const computeCompensatedPos = useCallback(
    (
      pb: {
        status?: 'playing' | 'paused';
        position?: number;
        duration?: number;
        rate?: number;
        updatedAt?: number;
      },
      useServerClock = true
    ) => {
      if (typeof pb.position !== 'number') return undefined;
      if (pb.status === 'playing' && typeof pb.updatedAt === 'number' && pb.updatedAt > 0) {
        const now = Date.now() + (useServerClock ? serverOffsetMsRef.current : 0);
        const rate = typeof pb.rate === 'number' && Number.isFinite(pb.rate) && pb.rate > 0 ? pb.rate : 1;
        const elapsed = Math.max(0, Math.min(10_800, (now - pb.updatedAt) / 1000)) * rate;
        const raw = pb.position + elapsed;
        return typeof pb.duration === 'number' && pb.duration > 0 ? Math.min(pb.duration, raw) : raw;
      }
      return pb.position;
    },
    []
  );

  const applyRemotePlayback = useCallback(
    (
      pb: {
        status?: 'playing' | 'paused';
        position?: number;
        duration?: number;
        rate?: number;
        updatedAt?: number;
      },
      opts?: { forceSeek?: boolean; useServerClock?: boolean }
    ) => {
      if (!pb) return;
      const forceSeek = Boolean(opts?.forceSeek);
      const useServerClock = opts?.useServerClock !== false;
      const nextDur = typeof pb.duration === 'number' && pb.duration > 0 ? pb.duration : undefined;
      const nextRate = typeof pb.rate === 'number' && Number.isFinite(pb.rate) && pb.rate > 0 ? pb.rate : 1;
      const targetPos = computeCompensatedPos(pb, useServerClock);

      if (pb.status === 'playing' || pb.status === 'paused') {
        lastAuthoritativePbRef.current = {
          status: pb.status,
          position: typeof pb.position === 'number' ? pb.position : playbackPosRef.current,
          duration: nextDur,
          rate: nextRate,
          updatedAt:
            typeof pb.updatedAt === 'number' && pb.updatedAt > 0
              ? pb.updatedAt
              : Date.now() + (useServerClock ? serverOffsetMsRef.current : 0),
        };
      }

      if (typeof targetPos === 'number' || nextDur !== undefined) {
        syncTimeDom(targetPos, nextDur);
      }

      // Guard Video.js / native <video> listeners against echoing remote host commands back
      isRemoteSyncRef.current = true;
      if (remoteSyncTimerRef.current !== null) {
        window.clearTimeout(remoteSyncTimerRef.current);
      }
      remoteSyncTimerRef.current = window.setTimeout(() => {
        isRemoteSyncRef.current = false;
        remoteSyncTimerRef.current = null;
      }, 280);

      const vid = videoRef.current;
      if (vid) {
        if (Math.abs(vid.playbackRate - nextRate) > 0.01) {
          vid.playbackRate = nextRate;
        }
        if (typeof targetPos === 'number') {
          const drift = Math.abs(vid.currentTime - targetPos);
          // Sub-second precision: snap immediately on any host seek/pause/play (>=0.12s), heal heartbeats >0.65s
          const canSeek = forceSeek
            ? drift > 0.12
            : !vid.seeking && vid.readyState >= 2 && drift > 0.65;
          if (canSeek) {
            const clamped =
              Number.isFinite(vid.duration) && vid.duration > 0
                ? Math.max(0, Math.min(vid.duration, targetPos))
                : Math.max(0, targetPos);
            try {
              vid.currentTime = clamped;
            } catch {
              // ignore if metadata not yet loaded
            }
          }
        }
      }

      const activeUrl = roomRef.current?.source_url || '';
      const isCineflixUrl = activeUrl.includes('cineflix.click');
      const isPopcorn = activeUrl.startsWith('/vl/');
      const isYt = activeUrl.includes('youtube.com') || activeUrl.includes('youtu.be');
      const isControlledIframe = isPopcorn || isCineflixUrl || isYt;

      if (isControlledIframe) {
        const now = Date.now();
        const hasKnownPos = lastIframeKnownAtRef.current > 0;
        const estIframePos = hasKnownPos
          ? lastIframeKnownPosRef.current +
            (lastIframeStatusRef.current === 'playing' ? (now - lastIframeKnownAtRef.current) / 1000 : 0)
          : -1;
        const shouldSeekIframe =
          typeof targetPos === 'number' &&
          (forceSeek
            ? !hasKnownPos || Math.abs(estIframePos - targetPos) > 0.5
            : hasKnownPos && Math.abs(estIframePos - targetPos) > 2.5);
        const shouldToggleIframeStatus =
          (pb.status === 'playing' || pb.status === 'paused') &&
          (forceSeek || (lastIframeStatusRef.current !== null && pb.status !== lastIframeStatusRef.current));

        if (shouldSeekIframe && typeof targetPos === 'number') {
          if (isPopcorn) {
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'POPCORN_CTRL', action: 'seek', value: targetPos },
              '*'
            );
          } else if (isCineflixUrl) {
            iframeRef.current?.contentWindow?.postMessage(
              { source: 'cineflix-embed', version: 1, command: 'seek', value: targetPos },
              'https://cineflix.click'
            );
          } else if (isYt) {
            iframeRef.current?.contentWindow?.postMessage(
              JSON.stringify({ event: 'command', func: 'seekTo', args: [targetPos, true] }),
              '*'
            );
          }
          lastIframeKnownPosRef.current = targetPos;
          lastIframeKnownAtRef.current = now;
        }

        if (shouldToggleIframeStatus && pb.status) {
          if (isPopcorn) {
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'POPCORN_CTRL', action: pb.status === 'playing' ? 'play' : 'pause' },
              '*'
            );
          } else if (isCineflixUrl) {
            iframeRef.current?.contentWindow?.postMessage(
              { source: 'cineflix-embed', version: 1, command: pb.status === 'playing' ? 'play' : 'pause' },
              'https://cineflix.click'
            );
          } else if (isYt) {
            iframeRef.current?.contentWindow?.postMessage(
              JSON.stringify({
                event: 'command',
                func: pb.status === 'playing' ? 'playVideo' : 'pauseVideo',
                args: [],
              }),
              '*'
            );
          }
          lastIframeStatusRef.current = pb.status;
          lastIframeKnownAtRef.current = now;
        }
      }

      if (pb.status === 'playing') {
        setIsPlaying(true);
        if (vid && vid.paused) void vid.play().catch(() => {});
      } else if (pb.status === 'paused') {
        setIsPlaying(false);
        if (vid && !vid.paused) vid.pause();
      }
    },
    [computeCompensatedPos, syncTimeDom]
  );

  // Cleanup remote sync timer on unmount
  useEffect(() => {
    return () => {
      if (remoteSyncTimerRef.current !== null) {
        window.clearTimeout(remoteSyncTimerRef.current);
      }
    };
  }, []);

  // Real-time WebSocket room connection with auto-reconnect, server clock sync, and host-only enforcement
  useEffect(() => {
    if (!room?.code || !profile?.id) return;
    let disposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let activeWs: WebSocket | null = null;

    const sendPing = (ws: WebSocket) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'clock:ping', clientTime: Date.now() }));
      }
    };

    const connect = () => {
      if (disposed) return;
      let ws: WebSocket;
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      } catch {
        return;
      }
      activeWs = ws;
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        reconnectAttempt = 0;
        const r = roomRef.current;
        const vid = videoRef.current;
        const currentPos =
          vid && Number.isFinite(vid.currentTime) ? vid.currentTime : playbackPosRef.current;
        const currentDur =
          vid && Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : playbackDurRef.current;
        const currentRate =
          vid && Number.isFinite(vid.playbackRate) && vid.playbackRate > 0 ? vid.playbackRate : 1;

        sendPing(ws);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode: r?.code ?? room.code,
            hostId: r?.host_id ?? room.host_id,
            userId: profile.id,
            displayName: profile.display_name,
            playback: isControllerRef.current
              ? {
                  status: isPlayingRef.current ? 'playing' : 'paused',
                  position: currentPos,
                  duration: currentDur,
                  rate: currentRate,
                }
              : (r?.playback_state ?? room.playback_state),
            source: {
              sourceType: r?.source_type ?? room.source_type,
              sourceProvider: r?.source_provider ?? room.source_provider,
              sourceUrl: r?.source_url ?? room.source_url,
            },
          })
        );

        if (pingTimer !== null) window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => sendPing(ws), 25_000);
        setWsOpenVersion((v) => v + 1);
      };

      ws.onerror = () => {
        // Auto-reconnect handles transient drops; Firestore fallback remains active on serverless deployments
      };

      ws.onmessage = (evt) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(String(evt.data));
          if (msg.type === 'clock:pong' && typeof msg.serverTime === 'number' && typeof msg.clientTime === 'number') {
            const rtt = Math.max(0, Date.now() - msg.clientTime);
            const estOffset = msg.serverTime - (msg.clientTime + rtt / 2);
            serverOffsetMsRef.current = estOffset;
          } else if (msg.type === 'room:sync') {
            if (typeof msg.serverTime === 'number') {
              serverOffsetMsRef.current = msg.serverTime - Date.now();
            }
            if (typeof msg.seq === 'number') {
              lastAppliedSeqRef.current = msg.seq;
            }
            if (msg.speakingUsers && typeof msg.speakingUsers === 'object') {
              setSpeakingMap(msg.speakingUsers);
            }
            if (!isControllerRef.current && msg.playback) {
              applyRemotePlayback(msg.playback, { forceSeek: true, useServerClock: true });
            }
          } else if (msg.type === 'playback:command' && msg.playback) {
            if (typeof msg.seq === 'number') {
              if (msg.seq < lastAppliedSeqRef.current) return;
              lastAppliedSeqRef.current = msg.seq;
            }
            if (!isControllerRef.current) {
              applyRemotePlayback(msg.playback, {
                forceSeek: msg.forceSeek !== false,
                useServerClock: true,
              });
            }
          } else if (msg.type === 'playback:heartbeat' && msg.playback) {
            if (!isControllerRef.current) {
              if (typeof msg.seq === 'number' && msg.seq < lastAppliedSeqRef.current) return;
              applyRemotePlayback(msg.playback, { forceSeek: false, useServerClock: true });
            }
          } else if (msg.type === 'playback:rejected' && msg.playback) {
            if (!isControllerRef.current) {
              applyRemotePlayback(msg.playback, { forceSeek: true, useServerClock: true });
            }
          } else if (msg.type === 'reaction:burst' && msg.burst) {
            setBursts((prev) => [...prev.slice(-24), msg.burst]);
          } else if (msg.type === 'voice:speaking' && typeof msg.userId === 'string') {
            setSpeakingMap((prev) => ({ ...prev, [msg.userId]: Boolean(msg.speaking) }));
          } else if (msg.type === 'room:peer-joined' && typeof msg.userId === 'string') {
            notifyPeerJoinedRef.current(msg.userId);
          } else if (
            msg.type === 'webrtc:signal' &&
            typeof msg.fromUid === 'string' &&
            typeof msg.kind === 'string'
          ) {
            void handleWsSignalRef.current(
              msg.fromUid,
              msg.kind as 'offer' | 'answer' | 'ice',
              msg.payload,
              typeof msg.sessionId === 'string' ? msg.sessionId : undefined
            );
          }
        } catch {
          // ignore malformed ws message
        }
      };

      ws.onclose = () => {
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (wsRef.current === ws) wsRef.current = null;
        if (!disposed) {
          const delay = Math.min(8_000, 500 * Math.pow(2, reconnectAttempt));
          reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (pingTimer !== null) window.clearInterval(pingTimer);
      try {
        if (activeWs && activeWs.readyState === WebSocket.OPEN) {
          activeWs.send(JSON.stringify({ type: 'room:leave', roomCode: room.code }));
        }
        activeWs?.close();
      } catch {
        // ignore socket teardown error
      }
      if (wsRef.current === activeWs) wsRef.current = null;
    };
  }, [room?.code, room?.host_id, profile?.id, applyRemotePlayback]); // eslint-disable-line react-hooks/exhaustive-deps

  // Firestore real-time playback sync fallback (ensures multi-user sync on Vercel & Node alike)
  useEffect(() => {
    const pb = room?.playback_state;
    if (!pb || isControllerRef.current) return;
    if (pb.updatedAt && pb.updatedAt <= lastAppliedSyncTsRef.current) return;
    if (pb.updatedAt) lastAppliedSyncTsRef.current = pb.updatedAt;
    // When WebSocket is connected and live, let WS own tight sub-second sync; Firestore catches up offline/serverless
    const wsLive = wsRef.current?.readyState === WebSocket.OPEN;
    applyRemotePlayback(pb, { forceSeek: !wsLive, useServerClock: false });
  }, [room?.playback_state?.updatedAt, room?.playback_state?.status, room?.playback_state?.position, applyRemotePlayback]); // eslint-disable-line react-hooks/exhaustive-deps

  // Host ultra-tight playback heartbeat (WS every 1.5s while playing, Firestore throttled to 20s)
  useEffect(() => {
    const rid = room?.id;
    const code = room?.code;
    if (!rid || !code) return;
    let lastFirestoreBeatAt = Date.now();
    let tick = 0;
    const timer = window.setInterval(() => {
      if (!isControllerRef.current) return;
      tick += 1;
      const vid = videoRef.current;
      const playing = isPlayingRef.current;
      // While paused, send WS heartbeat every 3 ticks (4.5s) to stay locked without waste
      if (!playing && tick % 3 !== 0) return;

      const pos = vid && Number.isFinite(vid.currentTime) ? vid.currentTime : playbackPosRef.current;
      const dur = vid && Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : playbackDurRef.current;
      const rate = vid && Number.isFinite(vid.playbackRate) && vid.playbackRate > 0 ? vid.playbackRate : 1;
      const now = Date.now();
      const pb = {
        status: playing ? ('playing' as const) : ('paused' as const),
        position: pos,
        duration: dur,
        updatedAt: now,
      };
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'playback:heartbeat',
            roomCode: code,
            playback: { ...pb, rate },
          })
        );
      }
      if (playing && now - lastFirestoreBeatAt >= 20_000) {
        lastFirestoreBeatAt = now;
        updatePlayback(rid, pb);
      }
    }, 1_500);
    return () => window.clearInterval(timer);
  }, [room?.id, room?.code, updatePlayback]);

  // Real WebRTC Voice Audio Mesh across seated room participants
  const myRoomMember = room?.members.find((m) => m.user_id === profile?.id);
  const myMicActive = !!myRoomMember?.mic_enabled && !myRoomMember?.mic_muted_by_host;
  const seatedMembersForVoice = useMemo(
    () => room?.members.filter((m) => m.status === 'seated') ?? [],
    [room?.members]
  );

  const {
    voiceSpeakingMap,
    micPermissionDenied,
    autoplayBlocked,
    voiceError,
    retryAudioPlayback,
    handleWsSignal,
    notifyPeerJoined,
  } = useRoomVoice({
    roomId: room?.id,
    roomCode: room?.code,
    myUserId: profile?.id,
    myDisplayName: profile?.display_name,
    seated: seatedMembersForVoice,
    myMicEnabled: myMicActive,
    deafened,
    audioMode,
    audioTargets,
    wsRef,
    wsOpenVersion,
  });
  handleWsSignalRef.current = handleWsSignal;
  notifyPeerJoinedRef.current = notifyPeerJoined;

  useEffect(() => {
    if (micPermissionDenied && myMicActive) {
      showToast('Autorisez l’accès au microphone dans votre navigateur pour parler.');
    }
  }, [micPermissionDenied, myMicActive, showToast]);

  useEffect(() => {
    if (voiceError) {
      showToast(voiceError);
    }
  }, [voiceError, showToast]);

  const combinedSpeakingMap = useMemo(
    () => ({ ...speakingMap, ...voiceSpeakingMap }),
    [speakingMap, voiceSpeakingMap]
  );

  // Clean expired reaction bursts
  useEffect(() => {
    if (bursts.length === 0) return;
    const timer = setTimeout(() => {
      const cutoff = Date.now() - 2300;
      setBursts((prev) => prev.filter((b) => b.createdAt > cutoff));
    }, 600);
    return () => clearTimeout(timer);
  }, [bursts]);

  // Ending countdown timer (with auto-marathon next episode for series rooms)
  useEffect(() => {
    if (endingLeft === null || !room) return;
    if (endingLeft <= 0) {
      if (
        autoMarathon &&
        isControllerRef.current &&
        (room.content_type === 'tv' || room.season != null || room.episode != null)
      ) {
        setEndingLeft(null);
        void handleNextEpisodeRef.current();
      } else {
        const isHostOwner = isAdmin || room.host_id === profile?.id;
        if (isHostOwner) {
          void endRoom(room.id).then((res) => {
            if (!res.ok) setToast(res.error || 'Impossible de fermer la salle.');
          });
        } else {
          void leaveRoom(room.id);
        }
        setEndingLeft(null);
      }
      return;
    }
    const timer = setTimeout(() => setEndingLeft((v) => (v !== null ? v - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [endingLeft, room, endRoom, leaveRoom, autoMarathon, isAdmin, profile?.id]);

  // Apply saved viewing preferences when resuming from Continue Watching
  useEffect(() => {
    if (!room) return;
    const prefs = consumeResumePrefs(room.code);
    if (!prefs) return;
    if (prefs.audioMode) setAudioMode(prefs.audioMode);
    if (typeof prefs.videoMuted === 'boolean') setVideoMuted(prefs.videoMuted);
    if (typeof prefs.position === 'number' && prefs.position > 0) {
      syncTimeDom(prefs.position);
      if (videoRef.current) {
        videoRef.current.currentTime = prefs.position;
      }
    }
  }, [room?.code, consumeResumePrefs, syncTimeDom]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track viewing progress sparingly (15s + >=5s delta) so Firestore snapshots never stutter playback
  useEffect(() => {
    if (!room?.id) return;
    let lastSavedPos = -1;
    const timer = setInterval(() => {
      const activeRoom = roomRef.current;
      const pos = playbackPosRef.current;
      const dur = playbackDurRef.current;
      if (!activeRoom || dur <= 0 || pos <= 2) return;
      if (!isPlayingRef.current && Math.abs(pos - lastSavedPos) < 5) return;
      if (Math.abs(pos - lastSavedPos) < 5) return;
      lastSavedPos = pos;
      const mySeat = activeRoom.members.find((m) => m.user_id === profile?.id);
      updateWatchProgress({
        catalogId: activeRoom.tmdb_id ?? activeRoom.id,
        roomCode: activeRoom.code,
        title: activeRoom.title,
        contentType: activeRoom.content_type ?? 'movie',
        season: activeRoom.season,
        episode: activeRoom.episode,
        posterUrl: activeRoom.poster_url ?? '',
        position: pos,
        duration: dur,
        progressRatio: Math.min(1, pos / dur),
        completed: pos / dur > 0.94,
        category: activeRoom.category,
        visibility: activeRoom.visibility,
        capacity: activeRoom.capacity,
        sourceType: activeRoom.source_type,
        sourceUrl: activeRoom.source_url,
        audioMode,
        videoMuted,
        micEnabled: !!mySeat?.mic_enabled && !mySeat?.mic_muted_by_host,
      });
    }, 15_000);
    return () => clearInterval(timer);
  }, [room?.id, audioMode, videoMuted, profile?.id, updateWatchProgress]);

  // Synchronize HTML5 <video> subtitle tracks & audio track selection
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const tracks = vid.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      const tr = tracks[i];
      tr.mode = selectedSubtitleLang !== 'off' && tr.language === selectedSubtitleLang ? 'showing' : 'hidden';
    }
  }, [selectedSubtitleLang, room?.source_url]);

  useEffect(() => {
    const vid = videoRef.current as (HTMLVideoElement & {
      audioTracks?: { length: number; [index: number]: { language: string; enabled: boolean } };
    }) | null;
    if (!vid?.audioTracks || vid.audioTracks.length === 0) return;
    for (let i = 0; i < vid.audioTracks.length; i++) {
      const track = vid.audioTracks[i];
      track.enabled = track.language === selectedAudioLang || (i === 0 && !Array.from({ length: vid.audioTracks.length }).some((_, j) => vid.audioTracks![j].language === selectedAudioLang));
    }
  }, [selectedAudioLang, room?.source_url]);

  useEffect(() => {
    const onFsChange = () => {
      const active = !!document.fullscreenElement;
      setNativeFullscreen(active);
      if (!active) setFallbackFullscreen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFallbackFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Listen to internal PopcornPlay (/vl/*), CineFlix (cineflix-embed) & VidLink events
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      let payload = event.data;
      if (typeof payload === 'string') {
        const trimmed = payload.trim();
        if (!trimmed.startsWith('{')) return;
        try {
          payload = JSON.parse(trimmed);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;

      // YouTube IFrame API events (infoDelivery / initialDelivery / onStateChange)
      if (
        (event.origin.includes('youtube.com') || event.origin.includes('youtube-nocookie.com')) &&
        (payload.event === 'infoDelivery' ||
          payload.event === 'initialDelivery' ||
          payload.event === 'onStateChange')
      ) {
        const info = (payload.info && typeof payload.info === 'object' ? payload.info : {}) as {
          currentTime?: number;
          duration?: number;
          playerState?: number;
        };
        const rawState =
          typeof info.playerState === 'number'
            ? info.playerState
            : payload.event === 'onStateChange' && typeof payload.info === 'number'
              ? payload.info
              : undefined;
        const nextDur = typeof info.duration === 'number' && info.duration > 0 ? info.duration : undefined;
        const nextPos =
          typeof info.currentTime === 'number' && info.currentTime >= 0 ? info.currentTime : undefined;
        if (nextPos !== undefined || nextDur !== undefined) {
          syncTimeDom(nextPos, nextDur);
          if (nextPos !== undefined) {
            lastIframeKnownPosRef.current = nextPos;
            lastIframeKnownAtRef.current = Date.now();
          }
        }
        if (rawState === 1 || rawState === 2 || rawState === 0) {
          const ytPlaying = rawState === 1;
          lastIframeStatusRef.current = ytPlaying ? 'playing' : 'paused';
          lastIframeKnownAtRef.current = Date.now();
          setIsPlaying(ytPlaying);
          if (rawState === 0) setEndingLeft(120);
          if (isControllerRef.current) {
            const roomPb = roomRef.current?.playback_state;
            const prevPlaying = roomPb?.status === 'playing';
            const expectedPos = roomPb ? computeCompensatedPos(roomPb, false) ?? roomPb.position : 0;
            const now = Date.now();
            const jumped =
              nextPos !== undefined &&
              Math.abs(nextPos - expectedPos) > 0.9 &&
              now - lastIframeSyncBroadcastAtRef.current > 300;
            if (ytPlaying !== prevPlaying || jumped) {
              lastIframeSyncBroadcastAtRef.current = now;
              broadcastPlaybackRef.current({
                status: ytPlaying ? 'playing' : 'paused',
                position: nextPos ?? playbackPosRef.current,
                duration: nextDur ?? playbackDurRef.current,
                forceSeek: true,
              });
            }
          }
        } else if (isControllerRef.current && nextPos !== undefined) {
          const roomPb = roomRef.current?.playback_state;
          const expectedPos = roomPb ? computeCompensatedPos(roomPb, false) ?? roomPb.position : 0;
          const now = Date.now();
          if (Math.abs(nextPos - expectedPos) > 1.2 && now - lastIframeSyncBroadcastAtRef.current > 350) {
            lastIframeSyncBroadcastAtRef.current = now;
            broadcastPlaybackRef.current({
              status: lastIframeStatusRef.current ?? (isPlayingRef.current ? 'playing' : 'paused'),
              position: nextPos,
              duration: nextDur ?? playbackDurRef.current,
              forceSeek: true,
            });
          }
        }
        return;
      }

      if (event.origin === 'https://cineflix.click' && payload.source === 'cineflix-embed') {
        const ev = String(payload.event || '');
        const d = (payload.data || {}) as {
          currentTime?: number;
          duration?: number;
          code?: string;
          message?: string;
        };
        const nextDur = typeof d.duration === 'number' && d.duration > 0 ? d.duration : undefined;
        const nextPos = typeof d.currentTime === 'number' && d.currentTime >= 0 ? d.currentTime : undefined;
        if (nextPos !== undefined || nextDur !== undefined) {
          syncTimeDom(nextPos, nextDur);
          if (nextPos !== undefined) {
            lastIframeKnownPosRef.current = nextPos;
            lastIframeKnownAtRef.current = Date.now();
          }
        }

        if (ev === 'ready') {
          const win = iframeRef.current?.contentWindow;
          const activePb = roomRef.current?.playback_state;
          if (win) {
            win.postMessage(
              {
                source: 'cineflix-embed',
                version: 1,
                command: 'setAudio',
                value: selectedAudioLangRef.current,
              },
              'https://cineflix.click'
            );
            win.postMessage(
              {
                source: 'cineflix-embed',
                version: 1,
                command: 'setSubtitles',
                value: selectedSubtitleLangRef.current,
              },
              'https://cineflix.click'
            );
            if (activePb && activePb.position > 2) {
              win.postMessage(
                { source: 'cineflix-embed', version: 1, command: 'seek', value: activePb.position },
                'https://cineflix.click'
              );
              lastIframeKnownPosRef.current = activePb.position;
              lastIframeKnownAtRef.current = Date.now();
            }
            if (activePb?.status === 'playing') {
              win.postMessage(
                { source: 'cineflix-embed', version: 1, command: 'play' },
                'https://cineflix.click'
              );
              lastIframeStatusRef.current = 'playing';
            }
          }
        } else if (ev === 'play' || ev === 'playing') {
          lastIframeStatusRef.current = 'playing';
          lastIframeKnownAtRef.current = Date.now();
          setIsPlaying(true);
          if (isControllerRef.current && roomRef.current?.playback_state.status !== 'playing') {
            lastIframeSyncBroadcastAtRef.current = Date.now();
            broadcastPlaybackRef.current({
              status: 'playing',
              position: d.currentTime ?? playbackPosRef.current,
              duration: d.duration ?? playbackDurRef.current,
            });
          }
        } else if (ev === 'pause') {
          lastIframeStatusRef.current = 'paused';
          lastIframeKnownAtRef.current = Date.now();
          setIsPlaying(false);
          if (isControllerRef.current && roomRef.current?.playback_state.status !== 'paused') {
            lastIframeSyncBroadcastAtRef.current = Date.now();
            broadcastPlaybackRef.current({
              status: 'paused',
              position: d.currentTime ?? playbackPosRef.current,
              duration: d.duration ?? playbackDurRef.current,
            });
          }
        } else if (ev === 'seeked') {
          if (isControllerRef.current && typeof d.currentTime === 'number') {
            lastIframeSyncBroadcastAtRef.current = Date.now();
            broadcastPlaybackRef.current({
              position: d.currentTime,
              duration: d.duration ?? playbackDurRef.current,
            });
          }
        } else if (ev === 'ended') {
          lastIframeStatusRef.current = 'paused';
          setIsPlaying(false);
          setEndingLeft(120);
        } else if (ev === 'error' && (d.code === 'not_found' || d.code === 'playback')) {
          const activeRoom = roomRef.current;
          const fallback = resolvedSourcesRef.current.find(
            (s) => s.id === 'frembed' || s.id === 'vidlink' || s.id === 'vidprime'
          );
          if (activeRoom && isControllerRef.current && fallback && activeRoom.source_url !== fallback.url) {
            updateRoomSourceRef.current(activeRoom.id, fallback.sourceType, fallback.url, fallback.id);
            showToastRef.current(`Source indisponible · Passage sur ${fallback.shortLabel}`);
          }
        }
        return;
      }

      if (payload.type === 'POPCORN_ADBLOCK') {
        setBlockedAdsCount((prev) => Math.max(prev + 1, Number(payload.count) || prev + 1));
      } else if (payload.type === 'POPCORN_STATE') {
        const nextDur =
          typeof payload.duration === 'number' && payload.duration > 0
            ? payload.duration
            : playbackDurRef.current;
        const nextPos =
          typeof payload.currentTime === 'number' && payload.currentTime >= 0
            ? payload.currentTime
            : playbackPosRef.current;
        syncTimeDom(nextPos, nextDur);
        if (typeof payload.currentTime === 'number' && payload.currentTime >= 0) {
          lastIframeKnownPosRef.current = payload.currentTime;
          lastIframeKnownAtRef.current = Date.now();
        }
        if (typeof payload.playing === 'boolean') {
          lastIframeStatusRef.current = payload.playing ? 'playing' : 'paused';
          setIsPlaying(payload.playing);
          if (isControllerRef.current) {
            const roomPb = roomRef.current?.playback_state;
            const prevStatusPlaying = roomPb?.status === 'playing';
            const now = Date.now();
            // Compare against time-compensated playhead so even a 1s seek by the host propagates cleanly
            const expectedPos = roomPb ? computeCompensatedPos(roomPb, false) ?? roomPb.position : 0;
            const jumped =
              typeof payload.currentTime === 'number' &&
              Math.abs(payload.currentTime - expectedPos) > 0.9 &&
              now - lastIframeSyncBroadcastAtRef.current > 300;
            if (payload.playing !== prevStatusPlaying || jumped) {
              lastIframeSyncBroadcastAtRef.current = now;
              broadcastPlaybackRef.current({
                status: payload.playing ? 'playing' : 'paused',
                position: nextPos,
                duration: nextDur,
                forceSeek: true,
              });
            }
          }
        }
      } else if (payload.type === 'PLAYER_EVENT' && payload.data) {
        const { event: evType, currentTime: ct, duration: dur } = payload.data as {
          event?: string;
          currentTime?: number;
          duration?: number;
        };
        const nextDur = typeof dur === 'number' && dur > 0 ? dur : undefined;
        const nextPos = typeof ct === 'number' && ct >= 0 ? ct : undefined;
        if (nextPos !== undefined || nextDur !== undefined) {
          syncTimeDom(nextPos, nextDur);
          if (nextPos !== undefined) {
            lastIframeKnownPosRef.current = nextPos;
            lastIframeKnownAtRef.current = Date.now();
          }
        }
        if (evType === 'play') {
          lastIframeStatusRef.current = 'playing';
          setIsPlaying(true);
          if (isControllerRef.current && roomRef.current?.playback_state.status !== 'playing') {
            lastIframeSyncBroadcastAtRef.current = Date.now();
            broadcastPlaybackRef.current({
              status: 'playing',
              position: ct ?? playbackPosRef.current,
              duration: dur ?? playbackDurRef.current,
            });
          }
        }
        if (evType === 'pause' || evType === 'ended') {
          lastIframeStatusRef.current = 'paused';
          setIsPlaying(false);
          if (isControllerRef.current && roomRef.current?.playback_state.status !== 'paused') {
            lastIframeSyncBroadcastAtRef.current = Date.now();
            broadcastPlaybackRef.current({
              status: 'paused',
              position: ct ?? playbackPosRef.current,
              duration: dur ?? playbackDurRef.current,
            });
          }
        }
      } else if (payload.type === 'MEDIA_DATA' && payload.data) {
        try {
          localStorage.setItem('vidLinkProgress', JSON.stringify(payload.data));
        } catch {
          // ignore storage quota errors
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [syncTimeDom, computeCompensatedPos]);

  // Resolve real multi-provider sources for the current room
  const catalogMatch = useMemo(() => {
    if (!room) return undefined;
    return catalog.find(
      (c) =>
        (room.tmdb_id && c.id === room.tmdb_id) ||
        (room.tmdb_numeric_id && c.tmdbNumericId === room.tmdb_numeric_id) ||
        c.title.toLowerCase() === room.title.toLowerCase()
    );
  }, [room, catalog]);

  useEffect(() => {
    if (!room) return;
    let cancelled = false;
    resolveWatchSources({
      tmdbNumericId: room.tmdb_numeric_id ?? catalogMatch?.tmdbNumericId ?? null,
      contentType: room.content_type ?? catalogMatch?.contentType ?? 'movie',
      season: room.season,
      episode: room.episode,
      title: room.title,
      category: room.category,
      youtubeKey: room.youtube_key ?? catalogMatch?.youtubeKey ?? null,
      sampleStreamUrl: catalogMatch?.sampleStreamUrl ?? (room.source_type === 'stream_url' ? room.source_url : undefined),
    }).then((sources) => {
      if (cancelled) return;
      setResolvedSources(sources);
      const animeOpt = sources.find((s) => s.id === 'animesama');
      if (animeOpt) {
        if (/\(VF\)/i.test(animeOpt.languageLabel || animeOpt.label)) {
          setAnimeVersion('vf');
        } else if (/\(VOSTFR\)/i.test(animeOpt.languageLabel || animeOpt.label)) {
          setAnimeVersion('vostfr');
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [room?.id, room?.season, room?.episode, catalogMatch?.id, resolveWatchSources]); // eslint-disable-line react-hooks/exhaustive-deps

  const isSeriesRoom = Boolean(
    room && (room.content_type === 'tv' || room.season != null || room.episode != null || catalogMatch?.contentType === 'tv')
  );
  const tvTmdbId = room?.tmdb_numeric_id ?? catalogMatch?.tmdbNumericId ?? null;
  const currentSeasonNum = room?.season ?? 1;
  const currentEpisodeNum = room?.episode ?? 1;

  // Keep picker season aligned when opening the episode switcher
  useEffect(() => {
    if (episodePanelOpen) {
      setPickerSeason(room?.season ?? 1);
    }
  }, [episodePanelOpen, room?.season]);

  // Fetch TV seasons metadata when opening the episode panel
  useEffect(() => {
    if (!episodePanelOpen || !isSeriesRoom) return;
    const fallbackSeasons = [1, 2, 3].map((n) => ({ seasonNumber: n, name: `Saison ${n}`, episodeCount: 12 }));
    if (!tvTmdbId) {
      setTvSeasons(fallbackSeasons);
      return;
    }
    const cacheKey = `${tvTmdbId}-${selectedAudioLang === 'en' ? 'en' : 'fr'}`;
    const cached = seasonsCacheRef.current[cacheKey];
    if (cached && cached.length > 0) {
      setTvSeasons(cached);
      return;
    }
    let cancelled = false;
    fetch(`/api/tmdb/details/tv/${tvTmdbId}?lang=${selectedAudioLang === 'en' ? 'en' : 'fr'}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.seasons) && data.seasons.length > 0 ? data.seasons : fallbackSeasons;
        seasonsCacheRef.current[cacheKey] = list;
        setTvSeasons(list);
      })
      .catch(() => {
        if (!cancelled) setTvSeasons(fallbackSeasons);
      });
    return () => {
      cancelled = true;
    };
  }, [episodePanelOpen, isSeriesRoom, tvTmdbId, selectedAudioLang]);

  // Fetch episodes for the currently selected season inside the picker
  useEffect(() => {
    if (!episodePanelOpen || !isSeriesRoom) return;
    const fallbackEps = Array.from({ length: 12 }, (_, idx) => ({
      episodeNumber: idx + 1,
      name: `Épisode ${idx + 1}`,
      overview: '',
      runtime: null,
      stillUrl: null,
    }));
    if (!tvTmdbId) {
      setSeasonEpisodes(fallbackEps);
      return;
    }
    const langParam = selectedAudioLang === 'en' ? 'en' : 'fr';
    const cacheKey = `${tvTmdbId}-s${pickerSeason}-${langParam}`;
    const cached = episodesCacheRef.current[cacheKey];
    if (cached && cached.length > 0) {
      setSeasonEpisodes(cached);
      return;
    }
    let cancelled = false;
    setLoadingEpisodes(true);
    fetch(`/api/tmdb/tv/${tvTmdbId}/season/${pickerSeason}?lang=${langParam}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const eps = Array.isArray(data?.episodes) && data.episodes.length > 0 ? data.episodes : fallbackEps;
        episodesCacheRef.current[cacheKey] = eps;
        setSeasonEpisodes(eps);
      })
      .catch(() => {
        if (!cancelled) setSeasonEpisodes(fallbackEps);
      })
      .finally(() => {
        if (!cancelled) setLoadingEpisodes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [episodePanelOpen, isSeriesRoom, tvTmdbId, pickerSeason, selectedAudioLang]);

  const normalizedRoomProvider = room?.source_provider === 'popcorn_hd' ? 'direct' : room?.source_provider;
  const currentSourceObj =
    resolvedSources.find((s) => s.id === normalizedRoomProvider) ??
    resolvedSources.find((s) => s.id === 'direct');
  const activeQualityUrl =
    room &&
    room.source_type === 'stream_url' &&
    (normalizedRoomProvider === 'direct' || !normalizedRoomProvider) &&
    selectedQuality !== '1080p' &&
    currentSourceObj?.qualities?.find((q) => q.label.toLowerCase().startsWith(selectedQuality.toLowerCase()))?.url;
  const effectiveVideoUrl = activeQualityUrl || room?.source_url || '';

  // Video.js handles both MP4/WebM and HLS (.m3u8 via built-in VHS) inside <VideoJsPlayer />.
  // Reset initialization guard whenever the effective stream URL changes.
  useEffect(() => {
    initializedVideoUrlRef.current = null;
  }, [effectiveVideoUrl, room?.id, room?.source_type]);

  const activeRoomId = room?.id ?? '';
  const handleMoveSeat = useCallback(
    (seatIdx: number) => {
      if (activeRoomId) void moveSeat(activeRoomId, seatIdx);
    },
    [moveSeat, activeRoomId]
  );
  const handleSelectMember = useCallback((member: RoomMember) => {
    setSelectedMember(member);
  }, []);

  if (!room) {
    return (
      <div className="cinema-forced-dark min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 gap-4">
        <Ambient cinema />
        <p className="text-lg font-bold">Salle introuvable</p>
        <button
          onClick={() => leaveRoom('')}
          className="px-5 py-2.5 rounded-[14px] bg-[#6C151E] text-white font-bold text-sm cursor-pointer"
        >
          {t.cinema.backToFeed}
        </button>
      </div>
    );
  }

  const meMember = room.members.find((m) => m.user_id === profile?.id);
  const actualIsHost =
    isAdmin || room.host_id === profile?.id || meMember?.role === 'host' || meMember?.role === 'cohost';
  const isOwner = isAdmin || room.host_id === profile?.id;
  const isActualHost = room.host_id === profile?.id;
  // Strictly host-only playback control (only room.host_id drives play/pause/seek for the whole room)
  const isPlaybackHost = room.host_id === profile?.id;
  const isController = isPlaybackHost && !simulateViewer;
  isControllerRef.current = isController;

  const seated = room.members.filter((m) => m.status === 'seated');
  const seatsLeft = Math.max(0, room.capacity - seated.length);
  const roomRequests = joinRequests.filter((jr) => jr.room_id === room.id);
  const micLocked = !!meMember?.mic_muted_by_host;
  const micEnabled = !!meMember?.mic_enabled && !micLocked;
  const othersMuted = seated.some((m) => m.user_id !== profile?.id && m.mic_muted_by_host);

  const broadcastPlayback = (patch: {
    status?: 'playing' | 'paused';
    position?: number;
    duration?: number;
    rate?: number;
    forceSeek?: boolean;
    skipFirestore?: boolean;
  }) => {
    if (!isControllerRef.current) return;
    const vid = videoRef.current;
    const rate =
      typeof patch.rate === 'number' && Number.isFinite(patch.rate) && patch.rate > 0
        ? patch.rate
        : vid && Number.isFinite(vid.playbackRate) && vid.playbackRate > 0
          ? vid.playbackRate
          : 1;
    const now = Date.now();
    const pb = {
      status: patch.status ?? (isPlayingRef.current ? 'playing' : 'paused'),
      position: patch.position ?? (vid && Number.isFinite(vid.currentTime) ? vid.currentTime : playbackPosRef.current),
      duration: patch.duration ?? (vid && Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : playbackDurRef.current),
      updatedAt: now,
    };
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'playback:command',
          roomCode: room.code,
          forceSeek: patch.forceSeek !== false,
          playback: { ...pb, rate },
        })
      );
    }
    if (!patch.skipFirestore) {
      lastFirestoreCmdAtRef.current = now;
      updatePlayback(room.id, pb);
    }
  };
  broadcastPlaybackRef.current = broadcastPlayback;

  const spawnReaction = (type: ReactionType, locked?: boolean) => {
    if (locked) {
      showToast('Réaction réservée au plan Loge et plus');
      return;
    }
    const burst: ReactionBurst = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      userId: profile?.id ?? 'me',
      userName: profile?.display_name ?? 'Vous',
      createdAt: Date.now(),
    };
    setBursts((prev) => [...prev.slice(-24), burst]);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'reaction:burst',
          roomCode: room.code,
          burst,
        })
      );
    }
  };

  const youtubeEmbedUrl = room.source_type === 'embed_url' ? extractYoutubeEmbed(room.source_url) : null;
  const isPopcornInternal = room.source_url.startsWith('/vl/');
  const isCineflix = room.source_url.includes('cineflix.click');
  const hasHostIframeControls = !!youtubeEmbedUrl || isPopcornInternal || isCineflix;
  const isExternalEmbed = room.source_type === 'embed_url' && !hasHostIframeControls;
  const activeSubtitleTracks = currentSourceObj?.subtitleTracks ?? [
    { lang: 'fr', label: 'Français', src: `/api/subtitles/fr.vtt?title=${encodeURIComponent(room.title)}` },
    { lang: 'en', label: 'English', src: `/api/subtitles/en.vtt?title=${encodeURIComponent(room.title)}` },
    { lang: 'es', label: 'Español', src: `/api/subtitles/es.vtt?title=${encodeURIComponent(room.title)}` },
  ];
  const providerDisplayName =
    normalizedRoomProvider === 'animesama'
      ? `PopcornPlay Anime (${animeVersion.toUpperCase()})`
      : normalizedRoomProvider === 'freeflix'
        ? 'PopcornPlay Premium'
        : resolvedSources.find((s) => s.id === normalizedRoomProvider)?.shortLabel ||
          (normalizedRoomProvider === 'direct' ? 'PopcornPlay MP4' : normalizedRoomProvider?.toUpperCase() || 'EMBED');

  const isAnimeRoom = Boolean(
    room &&
      (normalizedRoomProvider === 'animesama' ||
        /anim[eé]|sh[ōo]nen|isekai|seinen|japon|manga|otaku/i.test(room.category || '') ||
        catalogMatch?.originalLanguage === 'ja')
  );

  const handleActivatePopcornAnime = useCallback(
    async (targetVersion?: 'vostfr' | 'vf', targetSeason?: number, targetEpisode?: number) => {
      if (!room || !isController || resolvingAnime) return;
      const versionToUse = targetVersion ?? animeVersion;
      const seasonToUse = Math.max(1, Math.round(targetSeason ?? room.season ?? 1));
      const episodeToUse = Math.max(1, Math.round(targetEpisode ?? room.episode ?? 1));
      setResolvingAnime(true);
      try {
        const qs = new URLSearchParams({
          title: room.title,
          season: String(seasonToUse),
          episode: String(episodeToUse),
          version: versionToUse,
          isMovie: (room.content_type ?? catalogMatch?.contentType) === 'movie' ? '1' : '0',
        });
        const resp = await fetch(`/api/anime/resolve?${qs.toString()}`);
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          version?: 'vostfr' | 'vf';
          stream?: { url: string; type: 'm3u8' | 'mp4' | 'embed' } | null;
          error?: string;
        } | null;
        if (!resp.ok || !data?.ok || !data.stream?.url) {
          showToast(data?.error || 'Animé introuvable sur PopcornPlay Anime.');
          return;
        }
        const resolvedVer = data.version === 'vf' ? 'vf' : 'vostfr';
        setAnimeVersion(resolvedVer);
        const sType = data.stream.type === 'embed' ? 'embed_url' : 'stream_url';
        if (targetEpisode === undefined) {
          // Preserve current playback position when switching VF <-> VOSTFR mid-episode
          const curTime = videoRef.current?.currentTime || playbackPosRef.current || 0;
          if (curTime > 1) {
            pendingQualitySeekRef.current = { time: curTime, shouldPlay: isPlaying };
          }
        } else {
          playbackPosRef.current = 0;
          pendingQualitySeekRef.current = null;
        }
        initializedVideoUrlRef.current = null;
        await updateRoomSource(
          room.id,
          sType,
          data.stream.url,
          'animesama',
          targetEpisode !== undefined
            ? { season: seasonToUse, episode: episodeToUse, resetPosition: true }
            : undefined
        );
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'source:change',
              roomCode: room.code,
              source: {
                sourceType: sType,
                sourceProvider: 'animesama',
                sourceUrl: data.stream.url,
              },
            })
          );
        }
        if (versionToUse === 'vf' && resolvedVer === 'vostfr') {
          showToast(`VF indisponible pour cet animé — lecture en VOSTFR (ST français)`);
        } else {
          showToast(`PopcornPlay Anime (${resolvedVer.toUpperCase()}) · S${seasonToUse}E${episodeToUse}`);
        }
      } catch {
        showToast('PopcornPlay Anime temporairement indisponible.');
      } finally {
        setResolvingAnime(false);
      }
    },
    [room, isController, resolvingAnime, animeVersion, isPlaying, catalogMatch?.contentType, updateRoomSource]
  );

  const handleActivateAutoFlix = useCallback(
    async (targetLang: 'vf' | 'vostfr' | 'vo' = 'vf') => {
      if (!room || !isController || resolvingPopcornMp4) return;
      setResolvingPopcornMp4(true);
      setPopcornMp4Error(null);
      try {
        const tmdbNumericId = room.tmdb_numeric_id ?? catalogMatch?.tmdbNumericId;
        const qs = new URLSearchParams({
          title: room.title,
          type: (room.content_type ?? catalogMatch?.contentType) === 'tv' ? 'tv' : 'movie',
          season: String(Math.max(1, Math.round(room.season ?? 1))),
          episode: String(Math.max(1, Math.round(room.episode ?? 1))),
          lang: targetLang,
        });
        if (tmdbNumericId) qs.set('tmdbId', String(tmdbNumericId));
        const resp = await fetch(`/api/autoflix/resolve?${qs.toString()}`);
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          provider?: string;
          stream?: { proxiedUrl: string; playerName: string; lang: string; quality: string } | null;
          error?: string;
        } | null;
        if (!resp.ok || !data?.ok || !data.stream?.proxiedUrl) {
          const errMsg = data?.error || 'Flux PopcornPlay MP4 temporairement indisponible.';
          setPopcornMp4Error(errMsg);
          showToast(errMsg);
          return;
        }
        failedStreamUrlsRef.current.delete(data.stream.proxiedUrl);
        const curTime = videoRef.current?.currentTime || playbackPosRef.current || 0;
        if (curTime > 1) {
          pendingQualitySeekRef.current = { time: curTime, shouldPlay: isPlaying };
        }
        initializedVideoUrlRef.current = null;
        await updateRoomSource(room.id, 'stream_url', data.stream.proxiedUrl, 'direct');
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'source:change',
              roomCode: room.code,
              source: {
                sourceType: 'stream_url',
                sourceProvider: 'direct',
                sourceUrl: data.stream.proxiedUrl,
              },
            })
          );
        }
        showToast(`PopcornPlay MP4 (${data.stream.lang} · ${data.stream.quality})`);
      } catch {
        const errMsg = 'PopcornPlay MP4 temporairement indisponible.';
        setPopcornMp4Error(errMsg);
        showToast(errMsg);
      } finally {
        setResolvingPopcornMp4(false);
      }
    },
    [room, isController, resolvingPopcornMp4, catalogMatch?.contentType, catalogMatch?.tmdbNumericId, isPlaying, updateRoomSource]
  );

  const handleActivatePopcornPremium = useCallback(
    async (targetLang: 'vf' | 'vostfr' | 'vo' = 'vf') => {
      if (!room || !isController || resolvingPopcornPremium) return;
      setResolvingPopcornPremium(true);
      setPopcornMp4Error(null);
      try {
        const tmdbNumericId = room.tmdb_numeric_id ?? catalogMatch?.tmdbNumericId;
        const qs = new URLSearchParams({
          title: room.title,
          type: (room.content_type ?? catalogMatch?.contentType) === 'tv' ? 'tv' : 'movie',
          season: String(Math.max(1, Math.round(room.season ?? 1))),
          episode: String(Math.max(1, Math.round(room.episode ?? 1))),
          lang: targetLang,
        });
        if (tmdbNumericId) qs.set('tmdbId', String(tmdbNumericId));
        const resp = await fetch(`/api/freeflix/resolve?${qs.toString()}`);
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          provider?: string;
          stream?: { proxiedUrl: string; playerName: string; lang: string; quality: string; multiAudio?: boolean } | null;
          subtitleTracks?: { lang: string; label: string; src: string }[];
          error?: string;
        } | null;
        if (!resp.ok || !data?.ok || !data.stream?.proxiedUrl) {
          const errMsg = data?.error || 'Flux PopcornPlay Premium indisponible pour ce titre.';
          setPopcornMp4Error(errMsg);
          showToast(errMsg);
          return;
        }
        failedStreamUrlsRef.current.delete(data.stream.proxiedUrl);
        if (data.subtitleTracks && data.subtitleTracks.length > 0) {
          setResolvedSources((prev) =>
            prev.map((s) =>
              s.id === 'freeflix'
                ? { ...s, url: data.stream!.proxiedUrl, subtitleTracks: data.subtitleTracks }
                : s
            )
          );
        }
        const curTime = videoRef.current?.currentTime || playbackPosRef.current || 0;
        if (curTime > 1) {
          pendingQualitySeekRef.current = { time: curTime, shouldPlay: isPlaying };
        }
        initializedVideoUrlRef.current = null;
        await updateRoomSource(room.id, 'stream_url', data.stream.proxiedUrl, 'freeflix');
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'source:change',
              roomCode: room.code,
              source: {
                sourceType: 'stream_url',
                sourceProvider: 'freeflix',
                sourceUrl: data.stream.proxiedUrl,
              },
            })
          );
        }
        showToast(
          `PopcornPlay Premium (${data.stream.multiAudio ? 'MULTI FR/EN' : data.stream.lang} · ${data.stream.quality})`
        );
      } catch {
        const errMsg = 'PopcornPlay Premium temporairement indisponible.';
        setPopcornMp4Error(errMsg);
        showToast(errMsg);
      } finally {
        setResolvingPopcornPremium(false);
      }
    },
    [room, isController, resolvingPopcornPremium, catalogMatch?.contentType, catalogMatch?.tmdbNumericId, isPlaying, updateRoomSource]
  );

  // Automatically resolve legacy CineFlix, sample trailer, or pending PopcornPlay MP4 / Premium rooms
  const isTmdbRoom = Boolean(room?.tmdb_numeric_id ?? catalogMatch?.tmdbNumericId);
  const isLegacySampleUrl = Boolean(
    isTmdbRoom &&
      room?.source_url &&
      /sintel_trailer|BigBuckBunny|big_buck_bunny|ElephantsDream/i.test(room.source_url)
  );
  const needsPremiumResolve = Boolean(
    room &&
      normalizedRoomProvider === 'freeflix' &&
      room.source_type === 'stream_url' &&
      (!room.source_url.trim() || room.source_url === 'freeflix://pending')
  );
  const needsAutoFlixResolve = Boolean(
    needsPremiumResolve ||
      (room &&
        (normalizedRoomProvider === 'direct' || !normalizedRoomProvider) &&
        ((room.source_type === 'embed_url' && room.source_url.includes('cineflix.click')) ||
          (room.source_type === 'stream_url' &&
            (!room.source_url.trim() ||
              room.source_url === 'autoflix://pending' ||
              isLegacySampleUrl))))
  );

  useEffect(() => {
    if (!room || !needsAutoFlixResolve || !isController || resolvingPopcornMp4 || resolvingPopcornPremium) return;
    const mode = needsPremiumResolve ? 'premium' : 'mp4';
    const key = `${mode}:${room.id}:${room.season ?? 1}:${room.episode ?? 1}:${room.title}`;
    if (autoResolveAttemptedRef.current === key) return;
    autoResolveAttemptedRef.current = key;
    const lang = selectedAudioLang === 'fr' ? 'vf' : 'vo';
    if (needsPremiumResolve) void handleActivatePopcornPremium(lang);
    else void handleActivateAutoFlix(lang);
  }, [
    room,
    needsAutoFlixResolve,
    needsPremiumResolve,
    isController,
    resolvingPopcornMp4,
    resolvingPopcornPremium,
    selectedAudioLang,
    handleActivateAutoFlix,
    handleActivatePopcornPremium,
  ]);

  const handleSwitchEpisode = useCallback(
    async (targetSeason: number, targetEpisode: number) => {
      if (!room || !isController || switchingEpisode) return;
      const safeSeason = Math.max(1, Math.round(targetSeason));
      const safeEpisode = Math.max(1, Math.round(targetEpisode));
      if (normalizedRoomProvider === 'animesama') {
        setSwitchingEpisode(true);
        try {
          await handleActivatePopcornAnime(animeVersion, safeSeason, safeEpisode);
          setEpisodePanelOpen(false);
        } finally {
          setSwitchingEpisode(false);
        }
        return;
      }
      setSwitchingEpisode(true);
      try {
        const sources = await resolveWatchSources({
          tmdbNumericId: room.tmdb_numeric_id ?? catalogMatch?.tmdbNumericId ?? null,
          contentType: 'tv',
          season: safeSeason,
          episode: safeEpisode,
          title: room.title,
          category: room.category,
          youtubeKey: room.youtube_key ?? catalogMatch?.youtubeKey ?? null,
          sampleStreamUrl:
            catalogMatch?.sampleStreamUrl ?? (room.source_type === 'stream_url' ? room.source_url : undefined),
        });
        const chosen =
          sources.find((s) => s.id === normalizedRoomProvider) ??
          sources[0] ?? {
            id: normalizedRoomProvider ?? 'direct',
            sourceType: room.source_type,
            url: room.source_url,
            shortLabel: providerDisplayName,
          };

        playbackPosRef.current = 0;
        lastIframeKnownPosRef.current = 0;
        lastIframeKnownAtRef.current = 0;
        initializedVideoUrlRef.current = null;
        setEndingLeft(null);
        setIsPlaying(true);
        syncTimeDom(0);

        await updateRoomSource(room.id, chosen.sourceType, chosen.url, chosen.id, {
          season: safeSeason,
          episode: safeEpisode,
          resetPosition: true,
        });

        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'source:change',
              roomCode: room.code,
              source: {
                sourceType: chosen.sourceType,
                sourceProvider: chosen.id,
                sourceUrl: chosen.url,
              },
            })
          );
          wsRef.current.send(
            JSON.stringify({
              type: 'playback:command',
              roomCode: room.code,
              playback: {
                status: 'playing',
                position: 0,
                duration: playbackDurRef.current || 600,
              },
            })
          );
        }

        setEpisodePanelOpen(false);
        showToast(`Épisode lancé : S${safeSeason}E${safeEpisode}`);
      } finally {
        setSwitchingEpisode(false);
      }
    },
    [
      room,
      isController,
      switchingEpisode,
      resolveWatchSources,
      catalogMatch,
      normalizedRoomProvider,
      providerDisplayName,
      syncTimeDom,
      updateRoomSource,
    ]
  );

  const handleNextEpisode = useCallback(() => {
    const seasonInfo = tvSeasons.find((s) => s.seasonNumber === currentSeasonNum);
    if (seasonInfo && seasonInfo.episodeCount > 0 && currentEpisodeNum >= seasonInfo.episodeCount) {
      const nextSeason = tvSeasons.find((s) => s.seasonNumber === currentSeasonNum + 1);
      if (nextSeason) {
        void handleSwitchEpisode(nextSeason.seasonNumber, 1);
        return;
      }
    }
    void handleSwitchEpisode(currentSeasonNum, currentEpisodeNum + 1);
  }, [tvSeasons, currentSeasonNum, currentEpisodeNum, handleSwitchEpisode]);
  handleNextEpisodeRef.current = handleNextEpisode;

  const sendYoutubeCommand = (func: 'playVideo' | 'pauseVideo' | 'seekTo' | 'mute' | 'unMute', args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };

  const sendPopcornCommand = (
    action: 'play' | 'pause' | 'seek' | 'mute' | 'unmute' | 'setSubtitle' | 'setAudio' | 'setQuality',
    value?: number | string
  ) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ type: 'POPCORN_CTRL', action, value }, '*');
  };

  const sendCineflixCommand = (
    command: 'play' | 'pause' | 'toggle' | 'seek' | 'mute' | 'unmute' | 'setAudio' | 'setSubtitles',
    value?: number | string
  ) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ source: 'cineflix-embed', version: 1, command, value }, 'https://cineflix.click');
  };

  const handlePlayPause = () => {
    if (!isController) {
      showToast(t.cinema.hostOnlyNote);
      return;
    }
    if (isPopcornInternal) {
      const next = !isPlaying;
      sendPopcornCommand(next ? 'play' : 'pause');
      lastIframeStatusRef.current = next ? 'playing' : 'paused';
      setIsPlaying(next);
      broadcastPlayback({ status: next ? 'playing' : 'paused', position: playbackPosRef.current });
      return;
    }
    if (isCineflix) {
      const next = !isPlaying;
      sendCineflixCommand(next ? 'play' : 'pause');
      lastIframeStatusRef.current = next ? 'playing' : 'paused';
      setIsPlaying(next);
      broadcastPlayback({ status: next ? 'playing' : 'paused', position: playbackPosRef.current });
      return;
    }
    if (youtubeEmbedUrl) {
      const next = !isPlaying;
      sendYoutubeCommand(next ? 'playVideo' : 'pauseVideo');
      lastIframeStatusRef.current = next ? 'playing' : 'paused';
      setIsPlaying(next);
      broadcastPlayback({ status: next ? 'playing' : 'paused', position: playbackPosRef.current });
      return;
    }
    const vid = videoRef.current;
    if (!vid) {
      const next = !isPlaying;
      setIsPlaying(next);
      broadcastPlayback({ status: next ? 'playing' : 'paused', position: playbackPosRef.current });
      return;
    }
    const suppressEcho = () => {
      isRemoteSyncRef.current = true;
      if (remoteSyncTimerRef.current !== null) window.clearTimeout(remoteSyncTimerRef.current);
      remoteSyncTimerRef.current = window.setTimeout(() => {
        isRemoteSyncRef.current = false;
        remoteSyncTimerRef.current = null;
      }, 240);
    };
    if (vid.paused) {
      suppressEcho();
      void vid.play().catch(() => {});
      setIsPlaying(true);
      if (endingLeft !== null) setEndingLeft(null);
      broadcastPlayback({ status: 'playing', position: vid.currentTime, forceSeek: true });
    } else {
      suppressEcho();
      vid.pause();
      setIsPlaying(false);
      broadcastPlayback({ status: 'paused', position: vid.currentTime, forceSeek: true });
    }
  };

  const handleSeekBy = (delta: number) => {
    if (!isController) {
      showToast(t.cinema.hostOnlyNote);
      return;
    }
    const vid = videoRef.current;
    const nextPos = Math.max(0, Math.min(playbackDurRef.current, (vid?.currentTime ?? playbackPosRef.current) + delta));
    if (isPopcornInternal) {
      sendPopcornCommand('seek', nextPos);
      lastIframeKnownPosRef.current = nextPos;
      lastIframeKnownAtRef.current = Date.now();
    } else if (isCineflix) {
      sendCineflixCommand('seek', nextPos);
      lastIframeKnownPosRef.current = nextPos;
      lastIframeKnownAtRef.current = Date.now();
    } else if (youtubeEmbedUrl) {
      sendYoutubeCommand('seekTo', [nextPos, true]);
      lastIframeKnownPosRef.current = nextPos;
      lastIframeKnownAtRef.current = Date.now();
    } else if (vid) {
      isRemoteSyncRef.current = true;
      if (remoteSyncTimerRef.current !== null) window.clearTimeout(remoteSyncTimerRef.current);
      remoteSyncTimerRef.current = window.setTimeout(() => {
        isRemoteSyncRef.current = false;
        remoteSyncTimerRef.current = null;
      }, 240);
      vid.currentTime = nextPos;
    }
    syncTimeDom(nextPos);
    broadcastPlayback({ position: nextPos, forceSeek: true });
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isController) {
      showToast(t.cinema.hostOnlyNote);
      return;
    }
    const nextPos = Number(e.target.value);
    if (isPopcornInternal) {
      sendPopcornCommand('seek', nextPos);
      lastIframeKnownPosRef.current = nextPos;
      lastIframeKnownAtRef.current = Date.now();
    } else if (isCineflix) {
      sendCineflixCommand('seek', nextPos);
      lastIframeKnownPosRef.current = nextPos;
      lastIframeKnownAtRef.current = Date.now();
    } else if (youtubeEmbedUrl) {
      sendYoutubeCommand('seekTo', [nextPos, true]);
      lastIframeKnownPosRef.current = nextPos;
      lastIframeKnownAtRef.current = Date.now();
    } else if (videoRef.current) {
      isRemoteSyncRef.current = true;
      if (remoteSyncTimerRef.current !== null) window.clearTimeout(remoteSyncTimerRef.current);
      remoteSyncTimerRef.current = window.setTimeout(() => {
        isRemoteSyncRef.current = false;
        remoteSyncTimerRef.current = null;
      }, 220);
      videoRef.current.currentTime = nextPos;
    }
    syncTimeDom(nextPos);
    const shouldSkipFs = Date.now() - lastFirestoreCmdAtRef.current < 250;
    broadcastPlayback({ position: nextPos, forceSeek: true, skipFirestore: shouldSkipFs });
  };

  const handleCopyInvite = async () => {
    const shareUrl = `${window.location.origin}/?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // fallback
    }
    setCopied(true);
    showToast(`Code ${room.code} copié`);
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleFullscreen = async () => {
    if (isFullscreen) {
      setFallbackFullscreen(false);
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }
      return;
    }
    const el = screenBoxRef.current;
    if (!el) {
      setFallbackFullscreen(true);
      return;
    }
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        if (!document.fullscreenElement) {
          setFallbackFullscreen(true);
        }
      } else {
        setFallbackFullscreen(true);
      }
    } catch {
      setFallbackFullscreen(true);
    }
  };

  // Ended Screen
  if (room.status === 'ended') {
    return (
      <div className="cinema-forced-dark min-h-screen bg-black text-white relative flex flex-col items-center justify-center p-6">
        <Ambient cinema />
        <div className="relative z-10 glass rounded-[28px] max-w-md w-full p-8 text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#6C151E]/60 flex items-center justify-center">
            <Emoji3D name="clapper" size={40} />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-white">{t.cinema.endedTitle}</h1>
            <p className="text-sm text-white/75">{room.title}</p>
            <p className="text-xs text-white/75">{t.cinema.endedSubtitle}</p>
          </div>

          {actualIsHost && !sequelScheduled && (
            <div className="glass-clear rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-white">
                {t.cinema.scheduleSequel}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    scheduleSequel(room.id, 'Dans 1 heure', 3600_000);
                    setSequelScheduled(true);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-[#6C151E] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Dans 1 heure
                </button>
                <button
                  onClick={() => {
                    scheduleSequel(room.id, 'Demain, même heure', 86_400_000);
                    setSequelScheduled(true);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-[#6C151E] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Demain, même heure
                </button>
              </div>
            </div>
          )}

          {sequelScheduled && (
            <p className="text-xs font-semibold text-[#5BC98A] bg-[#5BC98A]/15 px-3 py-2 rounded-xl">
              {t.cinema.scheduledSuccess}
            </p>
          )}

          <button
            onClick={() => leaveRoom(room.id)}
            className="w-full py-3.5 rounded-[14px] bg-[#6C151E] text-white font-bold text-sm gold-glow cursor-pointer"
          >
            {t.cinema.backToFeed}
          </button>
        </div>
      </div>
    );
  }

  const listenLabel =
    audioMode === 'all'
      ? t.cinema.targetAll
      : audioMode === 'none'
        ? t.cinema.targetNone
        : audioTargets.length === 1
          ? t.cinema.targetOne
          : t.cinema.targetMany.replace('{n}', String(audioTargets.length));

  return (
    <div className="cinema-forced-dark min-h-[100dvh] md:h-[100dvh] md:overflow-hidden bg-[#060508] text-white relative flex flex-col">
      {/* Subtle Theater Ambient Glow (hidden during fullscreen to free GPU compositor) */}
      {!isFullscreen && (
        <div
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background:
              'radial-gradient(ellipse 72% 45% at 50% 22%, rgba(245,218,191,0.11) 0%, rgba(108,21,30,0.18) 46%, rgba(6,5,8,0.98) 84%)',
          }}
        />
      )}

      {/* ZONE 1 — Clean Refined Top Bar */}
      <header className="relative z-30 w-full px-3 sm:px-5 pt-safe">
        <div className="h-14 flex items-center justify-between gap-2 sm:gap-3 border-b border-white/[0.07]">
          {/* Left: Back + Title & concise unboxed metadata */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                if (isActualHost && room.status !== 'ended') {
                  openHostExit();
                } else {
                  void leaveRoom(room.id);
                }
              }}
              className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              aria-label={isActualHost ? 'Fermer ou rester dans la salle' : 'Quitter la salle'}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-display font-bold text-sm sm:text-[15px] tracking-tight truncate text-white">
                  {room.title}
                </h1>
                {isSeriesRoom && (
                  <button
                    type="button"
                    onClick={() => setEpisodePanelOpen(true)}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#6C151E]/85 hover:bg-[#6C151E] border border-[#F5DABF]/30 text-[11px] font-bold text-[#F5DABF] transition-colors cursor-pointer whitespace-nowrap"
                    title="Changer de saison ou d’épisode"
                  >
                    <ListVideo className="w-3 h-3 shrink-0" />
                    <span>S{currentSeasonNum}E{currentEpisodeNum}</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-white/60 truncate tabular-nums">
                {room.category}
                <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
                {room.visibility === 'private' ? t.common.private : t.common.public}
                <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
                {seated.length}/{room.capacity} {t.common.seats}
              </p>
            </div>
          </div>

          {/* Right: Focused primary controls + clean overflow menu on mobile */}
          <div className="flex items-center gap-1.5 shrink-0 relative">
            {/* Desktop secondary actions */}
            <div className="hidden lg:flex items-center gap-1.5">
              {actualIsHost && (
                <button
                  type="button"
                  onClick={() => setSimulateViewer((v) => !v)}
                  className={`h-8 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    simulateViewer
                      ? 'bg-white/12 text-white hover:bg-white/20'
                      : 'bg-[#6C151E]/75 text-[#F5DABF] border border-[#F5DABF]/25'
                  }`}
                  title="Basculer entre la vue Hôte et la vue Spectateur"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{simulateViewer ? t.cinema.simulateHost : t.cinema.simulateViewer}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => isOwner && setCapacityOpen(true)}
                className={`h-8 px-2.5 rounded-full bg-white/[0.08] border border-white/10 inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${
                  seatsLeft <= 2 ? 'text-amber-300 border-amber-300/35' : 'text-white/85'
                } ${isOwner ? 'cursor-pointer hover:bg-white/15' : 'cursor-default'}`}
                title="Gérer le nombre de fauteuils"
              >
                {room.visibility === 'private' && <Lock className="w-3 h-3" />}
                <Users className="w-3.5 h-3.5" />
                <span>{seated.length}/{room.capacity}</span>
                {isOwner && <Plus className="w-3 h-3" />}
              </button>

              <button
                type="button"
                onClick={() => setSocialModalTab('queue')}
                className="h-8 px-3 rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/10 inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/90 cursor-pointer transition-colors"
                title="File d’attente & Vote du prochain titre / Quiz Ciné"
              >
                <ListPlus className="w-3.5 h-3.5 text-[#F5DABF]" />
                <span>Vote &amp; Quiz</span>
              </button>
            </div>

            {/* Invite button */}
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="h-9 px-2.5 sm:px-3 rounded-full bg-white/[0.1] hover:bg-white/[0.18] border border-white/15 inline-flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer shrink-0 transition-colors"
              title="Inviter des amis dans la salle"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#F5DABF]" />
              <span className="hidden sm:inline">Inviter</span>
            </button>

            {/* Copy room code */}
            <button
              type="button"
              onClick={handleCopyInvite}
              title={`Copier le code ${room.code}`}
              aria-label={`Copier le code ${room.code}`}
              className="h-9 px-2.5 sm:px-3 rounded-full bg-[#6C151E]/80 hover:bg-[#6C151E] border border-[#F5DABF]/30 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#F5DABF] cursor-pointer shrink-0 transition-colors"
            >
              <span className="font-mono tracking-wider hidden sm:inline">{room.code}</span>
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
            </button>

            {/* Private join requests badge */}
            {actualIsHost && room.visibility === 'private' && roomRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setRequestsOpen(true)}
                className="relative w-9 h-9 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 flex items-center justify-center cursor-pointer shrink-0"
                aria-label={t.cinema.requestsTitle}
              >
                <Shield className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#6C151E] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {roomRequests.length}
                </span>
              </button>
            )}

            {/* Overflow Menu (keeps mobile & tablet headers super clean) */}
            <div ref={roomMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setRoomMenuOpen((v) => !v)}
                className={`w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer shrink-0 transition-colors ${
                  roomMenuOpen
                    ? 'bg-white text-[#1C1410] border-white'
                    : 'bg-white/[0.08] hover:bg-white/[0.16] border-white/10 text-white'
                }`}
                aria-label="Plus d’actions de la salle"
                aria-expanded={roomMenuOpen}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {roomMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-11 w-56 z-50 rounded-2xl bg-[#151116]/95 backdrop-blur-xl border border-white/15 shadow-[0_18px_50px_rgba(0,0,0,0.72)] p-1.5 space-y-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setRoomMenuOpen(false);
                      setSocialModalTab('queue');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-left text-white cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4 text-[#F5DABF]" />
                    <span>Vote &amp; Quiz Ciné</span>
                  </button>

                  {isOwner && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setRoomMenuOpen(false);
                        setCapacityOpen(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-left text-white cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-[#F5DABF]" />
                      <span>Fauteuils ({seated.length}/{room.capacity})</span>
                    </button>
                  )}

                  {actualIsHost && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setRoomMenuOpen(false);
                        setSimulateViewer((v) => !v);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-left text-white cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-[#F5DABF]" />
                      <span>{simulateViewer ? t.cinema.simulateHost : t.cinema.simulateViewer}</span>
                    </button>
                  )}

                  {actualIsHost && room.visibility === 'private' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setRoomMenuOpen(false);
                        setRequestsOpen(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between text-left text-white cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Shield className="w-4 h-4 text-[#F5DABF]" />
                        <span>Demandes d’entrée</span>
                      </span>
                      {roomRequests.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#6C151E] text-[10px] font-bold">
                          {roomRequests.length}
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setRoomMenuOpen(false);
                      setHelpOpen(true);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-left text-white/85 cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4 text-white/70" />
                    <span>{t.cinema.coachTitle}</span>
                  </button>

                  {!isOwner && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setRoomMenuOpen(false);
                        setReportOpen(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-left text-white/85 cursor-pointer"
                    >
                      <Flag className="w-4 h-4 text-white/70" />
                      <span>{t.cinema.reportTitle}</span>
                    </button>
                  )}

                  {isOwner && (
                    <>
                      <div className="my-1 border-t border-white/10" />
                      <button
                        type="button"
                        role="menuitem"
                        disabled={hostClosing}
                        onClick={async () => {
                          setRoomMenuOpen(false);
                          setHostClosing(true);
                          try {
                            const res = await endRoom(room.id);
                            if (!res.ok) {
                              setToast(res.error || 'Impossible de fermer la salle.');
                            }
                          } finally {
                            setHostClosing(false);
                          }
                        }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-rose-500/20 flex items-center gap-2.5 text-left text-rose-300 font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {hostClosing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Power className="w-4 h-4" />
                        )}
                        <span>Terminer la séance</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Spatial Cinema Layout */}
      <main className="relative z-10 flex-1 min-h-0 w-full flex flex-col justify-between gap-2 sm:gap-3 px-0 sm:px-4 md:px-6 pt-2 sm:pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] md:pb-3 overflow-y-auto md:overflow-hidden no-scrollbar">
        {/* ZONE 2 — Sleek Cinema Screen Stage */}
        <section className={isFullscreen ? 'w-full h-full' : 'w-full max-w-[920px] xl:max-w-[1040px] mx-auto shrink-0'}>
          <div className="relative w-full">
            {/* Soft Backlight Halo behind screen */}
            {!isFullscreen && (
              <div
                aria-hidden="true"
                className={`hidden sm:block pointer-events-none absolute -inset-x-8 -inset-y-4 rounded-[36px] blur-3xl transition-opacity duration-700 ${
                  isPlaying ? 'opacity-55' : 'opacity-30'
                }`}
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(245,218,191,0.32) 0%, rgba(108,21,30,0.22) 55%, transparent 80%)',
                }}
              />
            )}

            {/* Screen Container */}
            <div
              ref={screenBoxRef}
              className={`flex flex-col ${
                nativeFullscreen
                  ? 'w-full h-full bg-black p-0 rounded-none'
                  : fallbackFullscreen
                    ? 'fixed inset-0 z-[100] bg-black p-0 rounded-none w-screen h-screen'
                    : 'relative sm:rounded-[18px] overflow-hidden bg-[#0D0A0E] ring-1 ring-white/15 shadow-[0_24px_65px_rgba(0,0,0,0.72)]'
              }`}
            >
              <div
                className={`relative overflow-hidden bg-black flex flex-col ${
                  isFullscreen ? 'flex-1 min-h-0 h-full w-full' : ''
                }`}
              >
                  {/* Ending Countdown Banner */}
                  {endingLeft !== null && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 glass rounded-2xl px-4 py-2 flex items-center gap-3 bg-black/80">
                      <span className="text-xs font-semibold">
                        {t.cinema.endingCountdown.replace('{time}', formatTime(endingLeft))}
                      </span>
                      {isController && (
                        <>
                          {isSeriesRoom && (
                            <>
                              <button
                                type="button"
                                onClick={() => setAutoMarathon((v) => !v)}
                                className={`px-2 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                                  autoMarathon
                                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                                    : 'bg-white/10 text-white/70'
                                }`}
                                title="Enchaîner automatiquement l’épisode suivant"
                              >
                                Marathon {autoMarathon ? 'ON' : 'OFF'}
                              </button>
                              <button
                                type="button"
                                disabled={switchingEpisode}
                                onClick={handleNextEpisode}
                                className="px-2.5 py-1 rounded-full bg-[#6C151E] hover:brightness-110 text-xs font-bold text-[#F5DABF] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                              >
                                {switchingEpisode ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <SkipForward className="w-3 h-3" />
                                )}
                                <span>Épisode suivant</span>
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => {
                              void endRoom(room.id).then((res) => {
                                if (!res.ok) setToast(res.error || 'Impossible de fermer la salle.');
                              });
                            }}
                            className="text-xs font-bold text-white hover:underline cursor-pointer"
                          >
                            {t.cinema.endingNow}
                          </button>
                          <button
                            onClick={() => setEndingLeft(null)}
                            className="text-xs font-semibold text-white/75 hover:underline cursor-pointer"
                          >
                            {t.cinema.endingKeep}
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Projection Area */}
                  <div
                    className={`relative w-full flex items-center justify-center ${
                      isFullscreen
                        ? 'flex-1 min-h-0 h-full bg-black'
                        : 'aspect-video md:aspect-[16/8.2] max-h-[42vh] md:max-h-[40vh] lg:max-h-[44vh] bg-black'
                    }`}
                  >
                    {needsAutoFlixResolve ? (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#090507] px-4 text-center">
                        {popcornMp4Error && !resolvingPopcornMp4 && !resolvingPopcornPremium ? (
                          <>
                            <p className="text-xs sm:text-sm font-medium text-white/80 max-w-sm">
                              {popcornMp4Error}
                            </p>
                            {isController && (
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    autoResolveAttemptedRef.current = null;
                                    const lang = selectedAudioLang === 'fr' ? 'vf' : 'vo';
                                    if (needsPremiumResolve) void handleActivatePopcornPremium(lang);
                                    else void handleActivateAutoFlix(lang);
                                  }}
                                  className="px-4 py-2 rounded-full bg-[#6C151E] hover:brightness-110 border border-[#F5DABF]/45 text-[#F5DABF] text-xs font-bold cursor-pointer"
                                >
                                  {needsPremiumResolve ? 'Réessayer PopcornPlay Premium' : 'Réessayer PopcornPlay MP4'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSourcePanelOpen(true)}
                                  className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Choisir une autre source
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <Loader2 className="w-7 h-7 text-[#F5DABF] animate-spin" />
                            <p className="text-xs font-semibold text-[#F5DABF]">
                              {needsPremiumResolve
                                ? 'Chargement de PopcornPlay Premium…'
                                : 'Chargement du lecteur PopcornPlay MP4…'}
                            </p>
                          </>
                        )}
                      </div>
                    ) : room.source_type === 'embed_url' ? (
                      <iframe
                        ref={iframeRef}
                        key={room.source_url}
                        src={youtubeEmbedUrl ?? room.source_url}
                        title={room.title}
                        referrerPolicy="origin"
                        onLoad={() => {
                          if (youtubeEmbedUrl) {
                            const win = iframeRef.current?.contentWindow;
                            if (win) {
                              win.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
                              win.postMessage(
                                JSON.stringify({
                                  event: 'command',
                                  func: 'addEventListener',
                                  args: ['onStateChange'],
                                }),
                                '*'
                              );
                            }
                          }
                          if (!isControllerRef.current && roomRef.current?.playback_state) {
                            window.setTimeout(() => {
                              if (roomRef.current?.playback_state) {
                                applyRemotePlayback(roomRef.current.playback_state, { forceSeek: true });
                              }
                            }, 800);
                          }
                        }}
                        className={`w-full h-full border-0 ${
                          hasHostIframeControls && !isController ? 'pointer-events-none' : ''
                        }`}
                        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                        allowFullScreen
                      />
                    ) : (
                      <VideoJsPlayer
                        src={effectiveVideoUrl}
                        muted={videoMuted}
                        subtitleTracks={activeSubtitleTracks}
                        selectedSubtitleLang={selectedSubtitleLang}
                        isController={isController}
                        isRemoteSyncRef={isRemoteSyncRef}
                        onVideoElement={(el) => {
                          videoRef.current = el;
                        }}
                        onLoadedMetadata={(vid) => {
                          setPopcornMp4Error(null);
                          if (Number.isFinite(vid.duration) && vid.duration > 0) {
                            syncTimeDom(undefined, vid.duration);
                          }
                          const pending = pendingQualitySeekRef.current;
                          if (pending) {
                            pendingQualitySeekRef.current = null;
                            isRemoteSyncRef.current = true;
                            if (remoteSyncTimerRef.current !== null) window.clearTimeout(remoteSyncTimerRef.current);
                            remoteSyncTimerRef.current = window.setTimeout(() => {
                              isRemoteSyncRef.current = false;
                              remoteSyncTimerRef.current = null;
                            }, 280);
                            if (pending.time > 0 && (!Number.isFinite(vid.duration) || pending.time < vid.duration)) {
                              vid.currentTime = pending.time;
                            }
                            if (pending.shouldPlay) void vid.play().catch(() => {});
                            else vid.pause();
                          } else if (initializedVideoUrlRef.current !== effectiveVideoUrl) {
                            initializedVideoUrlRef.current = effectiveVideoUrl;
                            const authPb = lastAuthoritativePbRef.current ?? room.playback_state;
                            const startPos = computeCompensatedPos(authPb, Boolean(lastAuthoritativePbRef.current)) ?? 0;
                            isRemoteSyncRef.current = true;
                            if (remoteSyncTimerRef.current !== null) window.clearTimeout(remoteSyncTimerRef.current);
                            remoteSyncTimerRef.current = window.setTimeout(() => {
                              isRemoteSyncRef.current = false;
                              remoteSyncTimerRef.current = null;
                            }, 280);
                            if (startPos > 0 && (!Number.isFinite(vid.duration) || startPos < vid.duration)) {
                              vid.currentTime = startPos;
                              syncTimeDom(startPos);
                            }
                            if (authPb.status === 'playing') {
                              void vid.play().catch(() => {});
                            }
                          }
                        }}
                        onPlay={(ct) => {
                          setIsPlaying(true);
                          if (isControllerRef.current && !isRemoteSyncRef.current) {
                            if (endingLeft !== null) setEndingLeft(null);
                            broadcastPlaybackRef.current({ status: 'playing', position: ct, forceSeek: true });
                          }
                        }}
                        onPause={(ct) => {
                          setIsPlaying(false);
                          if (isControllerRef.current && !isRemoteSyncRef.current) {
                            broadcastPlaybackRef.current({ status: 'paused', position: ct, forceSeek: true });
                          }
                        }}
                        onSeeked={(ct) => {
                          if (isControllerRef.current && !isRemoteSyncRef.current) {
                            syncTimeDom(ct);
                            broadcastPlaybackRef.current({ position: ct, forceSeek: true });
                          }
                        }}
                        onRateChange={(rate) => {
                          if (isControllerRef.current && !isRemoteSyncRef.current) {
                            broadcastPlaybackRef.current({ rate, forceSeek: true });
                          }
                        }}
                        onViewerLocalAttempt={() => {
                          if (!isControllerRef.current && lastAuthoritativePbRef.current) {
                            applyRemotePlayback(lastAuthoritativePbRef.current, {
                              forceSeek: true,
                              useServerClock: true,
                            });
                          }
                        }}
                        onTimeUpdate={(ct, dur) => syncTimeDom(ct, dur)}
                        onEnded={() => {
                          setIsPlaying(false);
                          setEndingLeft(120);
                        }}
                        onTogglePlay={handlePlayPause}
                        onFatalError={() => {
                          const latestRoom = roomRef.current;
                          if (!latestRoom || !isControllerRef.current) return;
                          failedStreamUrlsRef.current.add(latestRoom.source_url);
                          const directObj = resolvedSourcesRef.current.find((s) => s.id === 'direct');
                          const nextAlt = directObj?.qualities?.find(
                            (q) => q.url && !failedStreamUrlsRef.current.has(q.url)
                          );
                          if (nextAlt) {
                            initializedVideoUrlRef.current = null;
                            updateRoomSourceRef.current(latestRoom.id, 'stream_url', nextAlt.url, 'direct');
                            showToastRef.current(`Bascule sur flux PopcornPlay alternatif (${nextAlt.label})`);
                            return;
                          }
                          setPopcornMp4Error(
                            'Le flux vidéo PopcornPlay MP4 a échoué. Réessayez ou choisissez une autre source.'
                          );
                        }}
                      />
                    )}

                    {/* Floating 3D Reactions Overlay */}
                    <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
                      {bursts.map((b) => {
                        let h = 0;
                        for (let i = 0; i < b.id.length; i++) h = (h * 31 + b.id.charCodeAt(i)) | 0;
                        const leftPct = 8 + (Math.abs(h) % 82);
                        const drift = `${(Math.abs(h >> 3) % 60) - 30}px`;
                        return (
                          <div
                            key={b.id}
                            className="absolute bottom-3 animate-reaction-burst flex flex-col items-center"
                            style={
                              {
                                left: `${leftPct}%`,
                                '--drift': drift,
                              } as React.CSSProperties
                            }
                          >
                            <Emoji3D name={b.type} size={44} />
                          </div>
                        );
                      })}
                    </div>

                  </div>

                  {/* Host-Controlled Screen Playback Bar + Live Multi-Source Switcher */}
                  <div className="bg-[#0B090D]/95 backdrop-blur-xl border-t border-white/[0.08] px-3 sm:px-4 py-2 flex flex-col gap-1.5 shrink-0">
                    {!isExternalEmbed && (
                      <input
                        ref={scrubInputRef}
                        type="range"
                        min={0}
                        max={Math.max(1, playbackDurRef.current)}
                        defaultValue={Math.min(playbackPosRef.current, Math.max(1, playbackDurRef.current))}
                        disabled={!isController}
                        onChange={handleScrub}
                        className={`w-full accent-[#D94154] h-1.5 rounded-full ${
                          isController ? 'cursor-pointer' : 'cursor-not-allowed opacity-65'
                        }`}
                      />
                    )}

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1 sm:gap-2.5 min-w-0 shrink">
                        {!isExternalEmbed ? (
                          <>
                            <button
                              onClick={() => {
                                retryAudioPlayback();
                                handlePlayPause();
                              }}
                              className={`w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-[#6C151E] ring-1 ring-[#F5DABF]/35 text-white flex items-center justify-center shrink-0 ${
                                isController ? 'hover:brightness-110 cursor-pointer' : 'opacity-45 cursor-not-allowed'
                              }`}
                              aria-label={isPlaying ? 'Pause' : 'Play'}
                              title={isController ? (isPlaying ? 'Pause' : 'Lecture') : t.cinema.hostOnlyNote}
                            >
                              {isPlaying ? (
                                <Pause className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-[#F5DABF]" />
                              ) : (
                                <Play className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-[#F5DABF] ml-0.5" />
                              )}
                            </button>
                            <button
                              onClick={() => handleSeekBy(-10)}
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                isController ? 'hover:bg-white/10 cursor-pointer' : 'opacity-40 cursor-not-allowed'
                              }`}
                              title={isController ? '-10s' : t.cinema.hostOnlyNote}
                            >
                              <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              onClick={() => handleSeekBy(10)}
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                isController ? 'hover:bg-white/10 cursor-pointer' : 'opacity-40 cursor-not-allowed'
                              }`}
                              title={isController ? '+10s' : t.cinema.hostOnlyNote}
                            >
                              <RotateCw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <span
                              ref={timeDisplayRef}
                              className="font-mono text-[11px] text-white/70 tabular-nums hidden sm:inline whitespace-nowrap"
                            >
                              {formatTime(playbackPosRef.current)} / {formatTime(playbackDurRef.current)}
                            </span>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#F5DABF] truncate">
                            <Server className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {providerDisplayName}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 overflow-x-auto no-scrollbar max-w-[66%] sm:max-w-none">
                        <button
                          type="button"
                          onClick={() => {
                            if (isPopcornInternal) {
                              showToast(`Anti-pub intégré PopcornPlay actif (${blockedAdsCount} bloquées)`);
                              return;
                            }
                            const next = !adBlockEnabled;
                            setAdBlockEnabled(next);
                            showToast(
                              next
                                ? 'Protection anti-popup activée (sans restriction sandbox)'
                                : 'Mode direct activé pour ce lecteur'
                            );
                          }}
                          className={`min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 px-2 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                            isPopcornInternal || adBlockEnabled
                              ? 'bg-[#5BC98A]/20 text-[#5BC98A] border border-[#5BC98A]/40'
                              : 'bg-white/10 text-white/70 hover:bg-white/20'
                          }`}
                          title="Bloqueur de publicité et popups PopcornPlay"
                        >
                          {isPopcornInternal || adBlockEnabled ? (
                            <ShieldCheck className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                          ) : (
                            <Shield className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                          )}
                          <span className="hidden sm:inline">
                            Anti-pub{blockedAdsCount > 0 ? ` (${blockedAdsCount})` : ''}
                          </span>
                        </button>
                        {(room.source_type !== 'embed_url' || isPopcornInternal || isCineflix) && (
                          <button
                            onClick={() => {
                              setPlayerPrefsOpen((v) => !v);
                              setSourcePanelOpen(false);
                            }}
                            className={`min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 px-2 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                              playerPrefsOpen
                                ? 'bg-[#F5DABF] text-[#1C1410]'
                                : 'bg-white/10 hover:bg-white/20 text-white'
                            }`}
                            title="Langue, Sous-titres & Qualité PopcornPlay"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                            <span className="hidden sm:inline">
                              {selectedAudioLang.toUpperCase()}
                              {!isCineflix ? ` · ${selectedQuality}` : ''}
                              {selectedSubtitleLang !== 'off' ? ` · CC:${selectedSubtitleLang.toUpperCase()}` : ''}
                            </span>
                          </button>
                        )}
                        {normalizedRoomProvider === 'animesama' && isController && (
                          <button
                            type="button"
                            disabled={resolvingAnime}
                            onClick={() =>
                              void handleActivatePopcornAnime(animeVersion === 'vf' ? 'vostfr' : 'vf')
                            }
                            className="min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#6C151E] hover:brightness-110 text-[#F5DABF] border border-[#F5DABF]/40 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                            title="Basculer entre Français (VF) et Japonais sous-titré français (VOSTFR)"
                          >
                            {resolvingAnime && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>{animeVersion === 'vf' ? 'VF' : 'VOSTFR'}</span>
                          </button>
                        )}
                        {(resolvedSources.length > 1 || isAnimeRoom) && isController && (
                          <button
                            onClick={() => {
                              setSourcePanelOpen((v) => !v);
                              setPlayerPrefsOpen(false);
                            }}
                            className={`min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 px-2 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                              sourcePanelOpen
                                ? 'bg-[#F5DABF] text-[#1C1410]'
                                : 'bg-white/10 hover:bg-white/20 text-white'
                            }`}
                            title="Changer la source de lecture"
                          >
                            <Server className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                            <span className="hidden sm:inline">Sources</span>
                          </button>
                        )}
                        {isSeriesRoom && isController && (
                          <button
                            type="button"
                            disabled={switchingEpisode}
                            onClick={handleNextEpisode}
                            className="min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 px-2 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center justify-center gap-1 bg-[#6C151E]/85 hover:bg-[#6C151E] text-[#F5DABF] border border-[#F5DABF]/35 transition-colors cursor-pointer disabled:opacity-60"
                            title="Passer à l’épisode suivant"
                          >
                            {switchingEpisode ? (
                              <Loader2 className="w-3.5 h-3.5 sm:w-3 sm:h-3 animate-spin" />
                            ) : (
                              <SkipForward className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                            )}
                            <span className="hidden sm:inline">Ép. suiv.</span>
                          </button>
                        )}
                        <span className="hidden md:inline-block text-[11px] font-semibold text-white bg-[#6C151E]/60 px-2.5 py-0.5 rounded-full">
                          {isController
                            ? isExternalEmbed
                              ? 'Serveur Hôte'
                              : t.common.host
                            : isPlaying
                              ? t.cinema.viewerPlaying
                              : t.cinema.viewerPaused}
                        </span>
                        {!isExternalEmbed && (
                          <button
                            onClick={() => {
                              const nextMuted = !videoMuted;
                              setVideoMuted(nextMuted);
                              if (isPopcornInternal) {
                                sendPopcornCommand(nextMuted ? 'mute' : 'unmute');
                              } else if (isCineflix) {
                                sendCineflixCommand(nextMuted ? 'mute' : 'unmute');
                              } else if (youtubeEmbedUrl) {
                                sendYoutubeCommand(nextMuted ? 'mute' : 'unMute');
                              }
                            }}
                            className="min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                            title={videoMuted ? 'Activer le son' : 'Couper le son'}
                          >
                            {videoMuted ? <VolumeX className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#E0745E]" /> : <Volume2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
                          </button>
                        )}
                        <button
                          onClick={toggleFullscreen}
                          className="min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                          title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                        >
                          {isFullscreen ? <Minimize2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" /> : <Maximize2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* PopcornPlay Direct Player Audio Language, Subtitles & Quality Controls */}
                    {playerPrefsOpen && (room.source_type !== 'embed_url' || isPopcornInternal || isCineflix) && (
                      <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-2 text-[11px] max-h-[30vh] overflow-y-auto no-scrollbar">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-white/60 font-semibold mr-1">Audio :</span>
                          {normalizedRoomProvider === 'animesama' ? (
                            (['vf', 'vostfr'] as const).map((ver) => (
                              <button
                                key={ver}
                                type="button"
                                disabled={resolvingAnime || !isController}
                                onClick={() => {
                                  if (ver === 'vf') {
                                    setSelectedAudioLang('fr');
                                    setPreferredAudioLang('fr');
                                  }
                                  void handleActivatePopcornAnime(ver);
                                }}
                                className={`px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-full font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                                  animeVersion === ver
                                    ? 'bg-[#6C151E] text-[#F5DABF]'
                                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                                }`}
                              >
                                {ver === 'vf' ? 'Français (VF)' : 'Japonais (VOSTFR)'}
                              </button>
                            ))
                          ) : (
                            (
                              [
                                { code: 'fr', label: 'Français' },
                                { code: 'en', label: 'English' },
                                { code: 'es', label: 'Español' },
                              ] as const
                            ).map((a) => (
                              <button
                                key={a.code}
                                onClick={() => {
                                  setSelectedAudioLang(a.code);
                                  setPreferredAudioLang(a.code);
                                  if (isPopcornInternal) sendPopcornCommand('setAudio', a.code);
                                  else if (isCineflix) sendCineflixCommand('setAudio', a.code);
                                  else if (normalizedRoomProvider === 'direct' && isController) {
                                    void handleActivateAutoFlix(a.code === 'fr' ? 'vf' : 'vo');
                                    return;
                                  }
                                  showToast(`Audio : ${a.label}`);
                                }}
                                className={`px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-full font-semibold whitespace-nowrap cursor-pointer ${
                                  selectedAudioLang === a.code
                                    ? 'bg-[#6C151E] text-[#F5DABF]'
                                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                                }`}
                              >
                                {a.label}
                              </button>
                            ))
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-white/60 font-semibold mr-1">Sous-titres :</span>
                          {(
                            [
                              { code: 'off', label: 'Off' },
                              { code: 'fr', label: 'FR' },
                              { code: 'en', label: 'EN' },
                              { code: 'es', label: 'ES' },
                            ] as const
                          ).map((sub) => (
                            <button
                              key={sub.code}
                              onClick={() => {
                                setSelectedSubtitleLang(sub.code);
                                if (isPopcornInternal) sendPopcornCommand('setSubtitle', sub.code);
                                else if (isCineflix) sendCineflixCommand('setSubtitles', sub.code);
                                showToast(
                                  sub.code === 'off'
                                    ? 'Sous-titres désactivés'
                                    : `Sous-titres : ${sub.label}`
                                );
                              }}
                              className={`px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-full font-semibold whitespace-nowrap cursor-pointer ${
                                selectedSubtitleLang === sub.code
                                  ? 'bg-[#6C151E] text-[#F5DABF]'
                                  : 'bg-white/10 text-white/75 hover:bg-white/20'
                              }`}
                            >
                              {sub.label}
                            </button>
                          ))}
                        </div>

                        {!isCineflix && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-white/60 font-semibold mr-1">Qualité :</span>
                            {(['1080p', '720p', '480p'] as const).map((q) => (
                              <button
                                key={q}
                                onClick={() => {
                                  if (q === selectedQuality) return;
                                  if (!isPopcornInternal) {
                                    pendingQualitySeekRef.current = {
                                      time: videoRef.current?.currentTime ?? playbackPosRef.current,
                                      shouldPlay: isPlaying,
                                    };
                                  } else {
                                    sendPopcornCommand('setQuality', q);
                                  }
                                  setSelectedQuality(q);
                                  setPreferredQuality(q);
                                  showToast(`Qualité : ${q}`);
                                }}
                                className={`px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-full font-semibold whitespace-nowrap cursor-pointer tabular-nums ${
                                  selectedQuality === q
                                    ? 'bg-[#6C151E] text-[#F5DABF]'
                                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                                }`}
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Redesigned Structured Sources Picker UI/UX */}
                    {sourcePanelOpen && isController && (resolvedSources.length > 0 || isAnimeRoom) && (() => {
                      const premiumSrc = resolvedSources.find((s) => s.id === 'freeflix');
                      const mp4Src = resolvedSources.find((s) => s.id === 'direct');
                      const externalSources = resolvedSources.filter(
                        (s) => s.id !== 'freeflix' && s.id !== 'direct' && s.id !== 'animesama'
                      );
                      const filteredExternal =
                        sourceLangFilter === 'all'
                          ? externalSources
                          : externalSources.filter((s) =>
                              sourceLangFilter === 'other'
                                ? s.languageCategory === 'other' || s.languageCategory === 'multi'
                                : s.languageCategory === sourceLangFilter
                            );
                      const selectSource = (src: ResolvedSourceOption) => {
                        if (src.id === 'freeflix' && isController) {
                          if (
                            src.sourceType !== 'stream_url' ||
                            !src.url.trim() ||
                            src.url === 'freeflix://pending'
                          ) {
                            autoResolveAttemptedRef.current = null;
                            void handleActivatePopcornPremium(selectedAudioLang === 'fr' ? 'vf' : 'vo');
                            return;
                          }
                        }
                        if (
                          src.id === 'direct' &&
                          (src.sourceType !== 'stream_url' ||
                            !src.url.trim() ||
                            src.url === 'autoflix://pending') &&
                          isController
                        ) {
                          autoResolveAttemptedRef.current = null;
                          void handleActivateAutoFlix(selectedAudioLang === 'fr' ? 'vf' : 'vo');
                          return;
                        }
                        updateRoomSource(room.id, src.sourceType, src.url, src.id);
                        if (wsRef.current?.readyState === WebSocket.OPEN) {
                          wsRef.current.send(
                            JSON.stringify({
                              type: 'source:change',
                              roomCode: room.code,
                              source: {
                                sourceType: src.sourceType,
                                sourceProvider: src.id,
                                sourceUrl: src.url,
                              },
                            })
                          );
                        }
                        showToast(`Source activée : ${src.shortLabel}`);
                        setSourcePanelOpen(false);
                      };

                      const isPremiumActive = normalizedRoomProvider === 'freeflix';
                      const isMp4Active = normalizedRoomProvider === 'direct';
                      const isAnimeActive = normalizedRoomProvider === 'animesama';

                      return (
                        <div className="pt-3 border-t border-white/12 space-y-3 max-h-[42vh] overflow-y-auto no-scrollbar">
                          {/* Panel Header */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Server className="w-3.5 h-3.5 text-[#F5DABF] shrink-0" />
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5DABF]">
                                Lecteurs PopcornPlay &amp; Serveurs
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSourcePanelOpen(false)}
                              className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer shrink-0"
                              aria-label="Fermer les sources"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Tier 1: Native PopcornPlay Video.js Players (3 Clean Feature Cards) */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {/* PopcornPlay Premium (FreeFlix) */}
                            <button
                              type="button"
                              disabled={resolvingPopcornPremium}
                              onClick={() => {
                                if (premiumSrc) selectSource(premiumSrc);
                                else void handleActivatePopcornPremium(selectedAudioLang === 'fr' ? 'vf' : 'vo');
                              }}
                              className={`p-3 rounded-[14px] text-left border transition-all cursor-pointer flex flex-col gap-1 disabled:opacity-65 ${
                                isPremiumActive
                                  ? 'bg-gradient-to-br from-[#8A1C28] to-[#4A0F16] border-[#F5DABF] text-white shadow-[0_0_20px_rgba(245,218,191,0.18)]'
                                  : 'bg-white/[0.06] border-white/12 text-white/90 hover:bg-white/[0.12] hover:border-[#F5DABF]/45'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold tracking-tight flex items-center gap-1.5 truncate">
                                  {resolvingPopcornPremium && <Loader2 className="w-3 h-3 animate-spin text-[#F5DABF] shrink-0" />}
                                  <span>PopcornPlay Premium</span>
                                </span>
                                {isPremiumActive ? (
                                  <Check className="w-3.5 h-3.5 text-[#F5DABF] shrink-0" />
                                ) : (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#F5DABF]/15 text-[#F5DABF] shrink-0">
                                    MULTI
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-white/70 truncate">
                                FreeFlix · 1080p FR/EN + OpenSubtitles
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#5BC98A]/20 text-[#5BC98A]">
                                  Synchro Hôte
                                </span>
                                <span className="text-[9px] text-white/55">Sans pub</span>
                              </div>
                            </button>

                            {/* PopcornPlay MP4 (AutoFlix + Movix) */}
                            <button
                              type="button"
                              disabled={resolvingPopcornMp4}
                              onClick={() => {
                                if (mp4Src) selectSource(mp4Src);
                                else void handleActivateAutoFlix(selectedAudioLang === 'fr' ? 'vf' : 'vo');
                              }}
                              className={`p-3 rounded-[14px] text-left border transition-all cursor-pointer flex flex-col gap-1 disabled:opacity-65 ${
                                isMp4Active
                                  ? 'bg-[#6C151E]/95 border-[#F5DABF] text-white shadow-[0_0_16px_rgba(245,218,191,0.14)]'
                                  : 'bg-white/[0.06] border-white/12 text-white/90 hover:bg-white/[0.12] hover:border-[#F5DABF]/45'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold tracking-tight flex items-center gap-1.5 truncate">
                                  {resolvingPopcornMp4 && <Loader2 className="w-3 h-3 animate-spin text-[#F5DABF] shrink-0" />}
                                  <span>PopcornPlay MP4</span>
                                </span>
                                {isMp4Active ? (
                                  <Check className="w-3.5 h-3.5 text-[#F5DABF] shrink-0" />
                                ) : (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-white/80 shrink-0">
                                    HD
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-white/70 truncate">
                                AutoFlix · Movix, French-Stream, Coflix
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#5BC98A]/20 text-[#5BC98A]">
                                  Video.js Hôte
                                </span>
                                <span className="text-[9px] text-white/55">VF / VO</span>
                              </div>
                            </button>

                            {/* PopcornPlay Anime (VF / VOSTFR Quick Toggle Card) */}
                            <div
                              className={`p-3 rounded-[14px] border flex flex-col justify-between gap-1.5 ${
                                isAnimeActive
                                  ? 'bg-[#6C151E]/95 border-[#F5DABF] text-white'
                                  : isAnimeRoom
                                    ? 'bg-[#6C151E]/45 border-[#F5DABF]/40 text-white'
                                    : 'bg-white/[0.06] border-white/12 text-white/90'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold tracking-tight truncate">
                                  PopcornPlay Anime
                                </span>
                                {isAnimeActive && <Check className="w-3.5 h-3.5 text-[#F5DABF] shrink-0" />}
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                {(['vostfr', 'vf'] as const).map((ver) => {
                                  const verActive = isAnimeActive && animeVersion === ver;
                                  return (
                                    <button
                                      key={ver}
                                      type="button"
                                      disabled={resolvingAnime}
                                      onClick={() => void handleActivatePopcornAnime(ver)}
                                      className={`py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 disabled:opacity-60 ${
                                        verActive
                                          ? 'bg-[#F5DABF] text-[#1C1410]'
                                          : 'bg-white/10 hover:bg-white/20 text-white/85'
                                      }`}
                                    >
                                      {resolvingAnime && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                                      <span>{ver.toUpperCase()}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {/* Tier 2: External Backup Servers with Language Filter Tabs */}
                          {externalSources.length > 0 && (
                            <div className="pt-2 border-t border-white/10 space-y-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                                  Serveurs externes de secours
                                </span>
                                <div className="inline-flex items-center gap-1 bg-black/30 p-0.5 rounded-lg border border-white/10">
                                  {(
                                    [
                                      { id: 'all', label: 'Tout' },
                                      { id: 'fr', label: 'FR' },
                                      { id: 'en', label: 'EN' },
                                      { id: 'other', label: 'Multi' },
                                    ] as const
                                  ).map((tab) => (
                                    <button
                                      key={tab.id}
                                      type="button"
                                      onClick={() => setSourceLangFilter(tab.id)}
                                      className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                                        sourceLangFilter === tab.id
                                          ? 'bg-[#F5DABF] text-[#1C1410]'
                                          : 'text-white/65 hover:text-white'
                                      }`}
                                    >
                                      {tab.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                                {filteredExternal.map((src) => {
                                  const active = normalizedRoomProvider
                                    ? normalizedRoomProvider === src.id
                                    : room.source_url === src.url && room.source_type === src.sourceType;
                                  return (
                                    <button
                                      key={src.id}
                                      type="button"
                                      onClick={() => selectSource(src)}
                                      title={src.note}
                                      className={`p-2.5 rounded-[12px] text-left border transition-all cursor-pointer ${
                                        active
                                          ? 'bg-[#6C151E]/85 border-[#F5DABF]/70 text-white'
                                          : 'bg-white/[0.04] border-white/10 text-white/80 hover:bg-white/[0.11] hover:text-white'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="text-[11px] font-bold truncate">
                                          {src.shortLabel}
                                        </span>
                                        {active ? (
                                          <Check className="w-3 h-3 text-[#F5DABF] shrink-0" />
                                        ) : src.hostControl === 'full' ? (
                                          <ShieldCheck className="w-3 h-3 text-[#5BC98A] shrink-0" />
                                        ) : null}
                                      </div>
                                      <p className="text-[9.5px] text-white/55 truncate mt-0.5">
                                        {src.quality} · {src.languageCategory.toUpperCase()}
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
        </section>

        {/* ZONE 3 — Theater Seating & Social Area */}
        {!isFullscreen && (
          <section className="flex-1 min-h-[260px] h-[36vh] sm:h-[38vh] md:h-auto md:min-h-[210px] w-full max-w-[1040px] mx-auto px-2 sm:px-0 flex flex-col items-center justify-center gap-1.5 overflow-hidden">
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <span className="text-[11px] font-medium text-white/60 tabular-nums">
                {seatsLeft > 0
                  ? (seatsLeft === 1 ? t.cinema.freeSeatsOne : t.cinema.freeSeatsOther).replace('{n}', String(seatsLeft))
                  : t.cinema.full}
                <span aria-hidden="true" className="mx-1.5 text-white/25">·</span>
                {room.capacity} {t.common.seats}
              </span>
              {actualIsHost && seated.length > 1 && (
                <button
                  type="button"
                  onClick={() => hostMuteAll(room.id, !othersMuted)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    othersMuted ? 'bg-[#E0745E]/35 text-white' : 'bg-white/10 hover:bg-white/20 text-white/85'
                  }`}
                >
                  {othersMuted ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                  <span>{othersMuted ? t.cinema.unmuteAll : t.cinema.muteAll}</span>
                </button>
              )}
            </div>

            {/* Pro 3D WebGL Theater Amphitheater (`room.capacity` exact seats) */}
            <CinemaSeats3D
              capacity={room.capacity}
              seated={seated}
              hostId={room.host_id}
              myUserId={profile?.id}
              myCanUse3D={canUse3DChars}
              actualIsHost={actualIsHost}
              speakingMap={combinedSpeakingMap}
              audioMode={audioMode}
              audioTargets={audioTargets}
              youLabel={t.cinema.you}
              paused={isFullscreen}
              onMoveSeat={handleMoveSeat}
              onSelectMember={handleSelectMember}
            />
          </section>
        )}

        {autoplayBlocked && !deafened && (
          <div className="mx-auto mb-1 shrink-0 px-3">
            <button
              type="button"
              onClick={retryAudioPlayback}
              className="px-4 py-2 rounded-full bg-[#6C151E] text-[#F5DABF] text-xs font-bold border border-[#F5DABF]/45 flex items-center gap-2 cursor-pointer gold-glow"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Activer le son vocal de la salle</span>
            </button>
          </div>
        )}

        {/* Unified Bottom Control Dock */}
        {!isFullscreen && (
        <div className="px-2.5 sm:px-0 w-full max-w-[1040px] mx-auto shrink-0">
          <footer className="w-full rounded-[22px] bg-[#120E13]/88 backdrop-blur-2xl border border-white/[0.12] shadow-[0_14px_40px_rgba(0,0,0,0.65)] px-2.5 sm:px-3.5 py-2 flex flex-col lg:flex-row items-center justify-between gap-2">
            {/* Voice & Audio Group */}
            <div className="flex items-center gap-1.5 sm:gap-2 w-full lg:w-auto justify-between sm:justify-center lg:justify-start">
              <button
                type="button"
                onClick={() => {
                  retryAudioPlayback();
                  if (micLocked) {
                    showToast(t.cinema.micLocked);
                    return;
                  }
                  toggleMic(room.id);
                }}
                className={`px-3 sm:px-3.5 min-h-[42px] rounded-full flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                  micEnabled
                    ? 'bg-[#6C151E] text-white ring-1 ring-[#F5DABF]/40 gold-glow'
                    : micLocked
                      ? 'bg-[#E0745E]/30 text-[#E0745E] border border-[#E0745E]/30'
                      : 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
                }`}
              >
                {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{micLocked ? t.cinema.micLocked : t.cinema.mic}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  retryAudioPlayback();
                  setListenSheetOpen(true);
                }}
                className={`flex-1 sm:flex-none justify-center px-3.5 min-h-[42px] rounded-full flex items-center gap-1.5 text-left transition-all cursor-pointer min-w-0 ${
                  audioMode !== 'none' && micEnabled
                    ? 'bg-[#6C151E] text-white ring-1 ring-[#F5DABF]/35'
                    : 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
                }`}
              >
                <Ear className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold truncate">
                  {listenLabel} ▾
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  retryAudioPlayback();
                  setDeafened((v) => !v);
                }}
                className={`px-3 sm:px-3.5 min-h-[42px] rounded-full flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                  deafened
                    ? 'bg-[#E0745E]/30 text-[#F5DABF] border border-[#E0745E]/40'
                    : 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
                }`}
              >
                {deafened ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span className="hidden sm:inline">{deafened ? t.cinema.muted : t.cinema.sound}</span>
              </button>
            </div>

            {/* Reactions Well */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full px-1 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06]">
              {REACTIONS.map((r) => {
                const locked = !!r.minPlan && !hasPlan(profile?.plan, r.minPlan);
                return (
                  <button
                    key={r.type}
                    type="button"
                    onClick={() => spawnReaction(r.type, locked)}
                    className={`relative shrink-0 rounded-full flex items-center justify-center transition-transform active:scale-125 hover:scale-110 cursor-pointer ${
                      r.type === 'popcorn'
                        ? 'w-10 h-10 bg-[#6C151E]/80 ring-1 ring-[#F5DABF]/40'
                        : 'w-9 h-9 bg-white/[0.07] hover:bg-white/[0.15]'
                    } ${locked ? 'opacity-45' : ''}`}
                    title={r.type}
                  >
                    <Emoji3D name={r.type} size={r.type === 'popcorn' ? 24 : 21} />
                    {locked && <Lock className="w-2.5 h-2.5 absolute bottom-0.5 right-0.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </footer>
        </div>
        )}
      </main>

      {/* "Écoute-moi" Picker Modal */}
      {listenSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setListenSheetOpen(false)}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-md p-5 sm:p-6 pb-safe space-y-4 bg-[#111111]/95 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{t.cinema.sheetListenTitle}</h3>
              <button
                onClick={() => setListenSheetOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                onClick={() => {
                  setAudioMode('all');
                  setAudioTargets([]);
                }}
                className={`w-full px-4 py-3 rounded-xl flex items-center gap-3 text-sm font-semibold cursor-pointer ${
                  audioMode === 'all' ? 'bg-[#6C151E]/60 text-white' : 'hover:bg-white/8'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>{t.cinema.targetAll}</span>
              </button>
              <button
                onClick={() => {
                  setAudioMode('none');
                  setAudioTargets([]);
                }}
                className={`w-full px-4 py-3 rounded-xl flex items-center gap-3 text-sm font-semibold cursor-pointer ${
                  audioMode === 'none' ? 'bg-[#6C151E]/60 text-white' : 'hover:bg-white/8'
                }`}
              >
                <MicOff className="w-4 h-4" />
                <span>{t.cinema.sheetListenNone}</span>
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                {t.cinema.sheetListenOnly}
              </p>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {seated
                  .filter((m) => m.user_id !== profile?.id)
                  .map((m) => {
                    const checked = audioMode === 'users' && audioTargets.includes(m.user_id);
                    return (
                      <button
                        key={m.user_id}
                        onClick={() => {
                          const next = checked
                            ? audioTargets.filter((id) => id !== m.user_id)
                            : [...(audioMode === 'users' ? audioTargets : []), m.user_id];
                          if (next.length === 0) {
                            setAudioMode('all');
                            setAudioTargets([]);
                          } else {
                            setAudioMode('users');
                            setAudioTargets(next);
                          }
                        }}
                        className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm cursor-pointer ${
                          checked ? 'bg-[#6C151E]/60 text-white' : 'hover:bg-white/8'
                        }`}
                      >
                        <span>{m.profile.display_name}</span>
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                            checked ? 'bg-[#6C151E] border-[#6C151E] text-white' : 'border-white/25'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            <button
              onClick={() => setListenSheetOpen(false)}
              className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-bold cursor-pointer"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      )}

      {/* Host Capacity Modal */}
      {capacityOpen && (
        <CapacityModal
          current={room.capacity}
          min={Math.max(2, seated.length)}
          max={isAdmin ? 50 : planCapacity(profile?.plan ?? 'free')}
          onApply={(cap) => {
            setRoomCapacity(room.id, cap);
            setCapacityOpen(false);
          }}
          onClose={() => setCapacityOpen(false)}
        />
      )}

      {/* Private Join Requests Modal */}
      {requestsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setRequestsOpen(false)}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-md p-5 sm:p-6 pb-safe space-y-4 bg-[#111111]/95 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{t.cinema.requestsTitle}</h3>
              <button
                onClick={() => setRequestsOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {roomRequests.length === 0 ? (
              <p className="text-sm text-white/75">{t.cinema.requestsEmpty}</p>
            ) : (
              <div className="space-y-2.5">
                {roomRequests.map((req) => (
                  <div key={req.id} className="glass-clear rounded-xl p-3 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#F5DABF] text-[#6C151E] font-bold flex items-center justify-center">
                      {req.display_name.slice(0, 1)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">{req.display_name}</p>
                      <p className="text-xs text-white/75 truncate">
                        @{req.username} {req.message ? `· ${req.message}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => respondJoinRequest(req.id, false)}
                      className="w-8 h-8 rounded-full bg-[#E0745E]/30 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => respondJoinRequest(req.id, true)}
                      className="w-8 h-8 rounded-full bg-[#6C151E] text-white flex items-center justify-center cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Host Member Actions Modal */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setSelectedMember(null)}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-sm p-5 sm:p-6 pb-safe space-y-4 bg-[#111111]/95 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <CharacterAvatar
                avatarUrl={selectedMember.profile.avatar_url}
                displayName={selectedMember.profile.display_name}
                size={44}
                className="ring-1 ring-[#F5DABF]/40"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-display font-bold text-base truncate">
                  {selectedMember.profile.display_name}
                </h3>
                <p className="text-xs text-white/75">@{selectedMember.profile.username}</p>
              </div>
              <button
                onClick={() => setSelectedMember(null)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              {(() => {
                const allowed3D =
                  hasPlan(selectedMember.profile.plan, 'loge') ||
                  (selectedMember.user_id === profile?.id && canUse3DChars);
                const char = allowed3D
                  ? resolveCharacterByAvatarUrl(selectedMember.profile.avatar_url)
                  : undefined;
                if (!char) return null;
                return (
                  <div className="glass-clear rounded-2xl p-3 flex flex-col sm:flex-row items-center gap-3">
                    <SketchfabLiveViewport
                      uid={char.uid}
                      name={char.name}
                      interactive
                      className="w-full sm:w-40 h-40 rounded-xl bg-[#120d11] shrink-0"
                    />
                    <div className="min-w-0 flex-1 w-full text-center sm:text-left space-y-1">
                      <p className="text-sm font-bold text-[#F5DABF] truncate">{char.name}</p>
                      <p className="text-[11px] text-white/65 truncate">{char.category}</p>
                      <p className="text-[10px] text-white/50">Glisser pour pivoter · Molette pour zoomer</p>
                    </div>
                  </div>
                );
              })()}
              {isOwner && selectedMember.user_id !== profile?.id && (
                <button
                  onClick={() => {
                    toggleCohost(room.id, selectedMember.user_id);
                    setSelectedMember(null);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-white" />
                  <span>
                    {selectedMember.role === 'cohost' ? 'Retirer le rôle co-hôte' : 'Nommer co-hôte'}
                  </span>
                </button>
              )}
              {actualIsHost && selectedMember.user_id !== profile?.id && (
                <>
                  <button
                    onClick={() => {
                      hostMuteMember(room.id, selectedMember.user_id, !selectedMember.mic_muted_by_host);
                      setSelectedMember(null);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
                  >
                    <MicOff className="w-4 h-4 text-white" />
                    <span>
                      {selectedMember.mic_muted_by_host ? 'Rendre son micro' : 'Couper son micro'}
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      kickMember(room.id, selectedMember.user_id);
                      setSelectedMember(null);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#E0745E]/25 hover:bg-[#E0745E]/40 text-[#E0745E] text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>Exclure de la salle</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Invite Friends to Room Modal */}
      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setInviteOpen(false)}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-md p-5 sm:p-6 pb-safe space-y-4 bg-[#111111]/95 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-lg text-white">Inviter des amis</h3>
                <p className="text-xs text-white/65 truncate">
                  {room.title} · Code {room.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {friends.length === 0 ? (
              <div className="glass-clear rounded-2xl p-4 text-center space-y-2">
                <p className="text-xs text-white/75">
                  Vous n’avez pas encore ajouté d’amis réels.
                </p>
                <p className="text-[11px] text-white/55">
                  Ajoutez vos amis par leur @pseudo dans Paramètres pour les inviter directement ici.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto no-scrollbar">
                {[...friends]
                  .sort((a, b) => {
                    const rank = (s: string) => (s === 'online' ? 0 : s === 'in_room' ? 1 : 2);
                    return rank(a.status) - rank(b.status);
                  })
                  .map((f) => {
                    const alreadyInRoom = room.members.some((m) => m.user_id === f.uid);
                    const invited = !!invitedFriendMap[f.uid];
                    const dotColor =
                      f.status === 'online'
                        ? 'bg-[#5BC98A]'
                        : f.status === 'in_room'
                          ? 'bg-[#F5DABF]'
                          : 'bg-white/30';
                    const statusLabel =
                      f.status === 'online'
                        ? 'Connecté'
                        : f.status === 'in_room'
                          ? 'En salle'
                          : 'Déconnecté';
                    return (
                      <div
                        key={f.id}
                        className="glass-clear rounded-2xl p-3 flex items-center gap-3"
                      >
                        <div className="relative shrink-0">
                          <CharacterAvatar
                            avatarUrl={f.avatarUrl}
                            displayName={f.displayName}
                            size={38}
                            className="ring-1 ring-white/20"
                          />
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#111111] ${dotColor}`}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-white truncate">{f.displayName}</p>
                          <p className="text-[11px] text-white/65 truncate">
                            @{f.username} · {statusLabel}
                          </p>
                        </div>
                        {alreadyInRoom ? (
                          <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-semibold text-white/70 shrink-0">
                            Déjà assis
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={invited}
                            onClick={async () => {
                              const res = await inviteFriendToRoom(f.uid, room);
                              if (res.ok) {
                                setInvitedFriendMap((prev) => ({ ...prev, [f.uid]: true }));
                              }
                              showToast(res.message);
                            }}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
                              invited
                                ? 'bg-[#5BC98A]/20 text-[#5BC98A] border border-[#5BC98A]/40'
                                : 'bg-[#6C151E] hover:brightness-110 text-white'
                            }`}
                          >
                            {invited ? 'Envoyé ✓' : 'Inviter'}
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            <button
              type="button"
              onClick={handleCopyInvite}
              className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#5BC98A]" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>Copier le lien d’invitation ({room.code})</span>
            </button>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => {
            setReportOpen(false);
            setReportSent(false);
          }}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-sm p-5 sm:p-6 pb-safe space-y-4 bg-[#111111]/95 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display font-bold text-lg">{t.cinema.reportTitle}</h3>
            {reportSent ? (
              <p className="text-sm text-[#5BC98A]">{t.cinema.reportSent}</p>
            ) : (
              <div className="space-y-2">
                {[
                  'Contenu inapproprié',
                  'Atteinte aux droits d’auteur',
                  'Harcèlement',
                  'Autre',
                ].map((reason) => (
                  <button
                    key={reason}
                    onClick={() => setReportSent(true)}
                    className="w-full text-left px-4 py-3 rounded-xl bg-white/8 hover:bg-white/15 text-sm cursor-pointer"
                  >
                    {reason}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={() => {
                setReportOpen(false);
                setReportSent(false);
              }}
              className="w-full py-3 rounded-xl bg-white/10 text-sm font-bold cursor-pointer"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      )}

      {/* Coach Marks Help Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-md p-5 sm:p-6 pb-safe space-y-4 bg-[#111111]/95 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{t.cinema.coachTitle}</h3>
              <button
                onClick={() => setHelpOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-3 text-xs text-white/75 leading-relaxed">
              <li>
                <strong className="text-white">Grand Écran :</strong> L’hôte pilote lecture, pause et timeline pour toute la salle.
              </li>
              <li>
                <strong className="text-white">Popcorn & Réactions :</strong> Touchez une icône 3D pour faire jaillir des réactions à l’écran.
              </li>
              <li>
                <strong className="text-white">Sièges :</strong> Touchez un siège vide pour changer de place ; un anneau s’allume quand quelqu’un parle.
              </li>
              <li>
                <strong className="text-white">Écoute-moi :</strong> Choisissez si vous parlez à toute la salle, à un groupe ou à une seule personne.
              </li>
            </ul>
            <button
              onClick={() => setHelpOpen(false)}
              className="w-full py-3 rounded-xl bg-[#6C151E] text-white text-sm font-bold cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}

      {/* Episode & Season Switcher Modal */}
      {episodePanelOpen && isSeriesRoom && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setEpisodePanelOpen(false)}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-2xl p-5 sm:p-6 pb-safe space-y-4 bg-[#111111]/95 max-h-[88dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
                  <ListVideo className="w-5 h-5 text-[#F5DABF] shrink-0" />
                  <span className="truncate">Épisodes · {room.title}</span>
                </h3>
                <p className="text-xs text-white/65">
                  En cours : Saison {currentSeasonNum} · Épisode {currentEpisodeNum}
                  {!isController ? ' · Seul l’hôte peut changer d’épisode.' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEpisodePanelOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Season Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 shrink-0">
              {(tvSeasons.length > 0
                ? tvSeasons
                : [1, 2, 3].map((n) => ({ seasonNumber: n, name: `Saison ${n}`, episodeCount: 12 }))
              ).map((s) => {
                const active = pickerSeason === s.seasonNumber;
                return (
                  <button
                    key={s.seasonNumber}
                    type="button"
                    onClick={() => setPickerSeason(s.seasonNumber)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#6C151E] text-[#F5DABF] border border-[#F5DABF]/50'
                        : 'bg-white/10 text-white/75 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    {s.name || `Saison ${s.seasonNumber}`}
                  </button>
                );
              })}
            </div>

            {/* Episodes List */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2">
              {loadingEpisodes ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-white/70">
                  <Loader2 className="w-4 h-4 animate-spin text-[#F5DABF]" />
                  <span>Chargement des épisodes…</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {seasonEpisodes.map((ep) => {
                    const isCurrent =
                      pickerSeason === currentSeasonNum && ep.episodeNumber === currentEpisodeNum;
                    return (
                      <button
                        key={`${pickerSeason}-${ep.episodeNumber}`}
                        type="button"
                        disabled={!isController || switchingEpisode}
                        onClick={() => {
                          if (!isCurrent) void handleSwitchEpisode(pickerSeason, ep.episodeNumber);
                        }}
                        className={`rounded-2xl p-2.5 text-left border transition-all flex gap-3 items-center ${
                          isCurrent
                            ? 'bg-[#6C151E]/60 border-[#F5DABF]/70'
                            : 'bg-white/5 border-white/10 hover:bg-white/12 hover:border-white/25'
                        } ${isController && !switchingEpisode ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                      >
                        <div className="w-24 aspect-video rounded-xl overflow-hidden bg-black/60 shrink-0 relative flex items-center justify-center">
                          {ep.stillUrl ? (
                            <img
                              src={ep.stillUrl}
                              alt={ep.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Play className="w-4 h-4 text-white/40" />
                          )}
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-bold text-white tabular-nums">
                            Ép. {ep.episodeNumber}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-white truncate">{ep.name}</p>
                            {isCurrent && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-[#F5DABF] text-[#1C1410] text-[9px] font-extrabold uppercase">
                                En cours
                              </span>
                            )}
                          </div>
                          {ep.runtime && (
                            <p className="text-[10px] text-[#F5DABF]/85 tabular-nums">{ep.runtime} min</p>
                          )}
                          {ep.overview && (
                            <p className="text-[10px] text-white/60 line-clamp-2 leading-snug">{ep.overview}</p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {socialModalTab && (
        <RoomQueueAndQuizModal
          room={room}
          initialTab={socialModalTab}
          isController={isController}
          onClose={() => setSocialModalTab(null)}
          onLaunchTitle={async (item) => {
            const sources = await resolveWatchSources({
              tmdbNumericId: item.tmdbNumericId ?? null,
              contentType: item.contentType,
              season: item.season ?? 1,
              episode: item.episode ?? 1,
              title: item.title,
            });
            const chosen = sources[0];
            if (chosen) {
              await updateRoomSource(
                room.id,
                chosen.sourceType,
                chosen.url,
                chosen.id,
                item.contentType === 'tv'
                  ? { season: item.season ?? 1, episode: item.episode ?? 1, resetPosition: true }
                  : undefined
              );
              showToast(`Lancement : ${item.title}`);
            }
            setSocialModalTab(null);
          }}
        />
      )}
      {hostExitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="host-exit-title"
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => {
            if (hostClosing) return;
            if (Date.now() - hostExitOpenedAtRef.current < 350) return;
            setHostExitOpen(false);
          }}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-sm p-5 sm:p-6 pb-safe space-y-4 bg-[#140B0D]/95 border border-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
                <Power className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 id="host-exit-title" className="font-display font-bold text-base text-white">
                  Fermer la salle pour quitter ?
                </h3>
                <p className="text-[11px] text-white/65 truncate">{room.title}</p>
              </div>
            </div>
            <p className="text-xs text-white/80 leading-relaxed">
              En tant qu’hôte, vous ne pouvez pas quitter la salle sans la fermer. Si vous utilisez le retour du navigateur, vous disposerez de <span className="font-bold text-[#F5DABF]">3 minutes</span> pour revenir avant fermeture automatique.
            </p>
            {hostExitError && (
              <div className="rounded-xl bg-[#E0745E]/20 border border-[#E0745E]/45 px-3 py-2 text-xs text-[#FCD5CE]">
                {hostExitError}
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                disabled={hostClosing}
                onClick={() => {
                  setHostExitError(null);
                  setHostExitOpen(false);
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Rester dans la salle
              </button>
              <button
                type="button"
                disabled={hostClosing}
                onClick={async () => {
                  setHostExitError(null);
                  setHostClosing(true);
                  try {
                    const res = await endRoom(room.id);
                    if (!res.ok) {
                      const msg = res.error || 'Impossible de fermer la salle.';
                      setHostExitError(msg);
                      setToast(msg);
                    } else {
                      setHostExitOpen(false);
                    }
                  } finally {
                    setHostClosing(false);
                  }
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-[#6C151E] hover:brightness-110 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 gold-glow transition-all cursor-pointer disabled:opacity-60"
              >
                {hostClosing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Power className="w-3.5 h-3.5" />
                )}
                <span>Terminer la séance</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[120] pointer-events-none max-w-[92vw] glass rounded-full px-4 py-2 text-xs font-semibold bg-black/90 text-white border border-white/20 shadow-2xl text-center">
          {toast}
        </div>
      )}
    </div>
  );
}

function CapacityModal({
  current,
  min,
  max,
  onApply,
  onClose,
}: {
  current: number;
  min: number;
  max: number;
  onApply: (cap: number) => void;
  onClose: () => void;
}) {
  const { t } = usePopcorn();
  const [val, setVal] = useState(current);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-sm p-5 sm:p-6 pb-safe space-y-5 bg-[#111111]/95 max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display font-bold text-lg">{t.cinema.capacityTitle}</h3>
        <p className="text-xs text-white/75">
          {t.cinema.capacityHint.replace('{seated}', String(min)).replace('{max}', String(max))}
        </p>
        <div className="flex items-center justify-center gap-6">
          <button
            onClick={() => setVal((v) => Math.max(min, v - 1))}
            disabled={val <= min}
            className="w-11 h-11 rounded-full glass text-xl font-bold disabled:opacity-30 cursor-pointer"
          >
            -
          </button>
          <span className="font-display text-3xl font-bold w-12 text-center">{val}</span>
          <button
            onClick={() => setVal((v) => Math.min(max, v + 1))}
            disabled={val >= max}
            className="w-11 h-11 rounded-full glass text-xl font-bold disabled:opacity-30 cursor-pointer"
          >
            +
          </button>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-white/10 text-sm font-semibold cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            onClick={() => onApply(val)}
            className="flex-1 py-3 rounded-xl bg-[#6C151E] text-white text-sm font-bold cursor-pointer"
          >
            Appliquer
          </button>
        </div>
      </div>
    </div>
  );
}
