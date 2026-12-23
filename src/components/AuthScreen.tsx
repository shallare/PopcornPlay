import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  HelpCircle,
  Loader2,
  Moon,
  Play,
  Search,
  ShieldCheck,
  Star,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Icon3D, Logo } from './Brand';
import { HeroBouncingTags } from './landing/HeroBouncingTags';
import { LandingSections } from './landing/LandingSections';
import { usePopcorn } from '../store/usePopcornStore';
import type { CatalogItem } from '../types';

type ShowcaseFilter = 'all' | 'movie' | 'tv';
type AuthModalMode = 'signin' | 'signup' | null;

const FAN_LAYOUT = [
  'md:-rotate-[6.5deg] md:translate-y-[26px] z-10',
  'md:-rotate-[3.2deg] md:translate-y-[10px] z-20',
  'md:rotate-0 md:translate-y-0 z-30',
  'md:rotate-[3.2deg] md:translate-y-[10px] z-20',
  'md:rotate-[6.5deg] md:translate-y-[26px] z-10',
];

const STREAMING_PLATFORMS: { name: string; render: () => React.ReactNode }[] = [
  {
    name: 'Netflix',
    render: () => (
      <svg viewBox="0 0 112 30" className="h-4 sm:h-5 w-auto fill-white" aria-label="Netflix">
        <text
          x="56"
          y="23"
          textAnchor="middle"
          fontFamily="Lexend, sans-serif"
          fontWeight="800"
          fontSize="22"
          letterSpacing="1.6"
        >
          NETFLIX
        </text>
      </svg>
    ),
  },
  {
    name: 'Prime Video',
    render: () => (
      <svg viewBox="0 0 128 36" className="h-5 sm:h-6 w-auto" aria-label="Prime Video">
        <text
          x="64"
          y="20"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Lexend, sans-serif"
          fontWeight="700"
          fontSize="16"
          letterSpacing="-0.3"
        >
          prime video
        </text>
        <path
          d="M26 26c22 8 54 8 74-1"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M95 23l6 1.5-2.5 5.5"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    name: 'Disney+',
    render: () => (
      <svg viewBox="0 0 112 34" className="h-5 sm:h-6 w-auto" aria-label="Disney+">
        <path
          d="M16 14C34 3 72 3 94 14"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.85"
        />
        <text
          x="52"
          y="26"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Lexend, sans-serif"
          fontWeight="700"
          fontSize="19"
          letterSpacing="0.2"
        >
          Disney+
        </text>
      </svg>
    ),
  },
  {
    name: 'Apple TV+',
    render: () => (
      <svg viewBox="0 0 110 32" className="h-4 sm:h-5 w-auto fill-white" aria-label="Apple TV+">
        <path d="M22.8 17.5c0-2.7 2.2-4 2.3-4.1-1.3-1.8-3.2-2.1-3.9-2.1-1.6-.2-3.2 1-4.1 1-.9 0-2.2-1-3.6-.9-1.8 0-3.5 1.1-4.5 2.7-1.9 3.3-.5 8.2 1.4 10.9.9 1.3 2 2.8 3.4 2.7 1.4-.1 1.9-.9 3.5-.9 1.6 0 2.1.9 3.5.9 1.5 0 2.4-1.3 3.3-2.6 1-1.5 1.5-3 1.5-3.1-.1-.1-2.8-1.1-2.8-4.5zM20 9.6c.8-.9 1.3-2.2 1.1-3.5-1.1 0-2.4.7-3.2 1.7-.7.8-1.3 2.1-1.1 3.4 1.2.1 2.5-.6 3.2-1.6z" />
        <text
          x="64"
          y="24"
          textAnchor="middle"
          fontFamily="Lexend, sans-serif"
          fontWeight="700"
          fontSize="18"
          letterSpacing="-0.4"
        >
          tv+
        </text>
      </svg>
    ),
  },
  {
    name: 'Max',
    render: () => (
      <svg viewBox="0 0 76 30" className="h-4 sm:h-5 w-auto fill-white" aria-label="Max">
        <text
          x="38"
          y="22"
          textAnchor="middle"
          fontFamily="Lexend, sans-serif"
          fontWeight="800"
          fontSize="22"
          letterSpacing="-0.5"
        >
          max
        </text>
      </svg>
    ),
  },
  {
    name: 'Crunchyroll',
    render: () => (
      <svg viewBox="0 0 136 32" className="h-4 sm:h-5 w-auto fill-white" aria-label="Crunchyroll">
        <circle cx="15" cy="16" r="10" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
        <circle cx="16.5" cy="15.5" r="5" fill="#FFFFFF" />
        <circle cx="18.2" cy="14" r="1.8" fill="#0D0E12" />
        <text
          x="82"
          y="21"
          textAnchor="middle"
          fontFamily="Lexend, sans-serif"
          fontWeight="700"
          fontSize="15.5"
          letterSpacing="-0.2"
        >
          Crunchyroll
        </text>
      </svg>
    ),
  },
  {
    name: 'YouTube',
    render: () => (
      <svg viewBox="0 0 116 32" className="h-4 sm:h-5 w-auto fill-white" aria-label="YouTube">
        <rect x="4" y="7" width="24" height="18" rx="5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        <polygon points="14,12 21,16 14,20" fill="#FFFFFF" />
        <text
          x="74"
          y="21.5"
          textAnchor="middle"
          fontFamily="Lexend, sans-serif"
          fontWeight="700"
          fontSize="16.5"
          letterSpacing="-0.3"
        >
          YouTube
        </text>
      </svg>
    ),
  },
  {
    name: 'Canal+',
    render: () => (
      <svg viewBox="0 0 98 30" className="h-4 sm:h-5 w-auto" aria-label="Canal+">
        <rect
          x="4"
          y="4"
          width="90"
          height="22"
          rx="3"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        <text
          x="49"
          y="20.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Lexend, sans-serif"
          fontWeight="800"
          fontSize="15"
          letterSpacing="1.2"
        >
          CANAL+
        </text>
      </svg>
    ),
  },
  {
    name: 'Paramount+',
    render: () => (
      <svg viewBox="0 0 132 34" className="h-5 sm:h-6 w-auto" aria-label="Paramount+">
        <path
          d="M14 14L20 5l6 9z"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <text
          x="78"
          y="22"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Lexend, sans-serif"
          fontWeight="700"
          fontSize="15"
          letterSpacing="-0.2"
        >
          Paramount+
        </text>
      </svg>
    ),
  },
  {
    name: 'Hulu',
    render: () => (
      <svg viewBox="0 0 74 30" className="h-4 sm:h-5 w-auto fill-white" aria-label="Hulu">
        <text
          x="37"
          y="22"
          textAnchor="middle"
          fontFamily="Lexend, sans-serif"
          fontWeight="800"
          fontSize="21"
          letterSpacing="0.4"
        >
          hulu
        </text>
      </svg>
    ),
  },
];

export function AuthScreen() {
  const {
    t,
    lang,
    setLang,
    catalog,
    signInWithGoogle,
    authLoading,
    authError,
    clearAuthError,
    searchTmdbCatalog,
    fetchTmdbDetails,
  } = usePopcorn();

  const [filter, setFilter] = useState<ShowcaseFilter>('all');
  const [query, setQuery] = useState('');
  const [remoteItems, setRemoteItems] = useState<CatalogItem[] | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [mobilePlayingId, setMobilePlayingId] = useState<string | null>(null);
  const [activeMobileIdx, setActiveMobileIdx] = useState(0);
  const [previewMuted, setPreviewMuted] = useState(true);
  const [loadedTrailers, setLoadedTrailers] = useState<Record<string, boolean>>({});
  const [resolvedTrailers, setResolvedTrailers] = useState<Record<string, string | null>>({});
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [authModal, setAuthModal] = useState<AuthModalMode>(null);
  const [pendingTitle, setPendingTitle] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('pp_landing_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [heroMounted, setHeroMounted] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const iframeRefs = useRef<Record<string, HTMLIFrameElement | null>>({});
  const mobileCarouselRef = useRef<HTMLDivElement | null>(null);
  const mountMuteRef = useRef(true);
  const heroStageRef = useRef<HTMLDivElement | null>(null);
  const cinemaWordRef = useRef<HTMLSpanElement | null>(null);
  const mobileWordRef = useRef<HTMLSpanElement | null>(null);
  const leftCardRef = useRef<HTMLDivElement | null>(null);
  const rightCardRef = useRef<HTMLDivElement | null>(null);

  // Sync html.dark class strictly for the landing page; restore dark for authenticated glass shell
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('pp_landing_theme', theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
    return () => {
      document.documentElement.classList.add('dark');
    };
  }, []);

  // Trigger hero card fan-out entrance animation after first paint
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setHeroMounted(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Track scroll offset for smooth sticky header surface transition
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 28);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Query live TMDB catalog when user switches Films/Séries or searches
  useEffect(() => {
    const trimmed = query.trim();
    if (filter === 'all' && trimmed === '') {
      setRemoteItems(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const items = await searchTmdbCatalog(trimmed, filter);
      if (!cancelled && items.length > 0) {
        setRemoteItems(items);
      } else if (!cancelled && trimmed !== '') {
        setRemoteItems([]);
      }
    }, trimmed ? 260 : 40);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [filter, query, lang, searchTmdbCatalog]);

  const orderedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base =
      remoteItems !== null
        ? remoteItems
        : catalog.filter((item) => {
            if (filter !== 'all' && item.contentType !== filter) return false;
            if (!q) return true;
            return (
              item.title.toLowerCase().includes(q) ||
              item.category.toLowerCase().includes(q) ||
              item.director.toLowerCase().includes(q)
            );
          });

    if (!q) {
      const withTrailers = base.filter((i) => Boolean(resolvedTrailers[i.id] ?? i.youtubeKey));
      if (withTrailers.length >= 5) {
        const withoutTrailers = base.filter((i) => !(resolvedTrailers[i.id] ?? i.youtubeKey));
        return [...withTrailers, ...withoutTrailers];
      }
    }

    return base;
  }, [catalog, remoteItems, filter, query, resolvedTrailers]);

  const desktopItems = useMemo(() => orderedItems.slice(0, 5), [orderedItems]);
  const mobileItems = useMemo(() => orderedItems.slice(0, 8), [orderedItems]);

  // Reset mobile swipe position cleanly when filter/search changes
  useEffect(() => {
    setActiveMobileIdx(0);
    setMobilePlayingId(null);
    if (mobileCarouselRef.current) {
      mobileCarouselRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [filter, query, remoteItems]);

  const ensureTrailerResolved = (item: CatalogItem) => {
    if (
      item.youtubeKey === undefined &&
      resolvedTrailers[item.id] === undefined &&
      item.tmdbNumericId
    ) {
      void fetchTmdbDetails(item).then((enriched) => {
        setResolvedTrailers((prev) => ({
          ...prev,
          [item.id]: enriched.youtubeKey ?? null,
        }));
      });
    }
  };

  const handleHoverCard = (item: CatalogItem) => {
    mountMuteRef.current = previewMuted;
    setLoadedTrailers((prev) => ({ ...prev, [item.id]: false }));
    setHoveredId(item.id);
    ensureTrailerResolved(item);
  };

  const toggleMobileTrailer = (e: React.MouseEvent, item: CatalogItem) => {
    e.stopPropagation();
    ensureTrailerResolved(item);
    if (mobilePlayingId === item.id) {
      setMobilePlayingId(null);
      return;
    }
    mountMuteRef.current = previewMuted;
    setLoadedTrailers((prev) => ({ ...prev, [item.id]: false }));
    setMobilePlayingId(item.id);
  };

  const togglePreviewMute = (e: React.MouseEvent, itemId: string) => {
    e.stopPropagation();
    setPreviewMuted((prev) => {
      const next = !prev;
      const win = iframeRefs.current[itemId]?.contentWindow;
      if (win) {
        win.postMessage(
          JSON.stringify({ event: 'command', func: next ? 'mute' : 'unMute', args: '' }),
          '*'
        );
      }
      return next;
    });
  };

  const handleMobileScroll = () => {
    const container = mobileCarouselRef.current;
    if (!container) return;
    const centerX = container.scrollLeft + container.clientWidth / 2;
    let closestIdx = 0;
    let minDist = Infinity;
    const cards = container.querySelectorAll<HTMLElement>('[data-mobile-card="true"]');
    cards.forEach((card, idx) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(cardCenter - centerX);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = idx;
      }
    });
    if (closestIdx !== activeMobileIdx) {
      setActiveMobileIdx(closestIdx);
      setMobilePlayingId(null);
    }
  };

  const scrollToMobileCard = (idx: number) => {
    const container = mobileCarouselRef.current;
    if (!container) return;
    const cards = container.querySelectorAll<HTMLElement>('[data-mobile-card="true"]');
    const target = cards[idx];
    if (!target) return;
    const left = target.offsetLeft - (container.clientWidth - target.offsetWidth) / 2;
    container.scrollTo({ left, behavior: 'smooth' });
  };

  const handleSelectCard = (item: CatalogItem) => {
    setMobilePlayingId(null);
    const knownKey = resolvedTrailers[item.id] ?? item.youtubeKey;
    setSelectedItem(knownKey !== undefined ? { ...item, youtubeKey: knownKey } : item);
    void fetchTmdbDetails(item).then((enriched) => {
      setResolvedTrailers((prev) => ({
        ...prev,
        [item.id]: enriched.youtubeKey ?? null,
      }));
      setSelectedItem((curr) => (curr && curr.id === enriched.id ? enriched : curr));
    });
  };

  const handleLaunchRoomFromItem = (item: CatalogItem) => {
    setSelectedItem(null);
    setPendingTitle(item.title);
    clearAuthError();
    setAuthModal('signin');
  };

  const handleOpenAuthModal = (mode: AuthModalMode) => {
    setPendingTitle(null);
    clearAuthError();
    setAuthModal(mode);
  };

  const isLight = theme === 'light';
  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return (
    <div
      id="top"
      className="relative min-h-[100dvh] w-full overflow-x-clip bg-[#F8F8FA] dark:bg-[#0D0E12] text-[#111114] dark:text-white transition-colors duration-300 select-none"
    >
      {/* Top Sticky Navigation Header */}
      <header
        className={`fixed top-0 inset-x-0 z-40 px-3 md:px-[18px] py-2 pt-safe transition-all duration-300 ${
          scrolled
            ? isLight
              ? 'bg-white/88 backdrop-blur-xl border-b border-black/8 shadow-[0_8px_30px_-18px_rgba(0,0,0,0.18)]'
              : 'bg-[#0D0E12]/84 backdrop-blur-xl border-b border-white/10 shadow-[0_8px_30px_-18px_rgba(0,0,0,0.65)]'
            : 'bg-transparent border-b border-transparent'
        }`}
      >
        <div className="w-full max-w-[1400px] mx-auto h-11 sm:h-12 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] md:items-center gap-2 md:gap-4">
          {/* Left: Logo + concise nav links */}
          <div className="flex items-center gap-4 lg:gap-6 justify-self-start min-w-0">
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setQuery('');
                setRemoteItems(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label="PopcornPlay"
              className="flex items-center shrink-0 cursor-pointer transition-transform duration-200 hover:scale-105 focus:outline-none"
            >
              <span className="md:hidden">
                <Logo size={26} glow={false} showWordmark />
              </span>
              <span className="hidden md:inline-flex">
                <Logo size={36} glow={false} showWordmark />
              </span>
            </button>

            <nav className="hidden md:flex items-center gap-4 lg:gap-5 text-xs sm:text-[13px] font-medium">
              <a
                href="#showcase"
                className="py-1 text-[#2E2F38] dark:text-white/85 hover:text-[#6C151E] dark:hover:text-[#F5DABF] transition-colors whitespace-nowrap shrink-0"
              >
                {lang === 'en' ? 'Rooms' : 'Salles'}
              </a>
              <a
                href="#pricing"
                className="py-1 text-[#2E2F38] dark:text-white/85 hover:text-[#6C151E] dark:hover:text-[#F5DABF] transition-colors whitespace-nowrap shrink-0"
              >
                {lang === 'en' ? 'Plans' : 'Tarifs'}
              </a>
              <button
                type="button"
                onClick={() => setHowItWorksOpen(true)}
                className="py-1 text-[#2E2F38] dark:text-white/85 hover:text-[#6C151E] dark:hover:text-[#F5DABF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.auth.howItWorksNav}
              </button>
            </nav>
          </div>

          {/* Center: Search Bar (web only) */}
          <div className="hidden md:flex justify-self-center items-center">
            <div className="group flex items-center gap-2.5 pl-3.5 pr-2.5 h-9 w-48 lg:w-64 xl:w-72 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] focus-within:bg-white dark:focus-within:bg-black/60 border border-black/10 dark:border-white/20 focus-within:border-[#6C151E] dark:focus-within:border-[#F5DABF]/70 transition-all duration-200">
              <Search className="w-3.5 h-3.5 text-[#4B4C56] dark:text-white/80 shrink-0 transition-transform duration-200 group-focus-within:scale-110" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (window.scrollY > 260) {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                placeholder={t.auth.searchPlaceholder}
                aria-label={t.auth.searchPlaceholder}
                className="w-full bg-transparent text-xs font-medium text-[#111114] dark:text-white placeholder:text-[#6E6F78] dark:placeholder:text-white/65 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t.auth.resetFilter}
                  className="w-5 h-5 rounded-full bg-black/10 dark:bg-white/15 hover:bg-black/20 dark:hover:bg-white/25 text-[#111114] dark:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Right: Theme Toggle + Language (web) + Connexion / Inscription */}
          <div className="flex items-center gap-1.5 sm:gap-2 justify-self-end shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isLight
                  ? lang === 'en'
                    ? 'Switch to dark mode'
                    : 'Passer en mode sombre'
                  : lang === 'en'
                    ? 'Switch to light mode'
                    : 'Passer en mode clair'
              }
              title={isLight ? 'Mode sombre' : 'Mode clair'}
              className="w-9 h-9 rounded-full border border-black/12 dark:border-white/18 bg-white/70 dark:bg-white/8 hover:bg-black/6 dark:hover:bg-white/16 text-[#111114] dark:text-[#F5DABF] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <div className="hidden xl:flex items-center gap-1 px-2 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/8 dark:border-white/12 text-[11px] font-semibold">
              {(['fr', 'en'] as const).map((code, idx) => (
                <React.Fragment key={code}>
                  {idx > 0 && <span className="text-black/30 dark:text-white/35">/</span>}
                  <button
                    type="button"
                    onClick={() => setLang(code)}
                    className={`uppercase px-1 py-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      lang === code
                        ? 'text-[#111114] dark:text-white font-bold underline decoration-[#6C151E] dark:decoration-[#F5DABF] decoration-2 underline-offset-4'
                        : 'text-[#6E6F78] dark:text-white/65 hover:text-[#111114] dark:hover:text-white'
                    }`}
                  >
                    {code}
                  </button>
                </React.Fragment>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleOpenAuthModal('signin')}
              className="hidden sm:inline-flex min-h-[36px] items-center px-3.5 py-1.5 rounded-full border border-black/12 dark:border-white/18 bg-white/70 dark:bg-white/8 text-xs font-semibold text-[#111114] dark:text-white hover:bg-black/6 dark:hover:bg-white/16 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.auth.navSignIn}
            </button>

            <button
              type="button"
              onClick={() => handleOpenAuthModal('signup')}
              className="min-h-[36px] px-3.5 sm:px-4 py-1.5 rounded-full bg-[#6C151E] text-white text-xs font-bold hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-[0_8px_22px_-8px_rgba(108,21,30,0.65)]"
            >
              {t.auth.navSignUp}
            </button>
          </div>
        </div>
      </header>

      {/* SECTION 1: Hero Viewport (Existing PopcornPlay Hero upgraded for Light/Dark + Scroll Animations) */}
      <div
        ref={heroStageRef}
        className="relative z-30 min-h-[100dvh] w-full flex flex-col justify-between overflow-x-clip pt-16 sm:pt-20"
      >
        <HeroBouncingTags
          stageRef={heroStageRef}
          cinemaWordRef={cinemaWordRef}
          mobileWordRef={mobileWordRef}
          leftCardRef={leftCardRef}
          rightCardRef={rightCardRef}
        />
        {/* Matte Background with Theme-Adaptive Subtle Grid Lines */}
        <div
          className={`absolute inset-0 pointer-events-none ${
            isLight ? 'landing-grid-light' : 'landing-grid'
          }`}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: isLight
              ? 'radial-gradient(ellipse 72% 48% at 50% 38%, rgba(108,21,30,0.08) 0%, transparent 72%), radial-gradient(ellipse 85% 36% at 50% 100%, rgba(245,218,191,0.34) 0%, transparent 70%)'
              : 'radial-gradient(ellipse 72% 48% at 50% 42%, rgba(108,21,30,0.18) 0%, transparent 72%), radial-gradient(ellipse 85% 40% at 50% 100%, rgba(108,21,30,0.22) 0%, transparent 70%)',
          }}
        />

        {/* Mobile Compact Utility Row: Search + How It Works + FR/EN */}
        <div className="md:hidden relative z-20 px-3.5 pt-1 pb-2 flex items-center gap-1.5">
          <div className="flex-1 min-w-0 flex items-center gap-2 px-3 h-10 rounded-full bg-black/[0.05] dark:bg-black/45 border border-black/10 dark:border-white/20">
            <Search className="w-3.5 h-3.5 text-[#5B5C66] dark:text-white/80 shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.auth.searchPlaceholder}
              aria-label={t.auth.searchPlaceholder}
              className="w-full bg-transparent text-xs text-[#111114] dark:text-white placeholder:text-[#6E6F78] dark:placeholder:text-white/65 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t.auth.resetFilter}
                className="w-6 h-6 rounded-full bg-black/10 dark:bg-white/15 text-[#111114] dark:text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setHowItWorksOpen(true)}
            aria-label={t.auth.howItWorksNav}
            title={t.auth.howItWorksNav}
            className="w-10 h-10 rounded-full bg-black/[0.05] dark:bg-black/35 border border-black/10 dark:border-white/15 text-[#6C151E] dark:text-[#F5DABF] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}
            className="h-10 px-3 rounded-full bg-black/[0.05] dark:bg-black/35 border border-black/10 dark:border-white/15 text-[11px] font-bold uppercase text-[#111114] dark:text-white shrink-0 cursor-pointer"
            aria-label="Language"
          >
            {lang}
          </button>
        </div>

        {/* Centered Hero Headline, Floating Mention Bubbles & Primary CTAs */}
        <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-4 md:px-[18px] py-4 sm:py-6">
          <div className="relative w-full max-w-3xl mx-auto flex flex-col items-center text-center">
            <h1
              className="font-display font-extrabold tracking-tight text-balance text-[#111114] dark:text-white"
              style={{
                fontSize: 'clamp(1.95rem, 4.4vw, 3.6rem)',
                lineHeight: 1.04,
                opacity: heroMounted ? 1 : 0,
                transform: heroMounted ? 'translate3d(0,0,0)' : 'translate3d(0,22px,0)',
                transition: 'opacity 700ms ease, transform 800ms cubic-bezier(0.16,1,0.3,1)',
              }}
            >
              {lang === 'en' ? (
                <>
                  The{' '}
                  <span ref={cinemaWordRef} className="inline-block will-change-transform">
                    Mobile
                  </span>{' '}
                  <span ref={mobileWordRef} className="inline-block will-change-transform">
                    Cinema
                  </span>
                </>
              ) : (
                <>
                  Le{' '}
                  <span ref={cinemaWordRef} className="inline-block will-change-transform">
                    Cinéma
                  </span>{' '}
                  <span ref={mobileWordRef} className="inline-block will-change-transform">
                    Mobile
                  </span>
                </>
              )}
            </h1>

            <p
              className="mt-3 max-w-md sm:max-w-xl mx-auto text-[13px] sm:text-base lg:text-[17px] font-medium leading-snug sm:leading-relaxed text-[#4B4C56] dark:text-white/85"
              style={{
                opacity: heroMounted ? 1 : 0,
                transform: heroMounted ? 'translate3d(0,0,0)' : 'translate3d(0,16px,0)',
                transition: 'opacity 720ms ease 110ms, transform 820ms cubic-bezier(0.16,1,0.3,1) 110ms',
              }}
            >
              {t.auth.heroSubtitle}
            </p>

            {/* Clean Hero Action Row */}
            <div
              className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3"
              style={{
                opacity: heroMounted ? 1 : 0,
                transform: heroMounted ? 'translate3d(0,0,0)' : 'translate3d(0,14px,0)',
                transition: 'opacity 720ms ease 200ms, transform 820ms cubic-bezier(0.16,1,0.3,1) 200ms',
              }}
            >
              <button
                type="button"
                onClick={() => handleOpenAuthModal('signup')}
                className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#111114] text-white dark:bg-white dark:text-[#111114] text-xs sm:text-sm font-bold hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer shadow-lg whitespace-nowrap"
              >
                {lang === 'en' ? 'Create my room' : 'Créer ma salle'}
              </button>
              <a
                href="#showcase"
                className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#2E2F38] dark:text-white/85 hover:text-[#6C151E] dark:hover:text-[#F5DABF] transition-colors whitespace-nowrap"
              >
                <span>{lang === 'en' ? 'Explore' : 'Découvrir'}</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </main>

        {/* Continuous Streaming Platforms Logo Marquee + Bottom TMDB Showcase */}
        <section
          aria-label={t.auth.navAll}
          className="relative z-20 shrink-0 w-full flex flex-col items-center justify-end pt-0.5 pb-0 overflow-visible"
        >
          {/* Continuous Streaming Logos Marquee */}
          <div className="relative z-10 w-full px-2 md:px-[15px] mb-3 sm:mb-4 overflow-hidden marquee-mask pointer-events-none">
            <div className="flex w-max animate-marquee">
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1}
                  className="flex items-center gap-9 sm:gap-14 pr-9 sm:pr-14 shrink-0"
                >
                  {STREAMING_PLATFORMS.map((platform) => (
                    <div
                      key={`${dupIdx}-${platform.name}`}
                      className={`flex items-center opacity-70 ${isLight ? 'brightness-0' : ''}`}
                      title={platform.name}
                    >
                      {platform.render()}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {orderedItems.length === 0 ? (
            <div className="mb-10 flex flex-col items-center gap-3 text-center px-4">
              <p className="text-sm text-[#5B5C66] dark:text-white/65">{t.auth.noSearchMatch}</p>
              <button
                onClick={() => {
                  setFilter('all');
                  setQuery('');
                  setRemoteItems(null);
                }}
                className="px-4 py-2 rounded-full bg-black/8 dark:bg-white/10 text-xs font-semibold text-[#111114] dark:text-white hover:bg-black/14 dark:hover:bg-white/18 transition-colors cursor-pointer"
              >
                {t.auth.resetFilter}
              </button>
            </div>
          ) : (
          <>
            {/* Mobile Swipe Carousel (< 768px) — clean unclipped framing above safe-area dots */}
            <div className="relative z-20 w-full md:hidden flex flex-col items-center pb-safe">
              <div
                ref={mobileCarouselRef}
                onScroll={handleMobileScroll}
                className="w-full flex items-center gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar px-[13vw] pt-2 pb-8"
              >
                {mobileItems.map((item, idx) => {
                  const isActive = idx === activeMobileIdx;
                  const isMobilePlaying = mobilePlayingId === item.id;
                  const trailerKey = resolvedTrailers[item.id] ?? item.youtubeKey ?? null;
                  const isTrailerLoaded = Boolean(loadedTrailers[item.id]);
                  const metaLine =
                    item.contentType === 'tv'
                      ? `${t.common.series} · S${item.seasonsCount ?? 1}`
                      : `${t.common.movie} · ${item.releaseYear}`;

                  return (
                    <div
                      key={item.id}
                      data-mobile-card="true"
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (!isActive) {
                          scrollToMobileCard(idx);
                        } else {
                          handleSelectCard(item);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectCard(item);
                        }
                      }}
                      style={{
                        boxShadow: isActive
                          ? `0 22px 46px -10px rgba(108,21,30,0.65), 0 0 0 2px #6C151E`
                          : '0 14px 32px -12px rgba(0,0,0,0.75)',
                      }}
                      className={`relative snap-center shrink-0 w-[74vw] max-w-[295px] h-[min(42vh,360px)] min-h-[245px] rounded-[24px] overflow-hidden border transition-all duration-300 cursor-pointer focus:outline-none ${
                        isActive
                          ? 'scale-100 opacity-100 border-[#6C151E] z-20'
                          : 'scale-[0.9] opacity-70 border-white/15 z-10'
                      }`}
                    >
                      <div
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(160deg, ${item.accentColor}cc 0%, #14161D 100%)`,
                        }}
                      />

                      {!failedImages[item.id] && (
                        <img
                          src={item.posterUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedImages((prev) => ({ ...prev, [item.id]: true }))}
                          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
                            isMobilePlaying && trailerKey && isTrailerLoaded ? 'opacity-0' : 'opacity-95'
                          }`}
                        />
                      )}

                      {isMobilePlaying && trailerKey && (
                        <iframe
                          ref={(el) => {
                            iframeRefs.current[item.id] = el;
                          }}
                          src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&mute=${mountMuteRef.current ? 1 : 0}&controls=0&modestbranding=1&playsinline=1&rel=0&loop=1&playlist=${trailerKey}&enablejsapi=1`}
                          title={item.title}
                          allow="autoplay; encrypted-media"
                          onLoad={() => setLoadedTrailers((prev) => ({ ...prev, [item.id]: true }))}
                          className={`absolute top-[42%] left-1/2 -translate-x-1/2 -translate-y-1/2 h-[116%] aspect-video min-w-[116%] pointer-events-none z-10 border-0 transition-opacity duration-300 ${
                            isTrailerLoaded ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                      )}

                      <div
                        className="absolute inset-0 z-20 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(8,9,13,0.82) 0%, rgba(8,9,13,0.10) 40%, rgba(8,9,13,0.72) 72%, rgba(8,9,13,0.92) 100%)',
                        }}
                      />

                      {/* Card Top Metadata */}
                      <div className="relative z-30 p-3.5 flex items-start justify-between gap-2">
                        <div className="min-w-0 text-left">
                          <h2 className="font-display font-bold text-sm text-white leading-tight truncate">
                            {item.title}
                          </h2>
                          <p className="text-[11px] font-medium text-white/75 truncate mt-0.5">
                            {metaLine}
                          </p>
                        </div>

                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full glass-clear text-[11px] font-semibold text-white tabular-nums shrink-0">
                          <Star className="w-3 h-3 fill-[#F5DABF] text-[#F5DABF]" />
                          <span>{item.rating.toFixed(1)}</span>
                        </div>
                      </div>

                      {/* Mobile Bottom Action Bar */}
                      <div className="absolute inset-x-0 bottom-3 z-30 px-3 flex items-center justify-between gap-2">
                        {trailerKey ? (
                          <button
                            type="button"
                            onClick={(e) => toggleMobileTrailer(e, item)}
                            className={`min-h-[34px] px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                              isMobilePlaying
                                ? 'bg-[#6C151E] text-white'
                                : 'glass-clear text-white hover:bg-white/20'
                            }`}
                          >
                            <Play className="w-3 h-3 fill-white text-white" />
                            <span>{t.auth.trailerPlaying}</span>
                          </button>
                        ) : (
                          <span className="min-h-[34px] px-3 py-1.5 rounded-full glass-clear text-[11px] font-semibold text-white/85 inline-flex items-center">
                            {t.auth.watchInRoom}
                          </span>
                        )}

                        {isMobilePlaying && trailerKey && (
                          <button
                            type="button"
                            onClick={(e) => togglePreviewMute(e, item.id)}
                            aria-label={previewMuted ? 'Activer le son' : 'Couper le son'}
                            className="w-9 h-9 rounded-full glass-clear text-white flex items-center justify-center cursor-pointer"
                          >
                            {previewMuted ? (
                              <VolumeX className="w-4 h-4" />
                            ) : (
                              <Volume2 className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Frosted Swipe Pagination Dots overlaid cleanly at bottom */}
              {mobileItems.length > 1 && (
                <div className="absolute bottom-2 inset-x-0 z-40 flex items-center justify-center gap-1.5 pointer-events-auto pb-safe">
                  {mobileItems.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToMobileCard(idx)}
                      aria-label={item.title}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === activeMobileIdx
                          ? 'w-5 bg-[#F5DABF]'
                          : 'w-1.5 bg-white/45 hover:bg-white/75'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Desktop & Tablet Wider & Taller Fanned 5-Card Showcase (extends flush into scroll) */}
            <div className="relative z-30 hidden md:flex items-end justify-center w-full px-[12px] pt-2 pb-0 -mb-8 lg:-mb-12">
              {desktopItems.map((item, idx) => {
                const isHovered = hoveredId === item.id;
                const trailerKey = resolvedTrailers[item.id] ?? item.youtubeKey ?? null;
                const isTrailerLoaded = Boolean(loadedTrailers[item.id]);
                const isLeftOuter = idx === 0;
                const isRightOuter = idx === desktopItems.length - 1;

                const fanClass =
                  desktopItems.length === 5
                    ? FAN_LAYOUT[idx]
                    : idx === Math.floor(desktopItems.length / 2)
                      ? 'z-30 md:translate-y-0'
                      : 'z-20 md:translate-y-[14px]';

                const metaLine =
                  item.contentType === 'tv'
                    ? `${t.common.series} · S${item.seasonsCount ?? 1}`
                    : `${t.common.movie} · ${item.releaseYear}`;

                return (
                  <div
                    key={item.id}
                    ref={isLeftOuter ? leftCardRef : isRightOuter ? rightCardRef : undefined}
                    className={`relative shrink-0 -mx-[0.8vw] w-[20.8vw] max-w-[330px] will-change-transform ${
                      isHovered ? 'z-50' : desktopItems.length === 5 ? (idx === 2 ? 'z-30' : idx === 1 || idx === 3 ? 'z-20' : 'z-10') : 'z-20'
                    }`}
                  >
                    <div>
                      <div
                        role="button"
                        tabIndex={0}
                        onMouseEnter={() => handleHoverCard(item)}
                        onMouseLeave={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
                        onFocus={() => handleHoverCard(item)}
                        onBlur={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
                        onClick={() => handleSelectCard(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectCard(item);
                          }
                        }}
                        style={{
                          boxShadow: isHovered
                            ? `0 26px 56px -10px rgba(108,21,30,0.62), 0 0 0 2px #6C151E`
                            : isLight
                              ? `0 24px 48px -16px rgba(17,17,20,0.28)`
                              : `0 22px 44px -14px rgba(0,0,0,0.85)`,
                          opacity: heroMounted ? 1 : 0,
                          transitionDelay: isHovered ? '0ms' : `${idx * 45}ms`,
                        }}
                        className={`group relative w-full h-[clamp(300px,45vh,460px)] lg:h-[clamp(350px,51vh,535px)] rounded-[26px] overflow-hidden cursor-pointer border transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none ${
                          isHovered
                            ? 'rotate-0 md:-translate-y-4 scale-[1.04] z-50 border-[#6C151E]'
                            : heroMounted
                              ? `${isLight ? 'border-black/10' : 'border-white/20'} ${fanClass}`
                              : 'border-white/20 translate-y-[48px] scale-[0.94] rotate-0 z-10'
                        }`}
                      >
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(160deg, ${item.accentColor}cc 0%, #14161D 100%)`,
                      }}
                    />

                    {!failedImages[item.id] && (
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [item.id]: true }))}
                        className={`absolute inset-0 w-full h-full object-cover transition-all duration-500 ${
                          isHovered && trailerKey && isTrailerLoaded
                            ? 'opacity-0'
                            : isHovered
                              ? 'opacity-100 scale-105'
                              : 'opacity-95'
                        }`}
                      />
                    )}

                    {isHovered && trailerKey && (
                      <iframe
                        ref={(el) => {
                          iframeRefs.current[item.id] = el;
                        }}
                        src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&mute=${mountMuteRef.current ? 1 : 0}&controls=0&modestbranding=1&playsinline=1&rel=0&loop=1&playlist=${trailerKey}&enablejsapi=1`}
                        title={item.title}
                        allow="autoplay; encrypted-media"
                        onLoad={() => setLoadedTrailers((prev) => ({ ...prev, [item.id]: true }))}
                        className={`absolute top-[42%] left-1/2 -translate-x-1/2 -translate-y-1/2 h-[116%] aspect-video min-w-[116%] pointer-events-none z-10 border-0 transition-opacity duration-300 ${
                          isTrailerLoaded ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    )}

                    <div
                      className="absolute inset-0 z-20 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(8,9,13,0.84) 0%, rgba(8,9,13,0.10) 38%, rgba(8,9,13,0.70) 68%, rgba(8,9,13,0.92) 100%)',
                      }}
                    />

                    {/* Card Top Metadata */}
                    <div className="relative z-30 p-3.5 flex items-start justify-between gap-1.5">
                      <div className="min-w-0 text-left">
                        <h2 className="font-display font-bold text-sm text-white leading-tight truncate">
                          {item.title}
                        </h2>
                        <p className="text-[11px] font-medium text-white/75 truncate mt-0.5">
                          {metaLine}
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full glass-clear text-[11px] font-semibold text-white tabular-nums shrink-0">
                        <Star className="w-3 h-3 fill-[#F5DABF] text-[#F5DABF]" />
                        <span>{item.rating.toFixed(1)}</span>
                      </div>
                    </div>

                        {/* Card Bottom Hover Bar */}
                        <div
                          className={`absolute inset-x-0 bottom-3 z-30 px-3 flex items-center justify-between gap-2 transition-all duration-200 ${
                            isHovered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white whitespace-nowrap">
                            <Play className="w-3.5 h-3.5 fill-white text-white" />
                            <span>{t.auth.trailerPlaying}</span>
                          </span>

                          {trailerKey && (
                            <button
                              type="button"
                              onClick={(e) => togglePreviewMute(e, item.id)}
                              aria-label={previewMuted ? 'Activer le son' : 'Couper le son'}
                              className="w-7 h-7 rounded-full glass-clear hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                            >
                              {previewMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
          )}
        </section>
      </div>

      {/* Full Video-Inspired Scrollable Landing Experience (Light & Dark Mode) */}
      <LandingSections
        lang={lang}
        theme={theme}
        catalog={catalog}
        platforms={STREAMING_PLATFORMS}
        onToggleTheme={toggleTheme}
        onToggleLang={setLang}
        onOpenAuth={handleOpenAuthModal}
        onOpenHowItWorks={() => setHowItWorksOpen(true)}
        onSelectCatalog={handleSelectCard}
      />

      {/* How PopcornPlay Works Liquid Glass Modal */}
      {howItWorksOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setHowItWorksOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-t-[26px] sm:rounded-[28px] bg-[#14151B]/95 backdrop-blur-2xl border border-white/15 p-4 sm:p-7 pb-safe space-y-4 sm:space-y-5 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85)] text-white"
          >
            <div className="flex items-start justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3">
                <Icon3D name="projector" size={40} />
                <div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-white">{t.auth.howItWorksTitle}</h2>
                  <p className="text-xs text-white/85 mt-0.5">{t.auth.howItWorksSubtitle}</p>
                </div>
              </div>
              <button
                onClick={() => setHowItWorksOpen(false)}
                aria-label={t.common.close}
                className="w-9 h-9 rounded-full glass-clear hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 sm:gap-3.5">
              {t.auth.howItWorksSteps.map((step) => (
                <div
                  key={step.title}
                  className="rounded-2xl glass-clear p-3.5 sm:p-4 space-y-2"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <Icon3D name={step.icon} size={34} />
                    <h3 className="font-display font-bold text-sm text-white">{step.title}</h3>
                  </div>
                  <p className="text-xs text-white/90 leading-relaxed">{step.detail}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2 border-t border-white/12">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => {
                  clearAuthError();
                  void signInWithGoogle();
                }}
                className="w-full sm:w-auto justify-center px-5 py-3 sm:py-2.5 rounded-full bg-[#6C151E] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 gold-glow hover:brightness-110 disabled:opacity-60 transition-all cursor-pointer"
              >
                {authLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <GoogleIcon className="w-4 h-4" />
                )}
                <span>{t.auth.googleContinue}</span>
              </button>
              <button
                type="button"
                onClick={() => setHowItWorksOpen(false)}
                className="w-full sm:w-auto px-5 py-3 sm:py-2.5 rounded-full glass-clear hover:bg-white/15 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                {t.explore.title}
              </button>
            </div>
            {authError && (
              <p className="text-xs font-medium text-[#E0745E] bg-[#E0745E]/15 border border-[#E0745E]/30 px-3.5 py-2 rounded-xl">
                {authError}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Selected Film / Series Trailer & Room Launch Frosted Modal */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedItem(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-t-[26px] sm:rounded-[28px] overflow-hidden bg-[#14151B]/95 backdrop-blur-2xl border border-white/15 pb-safe shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85)] text-white"
          >
            <div className="relative aspect-video bg-black">
              {selectedItem.youtubeKey ? (
                <iframe
                  src={`https://www.youtube.com/embed/${selectedItem.youtubeKey}?autoplay=1&rel=0`}
                  title={selectedItem.title}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <img
                  src={selectedItem.backdropUrl || selectedItem.posterUrl}
                  alt={selectedItem.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}

              <button
                onClick={() => setSelectedItem(null)}
                aria-label={t.common.close}
                className="absolute top-3 right-3 w-9 h-9 rounded-full glass-clear hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-white">{selectedItem.title}</h3>
                  <p className="text-xs text-white/65 mt-1">
                    {selectedItem.category} · {selectedItem.releaseYear} · {selectedItem.runtimeMinutes} min ·{' '}
                    {selectedItem.director}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-white tabular-nums shrink-0">
                  <Star className="w-4 h-4 fill-[#F5DABF] text-[#F5DABF]" />
                  <span>{selectedItem.rating.toFixed(1)}</span>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-white/85 leading-relaxed line-clamp-3">{selectedItem.overview}</p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
                <button
                  onClick={() => handleLaunchRoomFromItem(selectedItem)}
                  className="px-5 py-3 rounded-full bg-[#6C151E] text-white font-bold text-sm inline-flex items-center justify-center gap-2 gold-glow hover:brightness-110 transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>{t.auth.watchInRoom}</span>
                </button>
                <button
                  onClick={() => {
                    setSelectedItem(null);
                    handleOpenAuthModal('signup');
                  }}
                  className="px-5 py-3 rounded-full glass-clear hover:bg-white/15 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {t.auth.createAccount}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navbar Sign In / Sign Up Google Auth Frosted Modal */}
      {authModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setAuthModal(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[26px] sm:rounded-[28px] bg-[#14151B]/95 backdrop-blur-2xl border border-white/15 p-5 sm:p-7 pb-safe space-y-5 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85)] text-white"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Logo size={28} glow={false} showWordmark />
                <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                  {authModal === 'signin' ? t.auth.signIn : t.auth.createAccount}
                </h2>
              </div>
              <button
                onClick={() => setAuthModal(null)}
                aria-label={t.common.close}
                className="w-9 h-9 rounded-full glass-clear hover:bg-white/15 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-white/85 leading-relaxed">
              {pendingTitle ? (
                <p className="rounded-2xl glass-clear px-4 py-3 text-xs text-[#F5DABF] font-medium">
                  {lang === 'en'
                    ? `Sign in with Google to open a cinema room for “${pendingTitle}”.`
                    : `Connectez-vous avec Google pour ouvrir une salle pour « ${pendingTitle} ».`}
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-white/80">{t.auth.googleSubtitle}</p>
              )}
            </div>

            {authError && (
              <p className="text-xs font-medium text-[#E0745E] bg-[#E0745E]/15 border border-[#E0745E]/30 px-3.5 py-2.5 rounded-xl">
                {authError}
              </p>
            )}

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle()}
              className="w-full py-3.5 px-5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] disabled:opacity-60 font-bold text-sm inline-flex items-center justify-center gap-3 shadow-lg transition-all cursor-pointer"
            >
              {authLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <GoogleIcon className="w-4.5 h-4.5" />
              )}
              <span>{t.auth.googleContinue}</span>
            </button>

            <div className="flex items-center justify-center gap-2 text-[11px] text-white/60 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#5BC98A]" />
              <span>
                {lang === 'en'
                  ? 'Authenticated via Firebase · Live Firestore sync'
                  : 'Authentification sécurisée Firebase · Synchro en direct'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function GoogleIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}
