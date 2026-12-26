import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type { Room as LiveKitRoom, RemoteTrack } from 'livekit-client';
import { auth, db } from '../lib/firebase';
import type { AudioMode, RoomMember } from '../types';

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export interface WsSignalMessage {
  type: 'webrtc:signal';
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: unknown;
  sessionId?: string;
}

interface UseRoomVoiceOptions {
  roomId: string | undefined;
  roomCode: string | undefined;
  myUserId: string | undefined;
  myDisplayName?: string;
  seated: RoomMember[];
  myMicEnabled: boolean;
  deafened: boolean;
  audioMode: AudioMode;
  audioTargets: string[];
  wsRef: React.MutableRefObject<WebSocket | null>;
  /** Incremented whenever the room WebSocket opens or reconnects, so pending WebRTC offers retry cleanly. */
  wsOpenVersion?: number;
}

interface PeerEntry {
  pc: RTCPeerConnection;
  transceiver: RTCRtpTransceiver | null;
  remoteAudio: HTMLAudioElement;
  remoteStream: MediaStream | null;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  pendingIce: RTCIceCandidateInit[];
  remoteSessionId: string | null;
  retryCount: number;
  watchdogTimer: number | null;
  lastOfferAt: number;
}

function getCreatedAtMillis(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object') {
    const ts = value as { toMillis?: () => number; seconds?: number };
    if (typeof ts.toMillis === 'function') {
      try {
        return ts.toMillis();
      } catch {
        return null;
      }
    }
    if (typeof ts.seconds === 'number') {
      return ts.seconds * 1000;
    }
  }
  return null;
}

