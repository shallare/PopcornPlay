import React, { useState } from 'react';
import { KeyRound, X, ArrowRight, Loader2 } from 'lucide-react';
import { usePopcorn } from '../store/usePopcornStore';

export function JoinModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, joinRoom, requestPrivateAccess } = usePopcorn();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [privateMeta, setPrivateMeta] = useState<{ roomId: string; hostId?: string } | null>(null);
  const [requestSent, setRequestSent] = useState(false);
  const [joining, setJoining] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || joining) return;
    setJoining(true);
    setError(null);
    setPrivateMeta(null);
    setRequestSent(false);

    try {
      const res = await joinRoom(input);
      if (res.ok) {
        setInput('');
        onClose();
        return;
      }
      if (res.reason === 'private') {
        setError('Salle privée : demandez l’accès à l’hôte.');
        if (res.roomId) {
          setPrivateMeta({ roomId: res.roomId, hostId: res.hostId });
        }
      } else if (res.reason === 'full') {
        setError('Cette salle affiche complet.');
      } else {
        setError(t.feed.joinModalNotFound);
      }
    } finally {
      setJoining(false);
    }
  };

  const handleRequestAccess = async () => {
    if (!privateMeta) return;
    await requestPrivateAccess(privateMeta.roomId, privateMeta.hostId);
    setRequestSent(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-sm"
      onClick={onClose}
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
            <h3 className="font-display text-lg font-bold">{t.feed.joinModalTitle}</h3>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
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
            <div className="space-y-2.5 bg-[#E0745E]/15 border border-[#E0745E]/30 px-4 py-3 rounded-xl">
              <p className="text-xs font-medium text-[#E0745E]">{error}</p>
              {privateMeta && (
                <button
                  type="button"
                  disabled={requestSent}
                  onClick={handleRequestAccess}
                  className="w-full py-2.5 rounded-lg bg-[#6C151E] text-white font-bold text-xs disabled:opacity-60 cursor-pointer"
                >
                  {requestSent ? t.feed.requestSent : t.feed.requestJoin}
                </button>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2.5 rounded-[14px] text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={joining}
              className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-[#6C151E] text-white text-sm font-bold gold-glow disabled:opacity-60 hover:brightness-110 transition-all cursor-pointer"
            >
              {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>{t.feed.joinRoom}</span>}
              {!joining && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
