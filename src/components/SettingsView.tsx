import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Film,
  Globe,
  Headphones,
  Image as ImageIcon,
  Link as LinkIcon,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Moon,
  Play,
  RotateCcw,
  Send,
  Server,
  Sparkles,
  Sun,
  Trash2,
  Tv,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { BACKGROUND_PRESETS, isVideoBackgroundUrl } from '../data/backgrounds';
import { CHARACTER_PRESETS, resolveCharacterByAvatarUrl } from '../data/characters';
import { STREAMING_PLATFORMS, usePopcorn } from '../store/usePopcornStore';
import type { SourceProvider, StreamingPlatform } from '../types';
import { CharacterAvatar } from './CharacterAvatar';
import { SketchfabCharacterGallery, SketchfabLiveViewport } from './SketchfabViewport';

const SOURCE_OPTIONS: { id: SourceProvider; label: string; langTag: string }[] = [
  { id: 'direct', label: 'PopcornPlay MP4', langTag: 'Principal · Anti-pub · Hôte' },
  { id: 'animesama', label: 'PopcornPlay Anime', langTag: 'Spécial Animés · VOSTFR / VF' },
  { id: 'frembed', label: 'Frembed VF / VOSTFR', langTag: 'Français' },
  { id: 'cineflix', label: 'CineFlix FR (25 Serveurs)', langTag: 'Français · Sous-titres FR' },
  { id: 'vidlink', label: 'VidLink FR / Multi', langTag: 'Proxy Anti-pub' },
  { id: 'cineby', label: 'Cineby HD', langTag: 'Multilingue' },
  { id: 'vidprime', label: 'VidPrime Multi-Serveurs', langTag: 'Autres langues' },
  { id: 'vidsrc', label: 'VidSrc HD', langTag: 'English' },
  { id: 'vidfast', label: 'VidFast Pro', langTag: 'English · Multi-Sub' },
  { id: 'youtube', label: 'YouTube Sync', langTag: 'Bande-annonce' },
];

const PLATFORM_BADGES: Record<StreamingPlatform, { tagline: string; color: string }> = {
  Netflix: { tagline: 'Séries & Films originaux', color: '#E50914' },
  'Prime Video': { tagline: 'Catalogue Amazon & Ciné', color: '#00A8E1' },
  'Disney+': { tagline: 'Disney, Pixar, Marvel & Star Wars', color: '#113CCF' },
  'Apple TV+': { tagline: 'Créations Apple Originals 4K', color: '#A1A1AA' },
  Max: { tagline: 'HBO, Warner Bros & DC', color: '#002BE7' },
  Crunchyroll: { tagline: 'Anime & Simulcast Japon', color: '#F47521' },
  'Canal+': { tagline: 'Cinéma récent & Créations FR', color: '#E11D48' },
};

