import React, { useState } from 'react';
import { Bell, Bookmark, Calendar, Check, Cloud, Eraser, Film, FolderOpen, Loader2, Play, Plus, Power, Share2, Trash2, Users } from 'lucide-react';
import { planStorageQuotaBytes } from '../i18n';
import { usePopcorn } from '../store/usePopcornStore';
import type { CatalogItem } from '../types';
import { formatTime } from './Brand';
import { shareWatchlistLink } from './SharedWatchlistModal';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} Go`;
}

export function LibraryView({
  onSelectCatalogForRoom,
}: {
  onSelectCatalogForRoom?: (item: CatalogItem) => void;
}) {
  const {
    t,
    profile,
    effectivePlan,
    isAdmin,
    rooms,
    mediaFiles,
    myListItems,
    continueWatching,
    setActiveTab,
    openRoom,
    resumeWatching,
    endRoom,
    deleteRoom,
    clearEndedRooms,
    clearContinueWatching,
    deleteMediaFile,
    schedulePremiere,
    startScheduledRoom,
    toggleWatchlist,
    buildShareListUrl,
  } = usePopcorn();
  const [filter, setFilter] = useState<'all' | 'live' | 'ended'>('all');
  const [closingRoomId, setClosingRoomId] = useState<string | null>(null);
  const [roomActionError, setRoomActionError] = useState<string | null>(null);
  const [copiedList, setCopiedList] = useState(false);
  const [premOpen, setPremOpen] = useState(false);
  const [premTitle, setPremTitle] = useState('');
  const [premCategory, setPremCategory] = useState('Animés All-Time');
  const [premHoursAhead, setPremHoursAhead] = useState(2);
  const [remindedIds, setRemindedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('popcornplay_reminders_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const toggleReminder = (roomId: string) => {
    setRemindedIds((prev) => {
      const next = prev.includes(roomId) ? prev.filter((x) => x !== roomId) : [...prev, roomId];
      try {
        localStorage.setItem('popcornplay_reminders_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const scheduledRooms = rooms.filter((r) => r.status === 'scheduled');
  const myRooms = rooms.filter((r) => r.status !== 'scheduled');
  const shownRooms = myRooms.filter((r) =>
    filter === 'all' ? true : filter === 'live' ? r.status === 'live' : r.status === 'ended'
  );
  const endedCount = myRooms.filter((r) => r.status === 'ended').length;

  const hostedCount = rooms.filter((r) => r.host_id === profile?.id).length;
  const viewerCount = rooms.reduce((acc, r) => acc + Math.max(0, r.members.length - 1), 0);
  const usedBytes = mediaFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
  const quotaBytes = planStorageQuotaBytes(effectivePlan);
  const ratio = Math.min(100, Math.max(2, Math.round((usedBytes / quotaBytes) * 100)));

  return (
    <div className="w-full space-y-5 sm:space-y-7 pb-8 overflow-x-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{t.library.title}</h1>
          <p className="text-xs sm:text-sm text-white/75 mt-1">{t.library.subtitle}</p>
        </div>
        <button
          onClick={() => setActiveTab('create')}
          className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold shadow transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t.nav.create}</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
        <div className="liquid-glass-card rounded-[16px] sm:rounded-[20px] p-2.5 sm:p-4 flex flex-col sm:flex-row items-center text-center sm:text-left gap-1.5 sm:gap-3.5 min-w-0">
          <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
            <Film className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 w-full">
            <p className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums">{hostedCount}</p>
            <p className="text-[10px] sm:text-xs text-white/65 leading-tight truncate">{t.library.statsHosted}</p>
          </div>
        </div>
        <div className="liquid-glass-card rounded-[16px] sm:rounded-[20px] p-2.5 sm:p-4 flex flex-col sm:flex-row items-center text-center sm:text-left gap-1.5 sm:gap-3.5 min-w-0">
          <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 w-full">
            <p className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums">{viewerCount}</p>
            <p className="text-[10px] sm:text-xs text-white/65 leading-tight truncate">{t.library.statsViewers}</p>
          </div>
        </div>
        <div className="liquid-glass-card rounded-[16px] sm:rounded-[20px] p-2.5 sm:p-4 flex flex-col sm:flex-row items-center text-center sm:text-left gap-1.5 sm:gap-3.5 min-w-0">
          <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
            <FolderOpen className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 w-full">
            <p className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums">{mediaFiles.length}</p>
            <p className="text-[10px] sm:text-xs text-white/65 leading-tight truncate">{t.library.statsFiles}</p>
          </div>
        </div>
      </div>

      {/* Temporary storage */}
      <div className="liquid-glass-card rounded-[22px] p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#6C151E]/75 text-[#F5DABF] flex items-center justify-center shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display font-bold text-base text-white">{t.library.storageTitle}</h3>
            <p className="text-xs text-white/70">
              {t.library.storageDesc
                .replace('{used}', formatBytes(usedBytes))
                .replace('{quota}', formatBytes(quotaBytes))}
            </p>
          </div>
        </div>
        <div className="h-2 rounded-full bg-black/35 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#6C151E] to-[#F5DABF] rounded-full transition-all"
            style={{ width: `${ratio}%` }}
          />
        </div>

        {mediaFiles.length > 0 ? (
          <div className="divide-y divide-white/10">
            {mediaFiles.map((f) => (
              <div key={f.id} className="py-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-black/45 text-[#F5DABF] flex items-center justify-center">
                  <Play className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{f.originalName}</p>
                  <p className="text-xs text-white/60 tabular-nums">{formatBytes(f.sizeBytes)}</p>
                </div>
                <button
                  onClick={() => deleteMediaFile(f.id)}
                  className="p-2 rounded-full hover:bg-[#E0745E]/20 text-[#E0745E] cursor-pointer"
                  aria-label={t.common.delete}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-white/65">{t.library.filesEmpty}</p>
        )}
      </div>

      {/* Continue Watching */}
      {continueWatching.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/75">
              {t.library.continueWatching}
            </h2>
            <button
              onClick={clearContinueWatching}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/65 hover:text-white cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Tout effacer</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {continueWatching.map((cw) => (
              <button
                key={cw.id}
                onClick={() => resumeWatching(cw)}
                className="liquid-glass-card rounded-[16px] overflow-hidden text-left group cursor-pointer transition-transform hover:-translate-y-0.5"
              >
                <div className="relative aspect-[2/3] bg-black/50">
                  <img
                    src={cw.posterUrl}
                    alt={cw.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <span className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-white text-[#1C1410] flex items-center justify-center shadow">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </span>
                  <div className="absolute bottom-0 inset-x-0 h-1 bg-black/60">
                    <div
                      className="h-full bg-[#F5DABF]"
                      style={{ width: `${Math.round(cw.progressRatio * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="p-2.5 space-y-0.5">
                  <p className="text-xs font-bold text-white truncate">{cw.title}</p>
                  <p className="text-[11px] text-white/65 tabular-nums truncate">
                    {formatTime(cw.position)} · {cw.visibility === 'private' ? t.common.private : t.common.public}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Ma liste (Saved Movies & Series + Share with Friends) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/75 flex items-center gap-1.5">
            <Bookmark className="w-4 h-4 text-[#F5DABF]" />
            <span>{t.feed.myList} ({myListItems.length})</span>
          </h2>
          {myListItems.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                const url = buildShareListUrl();
                await shareWatchlistLink(url, profile?.display_name);
                setCopiedList(true);
                window.setTimeout(() => setCopiedList(false), 2200);
              }}
              className="px-3.5 py-1.5 rounded-full bg-[#6C151E] hover:bg-[#8A1A26] text-[#F5DABF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedList ? <Check className="w-3.5 h-3.5 text-[#5BC98A]" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedList ? 'Lien copié !' : 'Partager ma liste'}</span>
            </button>
          )}
        </div>

        {myListItems.length === 0 ? (
          <div className="liquid-glass-card rounded-[20px] p-6 text-center space-y-2">
            <p className="text-sm text-white/75">
              Aucun film ou série dans votre liste pour le moment.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className="px-4 py-2 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold cursor-pointer"
            >
              Rechercher un titre
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {myListItems.map((item) => (
              <div
                key={item.id}
                className="group relative rounded-[16px] overflow-hidden liquid-glass-card flex flex-col"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-black/40">
                  <img
                    src={item.posterUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent flex flex-col justify-end p-2 gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    {onSelectCatalogForRoom && (
                      <button
                        type="button"
                        onClick={() => onSelectCatalogForRoom(item)}
                        className="w-full py-1.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Regarder</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void toggleWatchlist(item)}
                      className="w-full py-1.5 rounded-full bg-black/65 hover:bg-red-600/80 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Retirer</span>
                    </button>
                  </div>
                </div>
                <div className="p-2.5">
                  <p className="text-xs font-bold text-white truncate">{item.title}</p>
                  <p className="text-[10px] text-white/60 tabular-nums truncate">
                    {item.contentType === 'tv' ? 'Série' : 'Film'} · {item.releaseYear}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Scheduled Public Premieres */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/75 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#F5DABF]" />
            <span>Agenda des séances publiques ({scheduledRooms.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => setPremOpen((v) => !v)}
            className="px-3 py-1.5 rounded-full glass-clear text-xs font-semibold text-[#F5DABF] hover:bg-white/15 cursor-pointer"
          >
            {premOpen ? 'Annuler' : '+ Programmer une séance'}
          </button>
        </div>

        {premOpen && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!premTitle.trim()) return;
              await schedulePremiere({
                title: premTitle,
                category: premCategory,
                scheduledAtIso: new Date(Date.now() + premHoursAhead * 3600_000).toISOString(),
              });
              setPremTitle('');
              setPremOpen(false);
            }}
            className="liquid-glass-card rounded-[20px] p-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
          >
            <input
              required
              value={premTitle}
              onChange={(e) => setPremTitle(e.target.value)}
              placeholder="Titre de la séance (ex : Soirée One Piece)"
              className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-black/35 border border-white/20 text-xs text-white focus:outline-none focus:border-[#F5DABF]"
            />
            <select
              value={premCategory}
              onChange={(e) => setPremCategory(e.target.value)}
              className="px-3 py-2 rounded-full bg-black/35 border border-white/20 text-xs text-white"
            >
              <option value="Animés All-Time">Animés All-Time</option>
              <option value="Action">Action</option>
              <option value="Comédie">Comédie</option>
              <option value="Drame">Drame</option>
              <option value="Science-Fiction">Science-Fiction</option>
            </select>
            <select
              value={premHoursAhead}
              onChange={(e) => setPremHoursAhead(Number(e.target.value))}
              className="px-3 py-2 rounded-full bg-black/35 border border-white/20 text-xs text-white"
            >
              <option value={1}>Dans 1h</option>
              <option value={2}>Dans 2h</option>
              <option value={6}>Ce soir (+6h)</option>
              <option value={24}>Demain (+24h)</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-[#F5DABF] text-[#1C1410] hover:bg-white text-xs font-bold cursor-pointer shrink-0"
            >
              Publier
            </button>
          </form>
        )}

        {scheduledRooms.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {scheduledRooms.map((sr) => {
              const reminded = remindedIds.includes(sr.id);
              const isHostOrAdmin = isAdmin || sr.host_id === profile?.id;
              return (
                <div key={sr.id} className="liquid-glass-card rounded-[18px] p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{sr.title}</p>
                    <p className="text-[11px] text-[#F5DABF] truncate">
                      {sr.scheduled_at
                        ? new Date(sr.scheduled_at).toLocaleString('fr-FR', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Bientôt'}{' '}
                      · @{sr.host_username}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleReminder(sr.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        reminded
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{reminded ? 'Rappel actif' : 'M’avertir'}</span>
                    </button>
                    {isHostOrAdmin && (
                      <button
                        type="button"
                        onClick={() => void startScheduledRoom(sr.id)}
                        className="px-3 py-1.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold cursor-pointer"
                      >
                        Lancer
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sessions History */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/75">
            {t.library.sessionsHistory}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {endedCount > 0 && (
              <button
                onClick={clearEndedRooms}
                className="px-3 py-1 rounded-full glass-clear text-xs font-semibold text-white/75 hover:text-white cursor-pointer"
              >
                Purger terminées ({endedCount})
              </button>
            )}
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'all', label: t.library.filterAll },
                  { id: 'live', label: t.library.filterLive },
                  { id: 'ended', label: t.library.filterEnded },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                    filter === f.id
                      ? 'bg-[#6C151E] text-white'
                      : 'glass-clear text-white/80 hover:bg-white/15'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {roomActionError && (
          <div className="rounded-2xl bg-[#E0745E]/18 border border-[#E0745E]/45 px-3.5 py-2.5 text-xs text-[#FCD5CE]">
            {roomActionError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {shownRooms.length === 0 ? (
            <div className="md:col-span-2 liquid-glass-card rounded-[18px] p-8 text-center text-sm text-white/70">
              {t.library.emptyHistory}
            </div>
          ) : (
            shownRooms.map((r) => {
              const live = r.status === 'live';
              return (
                <div
                  key={r.id}
                  className={`liquid-glass-card rounded-[18px] p-3.5 sm:p-4 flex flex-wrap sm:flex-nowrap items-center gap-3 ${
                    live ? 'ring-1 ring-[#F5DABF]/35' : ''
                  }`}
                >
                  <div className="w-14 h-12 rounded-xl overflow-hidden bg-black/50 flex items-center justify-center shrink-0">
                    {r.poster_url ? (
                      <img
                        src={r.poster_url}
                        alt={r.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Film className="w-5 h-5 text-white" />
                    )}
                  </div>
                  <div className="flex-1 min-w-[140px]">
                    <h4 className="font-bold text-sm text-white truncate">
                      {r.title}
                      {r.season != null ? ` · S${r.season}E${r.episode ?? 1}` : ''}
                    </h4>
                    <p className="text-xs text-white/65 truncate">
                      {r.category} · {r.visibility === 'private' ? t.common.private : t.common.public} · {r.code}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 ml-auto shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                        live ? 'bg-[#6C151E] text-white' : 'bg-white/10 text-white/65'
                      }`}
                    >
                      {live ? t.common.live : 'Terminée'}
                    </span>
                    {live && (
                      <button
                        onClick={() => openRoom(r.code)}
                        className="px-3.5 py-1.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold cursor-pointer shrink-0"
                      >
                        {t.library.rejoin}
                      </button>
                    )}
                    {live && (isAdmin || r.host_id === profile?.id) && (
                      <button
                        disabled={closingRoomId === r.id}
                        onClick={async () => {
                          setRoomActionError(null);
                          setClosingRoomId(r.id);
                          try {
                            const res = await endRoom(r.id);
                            if (!res.ok) {
                              setRoomActionError(res.error || 'Impossible de fermer la salle.');
                            }
                          } finally {
                            setClosingRoomId((cur) => (cur === r.id ? null : cur));
                          }
                        }}
                        className="w-8 h-8 rounded-full hover:bg-[#E0745E]/20 text-[#F5DABF] hover:text-[#E0745E] flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-60"
                        title="Fermer la salle"
                        aria-label="Fermer la salle"
                      >
                        {closingRoomId === r.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Power className="w-4 h-4" />
                        )}
                      </button>
                    )}
                    {(isAdmin || r.host_id === profile?.id) && (
                      <button
                        onClick={() => deleteRoom(r.id)}
                        className="w-8 h-8 rounded-full hover:bg-[#E0745E]/20 text-[#E0745E] flex items-center justify-center cursor-pointer shrink-0"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
