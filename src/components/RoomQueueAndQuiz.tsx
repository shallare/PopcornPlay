import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  HelpCircle,
  ListPlus,
  Play,
  RotateCcw,
  ThumbsUp,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { CINEMA_QUIZ_QUESTIONS } from '../data/monetization';
import { db } from '../lib/firebase';
import { usePopcorn } from '../store/usePopcornStore';
import type { Room, RoomQueueItem } from '../types';

export function RoomQueueAndQuizModal({
  room,
  initialTab,
  isController,
  onLaunchTitle,
  onClose,
}: {
  room: Room;
  initialTab: 'queue' | 'quiz';
  isController: boolean;
  onLaunchTitle: (item: RoomQueueItem) => void;
  onClose: () => void;
}) {
  const { profile, catalog, isAdmin } = usePopcorn();
  const [tab, setTab] = useState<'queue' | 'quiz'>(initialTab);

  // Collaborative queue state
  const [queueItems, setQueueItems] = useState<RoomQueueItem[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [adding, setAdding] = useState(false);

  // Trivia quiz state
  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [quizDone, setQuizDone] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'rooms', room.id, 'queue'),
      (snap) => {
        const list: RoomQueueItem[] = snap.docs
          .map((ds) => {
            const d = ds.data();
            return {
              id: String(d.id ?? ds.id),
              roomId: String(d.roomId ?? room.id),
              title: String(d.title ?? ''),
              contentType: (d.contentType === 'tv' ? 'tv' : 'movie') as 'movie' | 'tv',
              season: typeof d.season === 'number' ? d.season : null,
              episode: typeof d.episode === 'number' ? d.episode : null,
              posterUrl: typeof d.posterUrl === 'string' ? d.posterUrl : null,
              tmdbNumericId: typeof d.tmdbNumericId === 'number' ? d.tmdbNumericId : null,
              addedByUid: String(d.addedByUid ?? ''),
              addedByName: String(d.addedByName ?? 'Invité'),
              voterUids: Array.isArray(d.voterUids)
                ? d.voterUids.filter((x): x is string => typeof x === 'string')
                : [],
              createdAt: '',
            };
          })
          .sort((a, b) => b.voterUids.length - a.voterUids.length);
        setQueueItems(list);
      },
      () => {
        // ignore if room ended or restricted
      }
    );
    return () => unsub();
  }, [room.id]);

  const handleAddQueue = async (title: string, meta?: { posterUrl?: string; contentType?: 'movie' | 'tv'; tmdbNumericId?: number }) => {
    if (!profile || !title.trim() || adding) return;
    setAdding(true);
    const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'rooms', room.id, 'queue', id), {
        id,
        roomId: room.id,
        title: title.trim().slice(0, 180),
        contentType: meta?.contentType ?? 'movie',
        season: meta?.contentType === 'tv' ? 1 : null,
        episode: meta?.contentType === 'tv' ? 1 : null,
        posterUrl: meta?.posterUrl ?? null,
        tmdbNumericId: meta?.tmdbNumericId ?? null,
        addedByUid: profile.id,
        addedByName: profile.display_name.slice(0, 80),
        voterUids: [profile.id],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCustomTitle('');
    } finally {
      setAdding(false);
    }
  };

  const toggleVote = async (item: RoomQueueItem) => {
    if (!profile) return;
    const hasVoted = item.voterUids.includes(profile.id);
    const nextVotes = hasVoted
      ? item.voterUids.filter((u) => u !== profile.id)
      : [...item.voterUids, profile.id].slice(0, 100);
    await updateDoc(doc(db, 'rooms', room.id, 'queue', item.id), {
      voterUids: nextVotes,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const removeQueueItem = async (item: RoomQueueItem) => {
    await deleteDoc(doc(db, 'rooms', room.id, 'queue', item.id)).catch(() => {});
  };

  const currentQ = CINEMA_QUIZ_QUESTIONS[qIdx];

  const handleAnswer = (idx: number) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(idx);
    if (idx === currentQ.answerIndex) {
      setScore((s) => s + 1);
    }
    window.setTimeout(() => {
      if (qIdx + 1 >= CINEMA_QUIZ_QUESTIONS.length) {
        setQuizDone(true);
      } else {
        setQIdx((i) => i + 1);
        setSelectedOpt(null);
      }
    }, 900);
  };

  const resetQuiz = () => {
    setQIdx(0);
    setSelectedOpt(null);
    setScore(0);
    setQuizDone(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-lg p-5 sm:p-6 pb-safe space-y-4 bg-[#110D10]/95 max-h-[88dvh] flex flex-col border border-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'queue' ? 'bg-[#6C151E] text-[#F5DABF]' : 'bg-white/10 text-white/75'
              }`}
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>File & Vote ({queueItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('quiz')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'quiz' ? 'bg-[#6C151E] text-[#F5DABF]' : 'bg-white/10 text-white/75'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Quiz Ciné</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tab === 'queue' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAddQueue(customTitle);
              }}
              className="flex gap-2 shrink-0"
            >
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Proposer un film ou animé pour la suite…"
                className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-black/40 border border-white/20 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[#F5DABF]"
              />
              <button
                type="submit"
                disabled={adding || !customTitle.trim()}
                className="px-4 py-2 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
              >
                Ajouter
              </button>
            </form>

            {/* Quick Suggestions from Catalog */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 shrink-0">
              {catalog.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    void handleAddQueue(item.title, {
                      posterUrl: item.posterUrl,
                      contentType: item.contentType,
                      tmdbNumericId: item.tmdbNumericId,
                    })
                  }
                  className="px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/15 text-[11px] text-white/80 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  + {item.title}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
              {queueItems.length === 0 ? (
                <p className="text-xs text-white/60 py-8 text-center">
                  Proposez le prochain titre et laissez la salle voter !
                </p>
              ) : (
                queueItems.map((item, idx) => {
                  const voted = profile ? item.voterUids.includes(profile.id) : false;
                  const canDelete = isController || isAdmin || item.addedByUid === profile?.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl p-3 border flex items-center gap-3 ${
                        idx === 0 ? 'bg-[#6C151E]/35 border-[#F5DABF]/45' : 'bg-white/5 border-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void toggleVote(item)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex flex-col items-center gap-0.5 cursor-pointer shrink-0 ${
                          voted ? 'bg-[#F5DABF] text-[#1C1410]' : 'bg-white/10 text-white hover:bg-white/20'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span className="tabular-nums text-[11px]">{item.voterUids.length}</span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">{item.title}</p>
                        <p className="text-[10px] text-white/60 truncate">
                          Proposé par {item.addedByName}
                          {idx === 0 ? ' · En tête du vote' : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isController && (
                          <button
                            type="button"
                            onClick={() => {
                              onLaunchTitle(item);
                              void removeQueueItem(item);
                            }}
                            className="w-8 h-8 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] flex items-center justify-center cursor-pointer"
                            title="Lancer ce titre dans la salle"
                          >
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void removeQueueItem(item)}
                            className="w-8 h-8 rounded-full hover:bg-[#E0745E]/20 text-[#E0745E] flex items-center justify-center cursor-pointer"
                            aria-label="Retirer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'quiz' && (
          <div className="space-y-4">
            {quizDone ? (
              <div className="text-center py-6 space-y-3">
                <Trophy className="w-10 h-10 text-[#F5DABF] mx-auto" />
                <p className="font-display text-2xl font-bold text-white">
                  {score} / {CINEMA_QUIZ_QUESTIONS.length}
                </p>
                <p className="text-xs text-white/70">
                  {score >= 8
                    ? 'Véritable légende du grand écran !'
                    : score >= 5
                      ? 'Beau score, prêt pour la séance !'
                      : 'On se rattrape pendant le film !'}
                </p>
                <button
                  type="button"
                  onClick={resetQuiz}
                  className="px-4 py-2 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Rejouer</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#F5DABF]">
                  <span>
                    Question {qIdx + 1} / {CINEMA_QUIZ_QUESTIONS.length} · {currentQ.tag}
                  </span>
                  <span className="tabular-nums">Score : {score}</span>
                </div>
                <p className="font-display font-bold text-base text-white leading-snug">{currentQ.q}</p>
                <div className="grid grid-cols-1 gap-2">
                  {currentQ.options.map((opt, idx) => {
                    const isPicked = selectedOpt === idx;
                    const isRight = idx === currentQ.answerIndex;
                    const style =
                      selectedOpt === null
                        ? 'bg-white/8 hover:bg-white/15 border-white/12 text-white'
                        : isRight
                          ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100'
                          : isPicked
                            ? 'bg-[#E0745E]/25 border-[#E0745E]/60 text-white'
                            : 'bg-white/5 border-white/10 text-white/50';
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleAnswer(idx)}
                        className={`px-4 py-3 rounded-2xl border text-left text-xs font-semibold transition-all cursor-pointer ${style}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
