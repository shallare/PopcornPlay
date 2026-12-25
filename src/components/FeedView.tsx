import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Loader2,
  MoreHorizontal,
  Play,
  Power,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Star,
  Trash2,
  Tv,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatTime } from './Brand';
import { CharacterAvatar } from './CharacterAvatar';
import { STREAMING_PLATFORMS, usePopcorn } from '../store/usePopcornStore';
import type { CatalogItem, Room } from '../types';
import { shareWatchlistLink } from './SharedWatchlistModal';

function resolvePlatform(item: CatalogItem, idx: number) {
  return item.platform ?? STREAMING_PLATFORMS[idx % STREAMING_PLATFORMS.length];
}

const JAPANESE_ANIME_TAGS = new Set([
  'Animation Japonaise',
  'Animés All-Time',
  'Shōnen',
  'Isekai',
  'Seinen',
  'Films Animés',
]);

const WESTERN_CARTOON_TAGS = new Set([
  'Comics & Super-Héros',
  'Dessins Animés Adultes',
  'Dessins Animés & Famille',
]);

function isJapaneseOrigin(item: CatalogItem): boolean {
  return item.originalLanguage === 'ja' || Boolean(item.originCountry?.includes('JP'));
}

function isAnimationItem(item: CatalogItem): boolean {
  const genres = item.genres ?? [];
  return (
    item.category === 'Animation' ||
    JAPANESE_ANIME_TAGS.has(item.category) ||
    WESTERN_CARTOON_TAGS.has(item.category) ||
    Boolean(item.genreIds?.includes(16)) ||
    genres.some((g) => g === 'Animation' || JAPANESE_ANIME_TAGS.has(g) || WESTERN_CARTOON_TAGS.has(g))
  );
}

export function itemMatchesCategory(item: CatalogItem, targetCat: string): boolean {
  const genres = item.genres ?? [];
  if (targetCat === 'Séries Incontournables' || targetCat === 'Série') {
    return (
      !isAnimationItem(item) &&
      (item.contentType === 'tv' ||
        item.category === 'Série' ||
        genres.includes('Série') ||
        genres.includes('Séries Cultes') ||
        genres.includes('Séries Tendances'))
    );
  }
  if (targetCat === 'Interdit -18 ans') {
    return (
      Boolean(item.adult) ||
      item.category === 'Interdit -18 ans' ||
      genres.includes('Interdit -18 ans')
    );
  }
  if (targetCat === 'Animation Japonaise') {
    return (
      isAnimationItem(item) &&
      (isJapaneseOrigin(item) ||
        JAPANESE_ANIME_TAGS.has(item.category) ||
        genres.some((g) => JAPANESE_ANIME_TAGS.has(g)))
    );
  }
  if (targetCat === 'Dessins Animés') {
    return (
      isAnimationItem(item) &&
      !isJapaneseOrigin(item) &&
      (item.category === 'Animation' ||
        WESTERN_CARTOON_TAGS.has(item.category) ||
        genres.some((g) => g === 'Animation' || WESTERN_CARTOON_TAGS.has(g)))
    );
  }
  if (targetCat === 'Animation') {
    return isAnimationItem(item);
  }
  if (targetCat === 'Films Animés') {
    return (
      item.category === 'Films Animés' ||
      genres.includes('Films Animés') ||
      (item.contentType === 'movie' && isAnimationItem(item) && isJapaneseOrigin(item))
    );
  }
  return item.category === targetCat || genres.includes(targetCat);
}

const HOME_CATEGORY_FILTERS = [
  'Tout',
  'Séries Incontournables',
  'Action',
  'Science-Fiction',
  'Horreur',
  'Thriller & Mystère',
  'Animés All-Time',
  'Shōnen',
  'Isekai',
  'Seinen',
  'Comics & Super-Héros',
  'Dessins Animés & Famille',
  'Inspiration Historique',
  'K-Drama',
  'Interdit -18 ans',
  'Aventure & Fantastique',
  'Drame',
  'Crime & Enquêtes',
  'Comédie',
  'Romance',
  'Famille',
  'Documentaire',
  'Western',
  'Musique',
] as const;

const SERIES_CATEGORY_FILTERS = [
  'Tout',
  'Séries Cultes',
  'Action',
  'Science-Fiction',
  'Crime & Enquêtes',
  'Thriller & Mystère',
  'Drame',
  'Comédie',
  'K-Drama',
  'Horreur',
  'Inspiration Historique',
  'Documentaire',
] as const;

const ANIMATION_CATEGORY_FILTERS = [
  'Tout',
  'Animés All-Time',
  'Shōnen',
  'Isekai',
  'Seinen',
  'Films Animés',
  'Comics & Super-Héros',
  'Dessins Animés Adultes',
  'Dessins Animés & Famille',
] as const;

export function RoomCard({ room }: { room: Room }) {
  const { t, profile, isAdmin, joinRoom, requestedRoomIds, requestPrivateAccess } = usePopcorn();
  const seated = room.members.filter((m) => m.status === 'seated');
  const isPrivate = !isAdmin && room.visibility === 'private' && room.host_id !== profile?.id;
  const isRequested = requestedRoomIds.includes(room.id);

  return (
    <div className="liquid-glass-card rounded-[18px] overflow-hidden w-[min(272px,78vw)] sm:w-[295px] shrink-0 flex flex-col group transition-transform duration-200 hover:-translate-y-0.5">
      <div className="relative h-36 bg-black/50 overflow-hidden">
        {room.poster_url ? (
          <img
            src={room.poster_url}
            alt={room.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
              isPrivate ? 'blur-sm brightness-50' : ''
            }`}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#6C151E]/55 to-black" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />

        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#6C151E]/90 text-white shadow">
            {t.common.live}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 text-white tabular-nums">
            {room.visibility === 'private' && <Lock className="w-3 h-3" />}
            <Users className="w-3 h-3" />
            {seated.length}/{room.capacity}
          </span>
        </div>

        <div className="absolute bottom-2.5 left-3 right-3 text-white">
          <div className="flex items-center gap-1.5 text-[11px] text-white/80 mb-0.5">
            <span>{room.category}</span>
            {room.season != null && room.episode != null && (
              <span>· S{room.season}E{room.episode}</span>
            )}
          </div>
          <h3 className="font-display font-bold text-sm truncate text-white">{room.title}</h3>
        </div>
      </div>

      <div className="p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex -space-x-2">
            {seated.slice(0, 3).map((m) => (
              <div key={m.user_id} title={m.profile.display_name}>
                <CharacterAvatar
                  avatarUrl={m.profile.avatar_url}
                  displayName={m.profile.display_name}
                  size={24}
                  className="ring-2 ring-black/60"
                />
              </div>
            ))}
          </div>
          <span className="text-xs text-white/75 truncate">@{room.host_username}</span>
        </div>

        {isPrivate ? (
          <button
            onClick={() => requestPrivateAccess(room.id)}
            disabled={isRequested}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
              isRequested
                ? 'bg-white/10 text-white/50 cursor-default'
                : 'glass-tinted text-white hover:bg-[#6C151E]'
            }`}
          >
            {isRequested ? t.feed.requestSent : t.feed.requestJoin}
          </button>
        ) : (
          <button
            onClick={() => joinRoom(room.code)}
            className="px-3.5 py-1.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold transition-all shrink-0 cursor-pointer"
          >
            {t.feed.joinRoom}
          </button>
        )}
      </div>
    </div>
  );
}

