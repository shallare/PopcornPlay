import React, { useState } from 'react';
import { Cloud, Eraser, Film, FolderOpen, Play, Plus, Trash2, Users } from 'lucide-react';
import { planStorageQuotaBytes } from '../i18n';
import { usePopcorn } from '../store/usePopcornStore';
import { formatTime } from './Brand';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} Go`;
}

export function LibraryView() {
  const {
    t,
    profile,
    rooms,
    mediaFiles,
    continueWatching,
    setActiveTab,
    openRoom,
    resumeWatching,
    deleteRoom,
    clearEndedRooms,
    clearContinueWatching,
    deleteMediaFile,
  } = usePopcorn();
  const [filter, setFilter] = useState<'all' | 'live' | 'ended'>('all');

  const myRooms = rooms.filter((r) => r.status !== 'scheduled');
  const shownRooms = myRooms.filter((r) =>
    filter === 'all' ? true : filter === 'live' ? r.status === 'live' : r.status === 'ended'
  );
  const endedCount = myRooms.filter((r) => r.status === 'ended').length;

  const hostedCount = rooms.filter((r) => r.host_id === profile?.id).length;
  const viewerCount = rooms.reduce((acc, r) => acc + Math.max(0, r.members.length - 1), 0);
  const usedBytes = mediaFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
  const quotaBytes = planStorageQuotaBytes(profile?.plan ?? 'free');
  const ratio = Math.min(100, Math.max(2, Math.round((usedBytes / quotaBytes) * 100)));

  return (
    <div className="space-y-7 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{t.library.title}</h1>
          <p className="text-sm text-white/75 mt-1">{t.library.subtitle}</p>
        </div>
        <button
          onClick={() => setActiveTab('create')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold shadow transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t.nav.create}</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
        <div className="liquid-glass-card rounded-[18px] sm:rounded-[20px] p-3 sm:p-4 flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-2 sm:gap-3.5">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
            <Film className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums">{hostedCount}</p>
            <p className="text-[11px] sm:text-xs text-white/65 leading-tight">{t.library.statsHosted}</p>
          </div>
        </div>
        <div className="liquid-glass-card rounded-[18px] sm:rounded-[20px] p-3 sm:p-4 flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-2 sm:gap-3.5">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums">{viewerCount}</p>
            <p className="text-[11px] sm:text-xs text-white/65 leading-tight">{t.library.statsViewers}</p>
          </div>
        </div>
        <div className="liquid-glass-card rounded-[18px] sm:rounded-[20px] p-3 sm:p-4 flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-2 sm:gap-3.5">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
            <FolderOpen className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums">{mediaFiles.length}</p>
            <p className="text-[11px] sm:text-xs text-white/65 leading-tight">{t.library.statsFiles}</p>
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
                    <button
                      onClick={() => deleteRoom(r.id)}
                      className="w-8 h-8 rounded-full hover:bg-[#E0745E]/20 text-[#E0745E] flex items-center justify-center cursor-pointer shrink-0"
                      aria-label={t.common.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
