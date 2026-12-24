import React, { useEffect, useState } from 'react';
import { Loader2, Play, RefreshCw, Search, Tv, X } from 'lucide-react';
import { CATEGORIES } from '../i18n';
import { STREAMING_PLATFORMS, usePopcorn } from '../store/usePopcornStore';
import type { CatalogItem, StreamingPlatform } from '../types';
import { itemMatchesCategory, RoomCard, TitleModal } from './FeedView';

export function ExploreView({
  onSelectCatalogForRoom,
}: {
  onSelectCatalogForRoom: (item: CatalogItem) => void;
}) {
  const {
    t,
    rooms,
    roomsLoading,
    roomsError,
    retryLoadRooms,
    catalog,
    searchTmdbCatalog,
    searchQuery,
    setSearchQuery,
  } = usePopcorn();
  const [query, setQuery] = useState(searchQuery);
  const [remoteResults, setRemoteResults] = useState<CatalogItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [tab, setTab] = useState<'all' | 'catalog' | 'rooms'>('all');
  const [category, setCategory] = useState<string>('ALL');
  const [platform, setPlatform] = useState<'ALL' | StreamingPlatform>('ALL');
  const [selectedTitle, setSelectedTitle] = useState<CatalogItem | null>(null);

  useEffect(() => {
    setQuery(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteResults(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const items = await searchTmdbCatalog(trimmed, 'all');
      if (!cancelled) {
        setRemoteResults(items);
        setSearching(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, searchTmdbCatalog]);

  const liveRooms = rooms.filter((r) => r.status === 'live');
  const q = query.trim().toLowerCase();

  const sourceCatalog = remoteResults !== null ? remoteResults : catalog;
  const filteredCatalog = sourceCatalog.filter((item) => {
    const matchesQuery =
      remoteResults !== null ||
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.overview.toLowerCase().includes(q);
    const matchesCat = category === 'ALL' || itemMatchesCategory(item, category);
    const matchesPlatform = platform === 'ALL' || item.platform === platform;
    return matchesQuery && matchesCat && matchesPlatform;
  });

  const filteredRooms = liveRooms.filter((room) => {
    const matchesQuery =
      !q ||
      room.title.toLowerCase().includes(q) ||
      room.code.toLowerCase().includes(q) ||
      room.category.toLowerCase().includes(q) ||
      room.host_username.toLowerCase().includes(q);
    const matchesCat = category === 'ALL' || room.category === category;
    return matchesQuery && matchesCat;
  });

  return (
    <div className="w-full space-y-4 sm:space-y-6 pb-8 overflow-x-hidden">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{t.explore.title}</h1>
          <p className="text-xs sm:text-sm text-white/75 mt-1">{t.explore.subtitle}</p>
        </div>

        {/* Search Pill */}
        <div className="liquid-glass-card rounded-full px-4 py-2.5 min-h-[44px] flex items-center gap-3 w-full lg:w-[380px]">
          <Search className="w-4 h-4 text-white/75 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchQuery(e.target.value);
            }}
            placeholder={t.explore.searchPlaceholder}
            className="flex-1 min-w-0 bg-transparent text-sm text-white focus:outline-none placeholder:text-white/55"
          />
          {searching && <Loader2 className="w-4 h-4 text-[#F5DABF] animate-spin shrink-0" />}
          {query && !searching && (
            <button
              onClick={() => {
                setQuery('');
                setSearchQuery('');
              }}
              className="text-white/70 hover:text-white cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar: Tabs + Streaming Platforms + Genres */}
      <div className="liquid-glass-card rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-2 pb-0.5">
            {(
              [
                { id: 'all', label: t.explore.filterAll },
                { id: 'catalog', label: `${t.explore.filterCatalog} (${filteredCatalog.length})` },
                { id: 'rooms', label: `${t.explore.filterRooms} (${filteredRooms.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setTab(f.id)}
                className={`min-h-[38px] sm:min-h-0 px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === f.id
                    ? 'bg-[#6C151E] text-white gold-glow ring-1 ring-[#F5DABF]/45'
                    : 'glass-clear text-white/85 hover:bg-white/15'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Platform Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            <Tv className="w-3.5 h-3.5 text-[#F5DABF] shrink-0 mr-1" />
            <button
              onClick={() => setPlatform('ALL')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                platform === 'ALL'
                  ? 'bg-white text-[#1C1410]'
                  : 'bg-white/8 text-white/75 hover:bg-white/15 hover:text-white'
              }`}
            >
              Toutes
            </button>
            {STREAMING_PLATFORMS.map((p) => (
              <button
                key={p}
                onClick={() => setPlatform(p)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                  platform === p
                    ? 'bg-white text-[#1C1410]'
                    : 'bg-white/8 text-white/75 hover:bg-white/15 hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pt-1 border-t border-white/10">
          <button
            onClick={() => setCategory('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ${
              category === 'ALL'
                ? 'bg-[#6C151E] text-white'
                : 'glass-clear text-white/80 hover:bg-white/15'
            }`}
          >
            {t.common.all}
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                category === cat
                  ? 'bg-[#6C151E] text-white'
                  : 'glass-clear text-white/80 hover:bg-white/15'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Live rooms */}
      {(tab === 'all' || tab === 'rooms') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xs uppercase tracking-[0.12em] font-bold text-white/75">
              {t.explore.liveRooms}
            </h2>
            <span className="text-xs text-white/55 tabular-nums">{filteredRooms.length}</span>
          </div>
          {filteredRooms.length > 0 ? (
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
              {filteredRooms.map((room) => (
                <RoomCard key={room.id} room={room} />
              ))}
            </div>
          ) : roomsLoading && liveRooms.length === 0 ? (
            <div className="liquid-glass-card rounded-[18px] p-6 flex items-center justify-center gap-2 text-sm text-white/70">
              <Loader2 className="w-4 h-4 animate-spin text-[#F5DABF]" />
              <span>Chargement des salles…</span>
            </div>
          ) : roomsError && liveRooms.length === 0 ? (
            <div className="liquid-glass-card rounded-[18px] p-6 text-center space-y-3">
              <p className="text-sm text-[#F5DABF]">{roomsError}</p>
              <button
                type="button"
                onClick={retryLoadRooms}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Réessayer</span>
              </button>
            </div>
          ) : (
            <div className="liquid-glass-card rounded-[18px] p-6 text-center text-sm text-white/70">
              {q ? t.explore.noResults.replace('{query}', query) : t.explore.noRooms}
            </div>
          )}
        </section>
      )}

      {/* Catalog results */}
      {(tab === 'all' || tab === 'catalog') && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xs uppercase tracking-[0.12em] font-bold text-white/75">
              {t.explore.filterCatalog}
            </h2>
            <span className="text-xs text-white/55 tabular-nums">{filteredCatalog.length}</span>
          </div>
          {filteredCatalog.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
              {filteredCatalog.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedTitle(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTitle(item);
                    }
                  }}
                  className="text-left group cursor-pointer"
                >
                  <div className="relative aspect-[2/3] rounded-[16px] overflow-hidden border border-white/18 bg-gradient-to-br from-[#6C151E]/60 via-[#1E1412] to-black shadow-lg">
                    <img
                      src={item.posterUrl}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25" />

                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold tabular-nums">
                      ★ {item.rating.toFixed(1)}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCatalogForRoom(item);
                      }}
                      title={t.feed.watchTogether}
                      className="absolute bottom-2.5 right-2.5 w-9 h-9 md:w-8 md:h-8 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] opacity-95 md:opacity-0 md:group-hover:opacity-100 flex items-center justify-center shadow transition-all cursor-pointer"
                    >
                      <Play className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current ml-0.5" />
                    </button>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-white truncate">{item.title}</p>
                  <p className="text-xs text-white/65 truncate tabular-nums">
                    {item.platform ?? item.category} · {item.releaseYear}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="liquid-glass-card rounded-[18px] p-8 text-center text-sm text-white/70">
              {q ? t.explore.noResults.replace('{query}', query) : 'Aucun titre dans cette sélection.'}
            </div>
          )}
        </section>
      )}

      <TitleModal
        item={selectedTitle}
        onClose={() => setSelectedTitle(null)}
        onWatchTogether={(item) => {
          setSelectedTitle(null);
          onSelectCatalogForRoom(item);
        }}
      />
    </div>
  );
}