function formatTimeShort(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`;
  return `${m} min`;
}

export function SettingsView() {
  const {
    profile,
    canUseLiveBg,
    canUse3DChars,
    lang,
    setLang,
    setActiveTab,
    updateProfile,
    defaultVisibility,
    setDefaultVisibility,
    defaultMicOn,
    setDefaultMicOn,
    preferredSource,
    setPreferredSource,
    backgroundTheme,
    setBackgroundTheme,
    customBackgroundUrl,
    setCustomBackgroundUrl,
    preferredPlatform,
    setPreferredPlatform,
    preferredAudioLang,
    setPreferredAudioLang,
    preferredQuality,
    setPreferredQuality,
    autoplayNext,
    setAutoplayNext,
    continueWatching,
    resumeWatching,
    removeContinueWatchingItem,
    clearContinueWatching,
    friends,
    incomingFriendRequests,
    outgoingFriendRequests,
    sendFriendRequest,
    respondFriendRequest,
    removeFriend,
    inviteFriendToRoom,
    rooms,
    catalog,
  } = usePopcorn();

  const [friendUsername, setFriendUsername] = useState('');
  const [friendFeedback, setFriendFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [sendingFriend, setSendingFriend] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState(customBackgroundUrl ?? '');
  const [bgPeriodFilter, setBgPeriodFilter] = useState<'all' | 'day' | 'night' | 'video'>('all');
  const [resolvingBg, setResolvingBg] = useState(false);
  const [bgFeedback, setBgFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const activeCharacter = resolveCharacterByAvatarUrl(profile?.avatar_url);
  // Put selected character first in the Settings scrollable row (16 live 3D avatars shown inline, 62 via "Voir tout")
  const shelfCharacters = useMemo(() => {
    const base = CHARACTER_PRESETS.slice(0, 16);
    if (!activeCharacter) return base;
    if (base.some((c) => c.id === activeCharacter.id)) {
      return [activeCharacter, ...base.filter((c) => c.id !== activeCharacter.id)];
    }
    return [activeCharacter, ...base.slice(0, 15)];
  }, [activeCharacter]);

  if (!profile) return null;

  const liveRoom = rooms.find(
    (r) => r.status === 'live' && (r.host_id === profile.id || r.members.some((m) => m.user_id === profile.id))
  );
  const liveBackdrops = catalog
    .filter((c) => typeof c.backdropUrl === 'string' && c.backdropUrl.startsWith('https://'))
    .slice(0, 6);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingFriend) return;
    setSendingFriend(true);
    const res = await sendFriendRequest(friendUsername);
    setSendingFriend(false);
    setFriendFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setFriendUsername('');
    window.setTimeout(() => setFriendFeedback(null), 4000);
  };

  const handleCopyInvite = async () => {
    const baseUrl = window.location.origin;
    const inviteUrl = liveRoom
      ? `${baseUrl}/?room=${liveRoom.code}`
      : `${baseUrl}/?invite=${encodeURIComponent(profile.username)}`;
    const inviteText = liveRoom
      ? `Rejoins ma salle PopcornPlay « ${liveRoom.title} » (${liveRoom.code}) : ${inviteUrl}`
      : `Rejoins-moi sur PopcornPlay (@${profile.username}) pour regarder nos films ensemble : ${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(inviteText);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2600);
    } catch {
      setFriendFeedback({ ok: true, text: inviteUrl });
    }
  };

  const handleInviteFriend = async (friendUid: string) => {
    const res = await inviteFriendToRoom(friendUid, liveRoom);
    setFriendFeedback({ ok: res.ok, text: res.message });
    window.setTimeout(() => setFriendFeedback(null), 3500);
  };

  const handleApplyCustomBg = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customUrlInput.trim();
    if (!trimmed) {
      setCustomBackgroundUrl(null);
      setBgFeedback(null);
      return;
    }
    if (trimmed.startsWith('/assets/') || trimmed.startsWith('/api/background/stream')) {
      setCustomBackgroundUrl(trimmed);
      setBgFeedback({ ok: true, text: 'Arrière-plan appliqué sans audio en boucle.' });
      return;
    }
    if (!/^https?:\/\//i.test(trimmed)) {
      setBgFeedback({ ok: false, text: 'Entrez un lien https:// valide (Pinterest, .mp4 ou image).' });
      return;
    }
    if (!canUseLiveBg && isVideoBackgroundUrl(trimmed)) {
      setBgFeedback({
        ok: false,
        text: 'Les fonds vidéo Live (.mp4) nécessitent le plan Fauteuil (2 500 FCFA/mois) ou le Pack Fonds Live (1 000 FCFA).',
      });
      return;
    }
    setResolvingBg(true);
    setBgFeedback(null);
    try {
      const resp = await fetch(`/api/background/resolve?url=${encodeURIComponent(trimmed)}`);
      const data = (await resp.json()) as {
        ok?: boolean;
        mediaType?: 'video' | 'image';
        url?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.url) {
        setBgFeedback({
          ok: false,
          text: data.error ?? 'Impossible de résoudre cette URL (essayez un autre lien Pinterest ou .mp4).',
        });
        return;
      }
      if (data.mediaType === 'video' && !canUseLiveBg) {
        setBgFeedback({
          ok: false,
          text: 'Vidéo Live réservée aux plans Fauteuil+, VVIP à vie ou Pack Fonds Live (1 000 FCFA).',
        });
        return;
      }
      setCustomBackgroundUrl(data.url);
      setCustomUrlInput(data.url);
      setBgFeedback({
        ok: true,
        text:
          data.mediaType === 'video'
            ? 'Vidéo live détectée et appliquée en boucle sans audio !'
            : 'Image personnalisée appliquée en arrière-plan !',
      });
    } catch {
      setBgFeedback({
        ok: false,
        text: 'Erreur réseau lors de la résolution du média.',
      });
    } finally {
      setResolvingBg(false);
    }
  };

  return (
    <div className="w-full space-y-5 sm:space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Paramètres</h1>
          <p className="text-xs sm:text-sm text-white/75 mt-1">
            Personnages 3D animés, fonds d’écran live, plateforme unique, historique, amis et lecteur PopcornPlay
          </p>
        </div>
      </div>

      {/* 1. Interactive 3D Characters (Free Orbit + Mouvement button + Scrollable Row + Voir tout) */}
      <section className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <span>Personnages 3D ({CHARACTER_PRESETS.length})</span>
                {!canUse3DChars && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/35 text-[10px] font-bold inline-flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" />
                    Loge / Pack 3D
                  </span>
                )}
              </h2>
              <p className="text-xs text-white/70">
                {canUse3DChars
                  ? 'Faites pivoter librement votre personnage en 3D et lancez ses animations'
                  : 'Réservé aux plans Loge+, VVIP à vie ou Pack Personnages 3D (1 200 FCFA)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab(canUse3DChars ? 'characters' : 'profile')}
            className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <span>{canUse3DChars ? `Voir tout (${CHARACTER_PRESETS.length})` : 'Débloquer'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {canUse3DChars ? (
          <>
            {activeCharacter && (
              <div className="glass-clear rounded-[20px] p-3.5 flex flex-col sm:flex-row items-center gap-4 border border-white/12">
                <SketchfabLiveViewport
                  uid={activeCharacter.uid}
                  thumbUrl={activeCharacter.thumbUrl}
                  name={activeCharacter.name}
                  priority="high"
                  interactive
                  showMoveButton
                  className="w-full sm:w-[270px] h-[185px] rounded-[16px] border border-[#F5DABF]/35 bg-[#120d11] shrink-0"
                />
                <div className="min-w-0 flex-1 w-full space-y-1.5 text-center sm:text-left">
                  <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-[#F5DABF] font-semibold">
                    <CharacterAvatar
                      avatarUrl={activeCharacter.avatarUrl}
                      displayName={activeCharacter.name}
                      size={20}
                    />
                    <span>Personnage actif</span>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span className="text-white/70 font-medium truncate">{activeCharacter.category}</span>
                  </div>
                  <p className="font-display text-lg font-bold text-white truncate">{activeCharacter.name}</p>
                  <p className="text-xs text-white/65">
                    Glisser pour bouger · Molette pour zoomer · Bouton « Mouvement » pour animer
                  </p>
                </div>
              </div>
            )}

            <SketchfabCharacterGallery
              characters={shelfCharacters}
              selectedId={activeCharacter?.id}
              onSelect={(char) => updateProfile({ avatar_url: char.avatarUrl })}
              layout="row"
              stageHeightClass="h-[132px]"
            />
          </>
        ) : (
          <div className="glass-clear rounded-[18px] p-5 border border-amber-300/25 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-center sm:text-left flex-col sm:flex-row">
              <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-300/35 text-amber-300 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-white">Non inclus dans le plan gratuit Strapontin</p>
                <p className="text-xs text-white/70">
                  En mode gratuit, seule votre photo de profil s’affiche sur les fauteuils. Passez au plan Loge (5 000 FCFA/mois), VVIP à vie ou prenez le Pack Personnages 3D (1 200 FCFA).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="px-4 py-2.5 rounded-full bg-[#F5DABF] text-[#1C1410] hover:bg-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              Voir les offres
            </button>
          </div>
        )}
      </section>

      {/* 2. Real Background Images + Live Cinema Backdrops + Custom Pinterest / Web URL */}
      <section className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">Image de fond &amp; Ambiance</h2>
              <p className="text-xs text-white/70">
                Images haute définition générées, scènes cinéma live ou URL personnalisée (Pinterest, web…)
              </p>
            </div>
          </div>

          {customBackgroundUrl && (
            <button
              type="button"
              onClick={() => {
                setCustomBackgroundUrl(null);
                setCustomUrlInput('');
              }}
              className="glass-clear px-3 py-1.5 rounded-full text-xs font-semibold text-[#F5DABF] hover:bg-white/15 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Revenir aux thèmes</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'Toutes les ambiances', icon: Sparkles },
              { id: 'video', label: 'Vidéos Live (.mp4)', icon: Video },
              { id: 'day', label: 'Journée', icon: Sun },
              { id: 'night', label: 'Soirée & Nuit', icon: Moon },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = bgPeriodFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBgPeriodFilter(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-[#1C1410] font-bold'
                    : 'glass-clear text-white/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {BACKGROUND_PRESETS.filter((bg) =>
            bgPeriodFilter === 'all'
              ? true
              : bgPeriodFilter === 'video'
                ? bg.mediaType === 'video'
                : bg.period === bgPeriodFilter
          ).map((bg) => {
            const isVideo = bg.mediaType === 'video' && Boolean(bg.videoUrl);
            const isLocked = isVideo && !canUseLiveBg;
            const active = !customBackgroundUrl && backgroundTheme === bg.id && !isLocked;
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => {
                  if (isLocked) {
                    setBgFeedback({
                      ok: false,
                      text: 'Les fonds vidéo Live (.mp4) nécessitent le plan Fauteuil (2 500 FCFA/mois), VVIP à vie ou le Pack Fonds Live (1 000 FCFA).',
                    });
                    return;
                  }
                  setCustomBackgroundUrl(null);
                  setBgFeedback(null);
                  setBackgroundTheme(bg.id);
                }}
                className={`group relative rounded-[18px] overflow-hidden text-left transition-all cursor-pointer ${
                  active
                    ? 'ring-2 ring-[#F5DABF] gold-glow'
                    : isLocked
                      ? 'ring-1 ring-amber-300/25 opacity-85 hover:opacity-100'
                      : 'ring-1 ring-white/18 hover:ring-white/40'
                }`}
              >
                <div className="h-24 w-full relative overflow-hidden bg-black/50">
                  {isVideo && !isLocked ? (
                    <video
                      src={bg.videoUrl}
                      poster={bg.imageUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover pointer-events-none transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <img
                      src={bg.imageUrl}
                      alt={bg.name}
                      className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                        isLocked ? 'grayscale-[45%] brightness-[0.65]' : ''
                      }`}
                    />
                  )}
                  <div className="absolute inset-0" style={{ background: bg.overlayCss }} />
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md text-[10px] font-semibold text-white/90 inline-flex items-center gap-1">
                    {isVideo ? (
                      <>
                        {isLocked ? (
                          <Lock className="w-2.5 h-2.5 text-amber-300" />
                        ) : (
                          <Video className="w-2.5 h-2.5 text-[#F5DABF]" />
                        )}
                        <span>{isLocked ? 'Live · Verrouillé' : 'Live .mp4'}</span>
                      </>
                    ) : bg.period === 'day' ? (
                      <>
                        <Sun className="w-2.5 h-2.5 text-[#F5DABF]" />
                        <span>Jour</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-2.5 h-2.5 text-[#F5DABF]" />
                        <span>Nuit</span>
                      </>
                    )}
                  </span>
                  {active && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#F5DABF] text-[#1C1410] text-[10px] font-bold inline-flex items-center gap-1 shadow">
                      <Check className="w-3 h-3" />
                      Actif
                    </span>
                  )}
                  {isLocked && (
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-amber-400/90 text-[#1C1410] text-[10px] font-extrabold shadow">
                      Fauteuil+
                    </span>
                  )}
                </div>
                <div className="p-3 bg-black/50 backdrop-blur-md">
                  <p className="text-xs font-bold text-white truncate">{bg.name}</p>
                  <p className="text-[11px] text-white/65 truncate">
                    {isLocked ? 'Plan Fauteuil ou Pack Fonds Live' : bg.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Live Cinema Backdrops + Custom Video / Pinterest / Web URL */}
        <div className="pt-4 border-t border-white/12 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F5DABF] flex items-center gap-1.5">
              {canUseLiveBg ? <LinkIcon className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-300" />}
              {canUseLiveBg
                ? 'Vidéo Live (.mp4), Pinterest (pin.it) ou Image URL'
                : 'Image URL personnalisée (vidéo Live dès Fauteuil)'}
            </p>
            <span className="text-[11px] text-white/60">
              {canUseLiveBg
                ? 'Sans audio en boucle · Ex: https://pin.it/3kYjfchXu ou lien .mp4 direct'
                : 'Débloquez les vidéos Live via Fauteuil+ ou Pack Fonds Live'}
            </span>
          </div>

          <form onSubmit={handleApplyCustomBg} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customUrlInput}
              onChange={(e) => setCustomUrlInput(e.target.value)}
              placeholder="https://pin.it/3kYjfchXu, lien Pinterest vidéo, .mp4 direct ou image…"
              className="flex-1 px-3.5 py-2.5 rounded-[14px] bg-black/30 border border-white/18 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#F5DABF]/60"
            />
            <button
              type="submit"
              disabled={resolvingBg}
              className="px-4 py-2.5 rounded-[14px] bg-white text-[#1C1410] hover:bg-[#F5DABF] disabled:opacity-60 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              {resolvingBg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{resolvingBg ? 'Résolution...' : 'Appliquer ce fond'}</span>
            </button>
          </form>

          {bgFeedback && (
            <p className={`text-xs font-semibold ${bgFeedback.ok ? 'text-[#F5DABF]' : 'text-rose-300'}`}>
              {bgFeedback.text}
            </p>
          )}

          {liveBackdrops.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] text-white/65 font-semibold">
                Fonds cinéma Live en direct (tendances du moment) :
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {liveBackdrops.map((item) => {
                  const url = item.backdropUrl as string;
                  const active = customBackgroundUrl === url;
                  return (
                    <button
                      key={`live-bg-${item.id}`}
                      type="button"
                      onClick={() => {
                        setCustomBackgroundUrl(url);
                        setCustomUrlInput(url);
                      }}
                      className={`group relative rounded-[14px] overflow-hidden aspect-video text-left cursor-pointer transition-all ${
                        active
                          ? 'ring-2 ring-[#F5DABF] gold-glow'
                          : 'ring-1 ring-white/15 hover:ring-white/40'
                      }`}
                    >
                      <img
                        src={url}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                      <span className="absolute bottom-1.5 left-2 right-2 text-[10px] font-bold text-white truncate">
                        {item.title}
                      </span>
                      {active && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#F5DABF] text-[#1C1410] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. Single Preferred Streaming Platform */}
      <section className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Plateforme de streaming unique
              </h2>
              <p className="text-xs text-white/70">
                Filtrez automatiquement votre accueil sur votre plateforme favorite (ou affichez tout)
              </p>
            </div>
          </div>
          <span className="glass-clear px-3 py-1 rounded-full text-xs font-bold text-[#F5DABF]">
            {preferredPlatform === 'ALL' ? 'Toutes les plateformes' : preferredPlatform}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setPreferredPlatform('ALL')}
            className={`rounded-[16px] p-3 text-left transition-all cursor-pointer ${
              preferredPlatform === 'ALL'
                ? 'bg-white text-[#1C1410] shadow-lg'
                : 'glass-clear text-white hover:bg-white/15'
            }`}
          >
            <p className="text-xs font-bold">Toutes</p>
            <p className={`text-[10px] mt-0.5 ${preferredPlatform === 'ALL' ? 'text-[#1C1410]/70' : 'text-white/60'}`}>
              Catalogue complet
            </p>
          </button>

          {STREAMING_PLATFORMS.map((plat) => {
            const active = preferredPlatform === plat;
            const meta = PLATFORM_BADGES[plat];
            return (
              <button
                key={plat}
                type="button"
                onClick={() => setPreferredPlatform(plat)}
                className={`rounded-[16px] p-3 text-left transition-all cursor-pointer ${
                  active
                    ? 'glass-tinted ring-2 ring-[#F5DABF] gold-glow'
                    : 'glass-clear hover:bg-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{plat}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: meta.color }}
                  />
                </div>
                <p className="text-[10px] text-white/65 mt-0.5 truncate">{meta.tagline}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Real Friends, Requests & Live Invitations */}
      <section className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Amis réels &amp; Invitations ({friends.length})
              </h2>
              <p className="text-xs text-white/70">
                Envoyez une demande à un vrai pseudo PopcornPlay, suivez qui est connecté et invitez en salle
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="px-4 py-2 rounded-full bg-[#6C151E] hover:brightness-110 text-[#F5DABF] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all gold-glow"
          >
            {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{inviteCopied ? 'Lien copié !' : 'Copier lien d’invitation'}</span>
          </button>
        </div>

        <form onSubmit={handleAddFriend} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={friendUsername}
            onChange={(e) => setFriendUsername(e.target.value)}
            placeholder="Pseudo exact de l’utilisateur (ex: @shallum_arel)"
            className="flex-1 px-3.5 py-2.5 rounded-[14px] bg-black/30 border border-white/18 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#F5DABF]/60"
          />
          <button
            type="submit"
            disabled={sendingFriend}
            className="px-5 py-2.5 rounded-[14px] bg-white text-[#1C1410] hover:bg-[#F5DABF] disabled:opacity-60 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{sendingFriend ? 'Envoi...' : 'Envoyer une demande'}</span>
          </button>
        </form>

        {friendFeedback && (
          <p className={`text-xs font-semibold ${friendFeedback.ok ? 'text-[#F5DABF]' : 'text-rose-300'}`}>
            {friendFeedback.text}
          </p>
        )}

        {/* Incoming Pending Friend Requests */}
        {incomingFriendRequests.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5DABF]">
              Demandes reçues ({incomingFriendRequests.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {incomingFriendRequests.map((req) => (
                <div
                  key={req.id}
                  className="glass-tinted rounded-[16px] p-3 flex items-center gap-3 border border-[#F5DABF]/30"
                >
                  <CharacterAvatar
                    avatarUrl={req.fromAvatarUrl}
                    displayName={req.fromDisplayName}
                    size={36}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{req.fromDisplayName}</p>
                    <p className="text-[11px] text-white/70 truncate">@{req.fromUsername}</p>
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
          </div>
        )}

        {/* Outgoing Pending Requests */}
        {outgoingFriendRequests.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/70">
            <span className="font-semibold text-white/85">Demandes en attente :</span>
            {outgoingFriendRequests.map((r) => (
              <span key={r.id} className="px-2.5 py-1 rounded-full glass-clear text-white/80">
                @{r.toUsername}
              </span>
            ))}
          </div>
        )}

        {friends.length === 0 ? (
          <div className="glass-clear rounded-[18px] p-5 text-center text-xs text-white/65">
            Vous n’avez pas encore d’amis sur PopcornPlay. Recherchez un utilisateur par son @pseudo pour lui envoyer une vraie demande d’ami !
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {friends.map((friend) => {
              const statusColor =
                friend.status === 'in_room'
                  ? 'bg-emerald-400'
                  : friend.status === 'online'
                    ? 'bg-sky-400'
                    : 'bg-white/35';
              const statusLabel =
                friend.status === 'in_room'
                  ? `En salle · ${friend.roomTitle ?? 'Cinéma'}`
                  : friend.status === 'online'
                    ? 'Connecté'
                    : 'Déconnecté';
              return (
                <div
                  key={friend.id}
                  className="glass-clear rounded-[18px] p-3.5 flex items-center gap-3"
                >
                  <div className="relative shrink-0">
                    <CharacterAvatar
                      avatarUrl={friend.avatarUrl}
                      displayName={friend.displayName}
                      size={40}
                    />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[#140B0D] ${statusColor}`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{friend.displayName}</p>
                    <p className="text-[11px] text-white/65 truncate">@{friend.username}</p>
                    <p className="text-[10px] text-[#F5DABF]/85 truncate mt-0.5">{statusLabel}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {liveRoom && (
                      <button
                        type="button"
                        onClick={() => void handleInviteFriend(friend.uid)}
                        title={`Inviter dans ${liveRoom.title}`}
                        className="px-2.5 h-7 rounded-full bg-[#6C151E] hover:brightness-110 text-[#F5DABF] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>Inviter</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void removeFriend(friend.uid)}
                      title="Retirer cet ami"
                      className="w-7 h-7 rounded-full glass-clear hover:bg-[#6C151E]/80 text-white/70 hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Watch History */}
      <section className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Historique de visionnage ({continueWatching.length})
              </h2>
              <p className="text-xs text-white/70">
                Reprenez vos films et séries là où vous vous êtes arrêté ou nettoyez votre historique
              </p>
            </div>
          </div>

          {continueWatching.length > 0 && (
            <button
              type="button"
              onClick={() => void clearContinueWatching()}
              className="glass-clear px-3.5 py-1.5 rounded-full text-xs font-semibold text-white/85 hover:bg-[#6C151E]/75 hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Tout effacer</span>
            </button>
          )}
        </div>

        {continueWatching.length === 0 ? (
          <div className="glass-clear rounded-[18px] p-5 text-center text-xs text-white/65 flex flex-col items-center gap-2">
            <Film className="w-5 h-5 text-[#F5DABF]/70" />
            <p>Votre historique de visionnage est vide.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {continueWatching.map((item) => {
              const pct = Math.max(2, Math.min(100, Math.round(item.progressRatio * 100)));
              return (
                <div
                  key={item.id}
                  className="glass-clear rounded-[18px] p-3 flex items-center gap-3"
                >
                  <img
                    src={item.posterUrl}
                    alt={item.title}
                    className="w-14 h-20 rounded-xl object-cover shrink-0 bg-black/40"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-white truncate">{item.title}</p>
                      {item.season && item.episode && (
                        <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold text-[#F5DABF] shrink-0">
                          S{item.season}·E{item.episode}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-white/65">
                      {formatTimeShort(item.position)} / {formatTimeShort(item.duration)} · {pct}%
                    </p>
                    <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F5DABF]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void resumeWatching(item)}
                      title="Reprendre"
                      className="w-8 h-8 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] flex items-center justify-center cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeContinueWatchingItem(item.id)}
                      title="Supprimer de l’historique"
                      className="w-8 h-8 rounded-full glass-clear hover:bg-[#6C151E]/80 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Playback, Audio, Quality & Room Defaults */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-5 space-y-5">
          {/* Interface Language */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#6C151E]/75 text-[#F5DABF] flex items-center justify-center shrink-0">
                <Globe className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">Langue de l’interface</p>
                <p className="text-xs text-white/65">Français / English</p>
              </div>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              {(
                [
                  { id: 'fr', label: 'Français' },
                  { id: 'en', label: 'English' },
                ] as const
              ).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLang(l.id)}
                  className={`flex-1 sm:flex-none min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    lang === l.id ? 'bg-white text-[#1C1410]' : 'glass-clear text-white hover:bg-white/20'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Default Visibility */}
          <div className="pt-4 border-t border-white/12 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#6C151E]/75 text-[#F5DABF] flex items-center justify-center shrink-0">
                <Lock className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">Visibilité par défaut des salles</p>
                <p className="text-xs text-white/65">À l’ouverture ou reprise d’une séance</p>
              </div>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              {(
                [
                  { id: 'public', label: 'Publique' },
                  { id: 'private', label: 'Privée' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setDefaultVisibility(v.id)}
                  className={`flex-1 sm:flex-none min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    defaultVisibility === v.id
                      ? 'bg-white text-[#1C1410]'
                      : 'glass-clear text-white hover:bg-white/20'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {/* Default Mic */}
          <div className="pt-4 border-t border-white/12 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#6C151E]/75 text-[#F5DABF] flex items-center justify-center shrink-0">
                {defaultMicOn ? <Mic className="w-4.5 h-4.5" /> : <MicOff className="w-4.5 h-4.5" />}
              </div>
              <div>
                <p className="text-sm font-bold text-white">Micro à l’entrée en salle</p>
                <p className="text-xs text-white/65">Activer ou couper automatiquement</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDefaultMicOn(!defaultMicOn)}
              className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                defaultMicOn ? 'bg-white text-[#1C1410]' : 'glass-clear text-white hover:bg-white/20'
              }`}
            >
              {defaultMicOn ? 'Activé' : 'Coupé'}
            </button>
          </div>

          {/* Autoplay Next */}
          <div className="pt-4 border-t border-white/12 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#6C151E]/75 text-[#F5DABF] flex items-center justify-center shrink-0">
                <Video className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">Enchaînement automatique</p>
                <p className="text-xs text-white/65">Proposer automatiquement la suite d’un épisode</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAutoplayNext(!autoplayNext)}
              className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                autoplayNext ? 'bg-white text-[#1C1410]' : 'glass-clear text-white hover:bg-white/20'
              }`}
            >
              {autoplayNext ? 'Activé' : 'Désactivé'}
            </button>
          </div>
        </div>

        {/* PopcornPlay Default Player Audio, Quality & Source */}
        <div className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-5 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#6C151E]/75 text-[#F5DABF] flex items-center justify-center shrink-0">
              <Server className="w-4.5 h-4.5" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Source par défaut du lecteur</p>
              <p className="text-xs text-white/65">PopcornPlay principal avec bloqueur de pub intégré</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SOURCE_OPTIONS.map((opt) => {
              const active = preferredSource === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreferredSource(opt.id)}
                  className={`px-3.5 py-2.5 rounded-[16px] text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-[#6C151E] text-[#F5DABF] ring-1 ring-[#F5DABF]/60 gold-glow'
                      : 'glass-clear text-white/80 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <span className="text-xs font-semibold truncate">{opt.label}</span>
                  <span className="text-[10px] opacity-75 shrink-0">{opt.langTag}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-white/12 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#6C151E]/75 text-[#F5DABF] flex items-center justify-center shrink-0">
                <Headphones className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">Audio préféré PopcornPlay</p>
                <p className="text-xs text-white/65">Piste sélectionnée par défaut</p>
              </div>
            </div>
            <div className="flex gap-1.5 w-full sm:w-auto">
              {(
                [
                  { id: 'fr', label: 'Français' },
                  { id: 'en', label: 'English' },
                  { id: 'es', label: 'Español' },
                ] as const
              ).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setPreferredAudioLang(a.id)}
                  className={`flex-1 sm:flex-none min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    preferredAudioLang === a.id
                      ? 'bg-white text-[#1C1410]'
                      : 'glass-clear text-white hover:bg-white/20'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-white/12 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-white">Qualité vidéo préférée</p>
              <p className="text-xs text-white/65">Résolution PopcornPlay à l’ouverture</p>
            </div>
            <div className="flex gap-1.5 w-full sm:w-auto">
              {(['1080p', '720p', '480p'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setPreferredQuality(q)}
                  className={`flex-1 sm:flex-none min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    preferredQuality === q
                      ? 'bg-white text-[#1C1410]'
                      : 'glass-clear text-white hover:bg-white/20'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}
