import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Film,
  Home,
  KeyRound,
  Loader2,
  Plus,
  Settings,
  User,
  Users,
  X,
} from 'lucide-react';
import { Ambient, PopcornExplosionLoader } from './components/Brand';
import { CharacterAvatar } from './components/CharacterAvatar';
import { CustomCursor } from './components/CustomCursor';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeedView } from './components/FeedView';
import { MobileRadialMenu, type RadialNavItem } from './components/MobileRadialMenu';
import { formatCountdown, isRoomVisibleInNotifications } from './lib/roomHelpers';
import {
  PopcornProvider,
  STREAMING_PLATFORMS,
  usePopcorn,
  type ActiveTab,
} from './store/usePopcornStore';
import type { CatalogItem } from './types';

const AuthScreen = lazy(() =>
  import('./components/AuthScreen').then((m) => ({ default: m.AuthScreen }))
);
const CharactersGalleryView = lazy(() =>
  import('./components/CharactersGalleryView').then((m) => ({ default: m.CharactersGalleryView }))
);
const CinemaRoom = lazy(() =>
  import('./components/CinemaRoom').then((m) => ({ default: m.CinemaRoom }))
);
const CreateRoomView = lazy(() =>
  import('./components/CreateRoomView').then((m) => ({ default: m.CreateRoomView }))
);
const ExploreView = lazy(() =>
  import('./components/ExploreView').then((m) => ({ default: m.ExploreView }))
);
const FriendsView = lazy(() =>
  import('./components/FriendsView').then((m) => ({ default: m.FriendsView }))
);
const JoinModal = lazy(() =>
  import('./components/JoinModal').then((m) => ({ default: m.JoinModal }))
);
const LibraryView = lazy(() =>
  import('./components/LibraryView').then((m) => ({ default: m.LibraryView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const SharedWatchlistModal = lazy(() =>
  import('./components/SharedWatchlistModal').then((m) => ({ default: m.SharedWatchlistModal }))
);

function ViewFallback() {
  return (
    <div className="w-full h-full min-h-[240px] flex items-center justify-center">
      <Loader2 className="w-6 h-6 text-[#F5DABF]/80 animate-spin" />
    </div>
  );
}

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
    friends,
    savedCodeRooms,
    appNotices,
    activeToast,
    dismissAppNotice,
    dismissActiveToast,
    hostGrace,
    startHostGrace,
    openRoom,
    exitRoom,
    leaveRoom,
    endRoom,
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

  const [sharedListParam, setSharedListParam] = useState<string | null>(null);
  const [sharedListOwner, setSharedListOwner] = useState<string | null>(null);

  // Support ?room=CODE and ?list=... query parameter deep links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code && profile) {
      void joinRoom(code);
    }
    const list = params.get('list');
    if (list && profile) {
      setSharedListParam(list);
      setSharedListOwner(params.get('by'));
    }
  }, [profile, joinRoom]);

  // Live 1s ticker for host 3-minute Back grace countdown
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    if (!hostGrace) return;
    setNowTs(Date.now());
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hostGrace]);

  // Intercept browser/device Back while inside a room
  useEffect(() => {
    if (!activeRoomCode || !profile) return;
    const onPopState = () => {
      const room = rooms.find(
        (r) => r.code.toUpperCase() === activeRoomCode.toUpperCase()
      );
      if (room && room.host_id === profile.id && room.status !== 'ended') {
        startHostGrace({ id: room.id, code: room.code, title: room.title });
        exitRoom();
      } else if (room) {
        void leaveRoom(room.id);
      } else {
        exitRoom();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeRoomCode, profile, rooms, startHostGrace, exitRoom, leaveRoom]);

  if (!authReady || (authAuthenticated && !profile)) {
    return <PopcornExplosionLoader />;
  }

  if (!profile) {
    return (
      <Suspense fallback={<PopcornExplosionLoader />}>
        <AuthScreen />
      </Suspense>
    );
  }

  if (activeRoomCode) {
    return (
      <>
        <Suspense fallback={<PopcornExplosionLoader />}>
          <CinemaRoom roomCode={activeRoomCode} />
        </Suspense>
        {activeToast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] w-[min(26rem,calc(100vw-24px))] liquid-glass-dock rounded-2xl px-4 py-3 border border-[#F5DABF]/35 shadow-2xl flex items-start gap-3">
            <Bell className="w-4 h-4 text-[#F5DABF] shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              {activeToast.title && (
                <p className="text-xs font-bold text-[#F5DABF] truncate">{activeToast.title}</p>
              )}
              <p className="text-xs text-white/95 leading-snug">{activeToast.message}</p>
            </div>
            <button
              type="button"
              onClick={dismissActiveToast}
              className="w-6 h-6 rounded-full hover:bg-white/15 text-white/70 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  const handleSelectCatalogForRoom = (item: CatalogItem) => {
    setPrefilledCatalog(item);
    setActiveTab('create');
  };

  // Fixed left vertical dock (desktop)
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

  // 6 evenly spaced items around 360° for the floating radial mobile menu
  const radialItems: RadialNavItem[] = [
    { id: 'feed', label: t.nav.feed, icon: Home },
    { id: 'explore', label: t.nav.explore, icon: Compass },
    { id: 'create', label: 'Ouvrir', icon: Plus, accent: true },
    { id: 'library', label: t.nav.library, icon: Film },
    { id: 'settings', label: 'Réglages', icon: Settings },
    { id: 'profile', label: 'Profil', icon: User },
  ];

  const friendUidSet = new Set(friends.map((f) => f.uid));
  const savedRoomIdSet = new Set(savedCodeRooms.map((s) => s.roomId));
  const scheduledRooms = rooms.filter((r) =>
    isRoomVisibleInNotifications(r, profile.id, friendUidSet, savedRoomIdSet)
  );
  const hostGraceSec = hostGrace
    ? Math.max(0, Math.ceil((hostGrace.deadlineAt - nowTs) / 1000))
    : 0;
  const hostGraceFmt = formatCountdown(hostGraceSec);
  const pendingCount =
    joinRequests.length +
    incomingFriendRequests.length +
    roomInvites.length +
    scheduledRooms.length +
    appNotices.length +
    (hostGrace ? 1 : 0);
  const activeFriendsCount = friends.filter((f) => f.status !== 'offline').length;

  const isTopHomeActive =
    activeTab === 'feed' && homeFilter === 'home' && selectedPlatform === 'ALL';
  const isTopSeriesActive = activeTab === 'feed' && homeFilter === 'series';
  const isTopAnimActive = activeTab === 'feed' && homeFilter === 'animations';
  const isTopCatActive = activeTab === 'feed' && selectedPlatform !== 'ALL';
  const isTopFriendsActive = activeTab === 'friends';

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

                {friends.length >= 1 && (
                  <button
                    onClick={() => {
                      setActiveTab('friends');
                      setCatOpen(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      isTopFriendsActive
                        ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 text-[#F5DABF]" />
                    <span>Amis</span>
                    {activeFriendsCount > 0 && (
                      <span className="inline-flex items-center gap-1 ml-0.5 text-[10px] font-bold text-emerald-300 tabular-nums">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        {activeFriendsCount}
                      </span>
                    )}
                  </button>
                )}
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
                    scheduledRooms.length === 0 &&
                    appNotices.length === 0 &&
                    !hostGrace ? (
                      <p className="text-xs text-white/70">{t.cinema.requestsEmpty}</p>
                    ) : (
                      <div className="space-y-2.5 max-h-80 overflow-y-auto no-scrollbar">
                        {hostGrace && (
                          <div className="rounded-xl p-2.5 space-y-2 bg-[#6C151E]/45 border border-[#F5DABF]/45">
                            <div className="flex items-start gap-2.5">
                              <Clock className="w-4 h-4 text-[#F5DABF] shrink-0 mt-0.5" />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-[#F5DABF] truncate">
                                  Rejoignez votre salle ({hostGraceFmt})
                                </p>
                                <p className="text-[11px] text-white/90 leading-snug">
                                  « {hostGrace.roomTitle} » sera fermée automatiquement dans {hostGraceFmt} sans votre retour.
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  setNotifOpen(false);
                                  openRoom(hostGrace.roomCode);
                                }}
                                className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#F5DABF] hover:bg-white text-[#1C1410] text-[11px] font-bold cursor-pointer"
                              >
                                Rejoindre
                              </button>
                              <button
                                onClick={() => {
                                  void endRoom(hostGrace.roomId);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-rose-500/40 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Fermer
                              </button>
                            </div>
                          </div>
                        )}

                        {appNotices.map((notice) => (
                          <div
                            key={notice.id}
                            className={`glass-clear rounded-xl p-2.5 flex items-start gap-2 border ${
                              notice.tone === 'warning'
                                ? 'border-[#E0745E]/45 bg-[#E0745E]/12'
                                : notice.tone === 'success'
                                  ? 'border-emerald-400/35 bg-emerald-500/10'
                                  : 'border-white/20'
                            }`}
                          >
                            <Bell className="w-3.5 h-3.5 text-[#F5DABF] shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                              {notice.title && (
                                <p className="text-[11px] font-bold text-[#F5DABF] truncate">
                                  {notice.title}
                                </p>
                              )}
                              <p className="text-[11px] text-white/90 leading-snug">
                                {notice.message}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => dismissAppNotice(notice.id)}
                              className="w-6 h-6 rounded-full hover:bg-white/15 text-white/65 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                              aria-label={t.common.close}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}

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
                                  {inv.visibility === 'private'
                                    ? `Accès autorisé · ${inv.fromDisplayName}`
                                    : `${inv.fromDisplayName} t’invite en salle`}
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
                                Oui · Rejoindre
                              </button>
                              <button
                                onClick={() => void respondRoomInvite(inv.id, false)}
                                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 text-[11px] font-semibold cursor-pointer"
                              >
                                Non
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

            {/* Mobile Quick Feed Filter Strip (Accueil · Séries · Animations · Plateformes · Amis) */}
            {(activeTab === 'feed' || (activeTab === 'friends' && friends.length >= 1)) && (
              <div className="md:hidden px-3.5 pb-2 relative" ref={mobileCatMenuRef}>
                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    onClick={() => {
                      setHomeFilter('home');
                      setSelectedPlatform('ALL');
                      setActiveTab('feed');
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

                  {friends.length >= 1 && (
                    <button
                      onClick={() => {
                        setActiveTab('friends');
                        setCatOpen(false);
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isTopFriendsActive
                          ? 'bg-white/24 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
                          : 'glass-clear text-white/80'
                      }`}
                    >
                      <Users className="w-3 h-3 text-[#F5DABF]" />
                      <span>Amis</span>
                      {activeFriendsCount > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      )}
                    </button>
                  )}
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
            <main className="relative z-10 flex-1 min-h-0 overflow-y-auto md:overflow-hidden px-4 sm:px-5 pt-2.5 sm:py-4 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-4 no-scrollbar">
              <FeedView onSelectCatalogForRoom={handleSelectCatalogForRoom} />
            </main>
          ) : (
            <main className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar px-4 sm:px-6 pt-3 sm:pt-5 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-6">
              <Suspense fallback={<ViewFallback />}>
                {activeTab === 'explore' && (
                  <ExploreView onSelectCatalogForRoom={handleSelectCatalogForRoom} />
                )}
                {activeTab === 'create' && (
                  <CreateRoomView prefilledCatalog={prefilledCatalog} />
                )}
                {activeTab === 'library' && (
                  <LibraryView onSelectCatalogForRoom={handleSelectCatalogForRoom} />
                )}
                {activeTab === 'settings' && <SettingsView />}
                {activeTab === 'friends' && <FriendsView />}
                {activeTab === 'characters' && <CharactersGalleryView />}
                {activeTab === 'profile' && <ProfileView />}
              </Suspense>
            </main>
          )}
        </div>
      </div>

      {/* Mobile 360° Floating Radial Menu */}
      <MobileRadialMenu
        items={radialItems}
        activeTab={activeTab}
        onSelect={(id) => {
          if (id === 'feed') {
            setHomeFilter('home');
            setSelectedPlatform('ALL');
          }
          setActiveTab(id);
        }}
      />

      {joinOpen && (
        <Suspense fallback={null}>
          <JoinModal open={joinOpen} onClose={() => setJoinOpen(false)} />
        </Suspense>
      )}
      {sharedListParam && (
        <Suspense fallback={null}>
          <SharedWatchlistModal
            listParam={sharedListParam}
            ownerName={sharedListOwner}
            onClose={() => {
              setSharedListParam(null);
              setSharedListOwner(null);
              const url = new URL(window.location.href);
              url.searchParams.delete('list');
              url.searchParams.delete('by');
              window.history.replaceState({}, '', url.toString());
            }}
            onWatchTogether={handleSelectCatalogForRoom}
          />
        </Suspense>
      )}
      {activeToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] w-[min(26rem,calc(100vw-24px))] liquid-glass-dock rounded-2xl px-4 py-3 border border-[#F5DABF]/35 shadow-2xl flex items-start gap-3">
          <Bell className="w-4 h-4 text-[#F5DABF] shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            {activeToast.title && (
              <p className="text-xs font-bold text-[#F5DABF] truncate">{activeToast.title}</p>
            )}
            <p className="text-xs text-white/95 leading-snug">{activeToast.message}</p>
          </div>
          {hostGrace && activeToast.roomCode === hostGrace.roomCode && (
            <button
              type="button"
              onClick={() => {
                dismissActiveToast();
                openRoom(hostGrace.roomCode);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#F5DABF] text-[#1C1410] text-[11px] font-bold shrink-0 cursor-pointer"
            >
              Rejoindre
            </button>
          )}
          <button
            type="button"
            onClick={dismissActiveToast}
            className="w-6 h-6 rounded-full hover:bg-white/15 text-white/70 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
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
