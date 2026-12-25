import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  Play,
  Plus,
  Projector,
  Search,
  Send,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CharacterAvatar } from './CharacterAvatar';
import { usePopcorn, type UserSearchResult } from '../store/usePopcornStore';
import type { FriendItem } from '../types';

function PresenceBadge({ status, roomTitle }: { status: FriendItem['status']; roomTitle?: string }) {
  if (status === 'in_room') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F5DABF] truncate">
        <Projector className="w-3.5 h-3.5 text-[#F5DABF] shrink-0" />
        <span className="truncate">{roomTitle ? `En salle · ${roomTitle}` : 'En salle'}</span>
      </span>
    );
  }
  if (status === 'online') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
        <span>En ligne</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-300/90">
      <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
      <span>Hors ligne</span>
    </span>
  );
}

export function FriendsView() {
  const {
    profile,
    friends,
    rooms,
    incomingFriendRequests,
    outgoingFriendRequests,
    sendFriendRequest,
    searchUsersByUsername,
    respondFriendRequest,
    removeFriend,
    inviteFriendToRoom,
    joinRoom,
    openCreateRoomWithFriends,
  } = usePopcorn();

  const [query, setQuery] = useState('');
  const [directoryResults, setDirectoryResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<FriendItem | null>(null);

  const myLiveRoom = useMemo(
    () =>
      rooms.find((r) => r.status === 'live' && r.host_id === profile?.id) ??
      rooms.find((r) => r.status === 'live' && r.members.some((m) => m.user_id === profile?.id)) ??
      null,
    [rooms, profile?.id]
  );

  const qClean = query.trim().replace(/^@+/, '').toLowerCase();

  // Filter existing friends locally
  const filteredFriends = useMemo(() => {
    const rank: Record<FriendItem['status'], number> = {
      in_room: 0,
      online: 1,
      offline: 2,
    };
    const sorted = [...friends].sort((a, b) => {
      const diff = rank[a.status] - rank[b.status];
      if (diff !== 0) return diff;
      return a.displayName.localeCompare(b.displayName);
    });
    if (!qClean) return sorted;
    return sorted.filter(
      (f) =>
        f.displayName.toLowerCase().includes(qClean) ||
        f.username.toLowerCase().includes(qClean)
    );
  }, [friends, qClean]);

  const counts = useMemo(() => {
    let online = 0;
    let inRoom = 0;
    let offline = 0;
    for (const f of friends) {
      if (f.status === 'in_room') inRoom += 1;
      else if (f.status === 'online') online += 1;
      else offline += 1;
    }
    return { online, inRoom, offline };
  }, [friends]);

  // Search directory for new users by @username prefix
  useEffect(() => {
    if (qClean.length < 2) {
      setDirectoryResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const res = await searchUsersByUsername(qClean);
      if (!cancelled) {
        setDirectoryResults(res);
        setSearching(false);
      }
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [qClean, searchUsersByUsername]);

  const newUsersSuggestions = useMemo(() => {
    const friendUids = new Set(friends.map((f) => f.uid));
    return directoryResults.filter((u) => !friendUids.has(u.uid));
  }, [directoryResults, friends]);

  const handleAddByUsername = async (rawUsername: string) => {
    const target = rawUsername.trim();
    if (!target || sendingTo) return;
    setSendingTo(target);
    setFeedback(null);
    try {
      const res = await sendFriendRequest(target);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setQuery('');
        setDirectoryResults([]);
      }
    } finally {
      setSendingTo(null);
    }
  };

  const handleInviteActiveRoom = async (friend: FriendItem) => {
    if (!myLiveRoom || invitingUid) return;
    setInvitingUid(friend.uid);
    setFeedback(null);
    try {
      const res = await inviteFriendToRoom(friend.uid, myLiveRoom);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) setSelectedFriend(null);
    } finally {
      setInvitingUid(null);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5 pb-10">
      {/* Header & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-[26px] font-bold text-white flex items-center gap-2.5">
            <Users className="w-6 h-6 text-[#F5DABF]" />
            <span>Amis</span>
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-white/75">
            <span className="inline-flex items-center gap-1.5">
              <Projector className="w-3.5 h-3.5 text-[#F5DABF]" />
              <span className="tabular-nums font-semibold text-white">{counts.inRoom}</span> en salle
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="tabular-nums font-semibold text-white">{counts.online}</span> en ligne
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span className="tabular-nums font-semibold text-white">{counts.offline}</span> hors ligne
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openCreateRoomWithFriends([])}
          className="min-h-[40px] px-4 py-2 rounded-full bg-[#6C151E] hover:brightness-110 text-[#F5DABF] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all gold-glow shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Ouvrir une salle</span>
        </button>
      </div>

      {/* Unified Search & Add Friend by @pseudo */}
      <div className="liquid-glass-card rounded-[22px] p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) void handleAddByUsername(query);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="glass-clear rounded-full px-4 py-2.5 flex items-center gap-2.5 flex-1 min-w-0">
            <Search className="w-4 h-4 text-white/60 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setFeedback(null);
              }}
              placeholder="Rechercher un ami ou ajouter par @pseudo..."
              className="w-full bg-transparent text-xs sm:text-sm text-white placeholder:text-white/50 focus:outline-none"
            />
            {searching && <Loader2 className="w-3.5 h-3.5 text-[#F5DABF] animate-spin shrink-0" />}
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setDirectoryResults([]);
                }}
                className="text-white/50 hover:text-white cursor-pointer"
                aria-label="Effacer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={!qClean || Boolean(sendingTo)}
            className="min-h-[42px] px-5 py-2.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] disabled:opacity-50 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            {sendingTo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>Ajouter par @pseudo</span>
          </button>
        </form>

        {feedback && (
          <p className={`text-xs font-semibold ${feedback.ok ? 'text-[#F5DABF]' : 'text-rose-300'}`}>
            {feedback.text}
          </p>
        )}

        {/* Directory suggestions for adding new friends */}
        {newUsersSuggestions.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              Ajouter depuis l’annuaire
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {newUsersSuggestions.map((u) => {
                const alreadySent = outgoingFriendRequests.some((r) => r.toUid === u.uid);
                return (
                  <div
                    key={u.uid}
                    className="glass-clear rounded-[16px] p-2.5 flex items-center gap-3"
                  >
                    <CharacterAvatar avatarUrl={u.avatarUrl} displayName={u.displayName} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">{u.displayName}</p>
                      <p className="text-[11px] text-white/65 truncate">@{u.username}</p>
                    </div>
                    <button
                      type="button"
                      disabled={alreadySent || sendingTo === u.username}
                      onClick={() => void handleAddByUsername(u.username)}
                      className="px-3 py-1.5 rounded-full bg-[#6C151E] hover:brightness-110 disabled:opacity-55 text-[#F5DABF] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {alreadySent ? (
                        <>
                          <Check className="w-3 h-3" /> Envoyée
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3 h-3" /> Ajouter
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Incoming Pending Friend Requests */}
      {incomingFriendRequests.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#F5DABF]">
            Demandes reçues ({incomingFriendRequests.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {incomingFriendRequests.map((req) => (
              <div
                key={req.id}
                className="liquid-glass-card rounded-[18px] p-3 flex items-center gap-3 border border-[#F5DABF]/30"
              >
                <CharacterAvatar
                  avatarUrl={req.fromAvatarUrl}
                  displayName={req.fromDisplayName}
                  size={38}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{req.fromDisplayName}</p>
                  <p className="text-[11px] text-white/65 truncate">@{req.fromUsername}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void respondFriendRequest(req.id, false)}
                    className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    Refuser
                  </button>
                  <button
                    type="button"
                    onClick={() => void respondFriendRequest(req.id, true)}
                    className="px-3 py-1.5 rounded-full bg-[#F5DABF] text-[#1C1410] hover:bg-white text-[11px] font-bold cursor-pointer"
                  >
                    Accepter
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Friends Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/75">
            Vos amis ({filteredFriends.length})
          </h2>
          <p className="text-[11px] text-white/55">
            Cliquez sur un ami pour l’inviter à ouvrir une salle ensemble
          </p>
        </div>

        {filteredFriends.length === 0 ? (
          <div className="liquid-glass-card rounded-[20px] p-6 text-center text-xs text-white/65">
            {friends.length === 0
              ? 'Vous n’avez pas encore d’amis. Recherchez un @pseudo ci-dessus pour envoyer une demande.'
              : 'Aucun ami ne correspond à votre recherche.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredFriends.map((friend) => (
              <div
                key={friend.id}
                onClick={() => setSelectedFriend(friend)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedFriend(friend);
                  }
                }}
                className="liquid-glass-card rounded-[20px] p-3.5 flex items-center gap-3 hover:bg-white/14 transition-all cursor-pointer border border-white/10 hover:border-[#F5DABF]/35 text-left"
              >
                <div className="relative shrink-0">
                  <CharacterAvatar
                    avatarUrl={friend.avatarUrl}
                    displayName={friend.displayName}
                    size={44}
                  />
                  {friend.status === 'in_room' ? (
                    <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#6C151E] ring-2 ring-[#140B0D] flex items-center justify-center">
                      <Projector className="w-3 h-3 text-[#F5DABF]" />
                    </span>
                  ) : (
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full ring-2 ring-[#140B0D] ${
                        friend.status === 'online' ? 'bg-emerald-400' : 'bg-rose-500'
                      }`}
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                    {friend.status === 'in_room' && (
                      <Projector className="w-3.5 h-3.5 text-[#F5DABF] shrink-0" />
                    )}
                    <span className="truncate">{friend.displayName}</span>
                  </p>
                  <p className="text-[11px] text-white/60 truncate">@{friend.username}</p>
                  <PresenceBadge status={friend.status} roomTitle={friend.roomTitle} />
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openCreateRoomWithFriends([friend.uid]);
                  }}
                  title="Inviter à ouvrir une salle"
                  aria-label="Inviter à ouvrir une salle"
                  className="w-8 h-8 rounded-full bg-[#6C151E]/85 hover:bg-[#6C151E] text-[#F5DABF] flex items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-105"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Outgoing pending */}
      {outgoingFriendRequests.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/70 pt-1">
          <span className="font-semibold text-white/85">Demandes envoyées :</span>
          {outgoingFriendRequests.map((r) => (
            <span key={r.id} className="px-2.5 py-1 rounded-full glass-clear text-white/80">
              @{r.toUsername}
            </span>
          ))}
        </div>
      )}

      {/* Selected Friend Action Modal */}
      {selectedFriend && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setSelectedFriend(null)}
        >
          <div
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-sm p-5 sm:p-6 pb-safe space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <CharacterAvatar
                  avatarUrl={selectedFriend.avatarUrl}
                  displayName={selectedFriend.displayName}
                  size={48}
                />
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-white truncate">
                    {selectedFriend.displayName}
                  </h3>
                  <p className="text-xs text-white/65 truncate">@{selectedFriend.username}</p>
                  <div className="mt-1">
                    <PresenceBadge
                      status={selectedFriend.status}
                      roomTitle={selectedFriend.roomTitle}
                    />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFriend(null)}
                className="w-8 h-8 rounded-full hover:bg-white/10 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  const fUid = selectedFriend.uid;
                  setSelectedFriend(null);
                  openCreateRoomWithFriends([fUid]);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-[14px] bg-[#6C151E] hover:brightness-110 text-[#F5DABF] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer gold-glow"
              >
                <Plus className="w-4 h-4" />
                <span>Inviter à ouvrir une salle ensemble</span>
              </button>

              {myLiveRoom && (
                <button
                  type="button"
                  disabled={invitingUid === selectedFriend.uid}
                  onClick={() => void handleInviteActiveRoom(selectedFriend)}
                  className="w-full min-h-[42px] px-4 py-2.5 rounded-[14px] glass-clear hover:bg-white/20 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {invitingUid === selectedFriend.uid ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-[#F5DABF]" />
                  )}
                  <span className="truncate">Inviter dans « {myLiveRoom.title} »</span>
                </button>
              )}

              {selectedFriend.status === 'in_room' && selectedFriend.roomCode && (
                <button
                  type="button"
                  onClick={() => {
                    const code = selectedFriend.roomCode!;
                    setSelectedFriend(null);
                    void joinRoom(code);
                  }}
                  className="w-full min-h-[42px] px-4 py-2.5 rounded-[14px] glass-clear hover:bg-white/20 text-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Rejoindre sa salle ({selectedFriend.roomCode})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const fId = selectedFriend.friendshipId ?? selectedFriend.id;
                  setSelectedFriend(null);
                  void removeFriend(fId);
                }}
                className="w-full min-h-[38px] px-4 py-2 rounded-[14px] hover:bg-rose-500/15 text-rose-300/85 hover:text-rose-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span>Retirer des amis</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