export function useRoomVoice({
  roomId,
  roomCode,
  myUserId,
  myDisplayName,
  seated,
  myMicEnabled,
  deafened,
  audioMode,
  audioTargets,
  wsRef,
  wsOpenVersion = 0,
}: UseRoomVoiceOptions) {
  const [voiceMode, setVoiceMode] = useState<'checking' | 'livekit' | 'p2p'>('checking');
  const [iceReady, setIceReady] = useState(false);
  const [voiceSpeakingMap, setVoiceSpeakingMap] = useState<Record<string, boolean>>({});
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const lkRoomRef = useRef<LiveKitRoom | null>(null);
  const lkAudioElsRef = useRef<Map<string, HTMLMediaElement>>(new Map());
  const lkRemoteTargetsRef = useRef<Map<string, { mode: AudioMode; targets: string[] }>>(new Map());
  const lkConfigRef = useRef<{ url: string; token: string } | null>(null);

  const iceConfigRef = useRef<RTCConfiguration>({
    iceServers: DEFAULT_ICE_SERVERS,
    iceCandidatePoolSize: 4,
  });
  const hasTurnRef = useRef(false);

  const sessionIdRef = useRef<string>(
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  );
  const joinedAtRef = useRef<number>(Date.now());
  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const remoteAnalysersRef = useRef<Map<string, { analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }>>(
    new Map()
  );
  const localAnalyserRef = useRef<{ analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> } | null>(
    null
  );
  const mySpeakingRef = useRef(false);
  const seenSignalsRef = useRef<Set<string>>(new Set());

  const audioModeRef = useRef(audioMode);
  audioModeRef.current = audioMode;
  const audioTargetsRef = useRef(audioTargets);
  audioTargetsRef.current = audioTargets;
  const deafenedRef = useRef(deafened);
  deafenedRef.current = deafened;
  const myMicEnabledRef = useRef(myMicEnabled);
  myMicEnabledRef.current = myMicEnabled;
  const roomIdRef = useRef(roomId);
  roomIdRef.current = roomId;
  const roomCodeRef = useRef(roomCode);
  roomCodeRef.current = roomCode;
  const myUserIdRef = useRef(myUserId);
  myUserIdRef.current = myUserId;

  const applyLiveKitRemoteMute = useCallback((peerUid?: string) => {
    const uid = myUserIdRef.current;
    const isDeaf = deafenedRef.current;
    const applyOne = (id: string, el: HTMLMediaElement) => {
      const rule = lkRemoteTargetsRef.current.get(id);
      let blockedBySender = false;
      if (rule && uid) {
        if (rule.mode === 'none') blockedBySender = true;
        else if (rule.mode === 'users' && !rule.targets.includes(uid)) blockedBySender = true;
      }
      el.muted = isDeaf || blockedBySender;
    };
    if (peerUid) {
      const el = lkAudioElsRef.current.get(peerUid);
      if (el) applyOne(peerUid, el);
      return;
    }
    for (const [id, el] of lkAudioElsRef.current.entries()) {
      applyOne(id, el);
    }
  }, []);

  const broadcastLiveKitTargets = useCallback(() => {
    const lkRoom = lkRoomRef.current;
    if (!lkRoom || lkRoom.state !== 'connected') return;
    try {
      const data = new TextEncoder().encode(
        JSON.stringify({
          type: 'voice:targets',
          mode: audioModeRef.current,
          targets: audioTargetsRef.current,
        })
      );
      void lkRoom.localParticipant.publishData(data, { reliable: true }).catch(() => {});
    } catch {
      // ignore transient data publish failure
    }
  }, []);

  // Negotiate voice backend (LiveKit Cloud when configured, else P2P WebRTC with STUN/TURN)
  useEffect(() => {
    if (!roomId || !myUserId) {
      lkConfigRef.current = null;
      setVoiceMode('checking');
      return;
    }
    let cancelled = false;
    setVoiceMode('checking');
    setVoiceError(null);
    lkConfigRef.current = null;

    (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        if (!idToken || cancelled) {
          if (!cancelled) setVoiceMode('p2p');
          return;
        }
        const res = await fetch('/api/voice/livekit-token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            roomId,
            name: myDisplayName || myUserId.slice(0, 20),
          }),
        });
        const data = (res.ok ? await res.json() : null) as {
          enabled?: boolean;
          url?: string;
          token?: string;
        } | null;
        if (cancelled) return;
        if (data?.enabled && data.url && data.token) {
          lkConfigRef.current = { url: data.url, token: data.token };
          hasTurnRef.current = true;
          setVoiceMode('livekit');
        } else {
          setVoiceMode('p2p');
        }
      } catch {
        if (!cancelled) setVoiceMode('p2p');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [roomId, myUserId, myDisplayName]);

  // Fetch ICE/TURN servers (Cloudflare Realtime TURN) before creating P2P RTCPeerConnections
  useEffect(() => {
    if (voiceMode !== 'p2p') {
      setIceReady(false);
      return;
    }
    let cancelled = false;
    setIceReady(false);
    (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        if (!idToken || cancelled) return;
        const res = await fetch('/api/voice/ice-servers', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        const data = (res.ok ? await res.json() : null) as {
          iceServers?: RTCIceServer[];
          hasTurn?: boolean;
        } | null;
        if (cancelled || !data || !Array.isArray(data.iceServers) || data.iceServers.length === 0) {
          return;
        }
        iceConfigRef.current = {
          iceServers: data.iceServers,
          iceCandidatePoolSize: 4,
        };
        hasTurnRef.current = Boolean(data.hasTurn);
      } catch {
        // Keep reliable default STUN servers
      } finally {
        if (!cancelled) setIceReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [voiceMode, roomId]);

  // LiveKit Cloud SFU lifecycle (active ONLY when voiceMode === 'livekit')
  useEffect(() => {
    if (voiceMode !== 'livekit' || !roomId || !myUserId || !roomCode) return;
    const cfg = lkConfigRef.current;
    if (!cfg) return;

    let cancelled = false;
    let activeRoom: LiveKitRoom | null = null;
    const audioEls = lkAudioElsRef.current;
    const remoteTargets = lkRemoteTargetsRef.current;

    void (async () => {
      try {
        const lk = await import('livekit-client');
        if (cancelled) return;

        const room = new lk.Room({
          adaptiveStream: false,
          dynacast: false,
          audioCaptureDefaults: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        activeRoom = room;
        lkRoomRef.current = room;

        room.on(lk.RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub, participant) => {
          if (track.kind !== lk.Track.Kind.Audio) return;
          const prevEl = audioEls.get(participant.identity);
          if (prevEl) {
            track.detach(prevEl);
            prevEl.remove();
          }
          const el = track.attach();
          el.autoplay = true;
          el.setAttribute('playsinline', 'true');
          el.style.display = 'none';
          document.body.appendChild(el);
          audioEls.set(participant.identity, el);
          applyLiveKitRemoteMute(participant.identity);
          if (!room.canPlaybackAudio) {
            setAutoplayBlocked(true);
          }
        });

        room.on(lk.RoomEvent.TrackUnsubscribed, (track: RemoteTrack, _pub, participant) => {
          if (track.kind !== lk.Track.Kind.Audio) return;
          const el = audioEls.get(participant.identity);
          if (el) {
            track.detach(el);
            el.remove();
            audioEls.delete(participant.identity);
          }
        });

        room.on(lk.RoomEvent.ParticipantConnected, () => {
          broadcastLiveKitTargets();
        });

        room.on(lk.RoomEvent.ParticipantDisconnected, (participant) => {
          const el = audioEls.get(participant.identity);
          if (el) {
            el.pause();
            el.srcObject = null;
            el.remove();
            audioEls.delete(participant.identity);
          }
          remoteTargets.delete(participant.identity);
          setVoiceSpeakingMap((prev) => {
            if (!prev[participant.identity]) return prev;
            return { ...prev, [participant.identity]: false };
          });
        });

        room.on(lk.RoomEvent.DataReceived, (payload: Uint8Array, participant) => {
          if (!participant) return;
          try {
            const msg = JSON.parse(new TextDecoder().decode(payload)) as {
              type?: string;
              mode?: AudioMode;
              targets?: string[];
            };
            if (msg.type === 'voice:targets' && msg.mode) {
              remoteTargets.set(participant.identity, {
                mode: msg.mode,
                targets: Array.isArray(msg.targets) ? msg.targets : [],
              });
              applyLiveKitRemoteMute(participant.identity);
            }
          } catch {
            // ignore malformed data packet
          }
        });

        room.on(lk.RoomEvent.ActiveSpeakersChanged, (speakers) => {
          const activeSet = new Set(speakers.map((s) => s.identity));
          const localSpeaking = activeSet.has(myUserId);
          if (localSpeaking !== mySpeakingRef.current) {
            mySpeakingRef.current = localSpeaking;
            if (wsRef.current?.readyState === WebSocket.OPEN && roomCodeRef.current) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'voice:speaking',
                  roomCode: roomCodeRef.current,
                  speaking: localSpeaking,
                })
              );
            }
          }
          setVoiceSpeakingMap(() => {
            const next: Record<string, boolean> = {};
            activeSet.forEach((id) => {
              if (!deafenedRef.current || id === myUserId) {
                next[id] = true;
              }
            });
            return next;
          });
        });

        room.on(lk.RoomEvent.AudioPlaybackStatusChanged, () => {
          setAutoplayBlocked(!room.canPlaybackAudio);
        });

        room.on(lk.RoomEvent.Reconnecting, () => {
          setVoiceError('Reconnexion vocale LiveKit…');
        });

        room.on(lk.RoomEvent.Reconnected, () => {
          setVoiceError(null);
          broadcastLiveKitTargets();
        });

        room.on(lk.RoomEvent.Disconnected, () => {
          if (!cancelled) {
            setVoiceSpeakingMap({});
          }
        });

        await room.connect(cfg.url, cfg.token);
        if (cancelled) {
          await room.disconnect();
          return;
        }
        setVoiceError(null);
        setAutoplayBlocked(!room.canPlaybackAudio);
        broadcastLiveKitTargets();

        const shouldPublish = myMicEnabledRef.current && audioModeRef.current !== 'none';
        try {
          await room.localParticipant.setMicrophoneEnabled(shouldPublish);
          setMicPermissionDenied(false);
        } catch (micErr) {
          console.warn('[LiveKit] Microphone toggle failed:', micErr);
          if (shouldPublish) {
            const errName = String((micErr as { name?: string })?.name ?? '');
            const denied = errName === 'NotAllowedError' || errName === 'PermissionDeniedError';
            setMicPermissionDenied(denied);
            setVoiceError(
              denied
                ? 'Accès au micro refusé dans le navigateur.'
                : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
                  ? 'Aucun microphone détecté sur cet appareil.'
                  : 'Micro indisponible ou utilisé par une autre application.'
            );
          }
        }
      } catch (err) {
        if (cancelled) return;
        console.warn('[LiveKit] Connection failed, falling back to P2P WebRTC:', err);
        setVoiceError('Connexion LiveKit impossible — bascule en mode vocal direct.');
        setVoiceMode('p2p');
      }
    })();

    return () => {
      cancelled = true;
      lkRoomRef.current = null;
      for (const el of audioEls.values()) {
        try {
          el.pause();
          el.srcObject = null;
          el.remove();
        } catch {
          // ignore
        }
      }
      audioEls.clear();
      remoteTargets.clear();
      if (activeRoom) {
        void activeRoom.disconnect().catch(() => {});
      }
    };
  }, [voiceMode, roomId, roomCode, myUserId, applyLiveKitRemoteMute, broadcastLiveKitTargets, wsRef]);

  // Sync LiveKit mic enabled state when user toggles mic or switches audio mode to 'none'
  useEffect(() => {
    if (voiceMode !== 'livekit') return;
    const lkRoom = lkRoomRef.current;
    if (!lkRoom || lkRoom.state !== 'connected') return;
    const shouldPublish = myMicEnabled && audioMode !== 'none';
    void lkRoom.localParticipant
      .setMicrophoneEnabled(shouldPublish)
      .then(() => {
        if (shouldPublish) setMicPermissionDenied(false);
      })
      .catch((err) => {
        console.warn('[LiveKit] setMicrophoneEnabled failed:', err);
        if (shouldPublish) {
          const errName = String((err as { name?: string })?.name ?? '');
          const denied = errName === 'NotAllowedError' || errName === 'PermissionDeniedError';
          setMicPermissionDenied(denied);
          setVoiceError(
            denied
              ? 'Accès au micro refusé dans le navigateur.'
              : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
                ? 'Aucun microphone détecté sur cet appareil.'
                : 'Micro indisponible ou utilisé par une autre application.'
          );
        }
      });
    broadcastLiveKitTargets();
  }, [voiceMode, myMicEnabled, audioMode, audioTargets, broadcastLiveKitTargets]);

  // Sync LiveKit remote mute when deafened changes
  useEffect(() => {
    if (voiceMode !== 'livekit') return;
    applyLiveKitRemoteMute();
  }, [voiceMode, deafened, applyLiveKitRemoteMute]);

  const ensureAudioContext = useCallback(() => {
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    }
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    audioCtxRef.current = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }, []);

  const canTransmitTo = useCallback((peerUid: string): boolean => {
    if (!myMicEnabledRef.current) return false;
    const mode = audioModeRef.current;
    if (mode === 'none') return false;
    if (mode === 'users') return audioTargetsRef.current.includes(peerUid);
    return true;
  }, []);

  const sendSignal = useCallback(
    async (toUid: string, kind: 'offer' | 'answer' | 'ice', payload: unknown) => {
      const uid = myUserIdRef.current;
      const rid = roomIdRef.current;
      const code = roomCodeRef.current;
      if (!uid || !rid || !code) return;

      // Primary path: ultra-fast WebSocket relay
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(
            JSON.stringify({
              type: 'webrtc:signal',
              roomCode: code,
              toUid,
              kind,
              payload,
              sessionId: sessionIdRef.current,
            })
          );
          return;
        } catch (err) {
          console.warn('[Voice] WebSocket signal send failed, falling back to Firestore:', err);
        }
      }

      // Fallback path: Firestore signals strictly matching firestore.rules `isValidVoiceSignal`
      try {
        const sigRef = doc(collection(db, 'rooms', rid, 'signals'));
        const wrappedPayload =
          payload && typeof payload === 'object'
            ? { ...(payload as Record<string, unknown>), _sid: sessionIdRef.current }
            : payload;
        const payloadStr = JSON.stringify(wrappedPayload);
        if (payloadStr.length < 1 || payloadStr.length > 16000) {
          console.warn('[Voice] Firestore signal payload exceeds 16KB limit:', kind, payloadStr.length);
          return;
        }
        await setDoc(sigRef, {
          id: sigRef.id,
          roomId: rid,
          fromUid: uid,
          toUid,
          kind,
          payload: payloadStr,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('[Voice] Firestore signal write failed:', kind, toUid, err);
      }
    },
    [wsRef]
  );

  const attachRemoteAnalyser = useCallback(
    (peerUid: string, stream: MediaStream) => {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      try {
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        remoteAnalysersRef.current.set(peerUid, {
          analyser,
          data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
        });
      } catch (err) {
        console.warn('[Voice] Failed to attach remote audio analyser:', err);
      }
    },
    [ensureAudioContext]
  );

  const syncPeerSenderTracks = useCallback(() => {
    const localTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
    for (const [peerUid, entry] of peersRef.current.entries()) {
      const allowedTrack = canTransmitTo(peerUid) ? localTrack : null;
      const transceiver =
        entry.transceiver ??
        entry.pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio' || t.sender.track?.kind === 'audio') ??
        entry.pc.getTransceivers()[0] ??
        null;
      if (!transceiver) continue;
      entry.transceiver = transceiver;
      if (transceiver.direction !== 'sendrecv' && entry.pc.signalingState === 'stable') {
        try {
          transceiver.direction = 'sendrecv';
        } catch {
          // ignore
        }
      }
      if (transceiver.sender.track !== allowedTrack) {
        void transceiver.sender.replaceTrack(allowedTrack).catch((err) => {
          console.warn('[Voice] replaceTrack failed for peer', peerUid, err);
        });
      }
    }
  }, [canTransmitTo]);

  const sendOfferToPeer = useCallback(
    async (peerUid: string, iceRestart = false) => {
      const entry = peersRef.current.get(peerUid);
      if (!entry) return;
      const { pc } = entry;
      if (entry.makingOffer) return;
      if (pc.signalingState !== 'stable') return;
      // Avoid spamming duplicate offers within 1.2s
      const now = Date.now();
      if (!iceRestart && now - entry.lastOfferAt < 1200) return;
      entry.lastOfferAt = now;

      try {
        entry.makingOffer = true;
        if (!entry.transceiver) {
          const existing = pc.getTransceivers()[0];
          if (existing) {
            entry.transceiver = existing;
          } else {
            entry.transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
          }
        }
        const localTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
        if (localTrack && canTransmitTo(peerUid) && entry.transceiver.sender.track !== localTrack) {
          await entry.transceiver.sender.replaceTrack(localTrack).catch(() => {});
        }
        const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        if (pc.localDescription) {
          await sendSignal(peerUid, 'offer', pc.localDescription.toJSON());
        }
      } catch (err) {
        console.warn('[Voice] Offer creation/send failed for peer', peerUid, err);
      } finally {
        entry.makingOffer = false;
      }
    },
    [canTransmitTo, sendSignal]
  );

  const destroyPeer = useCallback((peerUid: string) => {
    const entry = peersRef.current.get(peerUid);
    if (!entry) return;
    peersRef.current.delete(peerUid);
    remoteAnalysersRef.current.delete(peerUid);
    if (entry.watchdogTimer !== null) {
      window.clearTimeout(entry.watchdogTimer);
      entry.watchdogTimer = null;
    }
    try {
      entry.remoteAudio.pause();
      entry.remoteAudio.srcObject = null;
      entry.remoteAudio.remove();
    } catch {
      // ignore audio element teardown
    }
    try {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.onnegotiationneeded = null;
      entry.pc.onconnectionstatechange = null;
      entry.pc.oniceconnectionstatechange = null;
      entry.pc.close();
    } catch {
      // ignore RTCPeerConnection close error
    }
    setVoiceSpeakingMap((prev) => {
      if (!prev[peerUid]) return prev;
      return { ...prev, [peerUid]: false };
    });
  }, []);

  const scheduleWatchdog = useCallback(
    (peerUid: string) => {
      const uid = myUserIdRef.current;
      const entry = peersRef.current.get(peerUid);
      if (!entry || !uid || uid <= peerUid) return;
      if (entry.watchdogTimer !== null) {
        window.clearTimeout(entry.watchdogTimer);
      }
      entry.watchdogTimer = window.setTimeout(() => {
        const cur = peersRef.current.get(peerUid);
        if (!cur) return;
        cur.watchdogTimer = null;
        const state = cur.pc.connectionState;
        const iceState = cur.pc.iceConnectionState;
        if (state === 'connected' || iceState === 'connected' || iceState === 'completed') {
          cur.retryCount = 0;
          return;
        }
        if (cur.retryCount >= 3) {
          if (!hasTurnRef.current) {
            setVoiceError(
              'Connexion vocale bloquée par le réseau (aucun relais TURN configuré).'
            );
          }
          return;
        }
        cur.retryCount += 1;
        void sendOfferToPeer(peerUid, true);
        scheduleWatchdog(peerUid);
      }, 6500);
    },
    [sendOfferToPeer]
  );

  const getOrCreatePeer = useCallback(
    (peerUid: string, shouldInitiate: boolean): PeerEntry => {
      const existing = peersRef.current.get(peerUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(iceConfigRef.current);
      const remoteAudio = document.createElement('audio');
      remoteAudio.autoplay = true;
      remoteAudio.volume = 1;
      remoteAudio.setAttribute('playsinline', 'true');
      remoteAudio.muted = deafenedRef.current;
      remoteAudio.style.display = 'none';
      document.body.appendChild(remoteAudio);

      const entry: PeerEntry = {
        pc,
        transceiver: null,
        remoteAudio,
        remoteStream: null,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        pendingIce: [],
        remoteSessionId: null,
        retryCount: 0,
        watchdogTimer: null,
        lastOfferAt: 0,
      };
      peersRef.current.set(peerUid, entry);

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void sendSignal(peerUid, 'ice', ev.candidate.toJSON());
        }
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams?.[0] ?? new MediaStream([ev.track]);
        entry.remoteStream = stream;
        if (!entry.transceiver) {
          entry.transceiver = ev.transceiver ?? pc.getTransceivers()[0] ?? null;
        }
        remoteAudio.srcObject = stream;
        remoteAudio.muted = deafenedRef.current;
        remoteAudio.volume = 1;
        void remoteAudio.play().then(
          () => setAutoplayBlocked(false),
          () => setAutoplayBlocked(true)
        );
        attachRemoteAnalyser(peerUid, stream);
      };

      const handleConnState = () => {
        const connState = pc.connectionState;
        const iceState = pc.iceConnectionState;
        if (connState === 'connected' || iceState === 'connected' || iceState === 'completed') {
          entry.retryCount = 0;
          setVoiceError(null);
          if (entry.watchdogTimer !== null) {
            window.clearTimeout(entry.watchdogTimer);
            entry.watchdogTimer = null;
          }
        } else if (connState === 'failed' || iceState === 'failed') {
          const uid = myUserIdRef.current;
          if (uid && uid > peerUid) {
            if (entry.retryCount < 3) {
              entry.retryCount += 1;
              void sendOfferToPeer(peerUid, true);
            } else if (!hasTurnRef.current) {
              setVoiceError(
                'Connexion vocale bloquée par le réseau (aucun relais TURN configuré).'
              );
            }
          }
        }
      };

      pc.onconnectionstatechange = handleConnState;
      pc.oniceconnectionstatechange = handleConnState;

      pc.onnegotiationneeded = async () => {
        if (!shouldInitiate && myUserIdRef.current && myUserIdRef.current <= peerUid) {
          return;
        }
        if (entry.makingOffer || pc.signalingState !== 'stable') return;
        await sendOfferToPeer(peerUid, false);
      };

      if (shouldInitiate) {
        const localTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
        const t = pc.addTransceiver('audio', { direction: 'sendrecv' });
        entry.transceiver = t;
        if (localTrack && canTransmitTo(peerUid)) {
          void t.sender.replaceTrack(localTrack).catch(() => {});
        }
        scheduleWatchdog(peerUid);
      }

      return entry;
    },
    [attachRemoteAnalyser, canTransmitTo, scheduleWatchdog, sendOfferToPeer, sendSignal]
  );

  const handleIncomingSignal = useCallback(
    async (
      fromUid: string,
      kind: 'offer' | 'answer' | 'ice',
      rawPayload: unknown,
      remoteSessionId?: string
    ) => {
      const uid = myUserIdRef.current;
      if (voiceMode !== 'p2p' || !uid || !fromUid || fromUid === uid) return;

      let payload: unknown = rawPayload;
      if (typeof rawPayload === 'string') {
        try {
          payload = JSON.parse(rawPayload);
        } catch {
          console.warn('[Voice] Malformed signal JSON from', fromUid);
          return;
        }
      }

      // Extract optional embedded sessionId from Firestore payloads and strip it before WebRTC API calls
      let effectiveSessionId = remoteSessionId;
      if (payload && typeof payload === 'object' && '_sid' in (payload as Record<string, unknown>)) {
        const rec = { ...(payload as Record<string, unknown>) };
        if (!effectiveSessionId && typeof rec._sid === 'string') {
          effectiveSessionId = rec._sid;
        }
        delete rec._sid;
        payload = rec;
      }

      let entry = peersRef.current.get(fromUid);

      // If remote peer refreshed/rejoined with a new sessionId and sends an offer, rebuild peer connection cleanly
      if (
        entry &&
        kind === 'offer' &&
        effectiveSessionId &&
        entry.remoteSessionId &&
        entry.remoteSessionId !== effectiveSessionId
      ) {
        destroyPeer(fromUid);
        entry = undefined;
      }

      if (!entry) {
        entry = getOrCreatePeer(fromUid, false);
      }
      if (effectiveSessionId) {
        entry.remoteSessionId = effectiveSessionId;
      }

      const { pc } = entry;
      const polite = uid < fromUid;

      try {
        if (kind === 'offer' || kind === 'answer') {
          const description = payload as RTCSessionDescriptionInit;
          const readyForOffer =
            !entry.makingOffer &&
            (pc.signalingState === 'stable' || entry.isSettingRemoteAnswerPending);
          const offerCollision = kind === 'offer' && !readyForOffer;

          entry.ignoreOffer = !polite && offerCollision;
          if (entry.ignoreOffer) return;

          if (offerCollision && polite) {
            await Promise.all([
              pc.setLocalDescription({ type: 'rollback' }).catch(() => {}),
              pc.setRemoteDescription(description),
            ]);
          } else {
            entry.isSettingRemoteAnswerPending = kind === 'answer';
            await pc.setRemoteDescription(description);
            entry.isSettingRemoteAnswerPending = false;
          }

          // Flush queued ICE candidates once remote description is set
          if (entry.pendingIce.length > 0) {
            const queued = [...entry.pendingIce];
            entry.pendingIce = [];
            for (const c of queued) {
              await pc.addIceCandidate(c).catch((err) => {
                console.warn('[Voice] Queued addIceCandidate failed:', err);
              });
            }
          }

          if (kind === 'offer') {
            const transceiver =
              entry.transceiver ??
              pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio' || t.sender.track?.kind === 'audio') ??
              pc.getTransceivers()[0] ??
              null;
            if (transceiver) {
              entry.transceiver = transceiver;
              try {
                transceiver.direction = 'sendrecv';
              } catch {
                // ignore
              }
              const localTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
              if (localTrack && canTransmitTo(fromUid)) {
                await transceiver.sender.replaceTrack(localTrack).catch(() => {});
              }
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription) {
              await sendSignal(fromUid, 'answer', pc.localDescription.toJSON());
            }
          }
        } else if (kind === 'ice') {
          const candidate = payload as RTCIceCandidateInit;
          if (!candidate || !candidate.candidate) return;
          if (!pc.remoteDescription) {
            entry.pendingIce.push(candidate);
            return;
          }
          await pc.addIceCandidate(candidate).catch((err) => {
            if (!entry?.ignoreOffer) {
              console.warn('[Voice] addIceCandidate failed:', err);
            }
          });
        }
      } catch (err) {
        entry.isSettingRemoteAnswerPending = false;
        console.warn('[Voice] Signal handling error:', kind, fromUid, err);
      }
    },
    [voiceMode, canTransmitTo, destroyPeer, getOrCreatePeer, sendSignal]
  );

  // Called when a remote peer joins/reconnects via WebSocket `room:peer-joined`
  const notifyPeerJoined = useCallback(
    (peerUid: string) => {
      const uid = myUserIdRef.current;
      if (voiceMode !== 'p2p' || !iceReady || !uid || !peerUid || peerUid === uid) return;
      if (uid > peerUid) {
        const existing = peersRef.current.get(peerUid);
        if (!existing) {
          getOrCreatePeer(peerUid, true);
          return;
        }
        const st = existing.pc.connectionState;
        if (st !== 'connected') {
          existing.retryCount = 0;
          void sendOfferToPeer(peerUid, true);
          scheduleWatchdog(peerUid);
        }
      }
    },
    [voiceMode, iceReady, getOrCreatePeer, scheduleWatchdog, sendOfferToPeer]
  );

  // Sync PeerConnections with currently seated room members
  const seatedUserIdsKey = useMemo(
    () =>
      seated
        .map((m) => m.user_id)
        .filter((id) => id && id !== myUserId)
        .sort()
        .join('|'),
    [seated, myUserId]
  );

  useEffect(() => {
    if (voiceMode !== 'p2p' || !iceReady || !roomId || !myUserId) {
      for (const peerUid of Array.from(peersRef.current.keys())) {
        destroyPeer(peerUid);
      }
      return;
    }

    const activePeerIds = new Set(
      seatedUserIdsKey ? seatedUserIdsKey.split('|').filter(Boolean) : []
    );

    for (const existingUid of Array.from(peersRef.current.keys())) {
      if (!activePeerIds.has(existingUid)) {
        destroyPeer(existingUid);
      }
    }

    for (const peerUid of activePeerIds) {
      if (!peersRef.current.has(peerUid)) {
        const shouldInitiate = myUserId > peerUid;
        getOrCreatePeer(peerUid, shouldInitiate);
      }
    }
  }, [voiceMode, iceReady, roomId, myUserId, seatedUserIdsKey, destroyPeer, getOrCreatePeer]);

  // Whenever WebSocket opens or reconnects, renegotiate any peer that isn't connected yet
  useEffect(() => {
    if (voiceMode !== 'p2p' || !iceReady || !wsOpenVersion || !myUserId || !roomId) return;
    for (const [peerUid, entry] of peersRef.current.entries()) {
      if (myUserId <= peerUid) continue;
      if (entry.pc.connectionState !== 'connected') {
        entry.retryCount = 0;
        void sendOfferToPeer(peerUid, true);
        scheduleWatchdog(peerUid);
      }
    }
  }, [voiceMode, iceReady, wsOpenVersion, myUserId, roomId, sendOfferToPeer, scheduleWatchdog]);

  // Acquire/release microphone track & bind to all permitted peer senders
  useEffect(() => {
    if (voiceMode !== 'p2p') return;
    const uid = myUserId;
    const code = roomCode;
    if (!uid || !code || !myMicEnabled) {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((tr) => tr.stop());
        localStreamRef.current = null;
      }
      localAnalyserRef.current = null;
      syncPeerSenderTracks();
      if (mySpeakingRef.current) {
        mySpeakingRef.current = false;
        setVoiceSpeakingMap((prev) => ({ ...prev, [uid || '']: false }));
        if (wsRef.current?.readyState === WebSocket.OPEN && code) {
          wsRef.current.send(
            JSON.stringify({ type: 'voice:speaking', roomCode: code, speaking: false })
          );
        }
      }
      return;
    }

    let cancelled = false;
    const acquireMic = async (): Promise<MediaStream> => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error('getUserMedia indisponible'), { name: 'NotSupportedError' });
      }
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (primaryErr) {
        const name = String((primaryErr as { name?: string })?.name ?? '');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'NotFoundError') {
          throw primaryErr;
        }
        // Retry with minimal constraints when a headset/OS rejects DSP flags ("Could not start audio source")
        return await navigator.mediaDevices.getUserMedia({ audio: true });
      }
    };

    acquireMic()
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        setMicPermissionDenied(false);
        setVoiceError(null);
        localStreamRef.current = stream;
        syncPeerSenderTracks();

        const ctx = ensureAudioContext();
        if (ctx) {
          try {
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            localAnalyserRef.current = {
              analyser,
              data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
            };
          } catch (err) {
            console.warn('[Voice] Failed to attach local mic analyser:', err);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.warn('[Voice] getUserMedia failed:', err);
          const errName = String((err as { name?: string })?.name ?? '');
          const denied = errName === 'NotAllowedError' || errName === 'PermissionDeniedError';
          setMicPermissionDenied(denied);
          setVoiceError(
            denied
              ? 'Accès au micro refusé dans le navigateur.'
              : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
                ? 'Aucun microphone détecté sur cet appareil.'
                : 'Micro indisponible ou utilisé par une autre application.'
          );
        }
      });

    return () => {
      cancelled = true;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((tr) => tr.stop());
        localStreamRef.current = null;
      }
      localAnalyserRef.current = null;
      syncPeerSenderTracks();
    };
  }, [voiceMode, myMicEnabled, myUserId, roomCode, ensureAudioContext, syncPeerSenderTracks, wsRef]);

  // Update allowed transmit targets whenever audioMode / audioTargets changes
  useEffect(() => {
    syncPeerSenderTracks();
  }, [audioMode, audioTargets, syncPeerSenderTracks]);

  // Update mute state on all remote audio elements when deafened changes
  useEffect(() => {
    for (const entry of peersRef.current.values()) {
      entry.remoteAudio.muted = deafened;
    }
  }, [deafened]);

  // Firestore signaling listener (compliant with firestore.rules & Timestamp values) — P2P mode only
  useEffect(() => {
    if (voiceMode !== 'p2p' || !roomId || !myUserId) return;
    joinedAtRef.current = Date.now();
    seenSignalsRef.current.clear();

    const qSignals = query(
      collection(db, 'rooms', roomId, 'signals'),
      where('toUid', '==', myUserId),
      limit(50)
    );

    const unsub = onSnapshot(
      qSignals,
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const docSnap = change.doc;
          if (seenSignalsRef.current.has(docSnap.id)) return;
          seenSignalsRef.current.add(docSnap.id);

          const data = docSnap.data() as {
            fromUid?: string;
            kind?: 'offer' | 'answer' | 'ice';
            payload?: string;
            createdAt?: unknown;
          };

          // Always clean up consumed signal doc
          void deleteDoc(docSnap.ref).catch((err) => {
            console.warn('[Voice] Failed to delete consumed Firestore signal:', err);
          });

          if (!data.fromUid || !data.kind || !data.payload) return;
          // Discard leftover signals created well before we joined
          const createdMs = getCreatedAtMillis(data.createdAt);
          if (createdMs !== null && createdMs < joinedAtRef.current - 20_000) {
            return;
          }

          void handleIncomingSignal(data.fromUid, data.kind, data.payload);
        });
      },
      (err) => {
        console.warn('[Voice] Firestore signals listener error:', err);
      }
    );

    return () => {
      unsub();
    };
  }, [voiceMode, roomId, myUserId, handleIncomingSignal]);

  const retryAudioPlayback = useCallback(async () => {
    if (voiceMode === 'livekit' && lkRoomRef.current) {
      try {
        await lkRoomRef.current.startAudio();
        applyLiveKitRemoteMute();
        setAutoplayBlocked(!lkRoomRef.current.canPlaybackAudio);
      } catch {
        setAutoplayBlocked(true);
      }
      return;
    }
    const ctx = ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const entries = Array.from(peersRef.current.values());
    if (entries.length === 0) {
      setAutoplayBlocked(false);
      return;
    }
    const results = await Promise.allSettled(
      entries.map(async (entry) => {
        entry.remoteAudio.muted = deafenedRef.current;
        entry.remoteAudio.volume = 1;
        if (entry.remoteAudio.srcObject) {
          await entry.remoteAudio.play();
        }
      })
    );
    const anyRejected = results.some((r) => r.status === 'rejected');
    setAutoplayBlocked(anyRejected);
  }, [voiceMode, applyLiveKitRemoteMute, ensureAudioContext]);

  // Automatically unlock audio playback & AudioContext on the next user gesture if browser blocked autoplay
  useEffect(() => {
    if (!autoplayBlocked || deafened) return;
    const unlock = () => {
      void retryAudioPlayback();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [autoplayBlocked, deafened, retryAudioPlayback]);

  // Unified RMS speaking detector for BOTH local mic & remote received streams (P2P mode only; LiveKit uses native ActiveSpeakersChanged)
  useEffect(() => {
    if (voiceMode !== 'p2p' || !roomCode || !myUserId) return;
    const timer = window.setInterval(() => {
      const updates: Record<string, boolean> = {};
      let changed = false;

      // Local microphone speaking detection
      const localA = localAnalyserRef.current;
      let localSpeaking = false;
      if (localA && myMicEnabledRef.current) {
        localA.analyser.getByteTimeDomainData(localA.data);
        let sum = 0;
        for (let i = 0; i < localA.data.length; i++) {
          const norm = (localA.data[i] - 128) / 128;
          sum += norm * norm;
        }
        localSpeaking = Math.sqrt(sum / localA.data.length) > 0.028;
      }
      if (localSpeaking !== mySpeakingRef.current) {
        mySpeakingRef.current = localSpeaking;
        updates[myUserId] = localSpeaking;
        changed = true;
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({ type: 'voice:speaking', roomCode, speaking: localSpeaking })
          );
        }
      }

      // Remote peers speaking detection directly from their WebRTC audio stream
      for (const [peerUid, remoteA] of remoteAnalysersRef.current.entries()) {
        remoteA.analyser.getByteTimeDomainData(remoteA.data);
        let sum = 0;
        for (let i = 0; i < remoteA.data.length; i++) {
          const norm = (remoteA.data[i] - 128) / 128;
          sum += norm * norm;
        }
        const rms = Math.sqrt(sum / remoteA.data.length);
        const speaking = !deafenedRef.current && rms > 0.02;
        updates[peerUid] = speaking;
      }

      if (changed || Object.keys(updates).length > 0) {
        setVoiceSpeakingMap((prev) => {
          let dirty = false;
          const next = { ...prev };
          for (const [k, v] of Object.entries(updates)) {
            if (Boolean(next[k]) !== v) {
              next[k] = v;
              dirty = true;
            }
          }
          return dirty ? next : prev;
        });
      }
    }, 180);

    return () => window.clearInterval(timer);
  }, [voiceMode, roomCode, myUserId, wsRef]);

  // Cleanup everything on unmount
  useEffect(() => {
    const peersMap = peersRef.current;
    return () => {
      for (const uid of Array.from(peersMap.keys())) {
        destroyPeer(uid);
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((tr) => tr.stop());
        localStreamRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [destroyPeer]);

  return {
    voiceMode,
    voiceSpeakingMap,
    micPermissionDenied,
    autoplayBlocked,
    voiceError,
    retryAudioPlayback,
    handleWsSignal: handleIncomingSignal,
    notifyPeerJoined,
  };
}
