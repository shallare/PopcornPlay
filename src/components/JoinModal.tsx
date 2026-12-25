import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Globe,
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
  const [preview, setPreview] = useState<RoomCodePreview | null>(null);
  const [privateMeta, setPrivateMeta] = useState<{ roomId: string; hostId?: string } | null>(null);
  const [requestSent, setRequestSent] = useState(false);
  const [checking, setChecking] = useState(false);
  const [joining, setJoining] = useState(false);

  if (!open) return null;

  const resetAndClose = () => {
    setInput('');
    setError(null);
    setPreview(null);
    setPrivateMeta(null);
    setRequestSent(false);
    onClose();
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || checking) return;
    setChecking(true);
    setError(null);
    setPrivateMeta(null);
    setRequestSent(false);

    try {
      const res = await lookupRoomByCode(input);
      if (res.ok && res.preview) {
        setPreview(res.preview);
        return;
      }
      setError(t.feed.joinModalNotFound);
    } finally {
      setChecking(false);
    }
  };

  const handleConfirmYes = async () => {
    if (!preview || joining) return;
    setJoining(true);
    setError(null);
    saveCodeRoom(preview);
    try {
      const res = await joinRoom(preview.code);
      if (res.ok) {
        resetAndClose();
        return;
      }
      if (res.reason === 'private') {
        setError('Salle privée : demandez l’accès à l’hôte. Elle est ajoutée à vos « Salles en cours ».');
        setPrivateMeta({ roomId: res.roomId ?? preview.roomId, hostId: res.hostId ?? preview.hostId });
      } else if (res.reason === 'full') {
        setError('Cette salle affiche complet.');
      } else {
        setError(t.feed.joinModalNotFound);
      }
    } finally {
      setJoining(false);
    }
  };

  const handleConfirmNo = () => {
    if (preview) {
      saveCodeRoom(preview);
    }
    setHomeFilter('home');
    setSelectedPlatform('ALL');
    setActiveTab('feed');
    resetAndClose();
  };

  const handleRequestAccess = async () => {
    if (!privateMeta) return;
    if (preview) saveCodeRoom(preview);
    await requestPrivateAccess(privateMeta.roomId, privateMeta.hostId);
    setRequestSent(true);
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
              <KeyRound className="w-4.5 h-4.5" />
            </div>
            <h3 className="font-display text-lg font-bold">
              {preview ? 'Rejoindre cette salle ?' : t.feed.joinModalTitle}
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

        {!preview ? (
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
                  setPrivateMeta(null);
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
                {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Continuer</span>}
                {!checking && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="relative rounded-[18px] overflow-hidden border border-white/15 bg-black/40">
              {preview.posterUrl ? (
                <img
                  src={preview.posterUrl}
                  alt={preview.title}
                  className="w-full h-32 object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-24 bg-gradient-to-br from-[#6C151E]/75 via-[#2A0E16] to-black" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/15" />
              <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#6C151E]/95 text-[#F5DABF] font-mono tracking-wider">
                  {preview.code}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/75 text-white">
                  {preview.visibility === 'private' ? (
                    <>
                      <Lock className="w-2.5 h-2.5" /> Privée
                    </>
                  ) : (
                    <>
                      <Globe className="w-2.5 h-2.5" /> Publique
                    </>
                  )}
                </span>
              </div>
              <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-white truncate">{preview.title}</p>
                  <p className="text-[11px] text-white/75 truncate">
                    {preview.hostUsername ? `@${preview.hostUsername} · ` : ''}
                    {preview.category || 'Séance en direct'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 text-[10px] text-white/90 shrink-0 tabular-nums">
                  <Users className="w-2.5 h-2.5" />
                  {preview.capacity} max
                </span>
              </div>
            </div>

            <p className="text-sm text-white/90 text-center">
              Souhaitez-vous rejoindre <span className="font-bold text-[#F5DABF]">{preview.title}</span> maintenant ?
            </p>
            <p className="text-[11px] text-white/60 text-center -mt-2">
              Si vous cliquez sur Non, vous serez redirigé vers l’accueil où cette salle apparaîtra dans « Salles en cours ».
            </p>

            {error && (
              <div className="space-y-2.5 bg-[#E0745E]/15 border border-[#E0745E]/30 px-4 py-3 rounded-xl">
                <p className="text-xs font-medium text-[#E0745E]">{error}</p>
                {privateMeta && (
                  <button
                    type="button"
                    disabled={requestSent}
                    onClick={handleRequestAccess}
                    className="w-full py-2.5 rounded-lg bg-[#6C151E] text-white font-bold text-xs disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    {requestSent ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> {t.feed.requestSent}
                      </>
                    ) : (
                      <span>{t.feed.requestJoin}</span>
                    )}
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setError(null);
                  setPrivateMeta(null);
                }}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2.5 rounded-[14px] text-xs font-medium text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Changer</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmNo}
                  className="min-h-[42px] px-4 py-2.5 rounded-[14px] glass-clear hover:bg-white/20 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Non
                </button>
                <button
                  type="button"
                  disabled={joining}
                  onClick={() => void handleConfirmYes()}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-[#6C151E] text-white text-sm font-bold gold-glow disabled:opacity-60 hover:brightness-110 transition-all cursor-pointer"
                >
                  {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Oui</span>}
                  {!joining && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
