import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Compass,
  Film,
  Home,
  KeyRound,
  Loader2,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Ambient, AnimatedLogo } from './components/Brand';
import { CharacterAvatar } from './components/CharacterAvatar';
import { CharactersGalleryView } from './components/CharactersGalleryView';
import { CinemaRoom } from './components/CinemaRoom';
import { CreateRoomView } from './components/CreateRoomView';
import { CustomCursor } from './components/CustomCursor';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreView } from './components/ExploreView';
import { FeedView } from './components/FeedView';
import { JoinModal } from './components/JoinModal';
import { LibraryView } from './components/LibraryView';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import {
  PopcornProvider,
  STREAMING_PLATFORMS,
  usePopcorn,
  type ActiveTab,
} from './store/usePopcornStore';
import type { CatalogItem } from './types';

function AppShell() {
  const {
    authReady,
    authAuthenticated,
    profile,
    t,
    activeTab,
    setActiveTab,
    activeRoomCode,
    joinRoom,
    setSearchQuery,
    homeFilter,
    setHomeFilter,
    selectedPlatform,
    setSelectedPlatform,
    joinRequests,
    respondJoinRequest,
    incomingFriendRequests,
    respondFriendRequest,
    roomInvites,
    respondRoomInvite,
    rooms,
  } = usePopcorn();
  const [joinOpen, setJoinOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [prefilledCatalog, setPrefilledCatalog] = useState<CatalogItem | null>(null);
  const catMenuRef = useRef<HTMLDivElement>(null);
  const mobileCatMenuRef = useRef<HTMLDivElement>(null);

  // Close Categories popover on outside click
  useEffect(() => {
    if (!catOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideDesktop = catMenuRef.current?.contains(target);
      const insideMobile = mobileCatMenuRef.current?.contains(target);
      if (!insideDesktop && !insideMobile) {
        setCatOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [catOpen]);

  // Support ?room=CODE query parameter deep link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code && profile) {
      void joinRoom(code);
    }
  }, [profile, joinRoom]);

  if (!authReady || (authAuthenticated && !profile)) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#08070B] text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <AnimatedLogo size={148} />
          <Loader2 className="w-5 h-5 text-[#F5DABF] animate-spin" />
        </div>
      </div>
    );
  }

  if (!profile) {
    return <AuthScreen />;
  }

  if (activeRoomCode) {
    return <CinemaRoom roomCode={activeRoomCode} />;
  }

  const handleSelectCatalogForRoom = (item: CatalogItem) => {
    setPrefilledCatalog(item);
    setActiveTab('create');
  };

  // Fixed left vertical dock (desktop) & mobile bottom dock
  const dockItems: {
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'feed', label: t.nav.feed, mobileLabel: t.nav.feed, icon: Home },
    { id: 'explore', label: t.nav.explore, mobileLabel: t.nav.explore, icon: Compass },
    { id: 'create', label: t.nav.create, mobileLabel: 'Ouvrir', icon: Plus },
    { id: 'library', label: t.nav.library, mobileLabel: t.nav.library, icon: Film },
    { id: 'settings', label: t.nav.settings, mobileLabel: 'Réglages', icon: Settings },
  ];

  const scheduledRooms = rooms.filter((r) => r.status === 'scheduled');
  const pendingCount =
    joinRequests.length +
    incomingFriendRequests.length +
    roomInvites.length +
    scheduledRooms.length;

  const isTopHomeActive =
    activeTab === 'feed' && homeFilter === 'home' && selectedPlatform === 'ALL';
  const isTopSeriesActive = activeTab === 'feed' && homeFilter === 'series';
  const isTopAnimActive = activeTab === 'feed' && homeFilter === 'animations';
  const isTopCatActive = activeTab === 'feed' && selectedPlatform !== 'ALL';

  return (
    <div className="min-h-screen md:h-[100dvh] md:overflow-hidden overflow-x-hidden relative flex items-start md:items-center justify-center p-0 md:px-[15px] md:py-5 lg:py-6">
      <Ambient cinema={false} />

      <div className="relative z-10 w-full flex items-center justify-center gap-3.5 lg:gap-4 md:h-full">
        {/* Fixed Left Vertical Liquid Glass Dock (never scrolls) */}
        <aside className="hidden md:flex flex-col items-center gap-2.5 liquid-glass-dock rounded-full p-2 shrink-0 self-center">
          {dockItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isPlus = item.id === 'create';
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === 'feed') {
                    setHomeFilter('home');
                    setSelectedPlatform('ALL');
                  }
                  setActiveTab(item.id);
                }}
                title={item.label}
                aria-label={item.label}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isPlus
                    ? `bg-[#6C151E] text-[#F5DABF] gold-glow hover:brightness-110 ring-1 ${
                        active ? 'ring-white scale-110' : 'ring-[#F5DABF]/45'
                      }`
                    : active
                      ? 'bg-white text-[#1C1410] shadow-[0_6px_18px_rgba(0,0,0,0.28)] scale-105'
                      : 'text-white/80 hover:text-white hover:bg-white/15'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </aside>

        {/* Fixed Rectangular Liquid Glass Window Shell (15px left/right viewport margin on web/tablet) */}
        <div className="flex-1 min-w-0 glass-shell md:rounded-[30px] overflow-hidden min-h-screen md:min-h-0 md:h-[calc(100dvh-2.5rem)] lg:h-[calc(100dvh-3rem)] md:max-h-[760px] flex flex-col">
          {/* Seamless Top Header Bar (No split line) */}
          <header className="shrink-0 z-30 pt-safe">
            <div className="px-3.5 sm:px-5 h-14 flex items-center justify-between gap-2 sm:gap-3">
              {/* Left: Brand Logo */}
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setHomeFilter('home');
                    setSelectedPlatform('ALL');
                    setActiveTab('feed');
                  }}
                  className="flex items-center cursor-pointer shrink-0 transition-transform duration-200 hover:scale-[1.03]"
                  aria-label="PopcornPlay Home"
                >
                  <img
                    src="/popcornplay-lockup.svg"
                    alt="PopcornPlay"
                    className="h-7 sm:h-9 lg:h-10 w-auto object-contain select-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                    draggable={false}
                  />
                </button>
              </div>

              {/* Center Web Navbar: strictly Home · Séries · Animations · Catégories (streaming platforms) */}
              <nav className="hidden md:flex items-center gap-1 lg:gap-1.5 min-w-0">
                <button
                  onClick={() => {
                    setHomeFilter('home');
                    setSelectedPlatform('ALL');
                    setActiveTab('feed');
                    setCatOpen(false);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isTopHomeActive
                      ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {t.nav.topHome}
                </button>

                <button
                  onClick={() => {
                    setHomeFilter('series');
                    setActiveTab('feed');
                    setCatOpen(false);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isTopSeriesActive
                      ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {t.nav.topSeries}
                </button>

                <button
                  onClick={() => {
                    setHomeFilter('animations');
                    setActiveTab('feed');
                    setCatOpen(false);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isTopAnimActive
                      ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {t.nav.topAnimations}
                </button>

                {/* Streaming Platform Categories Dropdown */}
                <div className="relative" ref={catMenuRef}>
                  <button
                    onClick={() => setCatOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      isTopCatActive || catOpen
                        ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <span>
                      {selectedPlatform !== 'ALL' ? selectedPlatform : t.nav.topCategories}
                    </span>
                    <ChevronDown className="w-3 h-3 text-white/80" />
                  </button>

                  {catOpen && (
                    <div className="absolute left-0 top-10 w-52 liquid-glass-dock rounded-[18px] p-2 space-y-1 z-50">
                      <button
                        onClick={() => {
                          setSelectedPlatform('ALL');
                          setActiveTab('feed');
                          setCatOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                          selectedPlatform === 'ALL'
                            ? 'bg-white text-[#1C1410]'
                            : 'text-white/85 hover:bg-white/15'
                        }`}
                      >
                        <span>Toutes les plateformes</span>
                        {selectedPlatform === 'ALL' && <Check className="w-3 h-3" />}
                      </button>

                      {STREAMING_PLATFORMS.map((platform) => {
                        const active = selectedPlatform === platform;
                        return (
                          <button
                            key={platform}
                            onClick={() => {
                              setSelectedPlatform(platform);
                              setActiveTab('feed');
                              setCatOpen(false);
                            }}
                            className={`w-full text-left px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                              active
                                ? 'bg-white text-[#1C1410]'
                                : 'text-white/85 hover:bg-white/15'
                            }`}
                          >
                            <span>{platform}</span>
                            {active && <Check className="w-3 h-3" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </nav>

              {/* Right Corner: Join Code + Notifications + Profile Pill */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">

                <button
                  onClick={() => setJoinOpen(true)}
                  title={t.feed.joinWithCode}
                  aria-label={t.feed.joinWithCode}
                  className="glass-clear w-9 h-9 md:w-8 md:h-8 rounded-full flex items-center justify-center text-white hover:bg-white/25 transition-colors cursor-pointer shrink-0"
                >
                  <KeyRound className="w-4 h-4 md:w-3.5 md:h-3.5" />
                </button>

                <button
                  onClick={() => setNotifOpen((v) => !v)}
                  title={t.cinema.requestsTitle}
                  aria-label={t.cinema.requestsTitle}
                  className="relative glass-clear w-9 h-9 md:w-8 md:h-8 rounded-full flex items-center justify-center text-white hover:bg-white/25 transition-colors cursor-pointer shrink-0"
                >
                  <Bell className="w-4 h-4 md:w-3.5 md:h-3.5" />
                  {pendingCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#6C151E] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {pendingCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('profile')}
                  className={`inline-flex items-center gap-2 rounded-full pl-1 pr-1.5 sm:pr-2.5 py-0.5 min-h-[36px] md:min-h-0 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'profile'
                      ? 'bg-white/26 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]'
                      : 'glass-clear hover:bg-white/20 text-white'
                  }`}
                >
                  <CharacterAvatar
                    avatarUrl={profile.avatar_url}
                    displayName={profile.display_name}
                    size={28}
                    className="ring-1 ring-[#F5DABF]/45"
                  />
                  <div className="hidden xl:block text-left leading-tight">
                    <p className="text-[11px] font-semibold text-white whitespace-nowrap">
                      {profile.display_name}
                    </p>
                    <p className="text-[9px] text-white/65 whitespace-nowrap">
                      @{profile.username}
                    </p>
                  </div>
                  <ChevronDown className="w-3 h-3 text-white/75 hidden sm:block" />
                </button>

                {/* Notifications / Friend Requests / Room Invites Popover */}
                {notifOpen && (
                  <div className="absolute right-0 top-11 w-[min(20rem,calc(100vw-24px))] liquid-glass-dock rounded-[20px] p-4 space-y-3 z-50">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-white">Notifications & Demandes</p>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="w-7 h-7 rounded-full hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center cursor-pointer"
                        aria-label={t.common.close}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {incomingFriendRequests.length === 0 &&
                    roomInvites.length === 0 &&
                    joinRequests.length === 0 &&
                    scheduledRooms.length === 0 ? (
                      <p className="text-xs text-white/70">{t.cinema.requestsEmpty}</p>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto no-scrollbar">
                        {roomInvites.map((inv) => (
                          <div
                            key={inv.id}
                            className="glass-clear rounded-xl p-2.5 space-y-2 border border-[#F5DABF]/25"
                          >
                            <div className="flex items-center gap-2.5">
                              <CharacterAvatar
                                avatarUrl={null}
                                displayName={inv.fromDisplayName}
                                size={30}
                                className="ring-1 ring-[#F5DABF]/45 shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-white truncate">
                                  {inv.fromDisplayName} t’invite en salle
                                </p>
                                <p className="text-[11px] text-[#F5DABF] truncate">
                                  {inv.roomTitle} · {inv.roomCode}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  setNotifOpen(false);
                                  void respondRoomInvite(inv.id, true);
                                }}
                                className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#6C151E] hover:brightness-110 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Rejoindre
                              </button>
                              <button
                                onClick={() => void respondRoomInvite(inv.id, false)}
                                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 text-[11px] font-semibold cursor-pointer"
                              >
                                Refuser
                              </button>
                            </div>
                          </div>
                        ))}

                        {incomingFriendRequests.map((fr) => (
                          <div key={fr.id} className="glass-clear rounded-xl p-2.5 flex items-center gap-2.5">
                            <CharacterAvatar
                              avatarUrl={fr.fromAvatarUrl}
                              displayName={fr.fromDisplayName}
                              size={30}
                              className="ring-1 ring-white/25 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-white truncate">{fr.fromDisplayName}</p>
                              <p className="text-[11px] text-white/70 truncate flex items-center gap-1">
                                <Users className="w-3 h-3 text-[#F5DABF] shrink-0" />
                                <span className="truncate">Demande d’ami · @{fr.fromUsername}</span>
                              </p>
                            </div>
                            <button
                              onClick={() => void respondFriendRequest(fr.id, false)}
                              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                              aria-label={t.common.cancel}
                            >
                              <X className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => void respondFriendRequest(fr.id, true)}
                              className="w-7 h-7 rounded-full bg-[#6C151E] text-white flex items-center justify-center cursor-pointer shrink-0"
                              aria-label="Accepter"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ))}

                        {joinRequests.map((req) => (
                          <div key={req.id} className="glass-clear rounded-xl p-2.5 flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-[#F5DABF] text-[#6C151E] text-xs font-bold flex items-center justify-center shrink-0">
                              {req.display_name.slice(0, 1)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-white truncate">{req.display_name}</p>
                              <p className="text-[11px] text-white/70 truncate">@{req.username}</p>
                            </div>
                            <button
                              onClick={() => respondJoinRequest(req.id, false)}
                              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                              aria-label={t.common.cancel}
                            >
                              <X className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => respondJoinRequest(req.id, true)}
                              className="w-7 h-7 rounded-full bg-[#6C151E] text-white flex items-center justify-center cursor-pointer"
                              aria-label={t.common.save}
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                        {scheduledRooms.map((sr) => (
                          <button
                            key={sr.id}
                            onClick={() => {
                              setNotifOpen(false);
                              setActiveTab('library');
                            }}
                            className="w-full text-left glass-clear rounded-xl p-2.5 hover:bg-white/15 transition-colors cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-white truncate">{sr.title}</p>
                            <p className="text-[11px] text-white/65">
                              {t.feed.scheduledHeading} · {sr.code}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Quick Feed Filter Strip (Accueil · Séries · Animations · Plateformes) */}
            {activeTab === 'feed' && (
              <div className="md:hidden px-3.5 pb-2 relative" ref={mobileCatMenuRef}>
                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    onClick={() => {
                      setHomeFilter('home');
                      setSelectedPlatform('ALL');
                      setCatOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isTopHomeActive
                        ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                        : 'glass-clear text-white/80'
                    }`}
                  >
                    {t.nav.topHome}
                  </button>

                  <button
                    onClick={() => {
                      setHomeFilter('series');
                      setCatOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isTopSeriesActive
                        ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                        : 'glass-clear text-white/80'
                    }`}
                  >
                    {t.nav.topSeries}
                  </button>

                  <button
                    onClick={() => {
                      setHomeFilter('animations');
                      setCatOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isTopAnimActive
                        ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                        : 'glass-clear text-white/80'
                    }`}
                  >
                    {t.nav.topAnimations}
                  </button>

                  <button
                    onClick={() => setCatOpen((v) => !v)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isTopCatActive || catOpen
                        ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                        : 'glass-clear text-white/80'
                    }`}
                  >
                    <span>
                      {selectedPlatform !== 'ALL' ? selectedPlatform : t.nav.topCategories}
                    </span>
                    <ChevronDown className="w-3 h-3 text-white/80" />
                  </button>
                </div>

                {catOpen && (
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 liquid-glass-dock rounded-[18px] p-2 z-50">
                    <button
                      onClick={() => {
                        setSelectedPlatform('ALL');
                        setCatOpen(false);
                      }}
                      className={`col-span-2 text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                        selectedPlatform === 'ALL'
                          ? 'bg-white text-[#1C1410]'
                          : 'text-white/85 hover:bg-white/15'
                      }`}
                    >
                      <span>Toutes les plateformes</span>
                      {selectedPlatform === 'ALL' && <Check className="w-3.5 h-3.5" />}
                    </button>

                    {STREAMING_PLATFORMS.map((platform) => {
                      const active = selectedPlatform === platform;
                      return (
                        <button
                          key={platform}
                          onClick={() => {
                            setSelectedPlatform(platform);
                            setCatOpen(false);
                          }}
                          className={`text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                            active
                              ? 'bg-white text-[#1C1410]'
                              : 'text-white/85 hover:bg-white/15'
                          }`}
                        >
                          <span className="truncate">{platform}</span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </header>

          {/* Main Content: Home uses fixed internal dual-pane layout; other tabs scroll internally inside glass shell */}
          {activeTab === 'feed' ? (
            <main className="relative z-10 flex-1 min-h-0 overflow-y-auto md:overflow-hidden px-3.5 sm:px-5 pt-2.5 sm:py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-4 no-scrollbar">
              <FeedView onSelectCatalogForRoom={handleSelectCatalogForRoom} />
            </main>
          ) : (
            <main className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar px-3.5 sm:px-6 pt-3.5 sm:pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-6">
              {activeTab === 'explore' && (
                <ExploreView onSelectCatalogForRoom={handleSelectCatalogForRoom} />
              )}
              {activeTab === 'create' && (
                <CreateRoomView prefilledCatalog={prefilledCatalog} />
              )}
              {activeTab === 'library' && <LibraryView />}
              {activeTab === 'settings' && <SettingsView />}
              {activeTab === 'characters' && <CharactersGalleryView />}
              {activeTab === 'profile' && <ProfileView />}
            </main>
          )}
        </div>
      </div>

      {/* Mobile Bottom Liquid Glass Tab Dock */}
      <nav
        aria-label="Navigation principale"
        style={{ bottom: 'max(0.625rem, env(safe-area-inset-bottom, 0px))' }}
        className="md:hidden fixed inset-x-2.5 z-40 liquid-glass-dock rounded-[24px] p-1.5 grid grid-cols-5 gap-1"
      >
        {dockItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const isPlus = item.id === 'create';
          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.id === 'feed') {
                  setHomeFilter('home');
                  setSelectedPlatform('ALL');
                }
                setActiveTab(item.id);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] transition-all cursor-pointer ${
                isPlus
                  ? `bg-[#6C151E] text-white font-bold gold-glow ${active ? 'ring-1 ring-[#F5DABF]' : ''}`
                  : active
                    ? 'bg-white text-[#1C1410] font-bold shadow-sm'
                    : 'text-white/80 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] leading-none whitespace-nowrap truncate max-w-full">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>

      <JoinModal open={joinOpen} onClose={() => setJoinOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PopcornProvider>
        <CustomCursor />
        <AppShell />
      </PopcornProvider>
    </ErrorBoundary>
  );
}
