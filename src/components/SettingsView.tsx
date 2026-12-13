import React, { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Film,
  Globe,
  Headphones,
  Image as ImageIcon,
  Link as LinkIcon,
  Lock,
  Mic,
  MicOff,
  Moon,
  Play,
  Plus,
  RotateCcw,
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
import { BACKGROUND_PRESETS } from '../data/backgrounds';
import { CHARACTER_PRESETS, resolveCharacterByAvatarUrl, type CharacterPreset } from '../data/characters';
import { STREAMING_PLATFORMS, usePopcorn } from '../store/usePopcornStore';
import type { SourceProvider, StreamingPlatform } from '../types';
import { CharacterAvatar } from './CharacterAvatar';

const SOURCE_OPTIONS: { id: SourceProvider; label: string; langTag: string }[] = [
  { id: 'direct', label: 'PopcornPlay MP4', langTag: 'Principal · Anti-pub · Hôte' },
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
    lang,
    setLang,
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
    addFriend,
    removeFriend,
    rooms,
    catalog,
  } = usePopcorn();

  const [friendUsername, setFriendUsername] = useState('');
  const [friendDisplayName, setFriendDisplayName] = useState('');
  const [friendFeedback, setFriendFeedback] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [previewChar3D, setPreviewChar3D] = useState<CharacterPreset | null>(null);
  const [customUrlInput, setCustomUrlInput] = useState(customBackgroundUrl ?? '');
  const [bgPeriodFilter, setBgPeriodFilter] = useState<'all' | 'day' | 'night'>('all');

  if (!profile) return null;

  const activeCharacter = resolveCharacterByAvatarUrl(profile.avatar_url);
  const liveRoom = rooms.find((r) => r.status === 'live' && r.host_id === profile.id);
  const liveBackdrops = catalog
    .filter((c) => typeof c.backdropUrl === 'string' && c.backdropUrl.startsWith('https://'))
    .slice(0, 6);

  const handleAddFriend = (e: React.FormEvent) => {
    e.preventDefault();
    const created = addFriend(friendUsername, friendDisplayName);
    if (!created) {
      setFriendFeedback('Entrez un pseudo valide (ex: @luffy_nakama).');
      return;
    }
    setFriendUsername('');
    setFriendDisplayName('');
    setFriendFeedback(`${created.displayName} (@${created.username}) ajouté à vos amis.`);
    window.setTimeout(() => setFriendFeedback(null), 3200);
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
      setFriendFeedback(inviteUrl);
    }
  };

  const handleApplyCustomBg = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customUrlInput.trim();
    if (!trimmed) {
      setCustomBackgroundUrl(null);
      return;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      setCustomBackgroundUrl(trimmed);
    }
  };

  return (
    <div className="w-full space-y-5 sm:space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Paramètres</h1>
          <p className="text-xs sm:text-sm text-white/75 mt-1">
            Personnages 3D Sketchfab, fonds d’écran live, plateforme unique, historique, amis et lecteur PopcornPlay
          </p>
        </div>
      </div>

      {/* 1. 10 Famous 3D Characters from Sketchfab (Profile Avatar + Seated in CinemaRoom 3D) */}
      <section className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Mon Personnage 3D Sketchfab &amp; Photo de profil
              </h2>
              <p className="text-xs text-white/70">
                10 modèles officiels Sketchfab · Choisissez votre avatar et inspectez-le en 3D temps réel
              </p>
            </div>
          </div>

          {activeCharacter && (
            <div className="glass-clear rounded-full px-3.5 py-1.5 flex items-center gap-2">
              <CharacterAvatar
                avatarUrl={activeCharacter.avatarUrl}
                displayName={activeCharacter.name}
                size={22}
              />
              <span className="text-xs font-bold text-[#F5DABF]">{activeCharacter.name}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {CHARACTER_PRESETS.map((char) => {
            const isSelected = activeCharacter?.id === char.id;
            return (
              <div
                key={char.id}
                onClick={() => updateProfile({ avatar_url: char.avatarUrl })}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    updateProfile({ avatar_url: char.avatarUrl });
                  }
                }}
                className={`group relative rounded-[20px] p-3 text-left transition-all cursor-pointer flex flex-col items-center gap-2 ${
                  isSelected
                    ? 'glass-tinted ring-2 ring-[#F5DABF] gold-glow scale-[1.02]'
                    : 'glass-clear hover:bg-white/15'
                }`}
              >
                {isSelected && (
                  <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[#F5DABF] text-[#1C1410] flex items-center justify-center shadow">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}

                <div
                  className="w-16 h-16 rounded-full p-1 transition-transform duration-200 group-hover:scale-105"
                  style={{
                    background: `radial-gradient(circle at 30% 30%, ${char.accentColor}44, rgba(16,10,12,0.75))`,
                    boxShadow: isSelected ? `0 0 20px ${char.accentColor}55` : undefined,
                  }}
                >
                  <img
                    src={char.avatarUrl}
                    alt={char.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover"
                  />
                </div>

                <div className="w-full text-center space-y-0.5">
                  <p className="text-xs font-bold text-white truncate">{char.name}</p>
                  <p className="text-[10px] text-white/60 truncate">{char.franchise}</p>
                  <p className="text-[9px] text-white/45 truncate">Sketchfab · @{char.author}</p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewChar3D(char);
                  }}
                  className="mt-0.5 min-h-[34px] px-3 py-1.5 rounded-full bg-white/12 hover:bg-[#6C151E] text-[11px] font-semibold text-[#F5DABF] transition-colors cursor-pointer"
                >
                  Voir en 3D
                </button>
              </div>
            );
          })}
        </div>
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
            bgPeriodFilter === 'all' ? true : bg.period === bgPeriodFilter
          ).map((bg) => {
            const active = !customBackgroundUrl && backgroundTheme === bg.id;
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => setBackgroundTheme(bg.id)}
                className={`group relative rounded-[18px] overflow-hidden text-left transition-all cursor-pointer ${
                  active
                    ? 'ring-2 ring-[#F5DABF] gold-glow'
                    : 'ring-1 ring-white/18 hover:ring-white/40'
                }`}
              >
                <div className="h-24 w-full relative overflow-hidden">
                  <img
                    src={bg.imageUrl}
                    alt={bg.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0" style={{ background: bg.overlayCss }} />
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-[10px] font-semibold text-white/90 inline-flex items-center gap-1">
                    {bg.period === 'day' ? (
                      <Sun className="w-2.5 h-2.5 text-[#F5DABF]" />
                    ) : (
                      <Moon className="w-2.5 h-2.5 text-[#F5DABF]" />
                    )}
                    <span>{bg.period === 'day' ? 'Jour' : 'Nuit'}</span>
                  </span>
                  {active && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#F5DABF] text-[#1C1410] text-[10px] font-bold inline-flex items-center gap-1 shadow">
                      <Check className="w-3 h-3" />
                      Actif
                    </span>
                  )}
                </div>
                <div className="p-3 bg-black/50 backdrop-blur-md">
                  <p className="text-xs font-bold text-white truncate">{bg.name}</p>
                  <p className="text-[11px] text-white/65 truncate">{bg.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Live Cinema Backdrops + Custom Image URL (Pinterest / Web) */}
        <div className="pt-4 border-t border-white/12 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F5DABF] flex items-center gap-1.5">
              <LinkIcon className="w-3.5 h-3.5" />
              Image Live Cinéma ou URL Pinterest / Web
            </p>
            <span className="text-[11px] text-white/60">
              Collez une image directe (i.pinimg.com, Unsplash, TMDB…)
            </span>
          </div>

          <form onSubmit={handleApplyCustomBg} className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={customUrlInput}
              onChange={(e) => setCustomUrlInput(e.target.value)}
              placeholder="https://i.pinimg.com/originals/... ou URL d’image directe"
              className="flex-1 px-3.5 py-2.5 rounded-[14px] bg-black/30 border border-white/18 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#F5DABF]/60"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-[14px] bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold cursor-pointer shrink-0 transition-colors"
            >
              Appliquer ce fond
            </button>
          </form>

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

      {/* 4. Friends & Invitations */}
      <section className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6C151E]/80 text-[#F5DABF] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Amis &amp; Invitations ({friends.length})
              </h2>
              <p className="text-xs text-white/70">
                Retrouvez vos amis, ajoutez un pseudo ou envoyez un lien d’invitation PopcornPlay
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="px-4 py-2 rounded-full bg-[#6C151E] hover:brightness-110 text-[#F5DABF] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all gold-glow"
          >
            {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{inviteCopied ? 'Lien copié !' : 'Inviter des amis'}</span>
          </button>
        </div>

        <form onSubmit={handleAddFriend} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5">
          <input
            type="text"
            value={friendUsername}
            onChange={(e) => setFriendUsername(e.target.value)}
            placeholder="Pseudo de l’ami (ex: @naruto_cine)"
            className="px-3.5 py-2.5 rounded-[14px] bg-black/30 border border-white/18 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#F5DABF]/60"
          />
          <input
            type="text"
            value={friendDisplayName}
            onChange={(e) => setFriendDisplayName(e.target.value)}
            placeholder="Nom affiché (optionnel)"
            className="px-3.5 py-2.5 rounded-[14px] bg-black/30 border border-white/18 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#F5DABF]/60"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-[14px] bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </form>

        {friendFeedback && (
          <p className="text-xs text-[#F5DABF] font-semibold">{friendFeedback}</p>
        )}

        {friends.length === 0 ? (
          <div className="glass-clear rounded-[18px] p-5 text-center text-xs text-white/65">
            Aucun ami enregistré pour le moment. Ajoutez un pseudo ou partagez votre lien d’invitation !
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
                    ? 'En ligne'
                    : 'Hors ligne';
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
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      title="Inviter en salle"
                      className="w-7 h-7 rounded-full glass-clear hover:bg-white/20 text-white/85 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFriend(friend.id)}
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

      {/* Interactive Sketchfab 3D Character Inspector Modal */}
      {previewChar3D && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setPreviewChar3D(null)}
        >
          <div
            className="liquid-glass-dock rounded-t-[26px] sm:rounded-[24px] w-full max-w-lg p-4 sm:p-5 pb-safe space-y-3 bg-[#111111]/95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-white truncate">{previewChar3D.name}</h3>
                <p className="text-xs text-white/65 truncate">
                  {previewChar3D.franchise} · Modèle Sketchfab par @{previewChar3D.author}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewChar3D(null)}
                className="w-9 h-9 rounded-full glass-clear flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="aspect-[16/10] w-full rounded-[16px] overflow-hidden bg-black/60 border border-white/15">
              <iframe
                src={previewChar3D.embedUrl}
                title={previewChar3D.name}
                className="w-full h-full border-0"
                allow="autoplay; fullscreen; xr-spatial-tracking"
                allowFullScreen
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <a
                href={previewChar3D.sketchfabUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#F5DABF] hover:underline inline-flex items-center gap-1"
              >
                <span>Ouvrir sur Sketchfab</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <button
                type="button"
                onClick={() => {
                  updateProfile({ avatar_url: previewChar3D.avatarUrl });
                  setPreviewChar3D(null);
                }}
                className="min-h-[40px] px-4 py-2 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold cursor-pointer"
              >
                Utiliser ce personnage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
