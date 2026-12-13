import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Check,
  ChevronLeft,
  Crown,
  Ear,
  Eye,
  Flag,
  HelpCircle,
  KeyRound,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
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
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { resolveCharacterByAvatarUrl } from '../data/characters';
import { hasPlan, planCapacity } from '../i18n';
import { usePopcorn } from '../store/usePopcornStore';
import type { AudioMode, ReactionBurst, ReactionType, ResolvedSourceOption, RoomMember } from '../types';
import { Ambient, Emoji3D, formatTime } from './Brand';
import { CharacterAvatar } from './CharacterAvatar';
import { CinemaSeats3D } from './CinemaSeats3D';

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
  return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1&enablejsapi=1&rel=0&playsinline=1` : null;
}

export function CinemaRoom({ roomCode }: { roomCode: string }) {
  const {
    t,
    profile,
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
  } = usePopcorn();

  const room = rooms.find((r) => r.code.toUpperCase() === roomCode.toUpperCase());

  const [simulateViewer, setSimulateViewer] = useState(false);
  const [audioMode, setAudioMode] = useState<AudioMode>('all');
  const [audioTargets, setAudioTargets] = useState<string[]>([]);
  const [deafened, setDeafened] = useState(false);
  const [listenSheetOpen, setListenSheetOpen] = useState(false);
  const [capacityOpen, setCapacityOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<RoomMember | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [endingLeft, setEndingLeft] = useState<number | null>(null);
  const [sequelScheduled, setSequelScheduled] = useState(false);

  // Video & source switching state
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const screenBoxRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(room?.playback_state.status === 'playing');
  const [currentTime, setCurrentTime] = useState(room?.playback_state.position ?? 0);
  const [duration, setDuration] = useState(room?.playback_state.duration ?? 600);
  const [videoMuted, setVideoMuted] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [resolvedSources, setResolvedSources] = useState<ResolvedSourceOption[]>([]);
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false);
  const [playerPrefsOpen, setPlayerPrefsOpen] = useState(false);
  const [selectedAudioLang, setSelectedAudioLang] = useState<'fr' | 'en' | 'es'>(preferredAudioLang);
  const [selectedSubtitleLang, setSelectedSubtitleLang] = useState<'off' | 'fr' | 'en' | 'es'>('off');
  const [selectedQuality, setSelectedQuality] = useState<'1080p' | '720p' | '480p'>(preferredQuality);
  const [adBlockEnabled, setAdBlockEnabled] = useState(true);
  const [blockedAdsCount, setBlockedAdsCount] = useState(0);
  const [sketchfabModal, setSketchfabModal] = useState<{
    name: string;
    author: string;
    embedUrl: string;
    sketchfabUrl: string;
  } | null>(null);
  const pendingQualitySeekRef = useRef<{ time: number; shouldPlay: boolean } | null>(null);
  const initializedVideoUrlRef = useRef<string | null>(null);
  const lastAppliedSyncTsRef = useRef<number>(room?.playback_state.updatedAt ?? 0);

  const isFullscreen = nativeFullscreen || fallbackFullscreen;

  // Reactions & Live WebSocket / Voice state
  const [bursts, setBursts] = useState<ReactionBurst[]>([]);
  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({});
  const wsRef = useRef<WebSocket | null>(null);
  const mySpeakingRef = useRef(false);
  const isControllerRef = useRef(false);
  const roomRef = useRef(room);
  roomRef.current = room;
  const resolvedSourcesRef = useRef(resolvedSources);
  resolvedSourcesRef.current = resolvedSources;
  const selectedAudioLangRef = useRef(selectedAudioLang);
  selectedAudioLangRef.current = selectedAudioLang;
  const selectedSubtitleLangRef = useRef(selectedSubtitleLang);
  selectedSubtitleLangRef.current = selectedSubtitleLang;
  const playbackPosRef = useRef(currentTime);
  playbackPosRef.current = currentTime;
  const playbackDurRef = useRef(duration);
  playbackDurRef.current = duration;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const updateRoomSourceRef = useRef(updateRoomSource);
  updateRoomSourceRef.current = updateRoomSource;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const applyRemotePlayback = useCallback(
    (pb: { status?: 'playing' | 'paused'; position?: number; duration?: number }) => {
      if (!pb) return;
      if (typeof pb.duration === 'number' && pb.duration > 0) setDuration(pb.duration);
      if (typeof pb.position === 'number') {
        setCurrentTime(pb.position);
        const vid = videoRef.current;
        if (vid && Math.abs(vid.currentTime - pb.position) > 1.5) {
          vid.currentTime = pb.position;
        }
      }
      const activeUrl = roomRef.current?.source_url || '';
      const isCineflixUrl = activeUrl.includes('cineflix.click');

      if (pb.status === 'playing') {
        setIsPlaying(true);
        const vid = videoRef.current;
        if (vid && vid.paused) void vid.play().catch(() => {});
        if (activeUrl.startsWith('/vl/')) {
          iframeRef.current?.contentWindow?.postMessage({ type: 'POPCORN_CTRL', action: 'play' }, '*');
          if (typeof pb.position === 'number') {
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'POPCORN_CTRL', action: 'seek', value: pb.position },
              '*'
            );
          }
        } else if (isCineflixUrl) {
          if (typeof pb.position === 'number') {
            iframeRef.current?.contentWindow?.postMessage(
              { source: 'cineflix-embed', version: 1, command: 'seek', value: pb.position },
              'https://cineflix.click'
            );
          }
          iframeRef.current?.contentWindow?.postMessage(
            { source: 'cineflix-embed', version: 1, command: 'play' },
            'https://cineflix.click'
          );
        } else if (activeUrl.includes('youtube.com') || activeUrl.includes('youtu.be')) {
          iframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
            '*'
          );
        }
      } else if (pb.status === 'paused') {
        setIsPlaying(false);
        const vid = videoRef.current;
        if (vid && !vid.paused) vid.pause();
        if (activeUrl.startsWith('/vl/')) {
          iframeRef.current?.contentWindow?.postMessage({ type: 'POPCORN_CTRL', action: 'pause' }, '*');
        } else if (isCineflixUrl) {
          iframeRef.current?.contentWindow?.postMessage(
            { source: 'cineflix-embed', version: 1, command: 'pause' },
            'https://cineflix.click'
          );
        } else if (activeUrl.includes('youtube.com') || activeUrl.includes('youtu.be')) {
          iframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
            '*'
          );
        }
      } else if (typeof pb.position === 'number') {
        if (activeUrl.startsWith('/vl/')) {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'POPCORN_CTRL', action: 'seek', value: pb.position },
            '*'
          );
        } else if (isCineflixUrl) {
          iframeRef.current?.contentWindow?.postMessage(
            { source: 'cineflix-embed', version: 1, command: 'seek', value: pb.position },
            'https://cineflix.click'
          );
        } else if (activeUrl.includes('youtube.com') || activeUrl.includes('youtu.be')) {
          iframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'seekTo', args: [pb.position, true] }),
            '*'
          );
        }
      }
    },
    []
  );

  // Real-time WebSocket room connection (when Node server provides /ws; cleanly falls back to Firestore on Vercel)
  useEffect(() => {
    if (!room?.code || !profile?.id) return;
    let closed = false;
    let ws: WebSocket | null = null;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;
    } catch {
      return;
    }

    ws.onopen = () => {
      if (closed || !ws) return;
      const r = roomRef.current;
      ws.send(
        JSON.stringify({
          type: 'room:join',
          roomCode: r?.code ?? room.code,
          userId: profile.id,
          displayName: profile.display_name,
          playback: r?.playback_state ?? room.playback_state,
          source: {
            sourceType: r?.source_type ?? room.source_type,
            sourceProvider: r?.source_provider ?? room.source_provider,
            sourceUrl: r?.source_url ?? room.source_url,
          },
        })
      );
    };

    ws.onerror = () => {
      // Serverless deployments (Vercel) use Firestore sync below instead of WebSockets
    };

    ws.onmessage = (evt) => {
      if (closed) return;
      try {
        const msg = JSON.parse(String(evt.data));
        if (msg.type === 'room:sync') {
          if (msg.speakingUsers && typeof msg.speakingUsers === 'object') {
            setSpeakingMap(msg.speakingUsers);
          }
          if (!isControllerRef.current && msg.playback) {
            applyRemotePlayback(msg.playback);
          }
        } else if (msg.type === 'playback:command' && msg.playback) {
          if (!isControllerRef.current || msg.userId !== profile.id) {
            applyRemotePlayback(msg.playback);
          }
        } else if (msg.type === 'reaction:burst' && msg.burst) {
          setBursts((prev) => [...prev.slice(-24), msg.burst]);
        } else if (msg.type === 'voice:speaking' && typeof msg.userId === 'string') {
          setSpeakingMap((prev) => ({ ...prev, [msg.userId]: Boolean(msg.speaking) }));
        }
      } catch {
        // ignore malformed ws message
      }
    };

    return () => {
      closed = true;
      try {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'room:leave', roomCode: room.code }));
        }
        ws?.close();
      } catch {
        // ignore socket teardown error
      }
      if (wsRef.current === ws) wsRef.current = null;
    };
  }, [room?.code, profile?.id, applyRemotePlayback]); // eslint-disable-line react-hooks/exhaustive-deps

  // Firestore real-time playback sync fallback (ensures multi-user sync on Vercel & Node alike)
  useEffect(() => {
    const pb = room?.playback_state;
    if (!pb || isControllerRef.current) return;
    if (pb.updatedAt && pb.updatedAt <= lastAppliedSyncTsRef.current) return;
    if (pb.updatedAt) lastAppliedSyncTsRef.current = pb.updatedAt;
    applyRemotePlayback(pb);
  }, [room?.playback_state?.updatedAt, room?.playback_state?.status, room?.playback_state?.position, applyRemotePlayback]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real Web Audio API microphone energy detection when user's mic is unmuted
  const myRoomMember = room?.members.find((m) => m.user_id === profile?.id);
  const myMicActive = !!myRoomMember?.mic_enabled && !myRoomMember?.mic_muted_by_host;

  useEffect(() => {
    const uid = profile?.id;
    const code = room?.code;
    if (!uid || !code || !myMicActive) {
      if (mySpeakingRef.current) {
        mySpeakingRef.current = false;
        setSpeakingMap((prev) => ({ ...prev, [uid || '']: false }));
        if (wsRef.current?.readyState === WebSocket.OPEN && code) {
          wsRef.current.send(JSON.stringify({ type: 'voice:speaking', roomCode: code, speaking: false }));
        }
      }
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let timer: number | null = null;

    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((tr) => tr.stop());
          return;
        }
        stream = s;
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(s);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        timer = window.setInterval(() => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const norm = (data[i] - 128) / 128;
            sum += norm * norm;
          }
          const rms = Math.sqrt(sum / data.length);
          const speaking = rms > 0.032;
          if (speaking !== mySpeakingRef.current) {
            mySpeakingRef.current = speaking;
            setSpeakingMap((prev) => ({ ...prev, [uid]: speaking }));
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({ type: 'voice:speaking', roomCode: code, speaking })
              );
            }
          }
        }, 160);
      })
      .catch(() => {
        // Microphone permission not granted; stay quiet cleanly
      });

    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      if (audioCtx) void audioCtx.close().catch(() => {});
      if (stream) stream.getTracks().forEach((tr) => tr.stop());
      if (mySpeakingRef.current) {
        mySpeakingRef.current = false;
        setSpeakingMap((prev) => ({ ...prev, [uid]: false }));
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'voice:speaking', roomCode: code, speaking: false }));
        }
      }
    };
  }, [myMicActive, profile?.id, room?.code]);

  // Clean expired reaction bursts
  useEffect(() => {
    if (bursts.length === 0) return;
    const timer = setTimeout(() => {
      const cutoff = Date.now() - 2300;
      setBursts((prev) => prev.filter((b) => b.createdAt > cutoff));
    }, 600);
    return () => clearTimeout(timer);
  }, [bursts]);

  // Ending countdown timer
  useEffect(() => {
    if (endingLeft === null || !room) return;
    if (endingLeft <= 0) {
      endRoom(room.id);
      setEndingLeft(null);
      return;
    }
    const timer = setTimeout(() => setEndingLeft((v) => (v !== null ? v - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [endingLeft, room, endRoom]);

  // Apply saved viewing preferences when resuming from Continue Watching
  useEffect(() => {
    if (!room) return;
    const prefs = consumeResumePrefs(room.code);
    if (!prefs) return;
    if (prefs.audioMode) setAudioMode(prefs.audioMode);
    if (typeof prefs.videoMuted === 'boolean') setVideoMuted(prefs.videoMuted);
    if (typeof prefs.position === 'number' && prefs.position > 0) {
      setCurrentTime(prefs.position);
      if (videoRef.current) {
        videoRef.current.currentTime = prefs.position;
      }
    }
  }, [room?.code, consumeResumePrefs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track viewing progress & viewing parameters periodically
  useEffect(() => {
    if (!room?.id) return;
    const timer = setInterval(() => {
      const activeRoom = roomRef.current;
      const pos = playbackPosRef.current;
      const dur = playbackDurRef.current;
      if (!activeRoom || dur <= 0 || pos <= 2) return;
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
    }, 3000);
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
      const payload = event.data;
      if (!payload || typeof payload !== 'object') return;

      if (event.origin === 'https://cineflix.click' && payload.source === 'cineflix-embed') {
        const ev = String(payload.event || '');
        const d = (payload.data || {}) as {
          currentTime?: number;
          duration?: number;
          code?: string;
          message?: string;
        };
        if (typeof d.duration === 'number' && d.duration > 0) setDuration(d.duration);
        if (typeof d.currentTime === 'number' && d.currentTime >= 0) setCurrentTime(d.currentTime);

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
            }
            if (activePb?.status === 'playing') {
              win.postMessage(
                { source: 'cineflix-embed', version: 1, command: 'play' },
                'https://cineflix.click'
              );
            }
          }
        } else if (ev === 'play' || ev === 'playing') {
          setIsPlaying(true);
        } else if (ev === 'pause') {
          setIsPlaying(false);
        } else if (ev === 'ended') {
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
        if (typeof payload.duration === 'number' && payload.duration > 0) {
          setDuration(payload.duration);
        }
        if (typeof payload.currentTime === 'number' && payload.currentTime >= 0) {
          setCurrentTime(payload.currentTime);
        }
        if (typeof payload.playing === 'boolean') {
          setIsPlaying(payload.playing);
        }
      } else if (payload.type === 'PLAYER_EVENT' && payload.data) {
        const { event: evType, currentTime: ct, duration: dur } = payload.data as {
          event?: string;
          currentTime?: number;
          duration?: number;
        };
        if (typeof dur === 'number' && dur > 0) setDuration(dur);
        if (typeof ct === 'number' && ct >= 0) setCurrentTime(ct);
        if (evType === 'play') setIsPlaying(true);
        if (evType === 'pause' || evType === 'ended') setIsPlaying(false);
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
  }, []);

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
      if (!cancelled) setResolvedSources(sources);
    });
    return () => {
      cancelled = true;
    };
  }, [room?.id, room?.season, room?.episode, catalogMatch?.id, resolveWatchSources]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // Attach hls.js or native HTML5 source ONLY when the actual video URL/room/sourceType changes
  useEffect(() => {
    const vid = videoRef.current;
    const activeRoom = roomRef.current;
    if (!vid || !activeRoom || room?.source_type === 'embed_url' || !effectiveVideoUrl) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    initializedVideoUrlRef.current = null;

    const isHls = /\.m3u8(\?|$)/i.test(effectiveVideoUrl);
    if (isHls && Hls.isSupported()) {
      let mediaRecoveryCount = 0;
      let networkRecoveryCount = 0;
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        fragLoadingMaxRetry: 4,
        manifestLoadingMaxRetry: 2,
        levelLoadingMaxRetry: 2,
      });
      hlsRef.current = hls;
      hls.loadSource(effectiveVideoUrl);
      hls.attachMedia(vid);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (initializedVideoUrlRef.current === effectiveVideoUrl) return;
        initializedVideoUrlRef.current = effectiveVideoUrl;
        const pending = pendingQualitySeekRef.current;
        const latestRoom = roomRef.current;
        if (pending) {
          pendingQualitySeekRef.current = null;
          if (pending.time > 0 && (!Number.isFinite(vid.duration) || pending.time < vid.duration)) {
            vid.currentTime = pending.time;
          }
          if (pending.shouldPlay) void vid.play().catch(() => {});
          else vid.pause();
        } else {
          const initialPos = latestRoom?.playback_state.position ?? 0;
          if (initialPos > 0) {
            vid.currentTime = initialPos;
          }
          if (latestRoom?.playback_state.status === 'playing') {
            void vid.play().catch(() => {});
          }
        }
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRecoveryCount < 2) {
          networkRecoveryCount += 1;
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryCount < 2) {
          mediaRecoveryCount += 1;
          hls.recoverMediaError();
          return;
        }
        const latestRoom = roomRef.current;
        const fallbackEmbed = resolvedSourcesRef.current.find(
          (s) => s.id === 'cineflix' || s.id === 'frembed' || s.id === 'vidprime'
        );
        hls.destroy();
        if (hlsRef.current === hls) hlsRef.current = null;
        if (latestRoom && fallbackEmbed) {
          updateRoomSourceRef.current(latestRoom.id, fallbackEmbed.sourceType, fallbackEmbed.url, fallbackEmbed.id);
          showToastRef.current(`Passage automatique sur ${fallbackEmbed.shortLabel}`);
        }
      });

      return () => {
        hls.destroy();
        if (hlsRef.current === hls) hlsRef.current = null;
      };
    }

    vid.src = effectiveVideoUrl;
    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      try {
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
      } catch {
        // ignore media teardown error
      }
    };
  }, [effectiveVideoUrl, room?.id, room?.source_type]);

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
    room.host_id === profile?.id || meMember?.role === 'host' || meMember?.role === 'cohost';
  const isOwner = room.host_id === profile?.id;
  const isController = actualIsHost && !simulateViewer;
  isControllerRef.current = isController;

  const seated = room.members.filter((m) => m.status === 'seated');
  const seatsLeft = Math.max(0, room.capacity - seated.length);
  const roomRequests = joinRequests.filter((jr) => jr.room_id === room.id);
  const micLocked = !!meMember?.mic_muted_by_host;
  const micEnabled = !!meMember?.mic_enabled && !micLocked;
  const othersMuted = seated.some((m) => m.user_id !== profile?.id && m.mic_muted_by_host);

  const broadcastPlayback = (patch: { status?: 'playing' | 'paused'; position?: number; duration?: number }) => {
    const pb = {
      status: patch.status ?? (isPlaying ? 'playing' : 'paused'),
      position: patch.position ?? currentTime,
      duration: patch.duration ?? duration,
      updatedAt: Date.now(),
    };
    updatePlayback(room.id, pb);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'playback:command',
          roomCode: room.code,
          playback: pb,
        })
      );
    }
  };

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
    resolvedSources.find((s) => s.id === normalizedRoomProvider)?.shortLabel ||
    (normalizedRoomProvider === 'direct' ? 'PopcornPlay MP4' : normalizedRoomProvider?.toUpperCase() || 'EMBED');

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
      setIsPlaying(next);
      broadcastPlayback({ status: next ? 'playing' : 'paused', position: currentTime });
      return;
    }
    if (isCineflix) {
      const next = !isPlaying;
      sendCineflixCommand(next ? 'play' : 'pause');
      setIsPlaying(next);
      broadcastPlayback({ status: next ? 'playing' : 'paused', position: currentTime });
      return;
    }
    if (youtubeEmbedUrl) {
      const next = !isPlaying;
      sendYoutubeCommand(next ? 'playVideo' : 'pauseVideo');
      setIsPlaying(next);
      broadcastPlayback({ status: next ? 'playing' : 'paused', position: currentTime });
      return;
    }
    const vid = videoRef.current;
    if (!vid) {
      const next = !isPlaying;
      setIsPlaying(next);
      broadcastPlayback({ status: next ? 'playing' : 'paused', position: currentTime });
      return;
    }
    if (vid.paused) {
      void vid.play().catch(() => {});
      setIsPlaying(true);
      if (endingLeft !== null) setEndingLeft(null);
      broadcastPlayback({ status: 'playing', position: vid.currentTime });
    } else {
      vid.pause();
      setIsPlaying(false);
      broadcastPlayback({ status: 'paused', position: vid.currentTime });
    }
  };

  const handleSeekBy = (delta: number) => {
    if (!isController) {
      showToast(t.cinema.hostOnlyNote);
      return;
    }
    const vid = videoRef.current;
    const nextPos = Math.max(0, Math.min(duration, (vid?.currentTime ?? currentTime) + delta));
    if (isPopcornInternal) {
      sendPopcornCommand('seek', nextPos);
    } else if (isCineflix) {
      sendCineflixCommand('seek', nextPos);
    } else if (youtubeEmbedUrl) {
      sendYoutubeCommand('seekTo', [nextPos, true]);
    } else if (vid) {
      vid.currentTime = nextPos;
    }
    setCurrentTime(nextPos);
    broadcastPlayback({ position: nextPos });
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isController) {
      showToast(t.cinema.hostOnlyNote);
      return;
    }
    const nextPos = Number(e.target.value);
    if (isPopcornInternal) {
      sendPopcornCommand('seek', nextPos);
    } else if (isCineflix) {
      sendCineflixCommand('seek', nextPos);
    } else if (youtubeEmbedUrl) {
      sendYoutubeCommand('seekTo', [nextPos, true]);
    } else if (videoRef.current) {
      videoRef.current.currentTime = nextPos;
    }
    setCurrentTime(nextPos);
    broadcastPlayback({ position: nextPos });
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
    <div className="cinema-forced-dark min-h-[100dvh] md:h-[100dvh] md:overflow-hidden bg-[#040305] text-white relative flex flex-col justify-between">
      {/* Deep Theater Ambience & Red Wall Radial Glow */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 42% at 50% 24%, rgba(255,244,214,0.13) 0%, rgba(108,21,30,0.16) 44%, rgba(4,3,5,0.98) 82%)',
        }}
      />

      {/* Top Cinema Header (15px left/right on web/tablet) */}
      <header className="relative z-20 w-full px-2.5 sm:px-3 md:px-[15px] pt-2.5 pt-safe pb-1.5 flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <button
          onClick={() => leaveRoom(room.id)}
          className="glass w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer shrink-0"
          aria-label="Quitter"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="font-display font-bold text-sm sm:text-base truncate text-white">
              {room.title}
              {room.season != null && room.episode != null ? ` · S${room.season}E${room.episode}` : ''}
            </h1>
          </div>
          <p className="text-[11px] text-white/70 truncate">
            {room.category} · {room.visibility === 'private' ? t.common.private : t.common.public}
          </p>
        </div>

        {/* Host / Viewer Role Preview Switch */}
        {actualIsHost && (
          <button
            onClick={() => setSimulateViewer((v) => !v)}
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              simulateViewer ? 'bg-white/15 text-white' : 'bg-[#6C151E]/75 text-white'
            }`}
            title="Basculer entre la vue Hôte et la vue Spectateur"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{simulateViewer ? t.cinema.simulateHost : t.cinema.simulateViewer}</span>
          </button>
        )}

        {/* Seat capacity gauge */}
        <button
          onClick={() => isOwner && setCapacityOpen(true)}
          className={`glass px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-full inline-flex items-center gap-1 sm:gap-1.5 text-xs font-bold shrink-0 tabular-nums ${
            seatsLeft <= 2 ? 'bg-[#E0745E]/40' : ''
          } ${isOwner ? 'cursor-pointer hover:bg-white/15' : 'cursor-default'}`}
        >
          {room.visibility === 'private' && <Lock className="w-3 h-3" />}
          <Users className="w-3.5 h-3.5" />
          <span>
            {seated.length}/{room.capacity}
          </span>
          {isOwner && <Plus className="w-3.5 h-3.5 text-white" />}
        </button>

        {/* Join requests (private rooms) */}
        {actualIsHost && room.visibility === 'private' && (
          <button
            onClick={() => setRequestsOpen(true)}
            className="relative glass w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer shrink-0"
            aria-label={t.cinema.requestsTitle}
          >
            <UserPlus className="w-4 h-4" />
            {roomRequests.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#6C151E] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {roomRequests.length}
              </span>
            )}
          </button>
        )}

        {/* Room Code & Copy */}
        <button
          onClick={handleCopyInvite}
          title={`Copier le code ${room.code}`}
          aria-label={`Copier le code ${room.code}`}
          className="glass-tinted w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer hover:brightness-110 shrink-0"
        >
          <KeyRound className="w-3.5 h-3.5 text-white hidden sm:inline" />
          <span className="font-mono tracking-wider hidden sm:inline">{room.code}</span>
          {copied ? (
            <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#5BC98A] sm:text-white" />
          ) : (
            <Share2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          )}
        </button>

        {/* End room (host) */}
        {isController && (
          <button
            onClick={() => endRoom(room.id)}
            className="w-9 h-9 rounded-full bg-[#E0745E]/35 hover:bg-[#E0745E]/60 border border-[#E0745E]/50 flex items-center justify-center cursor-pointer shrink-0"
            title="Terminer la séance"
          >
            <Power className="w-4 h-4" />
          </button>
        )}

        {/* Report (viewer) */}
        {!isOwner && (
          <button
            onClick={() => setReportOpen(true)}
            className="glass w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer shrink-0"
            title={t.cinema.reportTitle}
          >
            <Flag className="w-4 h-4" />
          </button>
        )}

        {/* Help Guide */}
        <button
          onClick={() => setHelpOpen(true)}
          className="glass w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer shrink-0"
          title={t.cinema.coachTitle}
        >
          <HelpCircle className="w-4 h-4" />
        </button>
      </header>

      {/* Main Theater Hall Stage: Ceiling Spotlights + Red Side Wall LEDs + White-Framed Screen + Curved Red Seats */}
      <main className="relative z-10 flex-1 min-h-0 w-full px-2.5 sm:px-3 md:px-[15px] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] md:pb-2.5 flex flex-col justify-between gap-2 overflow-y-auto md:overflow-hidden no-scrollbar">
        {/* UPPER THEATER STAGE: Ceiling Lights & Side Red LED Walls framing the Bright Screen */}
        <div className="relative flex flex-col items-center shrink-0">
          {/* Acoustic Ceiling Spotlight Canopy */}
          <div className="hidden sm:flex flex-col items-center gap-1.5 mb-1.5 opacity-85 pointer-events-none select-none">
            <div className="flex items-center gap-6 lg:gap-10">
              {Array.from({ length: 11 }, (_, i) => (
                <span
                  key={`c1-${i}`}
                  className="w-1.5 h-1.5 rounded-full bg-[#F5DABF] shadow-[0_0_10px_2px_rgba(245,218,191,0.85)]"
                />
              ))}
            </div>
            <div className="flex items-center gap-5 lg:gap-8 opacity-75">
              {Array.from({ length: 9 }, (_, i) => (
                <span
                  key={`c2-${i}`}
                  className="w-1 h-1 rounded-full bg-[#F5DABF] shadow-[0_0_8px_1px_rgba(245,218,191,0.7)]"
                />
              ))}
            </div>
          </div>

          {/* Side Walls + Center Illuminated White Cinema Screen */}
          <div className="w-full flex items-stretch justify-center gap-3 md:gap-5">
            {/* Left Theater Wall with Horizontal Red LED Strips */}
            <div
              aria-hidden="true"
              className="hidden md:flex flex-1 max-w-[240px] flex-col justify-between py-4 pr-1 pointer-events-none opacity-90"
              style={{ transform: 'perspective(520px) rotateY(32deg)', transformOrigin: 'right center' }}
            >
              {[0, 1, 2, 3, 4].map((line) => (
                <div
                  key={`l-${line}`}
                  className="h-[2.5px] w-full rounded-full bg-gradient-to-r from-[#E62E2D] via-[#B91C1C] to-transparent shadow-[0_0_14px_rgba(230,46,45,0.85)]"
                />
              ))}
            </div>

            {/* White-Framed Cinema Screen (Movie/Series projected & host-controlled) */}
            <div className={isFullscreen ? 'w-full h-full' : 'w-full max-w-[740px] lg:max-w-[800px] shrink-0'}>
              <div
                ref={screenBoxRef}
                className={`transition-all duration-300 flex flex-col ${
                  isFullscreen
                    ? 'fixed inset-0 z-[100] bg-black p-0 rounded-none w-screen h-screen'
                    : `relative rounded-[10px] sm:rounded-[14px] p-[3px] sm:p-[4px] bg-gradient-to-b from-[#FFFDF7] via-[#FFF6E0] to-[#F5E6C8] ${
                        isPlaying
                          ? 'shadow-[0_0_95px_rgba(255,246,220,0.34),0_0_28px_rgba(255,248,232,0.48)]'
                          : 'shadow-[0_0_65px_rgba(255,244,214,0.20),0_0_20px_rgba(255,248,232,0.32)]'
                      }`
                }`}
              >
                <div
                  className={`relative overflow-hidden bg-[#120F0E] flex flex-col ${
                    isFullscreen ? 'flex-1 min-h-0 h-full w-full rounded-none' : 'rounded-[8px] sm:rounded-[10px]'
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
                          <button
                            onClick={() => endRoom(room.id)}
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
                        : 'aspect-video md:aspect-[16/8.6] max-h-[38vh] md:max-h-[33vh] lg:max-h-[37vh] bg-[#FAF3E0]'
                    }`}
                  >
                    {room.source_type === 'embed_url' ? (
                      <iframe
                        ref={iframeRef}
                        key={room.source_url}
                        src={youtubeEmbedUrl ?? room.source_url}
                        title={room.title}
                        referrerPolicy="origin"
                        className={`w-full h-full border-0 ${
                          hasHostIframeControls && !isController ? 'pointer-events-none' : ''
                        }`}
                        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                        allowFullScreen
                      />
                    ) : (
                      <video
                        ref={videoRef}
                        key={effectiveVideoUrl}
                        poster={room.poster_url ?? undefined}
                        muted={videoMuted}
                        playsInline
                        onLoadedMetadata={(e) => {
                          const vid = e.currentTarget;
                          if (Number.isFinite(vid.duration) && vid.duration > 0) {
                            setDuration(vid.duration);
                          }
                          const pending = pendingQualitySeekRef.current;
                          if (pending) {
                            pendingQualitySeekRef.current = null;
                            if (pending.time > 0 && pending.time < vid.duration) {
                              vid.currentTime = pending.time;
                            }
                            if (pending.shouldPlay) void vid.play().catch(() => {});
                            else vid.pause();
                          } else if (initializedVideoUrlRef.current !== effectiveVideoUrl) {
                            initializedVideoUrlRef.current = effectiveVideoUrl;
                            if (room.playback_state.position > 0 && room.playback_state.position < vid.duration) {
                              vid.currentTime = room.playback_state.position;
                            }
                            if (room.playback_state.status === 'playing' && !/\.m3u8(\?|$)/i.test(effectiveVideoUrl)) {
                              void vid.play().catch(() => {});
                            }
                          }
                          for (let i = 0; i < vid.textTracks.length; i++) {
                            const tr = vid.textTracks[i];
                            tr.mode =
                              selectedSubtitleLang !== 'off' && tr.language === selectedSubtitleLang
                                ? 'showing'
                                : 'hidden';
                          }
                        }}
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                        onEnded={() => {
                          setIsPlaying(false);
                          setEndingLeft(120);
                        }}
                        onClick={handlePlayPause}
                        className="w-full h-full object-contain cursor-pointer bg-black"
                      >
                        {activeSubtitleTracks.map((tr) => (
                          <track
                            key={tr.lang}
                            kind="subtitles"
                            srcLang={tr.lang}
                            label={tr.label}
                            src={tr.src}
                          />
                        ))}
                      </video>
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

                    {/* Toast Feedback */}
                    {toast && (
                      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 glass rounded-full px-4 py-1.5 text-xs font-semibold bg-black/85 text-white">
                        {toast}
                      </div>
                    )}
                  </div>

                  {/* Host-Controlled Screen Playback Bar + Live Multi-Source Switcher */}
                  <div className="bg-[#090708]/95 border-t border-white/10 px-2.5 sm:px-4 py-2 flex flex-col gap-1.5 shrink-0">
                    {!isExternalEmbed && (
                      <input
                        type="range"
                        min={0}
                        max={Math.max(1, duration)}
                        value={Math.min(currentTime, duration)}
                        onChange={handleScrub}
                        className="w-full accent-[#6C151E] h-2 sm:h-1.5 cursor-pointer"
                      />
                    )}

                    <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-xs">
                      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
                        {!isExternalEmbed ? (
                          <>
                            <button
                              onClick={handlePlayPause}
                              className="w-9 h-9 sm:w-7 sm:h-7 rounded-full bg-[#6C151E] text-white flex items-center justify-center hover:brightness-110 cursor-pointer shrink-0"
                              aria-label={isPlaying ? 'Pause' : 'Play'}
                            >
                              {isPlaying ? (
                                <Pause className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-[#F5DABF]" />
                              ) : (
                                <Play className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-[#F5DABF] ml-0.5" />
                              )}
                            </button>
                            <button
                              onClick={() => handleSeekBy(-10)}
                              className="min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                              title="-10s"
                            >
                              <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              onClick={() => handleSeekBy(10)}
                              className="min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                              title="+10s"
                            >
                              <RotateCw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <span className="font-mono text-[11px] text-white/75 tabular-nums hidden sm:inline">
                              {formatTime(currentTime)} / {formatTime(duration)}
                            </span>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#F5DABF] truncate">
                            <Server className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              Source · {providerDisplayName}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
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
                        {resolvedSources.length > 1 && isController && (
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
                          {(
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
                          ))}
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
                                      time: videoRef.current?.currentTime ?? currentTime,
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

                    {/* Host Quick Streaming Provider Switcher Grouped by Language */}
                    {sourcePanelOpen && isController && resolvedSources.length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-2 max-h-[30vh] overflow-y-auto no-scrollbar">
                        {(
                          [
                            { key: 'multi', label: 'Multilingue' },
                            { key: 'fr', label: 'Français' },
                            { key: 'en', label: 'English' },
                            { key: 'other', label: 'Autres' },
                          ] as const
                        ).map((grp) => {
                          const groupSources = resolvedSources.filter((s) => s.languageCategory === grp.key);
                          if (groupSources.length === 0) return null;
                          return (
                            <div key={grp.key} className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-white/55 min-w-[66px]">
                                {grp.label}
                              </span>
                              {groupSources.map((src) => {
                                const active = normalizedRoomProvider
                                  ? normalizedRoomProvider === src.id
                                  : room.source_url === src.url && room.source_type === src.sourceType;
                                return (
                                  <button
                                    key={src.id}
                                    onClick={() => {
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
                                    }}
                                    title={src.note}
                                    className={`px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                                      active
                                        ? 'bg-[#6C151E] text-[#F5DABF] border border-[#F5DABF]/50'
                                        : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                                    }`}
                                  >
                                    <span>{src.shortLabel}</span>
                                    {src.hostControl === 'full' && (
                                      <span className="text-[9px] px-1 rounded bg-[#5BC98A]/25 text-[#5BC98A]">Hôte</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Theater Wall with Horizontal Red LED Strips */}
            <div
              aria-hidden="true"
              className="hidden md:flex flex-1 max-w-[240px] flex-col justify-between py-4 pl-1 pointer-events-none opacity-90"
              style={{ transform: 'perspective(520px) rotateY(-32deg)', transformOrigin: 'left center' }}
            >
              {[0, 1, 2, 3, 4].map((line) => (
                <div
                  key={`r-${line}`}
                  className="h-[2.5px] w-full rounded-full bg-gradient-to-l from-[#E62E2D] via-[#B91C1C] to-transparent shadow-[0_0_14px_rgba(230,46,45,0.85)]"
                />
              ))}
            </div>
          </div>

          {/* Subtle Illuminated Stage Apron under the Screen */}
          <div
            aria-hidden="true"
            className="w-[74%] max-w-[780px] h-3 mx-auto mt-1 rounded-t-[100%] bg-gradient-to-b from-[#FFF4D6]/14 via-[#6C151E]/18 to-transparent border-t border-white/10 pointer-events-none"
          />
        </div>

        {/* MIDDLE AMPHITHEATER: Exact Number of Crimson Cinema Seats (`room.capacity`) */}
        <section className="flex-1 min-h-0 w-full flex flex-col items-center justify-center gap-1.5 py-0.5 overflow-hidden">
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <span className="text-[11px] font-semibold text-white/75 tabular-nums">
              {seatsLeft > 0
                ? (seatsLeft === 1 ? t.cinema.freeSeatsOne : t.cinema.freeSeatsOther).replace('{n}', String(seatsLeft))
                : t.cinema.full}{' '}
              · {room.capacity} {t.common.seats}
            </span>
            {actualIsHost && seated.length > 1 && (
              <button
                onClick={() => hostMuteAll(room.id, !othersMuted)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  othersMuted ? 'bg-[#E0745E]/35 text-white' : 'bg-white/10 hover:bg-white/20'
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
            actualIsHost={actualIsHost}
            speakingMap={speakingMap}
            audioMode={audioMode}
            audioTargets={audioTargets}
            youLabel={t.cinema.you}
            onMoveSeat={(seatIdx) => moveSeat(room.id, seatIdx)}
            onSelectMember={(member) => setSelectedMember(member)}
          />
        </section>

        {/* BOTTOM WELL-ORGANIZED THEATER DOCK: 3D Reactions + Audio / Écoute-moi */}
        <footer className="shrink-0 w-full liquid-glass-dock rounded-[20px] sm:rounded-[22px] px-2.5 sm:px-4 py-2 flex flex-col lg:flex-row items-center justify-between gap-2 sm:gap-2.5">
          {/* Reactions Bar */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar max-w-full py-0.5">
            {REACTIONS.map((r) => {
              const locked = !!r.minPlan && !hasPlan(profile?.plan, r.minPlan);
              return (
                <button
                  key={r.type}
                  onClick={() => spawnReaction(r.type, locked)}
                  className={`relative shrink-0 rounded-full flex items-center justify-center transition-transform active:scale-125 hover:scale-110 cursor-pointer ${
                    r.type === 'popcorn'
                      ? 'w-10 h-10 bg-[#6C151E]/75 border border-[#F5DABF]/45'
                      : 'w-9 h-9 bg-white/8 border border-white/12'
                  } ${locked ? 'opacity-45' : ''}`}
                  title={r.type}
                >
                  <Emoji3D name={r.type} size={r.type === 'popcorn' ? 26 : 22} />
                  {locked && <Lock className="w-2.5 h-2.5 absolute bottom-0.5 right-0.5 text-white" />}
                </button>
              );
            })}
          </div>

          {/* Voice & Audio Controls ("Écoute-moi") */}
          <div className="flex items-center gap-1.5 sm:gap-2 w-full lg:w-auto justify-between sm:justify-center lg:justify-end">
            <button
              onClick={() => {
                if (micLocked) {
                  showToast(t.cinema.micLocked);
                  return;
                }
                toggleMic(room.id);
              }}
              className={`px-3 sm:px-3.5 py-2 min-h-[40px] rounded-full flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                micEnabled
                  ? 'bg-[#6C151E] text-white gold-glow'
                  : micLocked
                    ? 'bg-[#E0745E]/35 text-[#E0745E]'
                    : 'glass-clear hover:bg-white/15'
              }`}
            >
              {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>{micLocked ? t.cinema.micLocked : t.cinema.mic}</span>
            </button>

            <button
              onClick={() => setListenSheetOpen(true)}
              className={`flex-1 sm:flex-none justify-center px-3 sm:px-3.5 py-2 min-h-[40px] rounded-full flex items-center gap-1.5 sm:gap-2 text-left transition-all cursor-pointer min-w-0 ${
                audioMode !== 'none' && micEnabled
                  ? 'bg-[#6C151E] text-white gold-glow'
                  : 'glass-clear hover:bg-white/15'
              }`}
            >
              <Ear className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs font-bold truncate">
                {t.cinema.listenToMe} · {listenLabel} ▾
              </span>
            </button>

            <button
              onClick={() => setDeafened((v) => !v)}
              className={`px-3 sm:px-3.5 py-2 min-h-[40px] rounded-full flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                deafened ? 'bg-[#E0745E]/35 text-white' : 'glass-clear hover:bg-white/15'
              }`}
            >
              {deafened ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{deafened ? t.cinema.muted : t.cinema.sound}</span>
            </button>
          </div>
        </footer>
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
          max={planCapacity(profile?.plan ?? 'free')}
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
            <div className="space-y-2">
              {(() => {
                const char = resolveCharacterByAvatarUrl(selectedMember.profile.avatar_url);
                if (!char) return null;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setSketchfabModal({
                        name: char.name,
                        author: char.author,
                        embedUrl: char.embedUrl,
                        sketchfabUrl: char.sketchfabUrl,
                      });
                      setSelectedMember(null);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#6C151E]/65 hover:bg-[#6C151E] text-[#F5DABF] text-sm font-semibold flex items-center gap-2.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Voir {char.name} en 3D (Sketchfab)</span>
                  </button>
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

      {/* Interactive Sketchfab 3D Character Inspector Modal */}
      {sketchfabModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setSketchfabModal(null)}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-lg p-5 pb-safe space-y-3 bg-[#111111]/95 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-white truncate">{sketchfabModal.name}</h3>
                <p className="text-xs text-white/65 truncate">Modèle 3D Sketchfab · par {sketchfabModal.author}</p>
              </div>
              <button
                type="button"
                onClick={() => setSketchfabModal(null)}
                className="w-9 h-9 rounded-full glass-clear flex items-center justify-center text-white cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-[16/10] w-full rounded-[16px] overflow-hidden bg-black/60 border border-white/15">
              <iframe
                src={sketchfabModal.embedUrl}
                title={sketchfabModal.name}
                className="w-full h-full border-0"
                allow="autoplay; fullscreen; xr-spatial-tracking"
                allowFullScreen
              />
            </div>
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
