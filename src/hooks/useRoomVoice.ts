import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { AudioMode, RoomMember } from '../types';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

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
  seated: RoomMember[];
  myMicEnabled: boolean;
  deafened: boolean;
  audioMode: AudioMode;
  audioTargets: string[];
  wsRef: React.MutableRefObject<WebSocket | null>;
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
}

export function useRoomVoice({
  roomId,
  roomCode,
  myUserId,
  seated,
  myMicEnabled,
  deafened,
  audioMode,
  audioTargets,
  wsRef,
}: UseRoomVoiceOptions) {
  const [voiceSpeakingMap, setVoiceSpeakingMap] = useState<Record<string, boolean>>({});
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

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
        } catch {
          // fallback to Firestore below
        }
      }

      try {
        await addDoc(collection(db, 'rooms', rid, 'signals'), {
          fromUid: uid,
          toUid,
          kind,
          payload: JSON.stringify(payload),
          sessionId: sessionIdRef.current,
          createdAt: Date.now(),
        });
      } catch {
        // ignore transient signaling error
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
      } catch {
        // ignore WebAudio attachment failure
      }
    },
    [ensureAudioContext]
  );

  const syncPeerSenderTracks = useCallback(() => {
    const localTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
    for (const [peerUid, entry] of peersRef.current.entries()) {
      const allowedTrack = canTransmitTo(peerUid) ? localTrack : null;
      const transceiver = entry.transceiver ?? entry.pc.getTransceivers()[0] ?? null;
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
        void transceiver.sender.replaceTrack(allowedTrack).catch(() => {});
      }
    }
  }, [canTransmitTo]);

  const destroyPeer = useCallback((peerUid: string) => {
    const entry = peersRef.current.get(peerUid);
    if (!entry) return;
    peersRef.current.delete(peerUid);
    remoteAnalysersRef.current.delete(peerUid);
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
      entry.pc.close();
    } catch {
      // ignore RTCPeerConnection close error
    }
    setVoiceSpeakingMap((prev) => {
      if (!prev[peerUid]) return prev;
      return { ...prev, [peerUid]: false };
    });
  }, []);

  const getOrCreatePeer = useCallback(
    (peerUid: string, shouldInitiate: boolean): PeerEntry => {
      const existing = peersRef.current.get(peerUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const remoteAudio = document.createElement('audio');
      remoteAudio.autoplay = true;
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
        void remoteAudio.play().then(
          () => setAutoplayBlocked(false),
          () => setAutoplayBlocked(true)
        );
        attachRemoteAnalyser(peerUid, stream);
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
      };

      pc.onnegotiationneeded = async () => {
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription) {
            await sendSignal(peerUid, 'offer', pc.localDescription.toJSON());
          }
        } catch {
          // ignore negotiation error
        } finally {
          entry.makingOffer = false;
        }
      };

      if (shouldInitiate) {
        const localTrack = localStreamRef.current?.getAudioTracks()[0] ?? null;
        const t = pc.addTransceiver('audio', { direction: 'sendrecv' });
        entry.transceiver = t;
        if (localTrack && canTransmitTo(peerUid)) {
          void t.sender.replaceTrack(localTrack).catch(() => {});
        }
      }

      return entry;
    },
    [attachRemoteAnalyser, canTransmitTo, sendSignal]
  );

  const handleIncomingSignal = useCallback(
    async (
      fromUid: string,
      kind: 'offer' | 'answer' | 'ice',
      rawPayload: unknown,
      remoteSessionId?: string
    ) => {
      const uid = myUserIdRef.current;
      if (!uid || !fromUid || fromUid === uid) return;

      let payload: unknown = rawPayload;
      if (typeof rawPayload === 'string') {
        try {
          payload = JSON.parse(rawPayload);
        } catch {
          return;
        }
      }

      let entry = peersRef.current.get(fromUid);

      // If remote peer refreshed/rejoined with a new sessionId and sends an offer, rebuild peer connection cleanly
      if (
        entry &&
        kind === 'offer' &&
        remoteSessionId &&
        entry.remoteSessionId &&
        entry.remoteSessionId !== remoteSessionId
      ) {
        destroyPeer(fromUid);
        entry = undefined;
      }

      if (!entry) {
        entry = getOrCreatePeer(fromUid, false);
      }
      if (remoteSessionId) {
        entry.remoteSessionId = remoteSessionId;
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

          entry.isSettingRemoteAnswerPending = kind === 'answer';
          await pc.setRemoteDescription(description);
          entry.isSettingRemoteAnswerPending = false;

          // Flush queued ICE candidates once remote description is set
          if (entry.pendingIce.length > 0) {
            const queued = [...entry.pendingIce];
            entry.pendingIce = [];
            for (const c of queued) {
              await pc.addIceCandidate(c).catch(() => {});
            }
          }

          if (kind === 'offer') {
            const transceiver = entry.transceiver ?? pc.getTransceivers()[0] ?? null;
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
            await pc.setLocalDescription();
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
          try {
            await pc.addIceCandidate(candidate);
          } catch {
            if (!entry.ignoreOffer) {
              // ignore late candidate error
            }
          }
        }
      } catch {
        // ignore transient negotiation errors
      }
    },
    [canTransmitTo, destroyPeer, getOrCreatePeer, sendSignal]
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
    if (!roomId || !myUserId) {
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
  }, [roomId, myUserId, seatedUserIdsKey, destroyPeer, getOrCreatePeer]);

  // Acquire/release microphone track & bind to all permitted peer senders
  useEffect(() => {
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
    navigator.mediaDevices
      ?.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        setMicPermissionDenied(false);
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
          } catch {
            // ignore analyser error
          }
        }
      })
      .catch(() => {
        if (!cancelled) setMicPermissionDenied(true);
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
  }, [myMicEnabled, myUserId, roomCode, ensureAudioContext, syncPeerSenderTracks, wsRef]);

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

  // Firestore signaling listener (works across Vercel / serverless deployments without WS)
  useEffect(() => {
    if (!roomId || !myUserId) return;
    joinedAtRef.current = Date.now();
    seenSignalsRef.current.clear();

    const qSignals = query(
      collection(db, 'rooms', roomId, 'signals'),
      where('toUid', '==', myUserId)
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
            sessionId?: string;
            createdAt?: number;
          };

          // Always clean up consumed signal doc
          void deleteDoc(docSnap.ref).catch(() => {});

          if (!data.fromUid || !data.kind || !data.payload) return;
          // Discard leftover signals created well before we joined
          if (typeof data.createdAt === 'number' && data.createdAt < joinedAtRef.current - 15_000) {
            return;
          }

          void handleIncomingSignal(data.fromUid, data.kind, data.payload, data.sessionId);
        });
      },
      () => {
        // Ignore transient permission or teardown errors when leaving a room
      }
    );

    return () => {
      unsub();
    };
  }, [roomId, myUserId, handleIncomingSignal]);

  // Unified RMS speaking detector for BOTH local mic & remote received streams
  useEffect(() => {
    if (!roomCode || !myUserId) return;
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
  }, [roomCode, myUserId, wsRef]);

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

  const retryAudioPlayback = useCallback(() => {
    const ctx = ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    let stillBlocked = false;
    for (const entry of peersRef.current.values()) {
      entry.remoteAudio.muted = deafenedRef.current;
      void entry.remoteAudio.play().catch(() => {
        stillBlocked = true;
      });
    }
    if (!stillBlocked) setAutoplayBlocked(false);
  }, [ensureAudioContext]);

  return {
    voiceSpeakingMap,
    micPermissionDenied,
    autoplayBlocked,
    retryAudioPlayback,
    handleWsSignal: handleIncomingSignal,
  };
}
