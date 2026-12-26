import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  KeyRound,
  Loader2,
  Lock,
  Users,
  X,
} from 'lucide-react';
import { usePopcorn, type RoomCodePreview } from '../store/usePopcornStore';

export function JoinModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    t,
    lookupRoomByCode,
    saveCodeRoom,
    joinRoom,
    requestPrivateAccess,
    setActiveTab,
    setHomeFilter,
    setSelectedPlatform,
  } = usePopcorn();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [privatePreview, setPrivatePreview] = useState<RoomCodePreview | null>(null);
  const [requestSent, setRequestSent] = useState(false);
  const [checking, setChecking] = useState(false);
  const [requesting, setRequesting] = useState(false);

  if (!open) return null;

  const resetAndClose = () => {
    setInput('');
    setError(null);
    setPrivatePreview(null);
    setRequestSent(false);
    setRequesting(false);
    onClose();
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || checking) return;
    setChecking(true);
    setError(null);
    setPrivatePreview(null);
    setRequestSent(false);

    try {
      const res = await lookupRoomByCode(input);
      if (!res.ok || !res.preview) {
        setError(t.feed.joinModalNotFound);
        return;
      }

      const preview = res.preview;
      saveCodeRoom(preview);

      // Public rooms (and private rooms where user is already host/admin/invited) join directly
      if (preview.visibility === 'public' || preview.canJoinDirectly) {
        const joinRes = await joinRoom(preview.code);
        if (joinRes.ok) {
          resetAndClose();
          return;
        }
        if (joinRes.reason === 'private') {
          setPrivatePreview({ ...preview, canJoinDirectly: false });
          return;
        }
        if (joinRes.reason === 'full') {
          setError('Cette salle affiche complet.');
          return;
        }
        setError("T'arrive trop tard, salle fermée");
        return;
      }

      // Uninvited private room: show request-access screen
      setPrivatePreview(preview);
    } finally {
      setChecking(false);
    }
  };

  const handleRequestAccess = async () => {
    if (!privatePreview || requesting || requestSent) return;
    setRequesting(true);
    try {
      saveCodeRoom(privatePreview);
      await requestPrivateAccess(privatePreview.roomId, privatePreview.hostId);
      setRequestSent(true);
    } finally {
      setRequesting(false);
    }
  };

  const handleGoHome = () => {
    if (privatePreview) {
      saveCodeRoom(privatePreview);
    }
    setHomeFilter('home');
    setSelectedPlatform('ALL');
    setActiveTab('feed');
    resetAndClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-sm"
      onClick={resetAndClose}
    >
      <div
        className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-md p-5 sm:p-6 pb-safe space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#6C151E]/60 text-white flex items-center justify-center">
              {privatePreview ? <Lock className="w-4.5 h-4.5" /> : <KeyRound className="w-4.5 h-4.5" />}
            </div>
            <h3 className="font-display text-lg font-bold">
              {privatePreview ? 'Salle privée' : t.feed.joinModalTitle}
            </h3>
          </div>
          <button
            onClick={resetAndClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!privatePreview ? (
          <form onSubmit={handleLookup} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t.feed.joinModalLabel}
              </label>
              <input
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setError(null);
                  setRequestSent(false);
                }}
                placeholder={t.feed.joinModalPlaceholder}
                autoFocus
                className="w-full px-4 py-3 rounded-[14px] glass-clear focus:outline-none font-mono text-sm tracking-wider uppercase text-white placeholder:text-white/40"
              />
              <p className="text-xs text-[var(--text-muted)]">{t.feed.joinModalHint}</p>
            </div>

            {error && (
              <div className="bg-[#E0745E]/15 border border-[#E0745E]/30 px-4 py-3 rounded-xl">
                <p className="text-xs font-medium text-[#E0745E]">{error}</p>
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetAndClose}
                className="min-h-[42px] px-4 py-2.5 rounded-[14px] text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={checking || !input.trim()}
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-[#6C151E] text-white text-sm font-bold gold-glow disabled:opacity-60 hover:brightness-110 transition-all cursor-pointer"
              >
                {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Rejoindre</span>}
                {!checking && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="relative rounded-[18px] overflow-hidden border border-white/15 bg-black/40">
              {privatePreview.posterUrl ? (
                <img
                  src={privatePreview.posterUrl}
                  alt={privatePreview.title}
                  className="w-full h-32 object-cover blur-[3px] brightness-65"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-24 bg-gradient-to-br from-[#6C151E]/75 via-[#2A0E16] to-black" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/15" />
              <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#6C151E]/95 text-[#F5DABF] font-mono tracking-wider">
                  {privatePreview.code}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/75 text-white">
                  <Lock className="w-2.5 h-2.5" /> Privée
                </span>
              </div>
              <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-white truncate">
                    {privatePreview.title}
                  </p>
                  <p className="text-[11px] text-white/75 truncate">
                    {privatePreview.hostUsername ? `@${privatePreview.hostUsername} · ` : ''}
                    {privatePreview.category || 'Séance privée'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 text-[10px] text-white/90 shrink-0 tabular-nums">
                  <Users className="w-2.5 h-2.5" />
                  {privatePreview.capacity} max
                </span>
              </div>
            </div>

            {requestSent ? (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-3 text-center space-y-1">
                <p className="text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5 justify-center">
                  <Check className="w-3.5 h-3.5" /> Demande envoyée à l’hôte !
                </p>
                <p className="text-[11px] text-white/75">
                  Dès qu’il accepte (même plus tard), vous recevrez une notification instantanée pour décider Oui ou Non d’y accéder. La salle reste enregistrée dans « Salles en cours ».
                </p>
              </div>
            ) : (
              <p className="text-xs text-white/85 text-center leading-relaxed">
                Cette salle est privée. Demandez l’accès à l’hôte : dès qu’il accepte, vous recevrez une notification pour entrer en un clic.
              </p>
            )}

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPrivatePreview(null);
                  setError(null);
                  setRequestSent(false);
                }}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2.5 rounded-[14px] text-xs font-medium text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Changer</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleGoHome}
                  className="min-h-[42px] px-4 py-2.5 rounded-[14px] glass-clear hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {requestSent ? 'Accueil' : 'Plus tard'}
                </button>
                {!requestSent && (
                  <button
                    type="button"
                    disabled={requesting}
                    onClick={() => void handleRequestAccess()}
                    className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2.5 rounded-[14px] bg-[#6C151E] text-white text-xs font-bold gold-glow disabled:opacity-60 hover:brightness-110 transition-all cursor-pointer"
                  >
                    {requesting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span>{t.feed.requestJoin}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