export function TitleModal({
  item,
  onClose,
  onWatchTogether,
}: {
  item: CatalogItem | null;
  onClose: () => void;
  onWatchTogether: (item: CatalogItem) => void;
}) {
  const { t, catalog, watchlistIds, toggleWatchlist, fetchTmdbDetails } = usePopcorn();
  const [activeItem, setActiveItem] = useState<CatalogItem | null>(item);
  const [trailerStarted, setTrailerStarted] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    setActiveItem(item);
    setTrailerStarted(false);
    setMuted(true);
  }, [item]);

  // Fetch enriched TMDB details (director, writers/authors, cast, youtubeKey) when activeItem opens/changes
  useEffect(() => {
    if (!activeItem) return;
    let cancelled = false;
    fetchTmdbDetails(activeItem).then((enriched) => {
      if (!cancelled) {
        setActiveItem(enriched);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeItem?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-start trailer 3 seconds after image appears (Netflix-style)
  useEffect(() => {
    if (!activeItem) return;
    setTrailerStarted(false);
    const timer = window.setTimeout(() => {
      setTrailerStarted(true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [activeItem?.id]);

  if (!activeItem) return null;

  const saved = watchlistIds.includes(activeItem.id);
  const platformName = activeItem.platform ?? resolvePlatform(activeItem, 0);
  const writersText =
    activeItem.writers && activeItem.writers.length > 0
      ? activeItem.writers.join(', ')
      : activeItem.director;

  const activeGenresList = Array.from(
    new Set([activeItem.category, ...(activeItem.genres ?? [])].filter(Boolean))
  );
  const activeGenreIdSet = new Set(activeItem.genreIds ?? []);
  const activeIsAnim = itemMatchesCategory(activeItem, 'Animation');
  const activeIsJaAnim = itemMatchesCategory(activeItem, 'Animation Japonaise');

  // Similar titles strictly matched by genre/category & animation parity (NOT streaming platform)
  const combinedPoolMap = new Map<string, CatalogItem>();
  for (const sim of activeItem.similarItems ?? []) {
    if (sim.id !== activeItem.id) combinedPoolMap.set(sim.id, sim);
  }
  for (const c of catalog) {
    if (c.id !== activeItem.id && !combinedPoolMap.has(c.id)) {
      combinedPoolMap.set(c.id, c);
    }
  }

  const normalizedActiveTitle = activeItem.title.trim().toLowerCase();
  const scoredSimilar = Array.from(combinedPoolMap.values())
    .filter((c) => c.title.trim().toLowerCase() !== normalizedActiveTitle)
    .map((c) => {
      const cGenres = Array.from(new Set([c.category, ...(c.genres ?? [])].filter(Boolean)));
      const cGenreIds = c.genreIds ?? [];
      const sharedNamedGenres = cGenres.filter((g) => activeGenresList.includes(g)).length;
      const sharedGenreIds = cGenreIds.filter((gid) => activeGenreIdSet.has(gid)).length;
      const cIsAnim = itemMatchesCategory(c, 'Animation');
      const cIsJaAnim = itemMatchesCategory(c, 'Animation Japonaise');

      let score = 0;
      if (c.category === activeItem.category) score += 12;
      score += sharedNamedGenres * 9;
      score += sharedGenreIds * 7;
      if (activeItem.similarItems?.some((s) => s.id === c.id)) score += 10;

      if (activeIsAnim) {
        score += cIsAnim ? 10 : -18;
      } else if (cIsAnim) {
        score -= 8;
      }
      if (activeIsJaAnim && cIsJaAnim) {
        score += 10;
      }
      if (c.contentType === activeItem.contentType) {
        score += 2;
      }
      return { item: c, score };
    })
    .sort((a, b) => b.score - a.score);

  const strictSimilar = scoredSimilar.filter((s) => s.score >= 8).map((s) => s.item);
  const similarItems = (
    strictSimilar.length > 0
      ? strictSimilar
      : scoredSimilar.filter((s) => s.item.contentType === activeItem.contentType).map((s) => s.item)
  ).slice(0, 10);

  const youtubeSrc = activeItem.youtubeKey
    ? `https://www.youtube.com/embed/${activeItem.youtubeKey}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&modestbranding=1&rel=0&playsinline=1`
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-3xl max-h-[90dvh] overflow-y-auto overflow-x-hidden no-scrollbar bg-[#141110]/92 shadow-[0_32px_90px_rgba(0,0,0,0.65)] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Netflix-Style 16:9 Trailer Hero (Backdrop -> Trailer after 3s) */}
        <div className="relative aspect-video w-full bg-black overflow-hidden">
          {/* Backdrop image (stays visible for 3s, fades smoothly when trailer starts) */}
          <img
            src={activeItem.backdropUrl}
            alt={activeItem.title}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
              trailerStarted ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          />
          <img
            src={activeItem.posterUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className={`absolute right-0 top-0 h-full w-1/2 object-cover opacity-35 mix-blend-lighten pointer-events-none transition-opacity duration-700 ${
              trailerStarted ? 'opacity-0' : 'opacity-35'
            }`}
          />

          {/* Auto-playing Trailer after 3s */}
          {trailerStarted && (
            youtubeSrc ? (
              <iframe
                key={`${activeItem.id}-${muted ? 'm' : 'u'}`}
                src={youtubeSrc}
                title={activeItem.title}
                className="absolute inset-0 w-full h-[120%] -top-[10%] border-0 pointer-events-none"
                allow="autoplay; encrypted-media; picture-in-picture"
              />
            ) : (
              <video
                key={activeItem.id}
                src={activeItem.sampleStreamUrl}
                autoPlay
                muted={muted}
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover"
              />
            )
          )}

          {/* Netflix bottom fade scrim */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#141110] via-black/35 to-black/25 pointer-events-none" />

          {/* Top-right Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 sm:top-3.5 sm:right-3.5 z-20 w-9 h-9 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-4.5 h-4.5" />
          </button>

          {/* Mobile Mute button inside 16:9 trailer */}
          <button
            onClick={() => setMuted((m) => !m)}
            className="sm:hidden absolute bottom-3 right-3 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-black/85 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label={muted ? 'Activer le son' : 'Couper le son'}
            title={muted ? 'Activer le son' : 'Couper le son'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Desktop/Tablet Bottom-left Title & Primary Actions + Bottom-right Mute toggle */}
          <div className="hidden sm:flex absolute bottom-5 left-5 right-5 z-20 items-end justify-between gap-4">
            <div className="space-y-3 max-w-xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-white/85">
                <span className="px-2.5 py-0.5 rounded-full bg-[#6C151E] text-white text-[10px] font-bold">
                  {platformName}
                </span>
                <span>{activeItem.contentType === 'movie' ? t.common.movie : t.common.series}</span>
                <span>·</span>
                <span className="tabular-nums">{activeItem.releaseYear}</span>
                {trailerStarted && (
                  <span className="text-[11px] text-[#F5DABF]">· {t.auth.trailerPlaying}</span>
                )}
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                {activeItem.title}
              </h2>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => onWatchTogether(activeItem)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{t.feed.watchTogether}</span>
                </button>

                <button
                  onClick={() => toggleWatchlist(activeItem)}
                  className={`px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 backdrop-blur-md border border-white/20 transition-colors cursor-pointer ${
                    saved ? 'bg-[#6C151E] text-white' : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {saved ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  <span>{t.feed.myList}</span>
                </button>
              </div>
            </div>

            <button
              onClick={() => setMuted((m) => !m)}
              className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 border border-white/25 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              aria-label={muted ? 'Activer le son' : 'Couper le son'}
              title={muted ? 'Activer le son' : 'Couper le son'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Title & Primary Actions directly below 16:9 trailer */}
        <div className="sm:hidden px-4 pt-3.5 pb-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/85">
            <span className="px-2.5 py-0.5 rounded-full bg-[#6C151E] text-white text-[10px] font-bold">
              {platformName}
            </span>
            <span>{activeItem.contentType === 'movie' ? t.common.movie : t.common.series}</span>
            <span>·</span>
            <span className="tabular-nums">{activeItem.releaseYear}</span>
            {trailerStarted && (
              <span className="text-[11px] text-[#F5DABF]">· {t.auth.trailerPlaying}</span>
            )}
          </div>

          <h2 className="font-display text-xl font-bold text-white leading-tight">
            {activeItem.title}
          </h2>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onWatchTogether(activeItem)}
              className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] font-bold text-xs transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{t.feed.watchTogether}</span>
            </button>

            <button
              onClick={() => toggleWatchlist(activeItem)}
              className={`min-h-[42px] px-4 py-2.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 backdrop-blur-md border border-white/20 transition-colors cursor-pointer shrink-0 ${
                saved ? 'bg-[#6C151E] text-white' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {saved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span>{t.feed.myList}</span>
            </button>
          </div>
        </div>

        {/* Middle Netflix 2-Column Info Section */}
        <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-[1.5fr_1fr] gap-4 sm:gap-5">
            {/* Description & key metadata */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-white/80 tabular-nums">
                <span className="text-[#5BC98A] font-bold">Recommandé à {Math.round(activeItem.rating * 10)}%</span>
                <span>· {activeItem.releaseYear}</span>
                <span>
                  · {activeItem.seasonsCount
                    ? `${activeItem.seasonsCount} saison${activeItem.seasonsCount > 1 ? 's' : ''}`
                    : `${activeItem.runtimeMinutes} min`}
                </span>
                <span className="inline-flex items-center gap-1 text-white">
                  <Star className="w-3.5 h-3.5 fill-[#F5DABF] text-[#F5DABF]" />
                  {activeItem.rating.toFixed(1)}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-white/85 leading-relaxed">{activeItem.overview}</p>

              <div className="pt-1 flex items-center gap-2 text-xs text-white/80">
                <Tv className="w-4 h-4 text-[#F5DABF]" />
                <span>Disponible sur</span>
                <span className="font-bold text-white">{platformName}</span>
              </div>
            </div>

            {/* Structured Credits & Metadata Grid */}
            <div className="liquid-glass-card rounded-[16px] p-3.5 grid grid-cols-[88px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-xs items-baseline content-start">
              <span className="text-white/55 font-medium">Réalisation :</span>
              <span dir="auto" className="font-semibold text-white leading-snug break-words">
                {activeItem.director}
              </span>

              <span className="text-white/55 font-medium">Auteurs :</span>
              <span dir="auto" className="font-semibold text-white leading-snug break-words">
                {writersText}
              </span>

              <span className="text-white/55 font-medium">Distribution :</span>
              <span dir="auto" className="font-semibold text-white leading-snug break-words">
                {activeItem.cast.length > 0 ? activeItem.cast.join(', ') : 'Distribution internationale'}
              </span>

              <span className="text-white/55 font-medium">Catégorie :</span>
              <span className="font-semibold text-white leading-snug break-words">
                {activeGenresList.slice(0, 3).join(' · ')}
              </span>

              <span className="text-white/55 font-medium">Plateforme :</span>
              <span className="font-semibold text-[#F5DABF] leading-snug">
                {platformName}
              </span>
            </div>
          </div>

          {/* Bottom Section: Single horizontal X-scrollable row for Titres similaires */}
          {similarItems.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-white/12">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-white">
                  Titres similaires
                </h3>
                <span className="text-[11px] text-white/55">
                  {activeItem.category}
                </span>
              </div>
              <div className="flex flex-nowrap gap-3 overflow-x-auto no-scrollbar pb-1.5">
                {similarItems.map((sim, idx) => (
                  <div
                    key={sim.id}
                    onClick={() => setActiveItem(sim)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveItem(sim);
                      }
                    }}
                    className="liquid-glass-card rounded-[16px] overflow-hidden text-left group cursor-pointer flex flex-col w-[195px] sm:w-[215px] shrink-0"
                  >
                    <div className="relative aspect-video bg-black overflow-hidden">
                      <img
                        src={sim.backdropUrl}
                        alt={sim.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <img
                        src={sim.posterUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="absolute right-0 top-0 h-full w-1/2 object-cover opacity-35 mix-blend-lighten pointer-events-none"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-bold tabular-nums">
                        ★ {sim.rating.toFixed(1)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onWatchTogether(sim);
                        }}
                        aria-label={t.feed.watchTogether}
                        className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] flex items-center justify-center shadow transition-transform group-hover:scale-105 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      </button>
                    </div>

                    <div className="p-3 space-y-1 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] text-white/65 tabular-nums">
                        <span className="truncate">{sim.releaseYear} · {resolvePlatform(sim, idx)}</span>
                        <span className="truncate text-[#F5DABF]">{sim.category}</span>
                      </div>
                      <h4 className="font-display font-bold text-xs text-white truncate">
                        {sim.title}
                      </h4>
                      <p className="text-[11px] text-white/70 line-clamp-2 leading-snug">
                        {sim.overview}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function FeedView({
  onSelectCatalogForRoom,
}: {
  onSelectCatalogForRoom: (item: CatalogItem) => void;
}) {
  const {
    t,
    profile,
    isAdmin,
    rooms,
    roomsLoading,
    roomsError,
    retryLoadRooms,
    savedCodeRooms,
    catalog,
    watchlistIds,
    myListItems,
    continueWatching,
    joinRoom,
    endRoom,
    deleteRoom,
    requestPrivateAccess,
    requestedRoomIds,
    resumeWatching,
    toggleWatchlist,
    buildShareListUrl,
    setActiveTab,
    searchQuery,
    setSearchQuery,
    homeFilter,
    setHomeFilter,
    selectedPlatform,
    setSelectedPlatform,
  } = usePopcorn();
  const [listSharedFeedback, setListSharedFeedback] = useState(false);
  const [closingRoomId, setClosingRoomId] = useState<string | null>(null);
  const [closeRoomError, setCloseRoomError] = useState<string | null>(null);

  const handleCloseRoom = async (roomId: string) => {
    setCloseRoomError(null);
    setClosingRoomId(roomId);
    try {
      const res = await endRoom(roomId);
      if (!res.ok) {
        setCloseRoomError(res.error || 'Impossible de fermer la salle.');
      }
    } finally {
      setClosingRoomId((cur) => (cur === roomId ? null : cur));
    }
  };

  const [heroIdx, setHeroIdx] = useState(0);
  const [selectedTitle, setSelectedTitle] = useState<CatalogItem | null>(null);
  const [roomFilter, setRoomFilter] = useState<'all' | 'public' | 'private'>('all');
  const [selectedHomeCategory, setSelectedHomeCategory] = useState<string>('Tout');

  useEffect(() => {
    setSelectedHomeCategory('Tout');
  }, [homeFilter]);

  const savedByCode = useMemo(() => {
    const map = new Map<string, (typeof savedCodeRooms)[number]>();
    for (const s of savedCodeRooms) {
      map.set(s.code.toUpperCase(), s);
    }
    return map;
  }, [savedCodeRooms]);

  const liveRoomsAll = useMemo(() => {
    const base = rooms.filter((r) => r.status === 'live');
    const seenIds = new Set(base.map((r) => r.id));
    const seenCodes = new Set(base.map((r) => r.code.toUpperCase()));
    const extras: Room[] = [];
    for (const s of savedCodeRooms) {
      if (s.status !== 'live') continue;
      const upperCode = s.code.toUpperCase();
      if (seenIds.has(s.roomId) || seenCodes.has(upperCode)) continue;
      const iso = new Date(s.addedAt || Date.now()).toISOString();
      extras.push({
        id: s.roomId,
        code: upperCode,
        host_id: s.hostId,
        host_username: s.hostUsername || 'hôte',
        host_display_name: s.hostUsername || 'Hôte',
        title: s.title || `Salle ${upperCode}`,
        category: s.category || 'Salle',
        season: null,
        episode: null,
        visibility: s.visibility,
        status: 'live',
        capacity: s.capacity || 2,
        source_type: 'stream_url',
        source_url: '',
        poster_url: s.posterUrl ?? null,
        playback_state: { status: 'paused', position: 0, duration: 0, updatedAt: s.addedAt || Date.now() },
        started_at: iso,
        created_at: iso,
        members: [],
      });
    }
    return [...extras, ...base];
  }, [rooms, savedCodeRooms]);
  const liveRooms = useMemo(
    () =>
      liveRoomsAll.filter((r) =>
        roomFilter === 'all' ? true : r.visibility === roomFilter
      ),
    [liveRoomsAll, roomFilter]
  );
  const scheduledRooms = useMemo(
    () => rooms.filter((r) => r.status === 'scheduled'),
    [rooms]
  );
  const handleShareMyList = async () => {
    const url = buildShareListUrl();
    await shareWatchlistLink(url, profile?.display_name);
    setListSharedFeedback(true);
    window.setTimeout(() => setListSharedFeedback(false), 2200);
  };

  const q = searchQuery.trim().toLowerCase();

  // Apply search, top navbar filter (Home / Séries / Animations), category chip, and streaming platform
  const activeCatalog = useMemo(
    () =>
      catalog.filter((item, idx) => {
        const plat = resolvePlatform(item, idx);
        const matchesSearch =
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          Boolean(item.genres?.some((g) => g.toLowerCase().includes(q))) ||
          plat.toLowerCase().includes(q) ||
          item.overview.toLowerCase().includes(q);
        const matchesType =
          homeFilter === 'home'
            ? true
            : homeFilter === 'series'
              ? itemMatchesCategory(item, 'Séries Incontournables')
              : itemMatchesCategory(item, 'Animation');
        const matchesPlatform =
          selectedPlatform === 'ALL' ? true : plat === selectedPlatform;
        const matchesCategory =
          selectedHomeCategory === 'Tout' ? true : itemMatchesCategory(item, selectedHomeCategory);
        return matchesSearch && matchesType && matchesPlatform && matchesCategory;
      }),
    [catalog, q, homeFilter, selectedPlatform, selectedHomeCategory]
  );

  const safeHeroPool = useMemo(
    () => (activeCatalog.length > 0 ? activeCatalog : catalog),
    [activeCatalog, catalog]
  );

  useEffect(() => {
    if (q) return;
    const timer = setInterval(() => {
      setHeroIdx((i) => (i + 1) % Math.max(1, safeHeroPool.length));
    }, 7000);
    return () => clearInterval(timer);
  }, [safeHeroPool.length, q]);

  const hero = safeHeroPool[heroIdx % safeHeroPool.length];
  const heroSaved = hero ? watchlistIds.includes(hero.id) : false;

  const cycleRoomFilter = () => {
    setRoomFilter((prev) =>
      prev === 'all' ? 'public' : prev === 'public' ? 'private' : 'all'
    );
  };

  const roomFilterLabel =
    roomFilter === 'all'
      ? t.common.all
      : roomFilter === 'public'
        ? t.common.public
        : t.common.private;

  const hasActiveFilter =
    q.length > 0 ||
    homeFilter !== 'home' ||
    selectedPlatform !== 'ALL' ||
    selectedHomeCategory !== 'Tout';

  const currentFilterChips =
    homeFilter === 'animations'
      ? ANIMATION_CATEGORY_FILTERS
      : homeFilter === 'series'
        ? SERIES_CATEGORY_FILTERS
        : HOME_CATEGORY_FILTERS;

  // Rich categorized collections memoized across Movies, Series, Japanese Anime & Western Cartoons
  const {
    actionItems,
    scifiItems,
    thrillerItems,
    horrorItems,
    japaneseAnimItems,
    animesAllTimeItems,
    shonenItems,
    isekaiItems,
    seinenItems,
    animeMoviesItems,
    comicsSuperheroesItems,
    westernAdultAnimItems,
    westernFamilyAnimItems,
    westernCartoonItems,
    historyItems,
    kdramaItems,
    cultSeriesItems,
    adultItems,
    fantasyItems,
    dramaItems,
    crimeItems,
    comedyItems,
    romanceItems,
    familyItems,
    seriesItems,
    docItems,
    westernMusicItems,
  } = useMemo(
    () => ({
      actionItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Action')),
      scifiItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Science-Fiction')),
      thrillerItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Thriller & Mystère')),
      horrorItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Horreur')),
      japaneseAnimItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Animation Japonaise')),
      animesAllTimeItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Animés All-Time')),
      shonenItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Shōnen')),
      isekaiItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Isekai')),
      seinenItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Seinen')),
      animeMoviesItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Films Animés')),
      comicsSuperheroesItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Comics & Super-Héros')),
      westernAdultAnimItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Dessins Animés Adultes')),
      westernFamilyAnimItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Dessins Animés & Famille')),
      westernCartoonItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Dessins Animés')),
      historyItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Inspiration Historique')),
      kdramaItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'K-Drama')),
      cultSeriesItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Séries Cultes')),
      adultItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Interdit -18 ans')),
      fantasyItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Aventure & Fantastique')),
      dramaItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Drame')),
      crimeItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Crime & Enquêtes')),
      comedyItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Comédie')),
      romanceItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Romance')),
      familyItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Famille')),
      seriesItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Séries Incontournables')),
      docItems: activeCatalog.filter((c) => itemMatchesCategory(c, 'Documentaire')),
      westernMusicItems: activeCatalog.filter(
        (c) => itemMatchesCategory(c, 'Western') || itemMatchesCategory(c, 'Musique')
      ),
    }),
    [activeCatalog]
  );

  const trendingItems = useMemo(
    () => (selectedHomeCategory === 'Tout' ? activeCatalog.slice(0, 24) : activeCatalog),
    [activeCatalog, selectedHomeCategory]
  );

  return (
    <div className="md:h-full md:min-h-0 grid grid-cols-1 md:grid-cols-[265px_minmax(0,1fr)] lg:grid-cols-[290px_minmax(0,1fr)] gap-4 items-stretch">
      {/* DESKTOP LEFT FIXED COLUMN: Salles en cours + Continuer à regarder (hidden on mobile; mobile renders compact strips below Hero) */}
      <div className="hidden md:flex md:h-full md:min-h-0 flex-col gap-3.5">
        {/* 1. Salles de cinéma en cours */}
        <section className="liquid-glass-card rounded-[22px] p-3.5 flex flex-col flex-1 min-h-0">
          <div className="shrink-0 flex items-center justify-between gap-2 pb-2.5">
            <h2 className="font-display text-sm font-bold text-white tracking-tight">
              {t.feed.availableRooms}
            </h2>
            <button
              onClick={cycleRoomFilter}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-transparent text-[11px] font-medium text-white/80 hover:text-white cursor-pointer"
              title="Filtrer les salles"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{roomFilterLabel}</span>
            </button>
          </div>

          <div className="flex flex-col flex-1 min-h-0 overflow-x-hidden overflow-y-auto no-scrollbar space-y-2.5">
            {roomsLoading && liveRooms.length === 0 ? (
              <div className="py-5 flex items-center justify-center gap-2 text-xs text-white/65">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F5DABF]" />
                <span>Chargement des salles…</span>
              </div>
            ) : roomsError && liveRooms.length === 0 ? (
              <div className="py-4 px-2 text-center space-y-2">
                <p className="text-xs text-[#F5DABF]/90">{roomsError}</p>
                <button
                  type="button"
                  onClick={retryLoadRooms}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Réessayer</span>
                </button>
              </div>
            ) : liveRooms.length === 0 ? (
              <p className="text-xs text-white/65 py-3 text-center w-full">{t.explore.noRooms}</p>
            ) : (
              <>
              {closeRoomError && (
                <div className="mb-2 rounded-xl bg-[#E0745E]/18 border border-[#E0745E]/45 px-2.5 py-1.5 text-[11px] text-[#FCD5CE]">
                  {closeRoomError}
                </div>
              )}
              {liveRooms.map((room) => {
                const seated = room.members.filter((m) => m.status === 'seated');
                const savedMeta = savedByCode.get(room.code.toUpperCase());
                const canEnterDirectly =
                  isAdmin ||
                  room.visibility === 'public' ||
                  room.host_id === profile?.id ||
                  room.members.some((m) => m.user_id === profile?.id) ||
                  Boolean(savedMeta?.canJoinDirectly || savedMeta?.hasInvite || savedMeta?.alreadyIn);
                const isPrivate = !canEnterDirectly;
                const isRequested = requestedRoomIds.includes(room.id);

                return (
                  <div
                    key={room.id}
                    onClick={() => {
                      if (isPrivate) {
                        if (!isRequested) requestPrivateAccess(room.id, room.host_id);
                      } else {
                        joinRoom(room.code);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (isPrivate) {
                          if (!isRequested) requestPrivateAccess(room.id, room.host_id);
                        } else {
                          joinRoom(room.code);
                        }
                      }
                    }}
                    className="relative w-full h-[96px] rounded-[16px] overflow-hidden group cursor-pointer border border-white/15 bg-black/40 shrink-0"
                  >
                    {room.poster_url ? (
                      <img
                        src={room.poster_url}
                        alt={room.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                          isPrivate ? 'blur-[3px] brightness-60' : ''
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#6C151E]/60 to-black" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/15" />

                    <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-semibold text-white/90">
                      <span className="px-2 py-0.5 rounded-full bg-[#6C151E]/90 text-white">
                        {t.common.live}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 tabular-nums">
                          {room.visibility === 'private' && <Lock className="w-2.5 h-2.5" />}
                          {seated.length}/{room.capacity}
                        </span>
                        {(isAdmin || room.host_id === profile?.id) && (
                          <button
                            type="button"
                            disabled={closingRoomId === room.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCloseRoom(room.id);
                            }}
                            title={isAdmin && room.host_id !== profile?.id ? 'Fermer la salle (Admin)' : 'Fermer la salle'}
                            aria-label="Fermer la salle"
                            className="w-5 h-5 rounded-full bg-black/80 hover:bg-[#E0745E] text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {closingRoomId === room.id ? (
                              <Loader2 className="w-2.5 h-2.5 animate-spin" />
                            ) : (
                              <Power className="w-2.5 h-2.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-xs font-bold text-white leading-snug truncate">
                          {room.title}
                        </p>
                        <p className="text-[10px] text-white/75 truncate">
                          @{room.host_username} · {room.category}
                          {isAdmin && seated.length >= room.capacity ? ' · Accès Admin' : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void deleteRoom(room.id);
                            }}
                            title="Supprimer la salle (Admin)"
                            aria-label="Supprimer la salle"
                            className="w-6 h-6 rounded-full bg-black/70 hover:bg-[#E0745E] text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <span
                          className="w-7 h-7 rounded-full bg-white/25 text-white group-hover:bg-white group-hover:text-[#1C1410] flex items-center justify-center shrink-0 transition-all"
                          aria-label={isPrivate ? t.feed.requestJoin : t.feed.joinRoom}
                        >
                          {isPrivate ? (
                            isRequested ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Lock className="w-3 h-3" />
                            )
                          ) : (
                            <Play className="w-3 h-3 fill-current ml-0.5" />
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
              </>
            )}
          </div>
        </section>

        {/* 2. Continue Watching */}
        <section className="liquid-glass-card rounded-[22px] p-3.5 flex flex-col flex-1 min-h-0">
          <div className="shrink-0 pb-2">
            <h2 className="font-display text-sm font-bold text-white tracking-tight">
              {t.feed.continueWatching}
            </h2>
            <p className="text-[10px] text-white/65 truncate">{t.feed.resumeHint}</p>
          </div>

          <div className="flex flex-col flex-1 min-h-0 overflow-x-hidden overflow-y-auto no-scrollbar space-y-1.5">
            {continueWatching.length === 0 ? (
              <p className="text-xs text-white/65 py-3 text-center w-full">{t.library.emptyHistory}</p>
            ) : (
              continueWatching.map((cw) => {
                const capLabel = cw.capacity ? `${cw.capacity} pl.` : '';
                const visLabel = cw.visibility === 'private' ? t.common.private : t.common.public;
                const timeLabel =
                  cw.season != null && cw.episode != null
                    ? `S${cw.season} · Ép. ${cw.episode}`
                    : formatTime(cw.position);

                return (
                  <button
                    key={cw.id}
                    onClick={() => resumeWatching(cw)}
                    className="w-full shrink-0 flex items-center gap-2.5 p-1.5 rounded-[12px] bg-transparent hover:bg-white/12 transition-colors text-left group cursor-pointer"
                  >
                    <div className="relative w-10 h-10 rounded-[10px] overflow-hidden shrink-0 bg-black/50 border border-white/15">
                      <img
                        src={cw.posterUrl}
                        alt={cw.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-0 inset-x-0 h-1 bg-black/60">
                        <div
                          className="h-full bg-[#F5DABF]"
                          style={{ width: `${Math.round(cw.progressRatio * 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">{cw.title}</p>
                      <p className="text-[10px] text-white/65 truncate tabular-nums">
                        {timeLabel}
                        {visLabel ? ` · ${visLabel}` : ''}
                        {capLabel ? ` · ${capLabel}` : ''}
                      </p>
                    </div>

                    <span className="w-7 h-7 rounded-full bg-white/18 group-hover:bg-white group-hover:text-[#1C1410] text-white flex items-center justify-center shrink-0 transition-all">
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* RIGHT SCROLLABLE COLUMN: Hero + (Mobile-only Salles & Continue Watching) + Categorized Film Rows */}
      <div className="md:h-full md:min-h-0 md:overflow-y-auto overflow-x-hidden no-scrollbar space-y-3.5 md:space-y-4 md:pr-0.5 pb-2">
        {/* Active Navbar / Platform Filter Pill Bar */}
        {hasActiveFilter && (
          <div className="liquid-glass-card rounded-[16px] px-3.5 py-2 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-white">
              {selectedPlatform !== 'ALL' && (
                <span className="font-bold text-[#F5DABF]">{selectedPlatform}</span>
              )}
              {homeFilter !== 'home' && (
                <span className="font-semibold">
                  {homeFilter === 'series' ? t.nav.topSeries : t.nav.topAnimations}
                </span>
              )}
              {selectedHomeCategory !== 'Tout' && (
                <span className="font-semibold text-[#F5DABF]">{selectedHomeCategory}</span>
              )}
              {q && <span className="text-white/80">« {searchQuery} »</span>}
              <span className="text-white/60 tabular-nums">· {activeCatalog.length} titre(s)</span>
            </div>
            <button
              onClick={() => {
                setSearchQuery('');
                setHomeFilter('home');
                setSelectedPlatform('ALL');
                setSelectedHomeCategory('Tout');
              }}
              className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white cursor-pointer shrink-0"
            >
              {t.auth.resetFilter}
            </button>
          </div>
        )}

        {/* Featured Hero Banner — leads at top on mobile, matches Salles en cours height on desktop */}
        {hero && (
          <section className="relative rounded-[20px] sm:rounded-[22px] overflow-hidden min-h-[230px] sm:min-h-[245px] md:h-[calc(50%-0.4375rem)] md:min-h-[210px] flex flex-col justify-between p-4 sm:p-6 border border-white/20 bg-gradient-to-br from-[#3A1419] via-[#1B1112] to-[#0C0A0A] shadow-[0_18px_42px_rgba(0,0,0,0.3)]">
            <img
              src={hero.backdropUrl}
              alt={hero.title}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <img
              src={hero.posterUrl}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="absolute right-0 top-0 h-full w-1/2 object-cover opacity-35 mix-blend-lighten pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/42 to-black/20" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/25 to-transparent" />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white text-[10px] font-semibold">
                {hero.platform ?? t.feed.featured}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-white/80 tabular-nums">
                  ★ {hero.rating.toFixed(1)}
                </span>
                <div className="flex sm:hidden items-center gap-1">
                  <button
                    onClick={() =>
                      setHeroIdx((i) => (i - 1 + safeHeroPool.length) % safeHeroPool.length)
                    }
                    aria-label="Précédent"
                    className="w-8 h-8 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setHeroIdx((i) => (i + 1) % safeHeroPool.length)}
                    aria-label="Suivant"
                    className="w-8 h-8 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-4">
              <div className="space-y-1.5 max-w-lg min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/80">
                  <span>{hero.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{hero.releaseYear}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{hero.runtimeMinutes} min</span>
                </div>
                <h1 className="font-display text-xl sm:text-2xl lg:text-[28px] font-bold leading-tight text-white">
                  {hero.title}
                </h1>
                <p className="text-xs text-white/80 line-clamp-2 leading-relaxed">
                  {hero.overview}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  <button
                    onClick={() => onSelectCatalogForRoom(hero)}
                    className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{t.feed.watchTogether}</span>
                  </button>

                  <button
                    onClick={() => toggleWatchlist(hero)}
                    className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold backdrop-blur-md border border-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      heroSaved
                        ? 'bg-[#6C151E] text-white'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {heroSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                    <span>{t.feed.myList}</span>
                  </button>

                  <button
                    onClick={() => setSelectedTitle(hero)}
                    aria-label={t.feed.discover}
                    className="w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <MoreHorizontal className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  </button>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 self-end shrink-0">
                <button
                  onClick={() =>
                    setHeroIdx((i) => (i - 1 + safeHeroPool.length) % safeHeroPool.length)
                  }
                  aria-label="Précédent"
                  className="w-7 h-7 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setHeroIdx((i) => (i + 1) % safeHeroPool.length)}
                  aria-label="Suivant"
                  className="w-7 h-7 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* MOBILE-ONLY COMPACT STRIPS: Salles en cours + Continuer à regarder (placed cleanly below Hero) */}
        <div className="md:hidden space-y-2.5">
          {roomsLoading && liveRooms.length === 0 ? (
            <div className="liquid-glass-card rounded-[16px] px-3.5 py-2.5 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F5DABF] shrink-0" />
              <span className="font-display text-xs font-bold text-white shrink-0">
                {t.feed.availableRooms}
              </span>
              <span className="text-[11px] text-white/60 truncate">· Chargement…</span>
            </div>
          ) : roomsError && liveRooms.length === 0 ? (
            <div className="liquid-glass-card rounded-[16px] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#F5DABF] truncate">{roomsError}</span>
              <button
                type="button"
                onClick={retryLoadRooms}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold text-white shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Réessayer</span>
              </button>
            </div>
          ) : liveRooms.length === 0 ? (
            <div className="liquid-glass-card rounded-[16px] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display text-xs font-bold text-white shrink-0">
                  {t.feed.availableRooms}
                </span>
                <span className="text-[11px] text-white/55 truncate">· {t.explore.noRooms}</span>
              </div>
              <button
                onClick={cycleRoomFilter}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-medium text-white/85 shrink-0 cursor-pointer"
                title="Filtrer les salles"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{roomFilterLabel}</span>
              </button>
            </div>
          ) : (
            <section className="liquid-glass-card rounded-[18px] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xs font-bold text-white tracking-tight">
                  {t.feed.availableRooms}
                </h2>
                <button
                  onClick={cycleRoomFilter}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-medium text-white/85 cursor-pointer"
                  title="Filtrer les salles"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{roomFilterLabel}</span>
                </button>
              </div>
              {closeRoomError && (
                <div className="mb-2 rounded-xl bg-[#E0745E]/18 border border-[#E0745E]/45 px-2.5 py-1.5 text-[11px] text-[#FCD5CE]">
                  {closeRoomError}
                </div>
              )}
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
                {liveRooms.map((room) => {
                  const seated = room.members.filter((m) => m.status === 'seated');
                  const savedMeta = savedByCode.get(room.code.toUpperCase());
                  const canEnterDirectly =
                    isAdmin ||
                    room.visibility === 'public' ||
                    room.host_id === profile?.id ||
                    room.members.some((m) => m.user_id === profile?.id) ||
                    Boolean(savedMeta?.canJoinDirectly || savedMeta?.hasInvite || savedMeta?.alreadyIn);
                  const isPrivate = !canEnterDirectly;
                  const isRequested = requestedRoomIds.includes(room.id);

                  return (
                    <div
                      key={room.id}
                      onClick={() => {
                        if (isPrivate) {
                          if (!isRequested) requestPrivateAccess(room.id, room.host_id);
                        } else {
                          joinRoom(room.code);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (isPrivate) {
                            if (!isRequested) requestPrivateAccess(room.id, room.host_id);
                          } else {
                            joinRoom(room.code);
                          }
                        }
                      }}
                      className="relative w-[224px] h-[86px] rounded-[14px] overflow-hidden group cursor-pointer border border-white/15 bg-black/40 shrink-0"
                    >
                      {room.poster_url ? (
                        <img
                          src={room.poster_url}
                          alt={room.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className={`w-full h-full object-cover ${
                            isPrivate ? 'blur-[3px] brightness-60' : ''
                          }`}
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#6C151E]/60 to-black" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/15" />

                      <div className="absolute top-1.5 left-2 right-2 flex items-center justify-between text-[10px] font-semibold text-white/90">
                        <span className="px-2 py-0.5 rounded-full bg-[#6C151E]/90 text-white">
                          {t.common.live}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 tabular-nums">
                            {room.visibility === 'private' && <Lock className="w-2.5 h-2.5" />}
                            {seated.length}/{room.capacity}
                          </span>
                          {(isAdmin || room.host_id === profile?.id) && (
                            <button
                              type="button"
                              disabled={closingRoomId === room.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCloseRoom(room.id);
                              }}
                              title={isAdmin && room.host_id !== profile?.id ? 'Fermer la salle (Admin)' : 'Fermer la salle'}
                              aria-label="Fermer la salle"
                              className="w-5 h-5 rounded-full bg-black/80 hover:bg-[#E0745E] text-white flex items-center justify-center cursor-pointer disabled:opacity-60"
                            >
                              {closingRoomId === room.id ? (
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                              ) : (
                                <Power className="w-2.5 h-2.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="absolute bottom-1.5 left-2 right-2 flex items-end justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-xs font-bold text-white leading-snug truncate">
                            {room.title}
                          </p>
                          <p className="text-[10px] text-white/75 truncate">
                            @{room.host_username} · {room.category}
                          </p>
                        </div>
                        <span className="w-6 h-6 rounded-full bg-white/25 text-white flex items-center justify-center shrink-0">
                          {isPrivate ? (
                            isRequested ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Lock className="w-3 h-3" />
                            )
                          ) : (
                            <Play className="w-3 h-3 fill-current ml-0.5" />
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {continueWatching.length > 0 && (
            <section className="liquid-glass-card rounded-[18px] p-3 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-xs font-bold text-white tracking-tight">
                  {t.feed.continueWatching}
                </h2>
                <span className="text-[10px] text-white/60 truncate">{t.feed.resumeHint}</span>
              </div>
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {continueWatching.map((cw) => {
                  const visLabel = cw.visibility === 'private' ? t.common.private : t.common.public;
                  const timeLabel =
                    cw.season != null && cw.episode != null
                      ? `S${cw.season} · Ép. ${cw.episode}`
                      : formatTime(cw.position);

                  return (
                    <button
                      key={cw.id}
                      onClick={() => resumeWatching(cw)}
                      className="w-[210px] shrink-0 flex items-center gap-2.5 p-2 rounded-[12px] bg-white/8 hover:bg-white/14 transition-colors text-left cursor-pointer"
                    >
                      <div className="relative w-10 h-10 rounded-[10px] overflow-hidden shrink-0 bg-black/50 border border-white/15">
                        <img
                          src={cw.posterUrl}
                          alt={cw.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute bottom-0 inset-x-0 h-1 bg-black/60">
                          <div
                            className="h-full bg-[#F5DABF]"
                            style={{ width: `${Math.round(cw.progressRatio * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">{cw.title}</p>
                        <p className="text-[10px] text-white/65 truncate tabular-nums">
                          {timeLabel} · {visLabel}
                        </p>
                      </div>
                      <span className="w-7 h-7 rounded-full bg-white/18 text-white flex items-center justify-center shrink-0">
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Horizontal Scrollable Genre / Category Selector */}
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              myListItems.length > 0
                ? 'bg-[#6C151E]/85 text-[#F5DABF] ring-1 ring-[#F5DABF]/45 hover:bg-[#6C151E]'
                : 'glass-clear text-white/80 hover:bg-white/15 hover:text-white'
            }`}
          >
            <Bookmark className="w-3 h-3" />
            <span>{t.feed.myList}{myListItems.length > 0 ? ` (${myListItems.length})` : ''}</span>
          </button>
          {currentFilterChips.map((cat) => {
            const active = selectedHomeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedHomeCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#6C151E] text-[#F5DABF] ring-1 ring-[#F5DABF]/55 gold-glow'
                    : 'glass-clear text-white/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Categorized Compact Poster Rows */}
        {activeCatalog.length === 0 ? (
          <div className="liquid-glass-card rounded-[20px] p-8 text-center space-y-2">
            <p className="text-sm text-white/80">{t.auth.noSearchMatch}</p>
          </div>
        ) : (
          <div className="space-y-5 pt-1">
            {myListItems.length > 0 && !hasActiveFilter && (
              <div className="space-y-2">
                <div className="flex items-center justify-end gap-2 px-0.5 -mb-7 relative z-10 pointer-events-none">
                  <button
                    type="button"
                    onClick={() => void handleShareMyList()}
                    className="pointer-events-auto px-3 py-1 rounded-full glass-clear hover:bg-white/20 text-[11px] font-semibold text-[#F5DABF] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {listSharedFeedback ? <Check className="w-3 h-3 text-[#5BC98A]" /> : <Share2 className="w-3 h-3" />}
                    <span>{listSharedFeedback ? 'Lien copié' : 'Partager ma liste'}</span>
                  </button>
                </div>
                <PosterRow
                  title={t.feed.myList}
                  items={myListItems}
                  maxItems={40}
                  onOpen={setSelectedTitle}
                  onQuickRoom={onSelectCatalogForRoom}
                />
              </div>
            )}

            <PosterRow
              title={
                selectedHomeCategory !== 'Tout'
                  ? selectedHomeCategory
                  : selectedPlatform !== 'ALL'
                    ? `${selectedPlatform} · ${t.feed.trending}`
                    : homeFilter === 'animations'
                      ? 'Animations · Tendances & Nouveautés'
                      : homeFilter === 'series'
                        ? 'Séries · Tendances du moment'
                        : t.feed.trending
              }
              items={trendingItems}
              maxItems={selectedHomeCategory === 'Tout' ? 24 : 48}
              onOpen={setSelectedTitle}
              onQuickRoom={onSelectCatalogForRoom}
            />

            {selectedHomeCategory === 'Tout' && homeFilter === 'animations' && (
              <>
                {animesAllTimeItems.length > 0 && (
                  <PosterRow
                    title="Animés All-Time · Légendes du Manga (Japon)"
                    items={animesAllTimeItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {shonenItems.length > 0 && (
                  <PosterRow
                    title="Shōnen & Combat (Animés Japonais)"
                    items={shonenItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {isekaiItems.length > 0 && (
                  <PosterRow
                    title="Isekai & Mondes Parallèles (Animés Japonais)"
                    items={isekaiItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {seinenItems.length > 0 && (
                  <PosterRow
                    title="Seinen, Sombre & Psychologique (Animés Japonais)"
                    items={seinenItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {animeMoviesItems.length > 0 && (
                  <PosterRow
                    title="Films d'Animation Japonaise"
                    items={animeMoviesItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {comicsSuperheroesItems.length > 0 && (
                  <PosterRow
                    title="Dessins Animés · Comics, Webcomics & Super-Héros"
                    items={comicsSuperheroesItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {westernAdultAnimItems.length > 0 && (
                  <PosterRow
                    title="Dessins Animés Adultes & Comédies Cultes (Hors Japon)"
                    items={westernAdultAnimItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {westernFamilyAnimItems.length > 0 && (
                  <PosterRow
                    title="Dessins Animés & Studios (Disney, Pixar, DreamWorks)"
                    items={westernFamilyAnimItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}
              </>
            )}

            {selectedHomeCategory === 'Tout' && homeFilter === 'series' && (
              <>
                {cultSeriesItems.length > 0 && (
                  <PosterRow
                    title="Séries Cultes & All-Time"
                    items={cultSeriesItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {actionItems.length > 0 && (
                  <PosterRow
                    title="Action & Aventure (Séries)"
                    items={actionItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {scifiItems.length > 0 && (
                  <PosterRow
                    title="Science-Fiction & Fantastique (Séries)"
                    items={scifiItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {crimeItems.length > 0 && (
                  <PosterRow
                    title="Crime, Polar & Enquêtes"
                    items={crimeItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {thrillerItems.length > 0 && (
                  <PosterRow
                    title="Thriller & Mystère"
                    items={thrillerItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {dramaItems.length > 0 && (
                  <PosterRow
                    title="Drame"
                    items={dramaItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {comedyItems.length > 0 && (
                  <PosterRow
                    title="Comédie"
                    items={comedyItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {kdramaItems.length > 0 && (
                  <PosterRow
                    title="K-Dramas & Séries Coréennes"
                    items={kdramaItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {horrorItems.length > 0 && (
                  <PosterRow
                    title="Horreur & Surnaturel"
                    items={horrorItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {historyItems.length > 0 && (
                  <PosterRow
                    title="Séries Historiques & Épiques"
                    items={historyItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {docItems.length > 0 && (
                  <PosterRow
                    title="Séries Documentaires"
                    items={docItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}
              </>
            )}

            {selectedHomeCategory === 'Tout' && homeFilter === 'home' && (
              <>
                {seriesItems.length > 0 && (
                  <PosterRow
                    title="Séries incontournables"
                    items={seriesItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {actionItems.length > 0 && (
                  <PosterRow
                    title="Action"
                    items={actionItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {scifiItems.length > 0 && (
                  <PosterRow
                    title="Science-Fiction"
                    items={scifiItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {thrillerItems.length > 0 && (
                  <PosterRow
                    title="Thriller & Mystère"
                    items={thrillerItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {horrorItems.length > 0 && (
                  <PosterRow
                    title="Horreur & Frissons"
                    items={horrorItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {animesAllTimeItems.length > 0 && (
                  <PosterRow
                    title="Animés All-Time · Japon"
                    items={animesAllTimeItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {japaneseAnimItems.length > 0 && (
                  <PosterRow
                    title="Animés Japonais · Shōnen, Isekai & Seinen"
                    items={japaneseAnimItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {westernCartoonItems.length > 0 && (
                  <PosterRow
                    title="Dessins Animés, Comics & Studios (Hors Japon)"
                    items={westernCartoonItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {fantasyItems.length > 0 && (
                  <PosterRow
                    title="Aventure & Fantastique"
                    items={fantasyItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {crimeItems.length > 0 && (
                  <PosterRow
                    title="Crime & Enquêtes"
                    items={crimeItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {comedyItems.length > 0 && (
                  <PosterRow
                    title="Comédie"
                    items={comedyItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {dramaItems.length > 0 && (
                  <PosterRow
                    title="Drame"
                    items={dramaItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {historyItems.length > 0 && (
                  <PosterRow
                    title="Inspiration Historique"
                    items={historyItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {kdramaItems.length > 0 && (
                  <PosterRow
                    title="K-Dramas & Séries Coréennes"
                    items={kdramaItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {romanceItems.length > 0 && (
                  <PosterRow
                    title="Romance"
                    items={romanceItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {familyItems.length > 0 && (
                  <PosterRow
                    title="Famille"
                    items={familyItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {adultItems.length > 0 && (
                  <PosterRow
                    title="Interdit aux moins de 18 ans"
                    items={adultItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {docItems.length > 0 && (
                  <PosterRow
                    title="Documentaires"
                    items={docItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}

                {westernMusicItems.length > 0 && (
                  <PosterRow
                    title="Western & Musique"
                    items={westernMusicItems}
                    maxItems={24}
                    onOpen={setSelectedTitle}
                    onQuickRoom={onSelectCatalogForRoom}
                  />
                )}
              </>
            )}

            {scheduledRooms.length > 0 && !hasActiveFilter && (
              <section className="space-y-2.5">
                <h2 className="font-display text-xs uppercase tracking-[0.12em] font-bold text-white/75">
                  {t.feed.scheduledHeading}
                </h2>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {scheduledRooms.map((sr) => (
                    <div
                      key={sr.id}
                      className="liquid-glass-card rounded-[16px] p-3 flex items-center gap-3"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#6C151E]/80 text-white flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-semibold text-xs text-white truncate">{sr.title}</h4>
                        <p className="text-[11px] text-white/70 tabular-nums">
                          @{sr.host_username} ·{' '}
                          {sr.scheduled_at
                            ? new Date(sr.scheduled_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : ''}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-white/85 shrink-0">
                        {sr.category}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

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

const PosterRow = memo(function PosterRow({
  title,
  items,
  maxItems,
  onOpen,
  onQuickRoom,
}: {
  title: string;
  items: CatalogItem[];
  maxItems?: number;
  onOpen: (item: CatalogItem) => void;
  onQuickRoom: (item: CatalogItem) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const visibleItems = maxItems ? items.slice(0, maxItems) : items;

  const scrollRow = (dir: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: dir * 420, behavior: 'smooth' });
  };

  return (
    <section className="space-y-2.5 group/row poster-row-perf">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xs uppercase tracking-[0.12em] font-bold text-white/85 truncate">
          {title}
        </h2>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-white/55 tabular-nums mr-1">{items.length}</span>
          {visibleItems.length > 4 && (
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollRow(-1)}
                aria-label={`Défiler ${title} à gauche`}
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/25 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollRow(1)}
                aria-label={`Défiler ${title} à droite`}
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/25 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
      <div ref={scrollRef} className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
        {visibleItems.map((item, idx) => {
          const plat = resolvePlatform(item, idx);
          return (
            <div
              key={item.id}
              onClick={() => onOpen(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpen(item);
                }
              }}
              className="w-[116px] sm:w-[126px] shrink-0 text-left group cursor-pointer"
            >
              <div className="relative aspect-[2/3] rounded-[14px] overflow-hidden border border-white/18 bg-gradient-to-br from-[#6C151E]/60 via-[#1E1412] to-black shadow-md">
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
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />

                <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-bold tabular-nums">
                  ★ {item.rating.toFixed(1)}
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickRoom(item);
                  }}
                  aria-label="Lancer une salle"
                  className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-white/95 text-[#1C1410] opacity-95 md:opacity-0 md:group-hover:opacity-100 hover:bg-[#F5DABF] flex items-center justify-center shadow transition-all cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current ml-0.5" />
                </button>
              </div>
              <p className="mt-1.5 text-xs font-semibold text-white truncate">{item.title}</p>
              <p className="text-[10px] text-white/65 truncate tabular-nums">
                {plat} · {item.category}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
});
