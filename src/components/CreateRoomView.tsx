import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Film,
  Globe,
  Link as LinkIcon,
  Loader2,
  Lock,
  Play,
  Projector,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { CATEGORIES, hasPlan, planCapacity } from '../i18n';
import { SAMPLE_STREAMS } from '../data/mockSeed';
import { auth } from '../lib/firebase';
import { usePopcorn } from '../store/usePopcornStore';
import { CharacterAvatar } from './CharacterAvatar';
import type {
  CatalogItem,
  ResolvedSourceOption,
  RoomVisibility,
  SourceProvider,
  SourceType,
} from '../types';

type SourceMethod = 'catalog' | 'stream_url' | 'embed_url' | 'upload';
type SourceLangTab = 'all' | 'multi' | 'fr' | 'en' | 'other';

function normalizeEmbedInput(raw: string): string {
  const url = raw.trim();
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
  if (yt) {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : '';
    return `https://www.youtube.com/embed/${yt[1]}?autoplay=1&enablejsapi=1&rel=0&playsinline=1${origin}`;
  }
  return url;
}

export function CreateRoomView({ prefilledCatalog }: { prefilledCatalog: CatalogItem | null }) {
  const {
    t,
    profile,
    effectivePlan,
    isAdmin,
    rooms,
    catalog,
    createRoom,
    openRoom,
    endRoom,
    addMediaFile,
    defaultVisibility,
    preferredSource,
    searchTmdbCatalog,
    resolveWatchSources,
    friends,
    preselectedFriendUids,
    setPreselectedFriendUids,
    inviteFriendToRoom,
  } = usePopcorn();

  const maxSeats = isAdmin ? 50 : planCapacity(effectivePlan);
  const canCustomCode = isAdmin || hasPlan(effectivePlan, 'loge');
  const myActiveRoom = useMemo(
    () => rooms.find((r) => r.host_id === profile?.id && r.status !== 'ended') ?? null,
    [rooms, profile?.id]
  );
  const freeBlockedByActiveRoom =
    !isAdmin && effectivePlan === 'free' && Boolean(myActiveRoom);

  const initialPick = prefilledCatalog ?? catalog[0] ?? null;
  const [method, setMethod] = useState<SourceMethod>('catalog');
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(initialPick);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const [remoteSearchItems, setRemoteSearchItems] = useState<CatalogItem[] | null>(null);
  const [searching, setSearching] = useState(false);

  const [title, setTitle] = useState(initialPick?.title ?? '');
  const [category, setCategory] = useState<string>(initialPick?.category ?? 'Animation');
  const [season, setSeason] = useState<string>(initialPick?.contentType === 'tv' ? '1' : '');
  const [episode, setEpisode] = useState<string>(initialPick?.contentType === 'tv' ? '1' : '');

  const [sourceLangTab, setSourceLangTab] = useState<SourceLangTab>('all');
  const [resolvedSources, setResolvedSources] = useState<ResolvedSourceOption[]>([]);
  const [resolvingSources, setResolvingSources] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<SourceProvider>(preferredSource);

  const [streamUrl, setStreamUrl] = useState(SAMPLE_STREAMS.sintelHd);
  const [embedUrl, setEmbedUrl] = useState('https://www.youtube.com/watch?v=eRsGyueVLvQ');
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string>('');
  const [uploadedToCloud, setUploadedToCloud] = useState(false);
  const [r2Status, setR2Status] = useState<{
    checked: boolean;
    configured: boolean;
    maxUploadBytes: number;
  }>({ checked: false, configured: false, maxUploadBytes: 2 * 1024 * 1024 * 1024 });
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<RoomVisibility>(defaultVisibility);
  const [capacity, setCapacity] = useState<number>(Math.max(2, Math.min(10, maxSeats)));
  const [customCode, setCustomCode] = useState('');
  const [invitedFriendUids, setInvitedFriendUids] = useState<string[]>(() => preselectedFriendUids);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [closingActive, setClosingActive] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (preselectedFriendUids.length === 0) return;
    setInvitedFriendUids((prev) => Array.from(new Set([...prev, ...preselectedFriendUids])));
    setPreselectedFriendUids([]);
  }, [preselectedFriendUids, setPreselectedFriendUids]);

  useEffect(() => {
    let active = true;
    fetch('/api/r2/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setR2Status({
          checked: true,
          configured: Boolean(data.configured),
          maxUploadBytes:
            typeof data.maxUploadBytes === 'number' && data.maxUploadBytes > 0
              ? data.maxUploadBytes
              : 2 * 1024 * 1024 * 1024,
        });
      })
      .catch(() => {
        if (active) setR2Status((prev) => ({ ...prev, checked: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setCapacity((prev) => Math.max(2, Math.min(maxSeats, prev)));
  }, [maxSeats]);

  useEffect(() => {
    if (prefilledCatalog) {
      setMethod('catalog');
      setSelectedItem(prefilledCatalog);
      setTitle(prefilledCatalog.title);
      setCategory(prefilledCatalog.category);
      if (prefilledCatalog.contentType === 'tv') {
        setSeason('1');
        setEpisode('1');
      } else {
        setSeason('');
        setEpisode('');
      }
    } else if (!selectedItem && catalog.length > 0) {
      const first = catalog[0];
      setSelectedItem(first);
      setTitle((prev) => prev || first.title);
      setCategory(first.category);
      if (first.contentType === 'tv') {
        setSeason('1');
        setEpisode('1');
      }
    }
  }, [prefilledCatalog, catalog]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live debounced TMDB + local catalog search
  useEffect(() => {
    const q = catalogSearch.trim();
    if (q.length < 2) {
      setRemoteSearchItems(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const items = await searchTmdbCatalog(q, catalogTypeFilter);
      if (!cancelled) {
        setRemoteSearchItems(items);
        setSearching(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [catalogSearch, catalogTypeFilter, searchTmdbCatalog]);

  // Resolve available streaming servers whenever selected catalog item / season / episode changes
  useEffect(() => {
    if (method !== 'catalog' || !selectedItem) return;
    let cancelled = false;
    setResolvingSources(true);
    resolveWatchSources({
      tmdbNumericId: selectedItem.tmdbNumericId ?? null,
      contentType: selectedItem.contentType,
      season: selectedItem.contentType === 'tv' ? Number(season) || 1 : null,
      episode: selectedItem.contentType === 'tv' ? Number(episode) || 1 : null,
      title: selectedItem.title,
      category: selectedItem.category,
      youtubeKey: selectedItem.youtubeKey ?? null,
      sampleStreamUrl: selectedItem.sampleStreamUrl,
    }).then((sources) => {
      if (cancelled) return;
      setResolvedSources(sources);
      setResolvingSources(false);
      if (sources.length > 0) {
        const pref = sources.find((s) => s.id === preferredSource);
        setSelectedProvider((prev) =>
          sources.some((s) => s.id === prev) ? prev : pref ? pref.id : sources[0].id
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [method, selectedItem, season, episode, preferredSource, resolveWatchSources]);

  const visibleCatalog = useMemo(() => {
    const base = remoteSearchItems !== null ? remoteSearchItems : catalog;
    const q = catalogSearch.trim().toLowerCase();
    return base.filter((item) => {
      const matchesType = catalogTypeFilter === 'all' || item.contentType === catalogTypeFilter;
      const matchesQ =
        remoteSearchItems !== null ||
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesType && matchesQ;
    });
  }, [remoteSearchItems, catalog, catalogSearch, catalogTypeFilter]);

  const filteredSources = useMemo(() => {
    if (sourceLangTab === 'all') return resolvedSources;
    return resolvedSources.filter((s) => s.languageCategory === sourceLangTab);
  }, [resolvedSources, sourceLangTab]);

  const handleCatalogPick = (item: CatalogItem) => {
    setSelectedItem(item);
    setTitle(item.title);
    setCategory(item.category);
    if (item.contentType === 'tv') {
      setSeason('1');
      setEpisode('1');
    } else {
      setSeason('');
      setEpisode('');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadedToCloud(false);

    if (!title.trim() || catalog.some((c) => c.title === title)) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[._]/g, ' ');
      setTitle(cleanName);
    }

    if (file.size > r2Status.maxUploadBytes) {
      setUploadError('Fichier trop volumineux (maximum 2 Go).');
      return;
    }

    if (!r2Status.configured) {
      const saved = addMediaFile(file);
      setUploadedName(saved.originalName);
      setUploadedUrl(saved.objectUrl);
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      setUploadError('Connectez-vous pour importer une vidéo vers Cloudflare R2.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadedName(file.name);
    setUploadedUrl('');

    try {
      const idToken = await user.getIdToken();
      const presignRes = await fetch('/api/r2/presign-upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type || 'video/mp4',
          size: file.size,
        }),
      });
      const presignData = (await presignRes.json().catch(() => null)) as {
        ok?: boolean;
        uploadUrl?: string;
        playbackUrl?: string;
        contentType?: string;
        error?: string;
      } | null;

      if (!presignRes.ok || !presignData?.ok || !presignData.uploadUrl || !presignData.playbackUrl) {
        throw new Error(presignData?.error || 'Impossible de préparer l’envoi Cloudflare R2.');
      }

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', presignData.uploadUrl!, true);
        xhr.setRequestHeader('Content-Type', presignData.contentType || file.type || 'video/mp4');
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setUploadProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`Échec de l’envoi vers R2 (HTTP ${xhr.status}).`));
          }
        };
        xhr.onerror = () => {
          reject(
            new Error(
              'Envoi bloqué par le navigateur : vérifiez la règle CORS du bucket Cloudflare R2 (autoriser PUT depuis ce domaine).'
            )
          );
        };
        xhr.send(file);
      });

      setUploadProgress(100);
      setUploadedUrl(presignData.playbackUrl);
      setUploadedToCloud(true);
    } catch (err) {
      setUploadedUrl('');
      setUploadedToCloud(false);
      setUploadError(
        err instanceof Error ? err.message : 'Erreur lors de l’envoi de la vidéo vers Cloudflare R2.'
      );
    } finally {
      setUploading(false);
    }
  };

  const activeSourceOption =
    resolvedSources.find((s) => s.id === selectedProvider) ?? resolvedSources[0] ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || freeBlockedByActiveRoom) return;
    setSubmitError(null);
    setSubmitting(true);
    let sourceType: SourceType = 'stream_url';
    let sourceProvider: SourceProvider = 'direct';
    let sourceUrl = streamUrl;
    let posterUrl: string | null = null;
    let tmdbId: string | null = null;
    let tmdbNumericId: number | null = null;
    let youtubeKey: string | null = null;
    let contentType: 'movie' | 'tv' | null = null;

    if (method === 'catalog' && selectedItem) {
      posterUrl = selectedItem.posterUrl;
      tmdbId = selectedItem.id;
      tmdbNumericId = selectedItem.tmdbNumericId ?? null;
      youtubeKey = selectedItem.youtubeKey ?? null;
      contentType = selectedItem.contentType;
      if (activeSourceOption) {
        sourceType = activeSourceOption.sourceType;
        sourceProvider = activeSourceOption.id;
        sourceUrl = activeSourceOption.url;
      } else if (selectedProvider === 'freeflix') {
        sourceType = 'stream_url';
        sourceProvider = 'freeflix';
        sourceUrl = selectedItem.tmdbNumericId ? 'freeflix://pending' : selectedItem.sampleStreamUrl;
      } else {
        sourceType = 'stream_url';
        sourceProvider = 'direct';
        sourceUrl = selectedItem.tmdbNumericId ? 'autoflix://pending' : selectedItem.sampleStreamUrl;
      }
    } else if (method === 'embed_url') {
      sourceType = 'embed_url';
      sourceUrl = normalizeEmbedInput(embedUrl);
      sourceProvider = sourceUrl.includes('youtube')
        ? 'youtube'
        : sourceUrl.includes('frembed')
          ? 'frembed'
          : sourceUrl.includes('cineflix')
            ? 'cineflix'
            : sourceUrl.includes('/vl/') || sourceUrl.includes('vidlink')
              ? 'vidlink'
              : sourceUrl.includes('cineby')
                ? 'cineby'
                : sourceUrl.includes('vidprime')
                  ? 'vidprime'
                  : sourceUrl.includes('vidfast')
                    ? 'vidfast'
                    : sourceUrl.includes('vidsrc')
                      ? 'vidsrc'
                      : 'custom_embed';
    } else if (method === 'upload') {
      if (uploading) {
        setSubmitError('Patientez jusqu’à la fin de l’envoi vers Cloudflare R2.');
        setSubmitting(false);
        return;
      }
      if (uploadError && !uploadedUrl) {
        setSubmitError(uploadError);
        setSubmitting(false);
        return;
      }
      sourceType = 'upload';
      sourceProvider = 'upload';
      sourceUrl = uploadedUrl || SAMPLE_STREAMS.bunny;
    } else {
      sourceType = 'stream_url';
      sourceProvider = 'custom_stream';
      sourceUrl = streamUrl.trim() || SAMPLE_STREAMS.sintelHd;
    }

    try {
      const room = await createRoom({
        title: title || 'Nouvelle séance PopcornPlay',
        category,
        season: season ? Number(season) : null,
        episode: episode ? Number(episode) : null,
        visibility,
        capacity,
        sourceType,
        sourceProvider,
        sourceUrl,
        posterUrl,
        customCode: canCustomCode ? customCode : undefined,
        tmdbId,
        tmdbNumericId,
        youtubeKey,
        contentType,
      });

      if (room) {
        if (invitedFriendUids.length > 0) {
          await Promise.allSettled(
            invitedFriendUids.map((fUid) => inviteFriendToRoom(fUid, room))
          );
        }
        openRoom(room.code);
      } else {
        setSubmitError(
          'Impossible de créer la salle. Vérifiez que vous n’avez pas déjà une salle active.'
        );
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? 'Erreur lors de la création de la salle. Réessayez.'
          : 'Impossible de créer la salle pour le moment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full space-y-4 sm:space-y-5 pb-10 overflow-x-hidden"
    >
      {/* Top Bar: Logical Header + Mode Tabs */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h1 className="font-display text-2xl sm:text-[26px] font-bold text-white">
            {t.create.title}
          </h1>
          <p className="text-xs text-white/65">
            Recherchez un titre, choisissez la source puis paramétrez votre salle
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:flex-wrap w-full sm:w-auto">
          {(
            [
              { id: 'catalog', label: 'Catalogue', icon: Film },
              { id: 'stream_url', label: t.create.sourceStream, icon: LinkIcon },
              { id: 'embed_url', label: 'YouTube / Web', icon: Globe },
              { id: 'upload', label: t.create.sourceUpload, icon: Upload },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = method === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMethod(opt.id)}
                className={`min-h-[42px] sm:min-h-0 px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-semibold transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#6C151E] text-[#F5DABF] ring-1 ring-[#F5DABF]/50 gold-glow'
                    : 'glass-clear text-white/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Scrollable Grid (Zero overlap) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] gap-4 sm:gap-5 items-start">
        {/* LEFT COLUMN: 1. Recherche -> 2. Film sélectionné -> 3. Source de lecture */}
        <div className="space-y-4 min-w-0">
          {method === 'catalog' ? (
            <>
              {/* ÉTAPE 1 : Barre de recherche + Sélection rapide */}
              <div className="liquid-glass-card rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5DABF] shrink-0">
                    1 · Rechercher
                  </span>
                  <div className="glass-clear rounded-full px-3.5 py-2 min-h-[42px] sm:min-h-0 flex items-center gap-2 flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-white/75 shrink-0" />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Titre de film, série ou animé…"
                      className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder:text-white/55 focus:outline-none"
                    />
                    {searching && <Loader2 className="w-3.5 h-3.5 text-[#F5DABF] animate-spin shrink-0" />}
                    {catalogSearch && !searching && (
                      <button
                        type="button"
                        onClick={() => setCatalogSearch('')}
                        className="text-white/65 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                    {(
                      [
                        { id: 'all', label: t.common.all },
                        { id: 'movie', label: 'Films' },
                        { id: 'tv', label: 'Séries' },
                      ] as const
                    ).map((tf) => (
                      <button
                        key={tf.id}
                        type="button"
                        onClick={() => setCatalogTypeFilter(tf.id)}
                        className={`min-h-[36px] sm:min-h-0 px-3.5 py-1.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          catalogTypeFilter === tf.id
                            ? 'bg-white text-[#1C1410]'
                            : 'glass-clear text-white/80 hover:bg-white/15'
                        }`}
                      >
                        {tf.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Horizontal Poster Shelf */}
                {visibleCatalog.length === 0 ? (
                  <p className="text-xs text-white/65 py-4 text-center">
                    Aucun titre trouvé pour « {catalogSearch} ».
                  </p>
                ) : (
                  <div className="flex flex-nowrap items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {visibleCatalog.slice(0, 20).map((item) => {
                      const picked = item.id === selectedItem?.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleCatalogPick(item)}
                          className={`relative w-[92px] sm:w-[98px] shrink-0 rounded-[14px] overflow-hidden border-2 text-left transition-all cursor-pointer flex flex-col bg-black/60 ${
                            picked
                              ? 'border-[#F5DABF] ring-2 ring-[#6C151E]'
                              : 'border-white/12 opacity-85 hover:opacity-100 hover:border-white/35'
                          }`}
                        >
                          <div className="aspect-[2/3] w-full bg-black/60 relative overflow-hidden shrink-0">
                            <img
                              src={item.posterUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-full object-cover"
                            />
                            {picked && (
                              <span className="absolute top-1.5 right-1.5 w-4.5 h-4.5 rounded-full bg-[#6C151E] text-[#F5DABF] flex items-center justify-center shadow">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-bold text-white tabular-nums">
                              {item.releaseYear}
                            </span>
                          </div>
                          <p className="text-[11px] font-semibold truncate px-2 py-1.5 bg-black/75 text-white">
                            {item.title}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ÉTAPE 2 : Film / Série sélectionné */}
              {selectedItem && (
                <div className="liquid-glass-card rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center gap-3.5">
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <img
                      src={selectedItem.posterUrl}
                      alt={selectedItem.title}
                      referrerPolicy="no-referrer"
                      className="w-14 h-[84px] rounded-xl object-cover shrink-0 bg-black/50 ring-1 ring-white/15"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F5DABF]">
                        <span>2 · Sélection</span>
                        <span>·</span>
                        <span className="text-white/75">{selectedItem.platform ?? 'PopcornPlay'}</span>
                        <span>·</span>
                        <span className="text-white/75">{selectedItem.releaseYear}</span>
                        <span>·</span>
                        <span className="text-white/75">{selectedItem.category}</span>
                      </div>
                      <h2 className="font-display font-bold text-base sm:text-lg text-white truncate">
                        {selectedItem.title}
                      </h2>
                      <p className="text-xs text-white/70 line-clamp-2 leading-snug">{selectedItem.overview}</p>
                    </div>
                  </div>

                  {selectedItem.contentType === 'tv' && (
                    <div className="flex items-center gap-2.5 shrink-0">
                      <label className="flex flex-col text-[11px] text-white/75 font-semibold">
                        <span>Saison</span>
                        <input
                          type="number"
                          min={1}
                          value={season}
                          onChange={(e) => setSeason(e.target.value)}
                          className="w-16 mt-1 px-2.5 py-1.5 rounded-lg bg-black/35 border border-white/20 text-xs text-white text-center"
                        />
                      </label>
                      <label className="flex flex-col text-[11px] text-white/75 font-semibold">
                        <span>Épisode</span>
                        <input
                          type="number"
                          min={1}
                          value={episode}
                          onChange={(e) => setEpisode(e.target.value)}
                          className="w-16 mt-1 px-2.5 py-1.5 rounded-lg bg-black/35 border border-white/20 text-xs text-white text-center"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* ÉTAPE 3 : Source de lecture */}
              <div className="liquid-glass-card rounded-[22px] p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-[#F5DABF]" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5DABF]">
                      3 · Source de lecture
                    </span>
                    {resolvingSources && (
                      <Loader2 className="w-3.5 h-3.5 text-[#F5DABF] animate-spin" />
                    )}
                  </div>

                  <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 w-full sm:w-auto">
                    {(
                      [
                        { id: 'all', label: 'Tout' },
                        { id: 'multi', label: 'PopcornPlay' },
                        { id: 'fr', label: 'Français' },
                        { id: 'en', label: 'English' },
                        { id: 'other', label: 'Autres' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSourceLangTab(tab.id)}
                        className={`px-3 py-1.5 sm:py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                          sourceLangTab === tab.id
                            ? 'bg-white text-[#1C1410]'
                            : 'bg-white/10 text-white/75 hover:bg-white/20'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {/* Featured PopcornPlay Native Video.js Players */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filteredSources
                      .filter((s) => s.id === 'freeflix' || s.id === 'direct' || s.id === 'animesama')
                      .map((src) => {
                        const active = selectedProvider === src.id;
                        const isPremium = src.id === 'freeflix';
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => setSelectedProvider(src.id)}
                            className={`p-3.5 rounded-[16px] text-left border transition-all cursor-pointer relative ${
                              active
                                ? isPremium
                                  ? 'bg-gradient-to-br from-[#8A1C28] to-[#521018] border-[#F5DABF] text-white gold-glow'
                                  : 'bg-[#6C151E]/90 border-[#F5DABF]/80 text-white gold-glow'
                                : 'bg-white/[0.07] border-white/15 text-white/85 hover:bg-white/[0.13] hover:border-[#F5DABF]/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold tracking-tight truncate">
                                {src.shortLabel}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F5DABF]/15 text-[#F5DABF] shrink-0">
                                {src.quality}
                              </span>
                            </div>
                            <p className="text-[11px] text-white/80 mt-1.5 line-clamp-1">
                              {src.languageLabel}
                            </p>
                            <p className="text-[10px] text-white/55 mt-0.5 line-clamp-1">
                              {src.note}
                            </p>
                          </button>
                        );
                      })}
                  </div>

                  {/* External Backup Servers */}
                  {filteredSources.some(
                    (s) => s.id !== 'freeflix' && s.id !== 'direct' && s.id !== 'animesama'
                  ) && (
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                        Serveurs externes de secours
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                        {filteredSources
                          .filter((s) => s.id !== 'freeflix' && s.id !== 'direct' && s.id !== 'animesama')
                          .map((src) => {
                            const active = selectedProvider === src.id;
                            return (
                              <button
                                key={src.id}
                                type="button"
                                onClick={() => setSelectedProvider(src.id)}
                                className={`p-2.5 rounded-[14px] text-left border transition-all cursor-pointer ${
                                  active
                                    ? 'bg-[#6C151E]/85 border-[#F5DABF]/75 text-white'
                                    : 'bg-white/[0.05] border-white/10 text-white/80 hover:bg-white/[0.12] hover:text-white'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-xs font-bold truncate">{src.shortLabel}</span>
                                  {src.hostControl !== 'embed' && (
                                    <ShieldCheck className="w-3.5 h-3.5 text-[#5BC98A] shrink-0" />
                                  )}
                                </div>
                                <p className="text-[10px] text-white/60 truncate mt-0.5">
                                  {src.quality} · {src.languageCategory.toUpperCase()}
                                </p>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="liquid-glass-card rounded-[22px] p-5 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#F5DABF]">
                1 · Configurer la source personnalisée
              </p>

              {method === 'stream_url' && (
                <div className="space-y-2">
                  <input
                    type="url"
                    value={streamUrl}
                    onChange={(e) => setStreamUrl(e.target.value)}
                    placeholder="https://.../film.mp4 ou .m3u8"
                    className="w-full px-4 py-3 rounded-[14px] bg-black/30 border border-white/20 focus:outline-none focus:border-[#F5DABF] text-sm text-white placeholder:text-white/45"
                  />
                  <p className="text-xs text-white/65">
                    Les flux directs (.mp4 / .webm) offrent un contrôle 100% Hôte (Play, Pause, Avance, Synchro).
                  </p>
                </div>
              )}

              {method === 'embed_url' && (
                <div className="space-y-2">
                  <input
                    type="url"
                    value={embedUrl}
                    onChange={(e) => setEmbedUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... ou lien vidéo intégrable"
                    className="w-full px-4 py-3 rounded-[14px] bg-black/30 border border-white/20 focus:outline-none focus:border-[#F5DABF] text-sm text-white placeholder:text-white/45"
                  />
                  <p className="text-xs text-white/65">
                    Protégé automatiquement par le bloqueur de publicité intégré PopcornPlay.
                  </p>
                </div>
              )}

              {method === 'upload' && (
                <div className="space-y-3">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/ogg,video/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="w-full py-9 px-4 rounded-[16px] border-2 border-dashed border-[#F5DABF]/45 hover:border-[#F5DABF] disabled:opacity-75 bg-[#6C151E]/25 flex flex-col items-center gap-2 transition-colors cursor-pointer"
                  >
                    {uploading ? (
                      <Loader2 className="w-6 h-6 text-[#F5DABF] animate-spin" />
                    ) : uploadedToCloud ? (
                      <Check className="w-6 h-6 text-emerald-300" />
                    ) : (
                      <Upload className="w-6 h-6 text-white" />
                    )}
                    <span className="text-sm font-semibold text-white text-center">
                      {uploading
                        ? `Envoi vers Cloudflare R2… ${uploadProgress}%`
                        : uploadedName
                          ? uploadedName
                          : t.create.chooseFile}
                    </span>
                    {uploadedToCloud && !uploading && (
                      <span className="text-[11px] font-medium text-emerald-200">
                        Hébergée sur Cloudflare R2 · visible et synchronisée pour toute la salle
                      </span>
                    )}
                  </button>

                  {uploading && (
                    <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#F5DABF] transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}

                  {uploadError && (
                    <div className="rounded-xl bg-[#E0745E]/18 border border-[#E0745E]/45 px-3.5 py-2.5 text-xs text-[#FCD5CE]">
                      {uploadError}
                    </div>
                  )}

                  {r2Status.checked && !r2Status.configured && (
                    <div className="rounded-xl bg-amber-500/12 border border-amber-300/35 px-3.5 py-2.5 text-[11px] text-amber-100 leading-relaxed">
                      Stockage Cloudflare R2 non encore activé : ajoutez{' '}
                      <span className="font-mono font-semibold">R2_ACCOUNT_ID</span>,{' '}
                      <span className="font-mono font-semibold">R2_ACCESS_KEY_ID</span>,{' '}
                      <span className="font-mono font-semibold">R2_SECRET_ACCESS_KEY</span> et{' '}
                      <span className="font-mono font-semibold">R2_BUCKET_NAME</span> dans les Secrets
                      (et <span className="font-mono font-semibold">R2_PUBLIC_URL</span> en option). Sans R2,
                      le fichier ne sera lisible que sur votre propre appareil.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: 4. Paramètres de la salle + Lancement immédiat */}
        <div className="liquid-glass-card rounded-[22px] p-4 sm:p-5 space-y-4 lg:sticky lg:top-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5DABF]">
                {method === 'catalog' ? '4 · Paramètres de la salle' : '2 · Paramètres de la salle'}
              </span>
              {activeSourceOption && method === 'catalog' && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-white/85 truncate max-w-[150px]">
                  {activeSourceOption.shortLabel}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white/80">
                {t.create.titleLabel}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.create.titlePlaceholder}
                className="w-full px-3.5 py-2.5 rounded-[12px] bg-black/30 border border-white/20 focus:outline-none focus:border-[#F5DABF] text-sm font-medium text-white"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-white/80">
                {t.create.categoryLabel}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                      category === cat
                        ? 'bg-[#6C151E] text-white font-bold ring-1 ring-[#F5DABF]/50'
                        : 'glass-clear text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-white/80">
                {t.create.visibilityLabel}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'public', label: t.common.public, desc: t.create.publicDesc, icon: Globe },
                    { id: 'private', label: t.common.private, desc: t.create.privateDesc, icon: Lock },
                  ] as const
                ).map((v) => {
                  const Icon = v.icon;
                  const active = visibility === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVisibility(v.id)}
                      className={`p-3 rounded-[14px] text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#6C151E]/85 text-white ring-1 ring-[#F5DABF]/45'
                          : 'glass-clear text-white/85 hover:bg-white/15'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        <Icon className="w-3.5 h-3.5 text-[#F5DABF]" />
                        <span>{v.label}</span>
                      </div>
                      <p className="text-[11px] text-white/65 truncate mt-1">{v.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white/80">{t.create.capacityLabel}</span>
                <span className="inline-flex items-center gap-1 font-bold text-white tabular-nums">
                  <Users className="w-3.5 h-3.5 text-[#F5DABF]" />
                  {capacity} / {maxSeats} {t.common.seats}
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={maxSeats}
                value={capacity}
                disabled={maxSeats <= 2}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className={`w-full accent-[#6C151E] ${maxSeats <= 2 ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
              />
              {maxSeats === 2 && !isAdmin && (
                <p className="text-[11px] text-[#F5DABF]/90">
                  Mode gratuit : limité à 2 places et 1 salle ouverte à la fois.
                </p>
              )}
            </div>

            {canCustomCode && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/80 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#F5DABF]" />
                  <span>{t.create.customCodeLabel}</span>
                </label>
                <input
                  type="text"
                  maxLength={12}
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                  placeholder="Ex: CINECLUB"
                  className="w-full px-3.5 py-2 rounded-[12px] bg-black/30 border border-white/20 focus:outline-none focus:border-[#F5DABF] font-mono text-xs text-white uppercase tracking-wider"
                />
              </div>
            )}

            {friends.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-white/80 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#F5DABF]" />
                    <span>Inviter des amis</span>
                  </label>
                  {invitedFriendUids.length > 0 && (
                    <span className="text-[11px] font-bold text-[#F5DABF]">
                      {invitedFriendUids.length} sélectionné{invitedFriendUids.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {friends.map((friend) => {
                    const selected = invitedFriendUids.includes(friend.uid);
                    return (
                      <button
                        key={friend.uid}
                        type="button"
                        onClick={() =>
                          setInvitedFriendUids((prev) =>
                            prev.includes(friend.uid)
                              ? prev.filter((id) => id !== friend.uid)
                              : [...prev, friend.uid]
                          )
                        }
                        className={`inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#6C151E] text-[#F5DABF] ring-1 ring-[#F5DABF]/60'
                            : 'glass-clear text-white/85 hover:bg-white/15'
                        }`}
                      >
                        <CharacterAvatar
                          avatarUrl={friend.avatarUrl}
                          displayName={friend.displayName}
                          size={20}
                        />
                        {friend.status === 'in_room' ? (
                          <Projector className="w-3 h-3 text-[#F5DABF] shrink-0" />
                        ) : (
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              friend.status === 'online' ? 'bg-emerald-400' : 'bg-rose-500'
                            }`}
                          />
                        )}
                        <span className="max-w-[110px] truncate">{friend.displayName}</span>
                        {selected && <Check className="w-3 h-3 text-[#F5DABF] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {freeBlockedByActiveRoom && myActiveRoom && (
            <div className="rounded-[16px] border border-[#E0745E]/45 bg-[#6C151E]/35 p-3.5 space-y-2.5">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#F5DABF]">
                  Salle active en cours
                </p>
                <p className="text-[11px] text-white/80 leading-snug">
                  En mode gratuit, fermez « {myActiveRoom.title} » avant d’en ouvrir une nouvelle.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openRoom(myActiveRoom.code)}
                  className="flex-1 min-w-[120px] py-2 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Rejoindre ma salle
                </button>
                <button
                  type="button"
                  disabled={closingActive}
                  onClick={async () => {
                    setClosingActive(true);
                    try {
                      const res = await endRoom(myActiveRoom.id);
                      if (!res.ok) {
                        setSubmitError(res.error || 'Impossible de fermer la salle pour le moment.');
                      }
                    } finally {
                      setClosingActive(false);
                    }
                  }}
                  className="flex-1 min-w-[120px] py-2 px-3 rounded-full bg-[#E0745E]/35 hover:bg-[#E0745E]/55 border border-[#E0745E]/50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {closingActive && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Fermer la salle</span>
                </button>
              </div>
            </div>
          )}

          {submitError && (
            <div className="rounded-2xl bg-[#E0745E]/18 border border-[#E0745E]/45 px-3.5 py-2.5 text-xs text-[#FCD5CE]">
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploading || freeBlockedByActiveRoom}
            className="w-full py-3.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] disabled:opacity-50 disabled:cursor-not-allowed font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
            <span>{t.create.submit}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
