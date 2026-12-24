import React, { useEffect, useState } from 'react';
import { Bookmark, Check, Loader2, Play, Share2, X } from 'lucide-react';
import { usePopcorn } from '../store/usePopcornStore';
import type { CatalogItem } from '../types';

export async function shareWatchlistLink(url: string, ownerName?: string): Promise<'shared' | 'copied'> {
  const title = ownerName ? `Ma liste PopcornPlay · ${ownerName}` : 'Ma liste PopcornPlay';
  const text = 'Découvre ma sélection de films et séries sur PopcornPlay :';
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch {
      // Fallback to clipboard copy if user dismissed native share or unsupported
    }
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // Fallback textarea copy
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  return 'copied';
}

export function SharedWatchlistModal({
  listParam,
  ownerName,
  onClose,
  onWatchTogether,
}: {
  listParam: string | null;
  ownerName?: string | null;
  onClose: () => void;
  onWatchTogether: (item: CatalogItem) => void;
}) {
  const { lang, watchlistIds, toggleWatchlist } = usePopcorn();
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedAll, setSavedAll] = useState(false);

  useEffect(() => {
    if (!listParam) return;
    const tokens = listParam
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[mt]:\d+$/.test(s))
      .slice(0, 40);

    if (tokens.length === 0) {
      setItems([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setSavedAll(false);

    Promise.all(
      tokens.map(async (tok): Promise<CatalogItem | null> => {
        const [prefix, idStr] = tok.split(':');
        const type: 'movie' | 'tv' = prefix === 't' ? 'tv' : 'movie';
        const numId = Number.parseInt(idStr, 10);
        if (!Number.isFinite(numId) || numId <= 0) return null;
        try {
          const r = await fetch(`/api/tmdb/details/${type}/${numId}?lang=${lang}`);
          if (!r.ok) return null;
          const d = (await r.json()) as Partial<CatalogItem>;
          if (!d.title || !d.posterUrl) return null;
          return {
            id: `tmdb-${type}-${numId}`,
            tmdbNumericId: numId,
            contentType: type,
            title: d.title,
            overview: d.overview || '',
            posterUrl: d.posterUrl,
            backdropUrl: d.backdropUrl || d.posterUrl,
            releaseYear: d.releaseYear || new Date().getFullYear(),
            rating: d.rating || 7.5,
            category: d.category || (type === 'tv' ? 'Série' : 'Film'),
            genres: d.genres || [],
            genreIds: d.genreIds || [],
            originalLanguage: d.originalLanguage,
            runtimeMinutes: d.runtimeMinutes || (type === 'tv' ? 45 : 110),
            seasonsCount: d.seasonsCount,
            director: d.director || '',
            writers: d.writers || [],
            cast: d.cast || [],
            sampleStreamUrl: '',
            youtubeKey: d.youtubeKey || null,
            accentColor: '#6C151E',
          } satisfies CatalogItem;
        } catch {
          return null;
        }
      })
    )
      .then((results) => {
        if (!cancelled) {
          setItems(results.filter((x): x is CatalogItem => Boolean(x)));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [listParam, lang]);

  if (!listParam) return null;

  const handleSaveAll = async () => {
    for (const item of items) {
      if (!watchlistIds.includes(item.id)) {
        await toggleWatchlist(item);
      }
    }
    setSavedAll(true);
  };

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}/?list=${encodeURIComponent(listParam)}${
      ownerName ? `&by=${encodeURIComponent(ownerName)}` : ''
    }`;
    await shareWatchlistLink(shareUrl, ownerName ?? undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] flex flex-col liquid-glass-card rounded-[26px] border border-white/20 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
              {ownerName ? `Liste partagée par ${ownerName}` : 'Liste partagée'}
            </h2>
            <p className="text-xs text-white/65">
              {loading ? 'Chargement des films…' : `${items.length} titre(s) dans cette sélection`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void handleSaveAll()}
                  className="px-3.5 py-2 rounded-full bg-[#6C151E] hover:bg-[#8A1A26] text-[#F5DABF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savedAll ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                  <span>{savedAll ? 'Ajoutée' : 'Tout ajouter'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#5BC98A]" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copié' : 'Partager'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto no-scrollbar flex-1">
          {loading ? (
            <div className="py-16 flex flex-col items-center gap-3 text-white/70">
              <Loader2 className="w-6 h-6 animate-spin text-[#F5DABF]" />
              <span className="text-xs">Chargement de la liste…</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-14 text-center text-sm text-white/70">
              Aucun titre trouvé dans ce lien de liste.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {items.map((item) => {
                const isSaved = watchlistIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className="group relative rounded-[16px] overflow-hidden bg-black/40 border border-white/10 flex flex-col"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden">
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent flex flex-col justify-end p-2.5 gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => {
                            onWatchTogether(item);
                            onClose();
                          }}
                          className="w-full py-1.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Regarder</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleWatchlist(item)}
                          className={`w-full py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                            isSaved ? 'bg-[#6C151E] text-[#F5DABF]' : 'bg-white/20 text-white hover:bg-white/30'
                          }`}
                        >
                          {isSaved ? <Check className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
                          <span>{isSaved ? 'Dans ma liste' : 'Ajouter'}</span>
                        </button>
                      </div>
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-bold text-white truncate">{item.title}</p>
                      <p className="text-[10px] text-white/60 tabular-nums">
                        {item.contentType === 'tv' ? 'Série' : 'Film'} · {item.releaseYear}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
