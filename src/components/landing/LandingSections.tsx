import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Film,
  Globe,
  Headphones,
  Heart,
  HelpCircle,
  Layers,
  Link2,
  Mic,
  Moon,
  Play,
  Plus,
  Server,
  Sparkles,
  Sun,
  ThumbsUp,
  Tv,
  Upload,
  Users,
  Vote,
} from 'lucide-react';
import { CHARACTER_PRESETS } from '../../data/characters';
import { BACKGROUND_PRESETS } from '../../data/backgrounds';
import {
  PLAN_PRICES_ANNUAL,
  PLAN_PRICES_MONTHLY,
  VVIP_LIFETIME_PRICE_FCFA,
  formatFcfa,
} from '../../data/monetization';
import { Logo } from '../Brand';
import type { CatalogItem } from '../../types';
import animeClubImg from '../../assets/images/landing_anime_club_1797987719390.jpg';
import friendsMovieNightImg from '../../assets/images/friends_movie_night_1797994791955.jpg';
import popcornCinemaDaytime from '../../assets/images/popcorn_cinema_wide_daytime.jpg';
import popcornCinemaInterior from '../../assets/images/popcorn_cinema_interior.png';
import bgTokyoNeon from '../../assets/images/bg_tokyo_neon_1797072934259.jpg';
import bgMidnightAurora from '../../assets/images/bg_midnight_aurora_1797072936999.jpg';
import bgParisRooftop from '../../assets/images/bg_paris_rooftop_1797072935809.jpg';
import bgSunlitBotanical from '../../assets/images/bg_sunlit_botanical_1797078461200.jpg';
import bgDaylightVilla from '../../assets/images/bg_daylight_villa_1797078461587.jpg';
import { FallingBannerChips } from './FallingBannerChips';
import {
  FloatingMention,
  Reveal,
  useRevealOnView,
  useScrollVar,
} from './useLandingScroll';

// Verified official TMDB posters (real movies, series & anime — zero generated placeholder artwork)
const REAL_POSTERS = {
  dune2: 'https://image.tmdb.org/t/p/w500/8b8R8l88Qje9dn9OE8PY05Nxl1X.jpg',
  inception: 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
  interstellar: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
  darkKnight: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
  oppenheimer: 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
  parasite: 'https://image.tmdb.org/t/p/w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
  spiderverse: 'https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg',
  arcane: 'https://image.tmdb.org/t/p/w500/fqldf2t8ztc9aiwn3k6mlX3tvRT.jpg',
  strangerThings: 'https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMGskD.jpg',
  tlou: 'https://image.tmdb.org/t/p/w500/igwIPNClQpGVzb61QlGqcpT5zUy.jpg',
  demonSlayer: 'https://image.tmdb.org/t/p/w500/xUfRZu2mi8jH6SzQEJGP6tjBuYj.jpg',
  jujutsu: 'https://image.tmdb.org/t/p/w500/hFWP5HkbVEe40hrXgtCeQxoccHE.jpg',
  aot: 'https://image.tmdb.org/t/p/w500/hTP1DtLGFamjfu8WqjnuQdP1n4i.jpg',
  spiritedAway: 'https://image.tmdb.org/t/p/w500/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg',
  yourName: 'https://image.tmdb.org/t/p/w500/q719jXXEzOoYaps6babgKnONONX.jpg',
  lupin: 'https://image.tmdb.org/t/p/w500/sgxawbFB5Vi5OkPWQLNfl3dvkNJ.jpg',
  johnWick4: 'https://image.tmdb.org/t/p/w500/vZloFAK7NmvMGKE7VkF5UHaz0I.jpg',
  squidGame: 'https://image.tmdb.org/t/p/w500/dDlEmu3EZ0Pgg93K2SVNLCjCSvE.jpg',
};

export interface PlatformLogoItem {
  name: string;
  render: (className?: string) => React.ReactNode;
}

export interface LandingSectionsProps {
  lang: 'fr' | 'en';
  theme: 'light' | 'dark';
  catalog: CatalogItem[];
  platforms: PlatformLogoItem[];
  onToggleTheme: () => void;
  onToggleLang: (code: 'fr' | 'en') => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onOpenHowItWorks: () => void;
  onSelectCatalog: (item: CatalogItem) => void;
}

function SafeImg({
  src,
  alt,
  className = '',
  fallbackBg = 'linear-gradient(135deg, #6C151E 0%, #161820 100%)',
  fallbackLabel,
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackBg?: string;
  fallbackLabel?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex items-end p-3 text-white font-semibold text-xs ${className}`}
        style={{ background: fallbackBg }}
      >
        {fallbackLabel && <span className="truncate opacity-90">{fallbackLabel}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : 'low'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

/** Smart viewport-aware looping muted video (only loads/plays when near screen, pauses offscreen). */
function LazyLoopVideo({
  src,
  className = '',
  style,
}: {
  src: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          el.defaultMuted = true;
          el.muted = true;
          el.volume = 0;
          el.play().catch(() => {});
        } else {
          el.pause();
        }
      },
      { rootMargin: '220px 0px', threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !shouldLoad) return;
    el.defaultMuted = true;
    el.muted = true;
    el.volume = 0;
    el.play().catch(() => {});
  }, [shouldLoad, src]);

  return (
    <video
      ref={videoRef}
      src={shouldLoad ? src : undefined}
      autoPlay={shouldLoad}
      loop
      muted
      playsInline
      preload={shouldLoad ? 'auto' : 'none'}
      onLoadedData={() => setReady(true)}
      style={style}
      className={`${className} transition-opacity duration-300 ${ready ? 'opacity-100' : 'opacity-0'}`}
    />
  );
}

function SpotlightVideo({
  src,
  ambientBlend = false,
  rotateLeft = false,
}: {
  src: string;
  ambientBlend?: boolean;
  rotateLeft?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const fgRef = useRef<HTMLVideoElement | null>(null);
  const bgRef = useRef<HTMLVideoElement | null>(null);
  const [inRange, setInRange] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInRange(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInRange(true);
          [fgRef.current, bgRef.current].forEach((el) => {
            if (!el) return;
            el.defaultMuted = true;
            el.muted = true;
            el.volume = 0;
            el.play().catch(() => {});
          });
        } else {
          fgRef.current?.pause();
          bgRef.current?.pause();
        }
      },
      { rootMargin: '320px 0px', threshold: 0.02 }
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    setReady(false);
    if (!inRange) return;
    [fgRef.current, bgRef.current].forEach((el) => {
      if (!el) return;
      el.defaultMuted = true;
      el.muted = true;
      el.volume = 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    });
  }, [src, inRange]);

  if (ambientBlend) {
    return (
      <div ref={wrapRef} className="absolute inset-0 overflow-hidden pointer-events-none">
        <video
          ref={bgRef}
          src={inRange ? src : undefined}
          autoPlay={inRange}
          loop
          muted
          playsInline
          preload={inRange ? 'auto' : 'none'}
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full object-cover object-center scale-115 blur-2xl saturate-125 brightness-75 transition-opacity duration-300 ${
            ready ? 'opacity-90' : 'opacity-0'
          }`}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <video
            ref={fgRef}
            src={inRange ? src : undefined}
            autoPlay={inRange}
            loop
            muted
            playsInline
            preload={inRange ? 'auto' : 'none'}
            onLoadedData={() => setReady(true)}
            className={`h-full w-auto max-w-none aspect-[4/3] object-cover object-[50%_28%] brightness-[1.06] contrast-[1.04] transition-opacity duration-300 ${
              ready ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              WebkitMaskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.85) 14%, black 22%, black 78%, rgba(0,0,0,0.85) 86%, transparent 100%)',
              maskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.85) 14%, black 22%, black 78%, rgba(0,0,0,0.85) 86%, transparent 100%)',
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden pointer-events-none">
      <video
        ref={fgRef}
        src={inRange ? src : undefined}
        autoPlay={inRange}
        loop
        muted
        playsInline
        preload={inRange ? 'auto' : 'none'}
        onLoadedData={() => setReady(true)}
        className={`absolute top-1/2 left-1/2 object-cover pointer-events-none transition-opacity duration-300 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
        style={
          rotateLeft
            ? {
                width: '100cqh',
                height: '100cqw',
                transform: 'translate(-50%, -50%) rotate(-90deg)',
              }
            : {
                width: '100%',
                height: '100%',
                transform: 'translate(-50%, -50%)',
              }
        }
      />
    </div>
  );
}

const AVATAR_FALLBACK_GRADIENTS = [
  'linear-gradient(135deg, #6C151E 0%, #C2410C 100%)',
  'linear-gradient(135deg, #1E3A8A 0%, #4C1D95 100%)',
  'linear-gradient(135deg, #0F766E 0%, #1D4ED8 100%)',
  'linear-gradient(135deg, #831843 0%, #BE185D 100%)',
  'linear-gradient(135deg, #92400E 0%, #6C151E 100%)',
  'linear-gradient(135deg, #312E81 0%, #0E7490 100%)',
];

export function LandingSections({
  lang,
  theme,
  catalog,
  platforms,
  onToggleTheme,
  onToggleLang,
  onOpenAuth,
  onOpenHowItWorks,
  onSelectCatalog,
}: LandingSectionsProps) {
  const isEn = lang === 'en';

  // Interactive section states
  const [deckActiveIdx, setDeckActiveIdx] = useState(0);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [visionTab, setVisionTab] = useState<'sources' | 'interactive' | 'rooms'>('sources');
  const [activeFeatureIdx, setActiveFeatureIdx] = useState(0);
  const [demoVotes, setDemoVotes] = useState<number[]>([7, 4, 2]);
  const [demoVoted, setDemoVoted] = useState<number[]>([0]);
  const [likedSpotlight, setLikedSpotlight] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const logoStripRef = useRef<HTMLDivElement | null>(null);
  const worldsStripRef = useRef<HTMLDivElement | null>(null);

  // Zero-re-render direct-DOM scroll & reveal refs for butter-smooth 60/120fps scrolling
  const [deckSectionRef, deckInView] = useRevealOnView<HTMLElement>(0.16);
  const [spotlightRef, spotlightInView] = useRevealOnView<HTMLElement>(0.14);
  const platformRef = useScrollVar<HTMLElement>(0.08, 0.8);
  const fanStatementRef = useScrollVar<HTMLElement>(0.16, 0.42);
  const [fanRevealRef, fanInView] = useRevealOnView<HTMLDivElement>(0.2);
  const [visionRef, visionInView] = useRevealOnView<HTMLElement>(0.14);
  const communityRef = useScrollVar<HTMLElement>(0.12, 0.44);
  const [bentoRef, bentoInView] = useRevealOnView<HTMLElement>(0.12);
  const [worldsSectionRef, worldsInView] = useRevealOnView<HTMLElement>(0.12);
  const spotlightMosaicRef = useScrollVar<HTMLElement>(0.1, 0.42);
  const [pricingRef, pricingInView] = useRevealOnView<HTMLElement>(0.14);
  const [bannerRef, bannerInView] = useRevealOnView<HTMLElement>(0.22);
  const [finaleRef, finaleInView] = useRevealOnView<HTMLElement>(0.14);

  const spotlightSlides = useMemo(
    () => [
      {
        title: isEn ? 'Gateway to shared cinema.' : 'Passerelle vers le cinéma partagé.',
        kicker: isEn ? 'Live screening · Zero drift sync' : 'Séance en direct · Synchro temps réel',
        tag: '@PopcornLive',
        videoSrc: '/assets/spotlight/mj-popcorn-hd.mp4',
        ambientBlend: true,
        rotateLeft: false,
        bg: '#1A0708',
        cta: isEn ? 'Watch now' : 'Regarder',
        caption: isEn
          ? 'Open a private lounge in 10 seconds with voice chat and live reactions.'
          : 'Ouvrez un salon privé en 10 secondes avec audio et réactions en direct.',
      },
      {
        title: isEn ? 'Velvet halls in full screen.' : 'La grande salle sur votre écran.',
        kicker: isEn ? 'Ambient cinema themes' : 'Décors de salle immersifs',
        tag: '@GrandeSalle',
        videoSrc: '/assets/spotlight/cinema-hall-hd.mp4',
        ambientBlend: false,
        rotateLeft: false,
        bg: '#121318',
        cta: isEn ? 'Enter the hall' : 'Entrer en salle',
        caption: isEn
          ? 'Choose from static atmospheric scenes or looping Live video rooms.'
          : 'Choisissez parmi des décors fixes ou des arrière-plans vidéo Live.',
      },
      {
        title: isEn ? 'Midnight anime marathons.' : 'Marathons animé jusqu’à l’aube.',
        kicker: isEn ? 'PopcornPlay Anime · VF & VOSTFR' : 'PopcornPlay Anime · VF & VOSTFR',
        tag: '@TokyoNight',
        videoSrc:
          '/assets/aistudio/From_Klickpin.com-_58_Walking_Challenge_Ideas_for_Men-pin-id-617837642704427369_27a16719.mp4',
        ambientBlend: false,
        rotateLeft: true,
        bg: '#0E1733',
        cta: isEn ? 'Launch anime' : 'Lancer un animé',
        caption: isEn
          ? 'Switch between French dub and subtitled Japanese right inside the room.'
          : 'Basculez entre VF et VOSTFR en un clic depuis votre salle.',
      },
    ],
    [isEn]
  );

  const deckCards = useMemo(
    () => [
      {
        title: isEn ? 'Synchronized Rooms' : 'Salles synchronisées',
        meta: isEn ? 'Up to 50 velvet seats' : 'Jusqu’à 50 places velours',
        image: popcornCinemaInterior,
        tag: '@soiree',
        tagColor: 'bg-[#E11D48] text-white',
      },
      {
        title: 'PopcornPlay Anime',
        meta: 'VF · VOSTFR',
        image: animeClubImg,
        tag: '@vostfr',
        tagColor: 'bg-[#1D4ED8] text-white',
      },
      {
        title: isEn ? 'Paris Rooftop Nights' : 'Rooftop Parisien',
        meta: isEn ? 'Open-air screening' : 'Écran plein air à Paris',
        image: bgParisRooftop,
        tag: '@enlive',
        tagColor: 'bg-[#111114] text-white dark:bg-[#F5DABF] dark:text-[#111114]',
      },
      {
        title: isEn ? 'Aurora Screenings' : 'Aurore Boréale',
        meta: isEn ? 'Nordic night lounge' : 'Salon nocturne',
        image: bgMidnightAurora,
        tag: '@cinema',
        tagColor: 'bg-[#0F766E] text-white',
      },
      {
        title: isEn ? 'Daylight Villa' : 'Terrasse Côtière',
        meta: isEn ? 'Seaside cinema' : 'Cinéma vue mer',
        image: bgDaylightVilla,
        tag: '@weekend',
        tagColor: 'bg-[#C2410C] text-white',
      },
    ],
    [isEn]
  );

  const fanCards = useMemo(
    () => [
      {
        title: 'Demon Slayer',
        subtitle: 'VF & VOSTFR',
        image: REAL_POSTERS.demonSlayer,
        accent: '#1E38F5',
      },
      {
        title: 'Interstellar',
        subtitle: isEn ? 'Up to 50 seats' : 'Jusqu’à 50 fauteuils',
        image: REAL_POSTERS.interstellar,
        accent: '#1C1410',
      },
      {
        title: 'Dune : Part II',
        subtitle: isEn ? 'Live screening' : 'Séance synchronisée',
        image: REAL_POSTERS.dune2,
        accent: '#6C151E',
      },
      {
        title: 'The Dark Knight',
        subtitle: isEn ? 'Vote & Quiz' : 'Vote & Quiz',
        image: REAL_POSTERS.darkKnight,
        accent: '#D97706',
      },
      {
        title: 'Inception',
        subtitle: isEn ? 'Real-time sync' : 'Synchro directe',
        image: REAL_POSTERS.inception,
        accent: '#0F766E',
      },
    ],
    [isEn]
  );

  const visionFeatures = useMemo(
    () => [
      {
        label: isEn ? 'Upload video files' : 'Import de fichiers',
        desc: isEn
          ? 'Upload your own MP4, WebM, or MOV videos directly from your phone or computer and watch them live with temporary room storage.'
          : 'Importez vos propres vidéos MP4, WebM ou MOV depuis votre téléphone ou ordinateur et diffusez-les en synchro avec stockage temporaire.',
        icon: Upload,
        tab: 'sources' as const,
      },
      {
        label: isEn ? 'Direct URL & Embed' : 'Lien direct & Embed',
        desc: isEn
          ? 'Paste a direct video URL, YouTube link, or compatible embed player to open a synchronized watch room in seconds.'
          : 'Collez un lien vidéo direct, YouTube ou un lecteur intégré pour lancer votre séance synchronisée en quelques secondes.',
        icon: Link2,
        tab: 'sources' as const,
      },
      {
        label: isEn ? 'Multi-server player' : 'Multi-serveurs VF/VO',
        desc: isEn
          ? 'Pick from 10+ sources including PopcornPlay MP4, Anime, Frembed, CineFlix (25 servers), VidLink, and VidSrc with fast fallback.'
          : 'Choisissez parmi plus de 10 sources : PopcornPlay MP4, Anime, Frembed, CineFlix (25 serveurs), VidLink ou VidSrc.',
        icon: Server,
        tab: 'rooms' as const,
      },
      {
        label: isEn ? 'Queue & Live Vote' : 'File & Vote collaboratif',
        desc: isEn
          ? 'Guests suggest the next movie or series right inside the room and upvote their favorite so everyone agrees effortlessly.'
          : 'Vos invités ajoutent leurs envies directement dans la salle et votent pour décider du prochain film ou épisode.',
        icon: Vote,
        tab: 'interactive' as const,
      },
      {
        label: isEn ? 'Cinema Quiz & Bursts' : 'Quiz & Réactions 3D',
        desc: isEn
          ? 'Play built-in cinema & anime trivia between episodes and launch animated 3D reactions across the shared screen.'
          : 'Lancez des quiz cinéma & animé pendant les pauses et envoyez des salves de réactions animées sur l’écran.',
        icon: HelpCircle,
        tab: 'interactive' as const,
      },
      {
        label: isEn ? 'Premieres & Resume' : 'Avant-premières & Reprise',
        desc: isEn
          ? 'Schedule upcoming screenings with reminders and jump straight back into your movies with smart Continue Watching.'
          : 'Programmez vos séances à l’avance avec rappel et reprenez vos titres exactement là où vous vous êtes arrêté.',
        icon: CalendarClock,
        tab: 'rooms' as const,
      },
    ],
    [isEn]
  );

  const demoQueueItems = useMemo(
    () => [
      { title: 'Dune : Part II', by: 'Aïcha', img: REAL_POSTERS.dune2, tag: 'Film · 2h46' },
      { title: 'Demon Slayer S4', by: 'Kevin', img: REAL_POSTERS.demonSlayer, tag: 'VOSTFR · Ép. 1' },
      { title: 'Parasite', by: 'Nadia', img: REAL_POSTERS.parasite, tag: 'Film · 2h12' },
    ],
    []
  );

  const previewRooms = useMemo(
    () => [
      { title: 'Dune : Part II', seats: '6 / 12', img: REAL_POSTERS.dune2 },
      { title: 'Demon Slayer VF', seats: '19 / 30', img: REAL_POSTERS.demonSlayer },
      { title: 'Interstellar 4K', seats: '28 / 50', img: REAL_POSTERS.interstellar },
      { title: 'Arcane Saison 2', seats: '22 / 30', img: REAL_POSTERS.arcane },
      { title: 'Stranger Things', seats: '9 / 12', img: REAL_POSTERS.strangerThings },
      { title: 'The Dark Knight', seats: '15 / 25', img: REAL_POSTERS.darkKnight },
    ],
    []
  );

  const myListFolderMovies = useMemo(
    () => [
      { title: 'The Dark Knight', year: '2008', img: REAL_POSTERS.darkKnight },
      { title: 'Demon Slayer', year: '2019', img: REAL_POSTERS.demonSlayer },
      { title: 'Interstellar', year: '2014', img: REAL_POSTERS.interstellar },
      { title: 'Dune : Part II', year: '2024', img: REAL_POSTERS.dune2 },
      { title: 'Inception', year: '2010', img: REAL_POSTERS.inception },
      { title: 'Parasite', year: '2019', img: REAL_POSTERS.parasite },
      { title: 'Spider-Verse', year: '2023', img: REAL_POSTERS.spiderverse },
    ],
    []
  );

  const worldsCarousel = useMemo(() => {
    const liveItems = BACKGROUND_PRESETS.filter(
      (b) => b.mediaType === 'video' && Boolean(b.videoUrl)
    ).map((b) => ({
      title: b.name.replace(' · Live', ''),
      subtitle: isEn ? 'Live video room · 30s free' : 'Fond Live · Essai 30 s gratuit',
      img: b.imageUrl,
      videoUrl: b.videoUrl,
      isLive: true,
    }));

    return [
      ...liveItems,
      { title: 'Salon PopcornPlay', subtitle: isEn ? 'Warm original' : 'Ambiance chaleureuse', img: popcornCinemaDaytime, videoUrl: undefined, isLive: false },
      { title: 'Tokyo Nocturne', subtitle: isEn ? 'Neon terrace' : 'Terrasse nocturne', img: bgTokyoNeon, videoUrl: undefined, isLive: false },
      { title: 'Aurore Boréale', subtitle: isEn ? 'Nordic calm' : 'Fjord émeraude', img: bgMidnightAurora, videoUrl: undefined, isLive: false },
      { title: 'Rooftop Parisien', subtitle: isEn ? 'Open air' : 'Plein air à Paris', img: bgParisRooftop, videoUrl: undefined, isLive: false },
      { title: 'Serre Ensoleillée', subtitle: isEn ? 'Daylight glass' : 'Lumière naturelle', img: bgSunlitBotanical, videoUrl: undefined, isLive: false },
      { title: 'Grande Salle Carmin', subtitle: isEn ? 'Velvet IMAX' : 'Fauteuils velours', img: popcornCinemaInterior, videoUrl: undefined, isLive: false },
    ];
  }, [isEn]);

  // 4 distinct columns of real TMDB movie/series/anime posters for the Catalogue vertical ticker
  const catalogColumns = useMemo(
    () => [
      [REAL_POSTERS.dune2, REAL_POSTERS.darkKnight, REAL_POSTERS.demonSlayer, REAL_POSTERS.parasite],
      [REAL_POSTERS.interstellar, REAL_POSTERS.spiderverse, REAL_POSTERS.oppenheimer, REAL_POSTERS.yourName],
      [REAL_POSTERS.inception, REAL_POSTERS.jujutsu, REAL_POSTERS.arcane, REAL_POSTERS.tlou],
      [REAL_POSTERS.strangerThings, REAL_POSTERS.spiritedAway, REAL_POSTERS.johnWick4, REAL_POSTERS.lupin],
    ],
    []
  );

  // Staggered vertical offsets & sizes so 3D character constellation cards never sit on rigid straight lines
  const charRowTop = useMemo(() => CHARACTER_PRESETS.slice(0, 10), []);
  const charRowBottom = useMemo(() => CHARACTER_PRESETS.slice(10, 20), []);
  const topScatter = [-26, 22, -8, 30, -32, 16, -14, 28, -22, 12];
  const bottomScatter = [20, -24, 14, -30, 26, -12, 32, -20, 10, -26];
  const tileSizes = [
    'w-20 h-20 sm:w-24 sm:h-24 lg:w-28 lg:h-28',
    'w-24 h-24 sm:w-28 sm:h-28 lg:w-32 lg:h-32',
    'w-[86px] h-[86px] sm:w-[104px] sm:h-[104px] lg:w-[116px] lg:h-[116px]',
    'w-28 h-28 sm:w-32 sm:h-32 lg:w-36 lg:h-36',
  ];
  const tileTilts = [-4, 3.5, -2.5, 4.5, -3, 2.5];

  const activeSlide = spotlightSlides[spotlightIdx];
  const activeFeature = visionFeatures[activeFeatureIdx];
  const ActiveFeatureIcon = activeFeature.icon;

  const scrollHorizontal = (ref: React.RefObject<HTMLDivElement | null>, dir: -1 | 1) => {
    if (!ref.current) return;
    ref.current.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  const pricingCards = [
    {
      name: isEn ? 'Free' : 'Gratuit',
      price: formatFcfa(0),
      period: isEn ? 'Always free' : 'Sans engagement',
      perks: isEn
        ? ['Up to 6 seats per room', '3D preview gallery', '30s Live backdrop trial']
        : ['Jusqu’à 6 places par salle', 'Aperçu des persos 3D', 'Essai fonds Live 30 s'],
      popular: false,
      cta: isEn ? 'Start free' : 'Commencer',
    },
    {
      name: isEn ? 'VVIP Lifetime' : 'VVIP à vie',
      price: formatFcfa(VVIP_LIFETIME_PRICE_FCFA),
      period: isEn ? 'One-time payment' : 'Paiement unique · À vie',
      perks: isEn
        ? ['50 seats · 4K HDR', 'All 3D characters & Live rooms', 'Golden VVIP badge forever']
        : ['50 places · 4K HDR', 'Persos 3D & fonds Live inclus', 'Badge doré VVIP permanent'],
      popular: true,
      cta: isEn ? 'Get lifetime VVIP' : 'Devenir VVIP',
    },
    {
      name: 'Premium',
      price: formatFcfa(
        billingCycle === 'annual' ? PLAN_PRICES_ANNUAL.premium : PLAN_PRICES_MONTHLY.premium
      ),
      period: billingCycle === 'annual' ? (isEn ? 'Per year' : 'Par an') : isEn ? 'Per month' : 'Par mois',
      perks: isEn
        ? ['12 seats · Full HD', 'Unlimited Live backdrops', 'Priority room queue']
        : ['12 places · Full HD', 'Fonds Live en illimité', 'File de lecture prioritaire'],
      popular: false,
      cta: isEn ? 'Choose Premium' : 'Choisir Premium',
    },
  ];

  const handleFeaturedCatalog = () => {
    const first = catalog[0];
    if (first) onSelectCatalog(first);
    else onOpenAuth('signup');
  };

  return (
    <div className="relative z-20 w-full bg-[#FFFFFF] dark:bg-[#0D0E12] text-[#111114] dark:text-[#F5F5F7] transition-colors duration-300 overflow-x-clip">
      {/* SECTION 2: Split Showcase — True Z-Depth Stacked Cascade (video 00:04–00:06) */}
      <section
        id="showcase"
        ref={deckSectionRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 pt-28 sm:pt-36 pb-20 sm:pb-28"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          <div className="lg:col-span-5 space-y-6">
            <Reveal>
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#6C151E] dark:text-[#F5DABF]">
                {isEn ? 'Watch together' : 'Cinéma social'}
              </p>
            </Reveal>

            <Reveal delayMs={80}>
              <h2 className="font-display font-extrabold tracking-tight text-balance text-[clamp(2rem,4vw,3.4rem)] leading-[1.04]">
                {isEn ? (
                  <>
                    Watch, chat,
                    <br />
                    <span className="text-[#6C151E] dark:text-[#F5DABF]">&amp; react live</span> in
                    one shared room.
                  </>
                ) : (
                  <>
                    Regardez, discutez
                    <br />
                    <span className="text-[#6C151E] dark:text-[#F5DABF]">&amp; vibrez ensemble</span>{' '}
                    en salle privée.
                  </>
                )}
              </h2>
            </Reveal>

            <Reveal delayMs={150}>
              <p className="text-sm sm:text-base text-[#4B4C56] dark:text-white/70 max-w-md leading-relaxed">
                {isEn
                  ? 'Invite friends with a short room code, pick any film, series, or anime in VF/VOSTFR, and enjoy perfectly aligned playback.'
                  : 'Invitez vos proches avec un simple code salle, choisissez un film, une série ou un animé en VF/VOSTFR et regardez en synchro parfaite.'}
              </p>
            </Reveal>

            <Reveal delayMs={210} className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#111114] text-white dark:bg-white dark:text-[#111114] text-sm font-bold hover:scale-[1.02] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
              >
                {isEn ? 'Open a room' : 'Ouvrir une salle'}
              </button>
              <a
                href="#pricing"
                className="min-h-[44px] px-4 py-2.5 inline-flex items-center text-sm font-semibold text-[#111114] dark:text-white/90 hover:text-[#6C151E] dark:hover:text-[#F5DABF] transition-colors whitespace-nowrap"
              >
                {isEn ? 'See plans' : 'Voir les offres'}
              </a>
            </Reveal>
          </div>

          <div className="lg:col-span-7 relative">
            {/* Floating Mention Tags */}
            <FloatingMention
              label="@soiree"
              colorClass="bg-[#E11D48] text-white"
              rotate={-8}
              visible={deckInView}
              delayMs={180}
              className="hidden sm:block absolute -top-5 left-[18%] z-40"
            />
            <FloatingMention
              label="@vostfr"
              colorClass="bg-[#111114] text-white dark:bg-[#F5DABF] dark:text-[#111114]"
              rotate={6}
              visible={deckInView}
              delayMs={280}
              floatDelay="0.9s"
              className="hidden sm:block absolute top-8 right-[14%] z-40"
            />
            <FloatingMention
              label="@enlive"
              colorClass="bg-[#10B981] text-white"
              rotate={-5}
              visible={deckInView}
              delayMs={380}
              floatDelay="1.5s"
              className="hidden sm:block absolute bottom-2 right-[22%] z-40"
            />

            {/* True Z-Depth Layered Cascade with soft horizontal alpha fade (no hard clip line, no selection borders) */}
            <div
              className="relative min-h-[300px] sm:min-h-[360px] lg:min-h-[395px] flex items-center justify-center sm:justify-start py-4 overflow-hidden deck-edge-fade"
              style={{ perspective: '1150px' }}
            >
              <div
                className="relative w-full h-[270px] sm:h-[320px] lg:h-[350px]"
                style={{ transformStyle: 'preserve-3d' }}
              >
                {deckCards.map((card, idx) => {
                  const depth = (idx - deckActiveIdx + deckCards.length) % deckCards.length;
                  const stepX = isDesktop ? 118 : 54;
                  const stepZ = -depth * 56;
                  const tx = deckInView ? depth * stepX + (isDesktop ? 24 : 28) : (isDesktop ? 24 : 28) + depth * 6;
                  const ty = deckInView ? depth * 4 : depth * 8;
                  const rotY = deckInView ? Math.min(depth * -4.5, 0) : -6;
                  const rotZ = deckInView ? (depth === 0 ? -1.5 : depth * 1.4) : (depth - 2) * 2.5;
                  const scale = Math.max(0.76, 1 - depth * 0.055);
                  const opacity = deckInView
                    ? Math.max(0.28, 1 - depth * 0.16)
                    : depth === 0
                      ? 1
                      : 0.72;

                  return (
                    <div
                      key={card.title}
                      style={{
                        transform: `translate3d(${tx}px, ${ty}px, ${stepZ}px) rotateY(${rotY}deg) rotateZ(${rotZ}deg) scale(${scale})`,
                        zIndex: deckCards.length - depth,
                        opacity,
                        transition: `transform 580ms cubic-bezier(0.22, 1, 0.36, 1) ${deckInView ? depth * 45 : 0}ms, opacity 480ms ease ${depth * 35}ms`,
                      }}
                      className="absolute top-0 left-0 w-[205px] sm:w-[240px] lg:w-[264px] h-[270px] sm:h-[320px] lg:h-[350px] rounded-[26px] overflow-hidden text-left shadow-[0_26px_54px_-16px_rgba(0,0,0,0.42)] bg-[#14151B] will-change-transform select-none"
                    >
                      <SafeImg
                        src={card.image}
                        alt={card.title}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/18 to-transparent" />
                      <div className="relative z-10 h-full p-5 flex flex-col justify-end">
                        <p className="font-display font-bold text-base text-white leading-tight">
                          {card.title}
                        </p>
                        <p className="text-xs text-white/80 mt-0.5">{card.meta}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-1">
              <button
                type="button"
                onClick={() =>
                  setDeckActiveIdx((prev) => (prev - 1 + deckCards.length) % deckCards.length)
                }
                aria-label={isEn ? 'Previous room' : 'Salle précédente'}
                className="w-10 h-10 rounded-full border border-black/12 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDeckActiveIdx((prev) => (prev + 1) % deckCards.length)}
                aria-label={isEn ? 'Next room' : 'Salle suivante'}
                className="w-10 h-10 rounded-full border border-black/12 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Full-Width Editorial Spotlight (video 00:07–00:09) */}
      <section
        ref={spotlightRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-20"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div
            className="max-w-xl will-change-transform"
            style={{
              opacity: spotlightInView ? 1 : 0,
              transform: spotlightInView ? 'translate3d(0,0,0)' : 'translate3d(-24px,20px,0)',
              transition: 'opacity 680ms ease, transform 780ms cubic-bezier(0.16,1,0.3,1)',
            }}
          >
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#6E6F78] dark:text-white/55 mb-2">
              {activeSlide.kicker}
            </p>
            <h2 className="font-display font-extrabold tracking-tight text-balance text-[clamp(2rem,4.3vw,3.6rem)] leading-[1.03]">
              {activeSlide.title}
            </h2>
          </div>

          <div
            className="self-start md:self-auto will-change-transform"
            style={{
              opacity: spotlightInView ? 1 : 0,
              transform: spotlightInView
                ? 'translate3d(0,0,0) rotate(-3deg) scale(1)'
                : 'translate3d(42px,-48px,0) rotate(14deg) scale(0.7)',
              transition: 'opacity 580ms ease 180ms, transform 840ms cubic-bezier(0.34,1.56,0.64,1) 180ms',
            }}
          >
            <span className="inline-block px-4 py-1.5 rounded-full bg-[#111114] text-white dark:bg-[#F5DABF] dark:text-[#111114] text-xs font-bold shadow-md">
              {activeSlide.tag}
            </span>
          </div>
        </div>

        <div
          className="will-change-transform"
          style={{
            opacity: spotlightInView ? 1 : 0,
            transform: spotlightInView
              ? 'translate3d(0,0,0) scale(1)'
              : 'translate3d(0,64px,0) scale(0.86)',
            transition: 'opacity 720ms ease 100ms, transform 900ms cubic-bezier(0.16,1,0.3,1) 100ms',
          }}
        >
          <div
            className="relative w-full h-[250px] sm:h-[325px] lg:h-[400px] rounded-[26px] sm:rounded-[34px] overflow-hidden shadow-[0_30px_70px_-24px_rgba(0,0,0,0.35)] transition-colors duration-500"
            style={{ backgroundColor: activeSlide.bg, containerType: 'size' }}
          >
            <SpotlightVideo
              key={activeSlide.tag}
              src={activeSlide.videoSrc}
              ambientBlend={activeSlide.ambientBlend}
              rotateLeft={activeSlide.rotateLeft}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent pointer-events-none" />

            <div className="absolute inset-x-4 sm:inset-x-7 bottom-4 sm:bottom-6 flex items-end justify-between gap-3">
              <div
                className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 max-w-md"
                style={{
                  opacity: spotlightInView ? 1 : 0,
                  transform: spotlightInView ? 'translate3d(0,0,0)' : 'translate3d(0,22px,0)',
                  transition: 'opacity 600ms ease 320ms, transform 700ms cubic-bezier(0.16,1,0.3,1) 320ms',
                }}
              >
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-white text-[#111114] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer w-fit whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{activeSlide.cta}</span>
                </button>
                <p className="hidden sm:block text-xs sm:text-sm font-medium text-white/95 drop-shadow">
                  {activeSlide.caption}
                </p>
              </div>

              <div
                className="flex items-center gap-2 shrink-0"
                style={{
                  opacity: spotlightInView ? 1 : 0,
                  transform: spotlightInView ? 'translate3d(0,0,0)' : 'translate3d(0,22px,0)',
                  transition: 'opacity 600ms ease 420ms, transform 700ms cubic-bezier(0.16,1,0.3,1) 420ms',
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSpotlightIdx(
                      (prev) => (prev - 1 + spotlightSlides.length) % spotlightSlides.length
                    )
                  }
                  aria-label={isEn ? 'Previous slide' : 'Diapositive précédente'}
                  className="w-10 h-10 rounded-full bg-white/90 text-[#111114] hover:bg-white flex items-center justify-center shadow-md cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSpotlightIdx((prev) => (prev + 1) % spotlightSlides.length)}
                  aria-label={isEn ? 'Next slide' : 'Diapositive suivante'}
                  className="w-10 h-10 rounded-full bg-white/90 text-[#111114] hover:bg-white flex items-center justify-center shadow-md cursor-pointer transition-colors"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Ecosystem / Streaming Platforms Strip (video 00:10–00:12) */}
      <section
        ref={platformRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-16 border-y border-black/8 dark:border-white/10 overflow-x-clip"
      >
        <div className="mb-8">
          <Reveal>
            <h3 className="font-display font-extrabold tracking-tight text-[clamp(1.6rem,2.8vw,2.4rem)] leading-tight">
              {isEn ? (
                <>
                  Built for your <span className="text-[#6E6F78] dark:text-white/50">favorites.</span>
                </>
              ) : (
                <>
                  Compatible avec <span className="text-[#6E6F78] dark:text-white/50">vos plateformes.</span>
                </>
              )}
            </h3>
            <p className="text-xs sm:text-sm text-[#5B5C66] dark:text-white/60 mt-1.5 max-w-md">
              {isEn
                ? 'Explore movies, series, and anime catalogs from the services everyone already loves.'
                : 'Retrouvez les catalogues films, séries et animés que tout le monde aime déjà.'}
            </p>
          </Reveal>
        </div>

        <div
          ref={logoStripRef}
          className="flex items-center overflow-x-auto no-scrollbar py-2 deck-edge-fade"
        >
          <div
            className="flex items-center gap-10 sm:gap-14 will-change-transform"
            style={{ transform: 'translate3d(calc((0.5 - var(--p, 0.5)) * 110px), 0, 0)' }}
          >
            {platforms.map((platform) => (
              <div
                key={platform.name}
                title={platform.name}
                className={`shrink-0 opacity-75 hover:opacity-100 transition-opacity ${
                  theme === 'light' ? 'brightness-0' : ''
                }`}
              >
                {platform.render()}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: Signature Scroll-Scrubbed Statement + Fanning Cards (video 00:13–00:16) */}
      <section
        ref={fanStatementRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-24 sm:py-32 lg:py-36"
      >
        <div ref={fanRevealRef} className="relative flex flex-col items-center text-center">
          <FloatingMention
            label="@salle-vf"
            colorClass="bg-[#111114] text-white dark:bg-[#F5DABF] dark:text-[#111114]"
            rotate={-7}
            visible={fanInView}
            delayMs={180}
            className="hidden md:block absolute -top-2 left-[10%] z-30"
          />
          <FloatingMention
            label="@anime-club"
            colorClass="bg-[#1E38F5] text-white"
            rotate={7}
            visible={fanInView}
            delayMs={260}
            floatDelay="0.6s"
            className="hidden md:block absolute top-6 right-[9%] z-30"
          />

          <h2
            className="font-display font-extrabold tracking-tight text-balance text-[clamp(1.75rem,3.8vw,3.35rem)] leading-[1.12] max-w-4xl will-change-transform"
            style={{
              opacity: 'calc(1 - var(--pt, 0) * 0.65)',
              transform: 'scale(calc(1 - var(--pt, 0) * 0.08))',
            }}
          >
            {isEn ? (
              <>
                Whether you host a <span className="text-[#6C151E] dark:text-[#F5DABF]">movie night</span>{' '}
                or an anime marathon in VF &amp; VOSTFR, PopcornPlay connects you to a world of{' '}
                <span className="text-[#6E6F78] dark:text-white/55">shared cinema.</span>
              </>
            ) : (
              <>
                Que vous lanciez une <span className="text-[#6C151E] dark:text-[#F5DABF]">soirée film</span>{' '}
                ou un marathon animé en VF &amp; VOSTFR, PopcornPlay vous connecte au{' '}
                <span className="text-[#6E6F78] dark:text-white/55">cinéma partagé.</span>
              </>
            )}
          </h2>

          {/* Scroll-driven diagonal sweeping card fan (zero React re-renders via CSS var --pt) */}
          <div className="relative w-full mt-10 sm:mt-14 md:-mt-16 min-h-[260px] sm:min-h-[330px] flex items-center justify-center pointer-events-none">
            <div className="hidden md:flex items-center justify-center relative w-full h-[320px]">
              {fanCards.map((card, idx) => {
                const center = (fanCards.length - 1) / 2;
                const delta = idx - center;
                const baseScale = idx === 2 ? 0.9 : 0.84;

                return (
                  <div
                    key={card.title}
                    style={{
                      transform: `translate3d(calc(${delta * 212}px * var(--pt, 0)), calc((${Math.abs(delta) * 6 - 26}px * (1 - var(--pt, 0))) + (${delta * delta * 12 + delta * 22}px * var(--pt, 0))), 0) rotate(calc(${delta * -3.5}deg + (${delta * 13.5}deg * var(--pt, 0)))) scale(calc(${baseScale} + var(--pt, 0) * 0.18))`,
                      zIndex: idx === 2 ? 30 : 20 - Math.abs(Math.round(delta)),
                    }}
                    className="absolute w-[188px] lg:w-[208px] h-[258px] lg:h-[282px] rounded-[24px] overflow-hidden shadow-[0_26px_54px_-18px_rgba(0,0,0,0.42)] will-change-transform"
                  >
                    <SafeImg
                      src={card.image}
                      alt={card.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/15 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-4 text-left">
                      <p className="font-display font-bold text-sm text-white leading-tight">
                        {card.title}
                      </p>
                      <p className="text-[11px] text-white/75 mt-0.5">{card.subtitle}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mobile horizontal swipeable cards */}
            <div className="flex md:hidden items-center gap-3 overflow-x-auto no-scrollbar w-full px-1 py-2 pointer-events-auto">
              {fanCards.map((card) => (
                <div
                  key={card.title}
                  className="relative shrink-0 w-[68vw] max-w-[240px] h-[270px] rounded-[22px] overflow-hidden shadow-lg"
                >
                  <SafeImg src={card.image} alt={card.title} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-left">
                    <p className="font-display font-bold text-sm text-white">{card.title}</p>
                    <p className="text-[11px] text-white/75 mt-0.5">{card.subtitle}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-5 text-[#4B4C56] dark:text-white/65">
            {[
              { icon: Clapperboard, label: isEn ? 'Films & Series' : 'Films & Séries' },
              { icon: Headphones, label: isEn ? 'Voice chat' : 'Audio en direct' },
              { icon: Sparkles, label: isEn ? '3D lounges' : 'Salles 3D' },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <span
                  key={item.label}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold will-change-transform"
                  style={{
                    opacity: fanInView ? 1 : 0,
                    transform: fanInView ? 'translate3d(0,0,0) scale(1)' : 'translate3d(0,14px,0) scale(0.8)',
                    transition: `opacity 420ms ease ${idx * 70}ms, transform 520ms cubic-bezier(0.34,1.45,0.64,1) ${idx * 70}ms`,
                  }}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </span>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 6: Split Vision + Circular Orbital Icons + Interactive Real App Frame */}
      <section
        id="features"
        ref={visionRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-24"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Vision headline + True Circular Orbital Feature Icons */}
          <div className="lg:col-span-5 space-y-6">
            <Reveal>
              <h2 className="font-display font-extrabold tracking-tight text-balance text-[clamp(1.9rem,3.4vw,2.9rem)] leading-[1.08]">
                {isEn ? (
                  <>
                    Our vision for <span className="text-[#6E6F78] dark:text-white/50">shared nights.</span>
                  </>
                ) : (
                  <>
                    Notre vision pour <span className="text-[#6E6F78] dark:text-white/50">vos soirées.</span>
                  </>
                )}
              </h2>
              <p className="text-sm text-[#4B4C56] dark:text-white/70 mt-3 leading-relaxed max-w-md">
                {activeFeature.desc}
              </p>
              <button
                type="button"
                onClick={onOpenHowItWorks}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#6C151E] dark:text-[#F5DABF] hover:underline cursor-pointer"
              >
                <span>{isEn ? 'See how it works' : 'Voir le fonctionnement'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </Reveal>

            {/* Desktop Circular Orbital Ring */}
            <div className="hidden lg:flex items-center justify-center relative h-[250px] w-[250px] mx-auto">
              <div
                className="absolute inset-4 rounded-full border border-dashed border-black/12 dark:border-white/15 transition-all duration-700"
                style={{
                  opacity: visionInView ? 1 : 0,
                  transform: visionInView ? 'scale(1)' : 'scale(0.55)',
                }}
              />
              {/* Center Active Hub */}
              <div className="relative z-20 w-16 h-16 rounded-2xl bg-[#6C151E] text-white shadow-[0_18px_36px_-10px_rgba(108,21,30,0.6)] flex flex-col items-center justify-center transition-transform duration-300">
                <ActiveFeatureIcon className="w-6 h-6" />
              </div>
              {visionFeatures.map((feat, idx) => {
                const Icon = feat.icon;
                const active = activeFeatureIdx === idx;
                const angle = (idx / visionFeatures.length) * Math.PI * 2 - Math.PI / 2;
                const radius = visionInView ? 98 : 0;
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;
                return (
                  <button
                    key={feat.label}
                    type="button"
                    onClick={() => {
                      setActiveFeatureIdx(idx);
                      setVisionTab(feat.tab);
                    }}
                    title={feat.label}
                    aria-label={feat.label}
                    style={{
                      transform: `translate3d(${x}px, ${y}px, 0) scale(${visionInView ? (active ? 1.18 : 1) : 0.35})`,
                      opacity: visionInView ? 1 : 0,
                      transition: `transform 780ms cubic-bezier(0.34, 1.48, 0.64, 1) ${idx * 80}ms, opacity 520ms ease ${idx * 80}ms`,
                    }}
                    className={`absolute z-10 w-12 h-12 rounded-full border flex items-center justify-center shadow-md cursor-pointer will-change-transform ${
                      active
                        ? 'bg-[#111114] text-white border-[#111114] dark:bg-white dark:text-[#111114] dark:border-white'
                        : 'bg-white dark:bg-[#1A1C24] border-black/12 dark:border-white/15 text-[#3D3E47] dark:text-white/80 hover:border-[#6C151E] dark:hover:border-[#F5DABF]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>

            {/* Mobile / Tablet Interactive Pill Selector */}
            <div className="flex lg:hidden flex-wrap gap-2.5 pt-2">
              {visionFeatures.map((feat, idx) => {
                const Icon = feat.icon;
                const active = activeFeatureIdx === idx;
                return (
                  <button
                    key={feat.label}
                    type="button"
                    onClick={() => {
                      setActiveFeatureIdx(idx);
                      setVisionTab(feat.tab);
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-full border text-xs font-semibold inline-flex items-center gap-2 transition-all duration-200 cursor-pointer ${
                      active
                        ? 'bg-[#111114] text-white border-[#111114] dark:bg-white dark:text-[#111114] dark:border-white shadow-md scale-[1.02]'
                        : 'border-black/10 dark:border-white/12 text-[#3D3E47] dark:text-white/75 hover:border-black/30 dark:hover:border-white/30'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="whitespace-nowrap">{feat.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 p-4 rounded-2xl bg-[#F5F5F7] dark:bg-white/[0.04] border border-black/6 dark:border-white/10">
              <div className="w-10 h-10 rounded-xl bg-[#6C151E] text-white flex items-center justify-center shrink-0">
                <ActiveFeatureIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold">{activeFeature.label}</p>
                <p className="text-[11px] text-[#5B5C66] dark:text-white/60 truncate">
                  {isEn ? 'Available directly from room creation & live controls' : 'Accessible dès la création de salle et en direct'}
                </p>
              </div>
            </div>
          </div>

          {/* Right: 3D Perspective Tilting Interactive Preview (Sources / Queue & Quiz / Rooms) */}
          <div className="lg:col-span-7">
            <div
              className="will-change-transform"
              style={{
                opacity: visionInView ? 1 : 0,
                transform: visionInView
                  ? 'perspective(1200px) rotateX(0deg) translate3d(0, 0, 0)'
                  : 'perspective(1200px) rotateX(12deg) translate3d(0, 44px, 0)',
                transition: 'opacity 760ms ease 140ms, transform 960ms cubic-bezier(0.16, 1, 0.3, 1) 140ms',
              }}
            >
              <div className="rounded-[28px] bg-[#14151B] text-white border border-black/15 dark:border-white/12 shadow-[0_30px_70px_-24px_rgba(0,0,0,0.4)] overflow-hidden">
                {/* Window Header Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-4 border-b border-white/10">
                  <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/10 overflow-x-auto no-scrollbar">
                    {[
                      { id: 'sources' as const, label: isEn ? 'Sources & Upload' : 'Vos sources' },
                      { id: 'interactive' as const, label: isEn ? 'Queue & Quiz' : 'File & Quiz' },
                      { id: 'rooms' as const, label: isEn ? 'Live rooms' : 'Salles' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setVisionTab(tab.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          visionTab === tab.id
                            ? 'bg-white text-[#111114] shadow-sm'
                            : 'text-white/75 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#6C151E] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Create' : 'Créer'}</span>
                  </button>
                </div>

                {/* Inner Dynamic Panel */}
                <div className="p-4 sm:p-6 bg-[#FFFFFF] dark:bg-[#1B1D24] text-[#111114] dark:text-white min-h-[365px]">
                  {visionTab === 'sources' && (
                    <div className="space-y-4">
                      <div>
                        <p className="font-display font-bold text-lg">
                          {isEn ? '4 ways to launch a screening' : '4 façons de lancer votre séance'}
                        </p>
                        <p className="text-xs text-[#5B5C66] dark:text-white/60 mt-0.5">
                          {isEn
                            ? 'Import a personal file, paste any URL, embed YouTube, or pick a multi-server title.'
                            : 'Importez un fichier personnel, collez un lien direct, intégrez YouTube ou choisissez un serveur.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenAuth('signup')}
                          className="p-4 rounded-2xl border-2 border-dashed border-[#6C151E]/40 dark:border-[#F5DABF]/35 bg-[#6C151E]/[0.04] dark:bg-[#6C151E]/20 text-left hover:border-[#6C151E] dark:hover:border-[#F5DABF] transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#6C151E] text-white flex items-center justify-center mb-3">
                            <Upload className="w-4 h-4" />
                          </div>
                          <p className="font-display font-bold text-sm">
                            {isEn ? 'Import a video file' : 'Importer un fichier'}
                          </p>
                          <p className="text-[11px] text-[#5B5C66] dark:text-white/65 mt-1 leading-snug">
                            {isEn
                              ? 'MP4, WebM, MOV from your device with session quota tracking.'
                              : 'MP4, WebM, MOV depuis votre appareil avec suivi de stockage temporaire.'}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenAuth('signup')}
                          className="p-4 rounded-2xl border border-black/10 dark:border-white/10 bg-[#F5F5F7] dark:bg-white/[0.04] text-left hover:border-[#6C151E]/50 dark:hover:border-[#F5DABF]/50 transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#1D4ED8] text-white flex items-center justify-center mb-3">
                            <Link2 className="w-4 h-4" />
                          </div>
                          <p className="font-display font-bold text-sm">
                            {isEn ? 'Direct stream URL' : 'Lien vidéo direct'}
                          </p>
                          <p className="text-[11px] text-[#5B5C66] dark:text-white/65 mt-1 leading-snug">
                            {isEn
                              ? 'Paste an MP4 / stream URL for frame-accurate group playback.'
                              : 'Collez une URL MP4 ou flux direct pour une lecture synchronisée à tous.'}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenAuth('signup')}
                          className="p-4 rounded-2xl border border-black/10 dark:border-white/10 bg-[#F5F5F7] dark:bg-white/[0.04] text-left hover:border-[#6C151E]/50 dark:hover:border-[#F5DABF]/50 transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#DC2626] text-white flex items-center justify-center mb-3">
                            <Play className="w-4 h-4 fill-current" />
                          </div>
                          <p className="font-display font-bold text-sm">
                            {isEn ? 'YouTube & Embed' : 'YouTube & Intégration'}
                          </p>
                          <p className="text-[11px] text-[#5B5C66] dark:text-white/65 mt-1 leading-snug">
                            {isEn
                              ? 'Auto-converted YouTube links and compatible iframe players.'
                              : 'Liens YouTube convertis automatiquement et lecteurs embarqués.'}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenAuth('signup')}
                          className="p-4 rounded-2xl border border-black/10 dark:border-white/10 bg-[#F5F5F7] dark:bg-white/[0.04] text-left hover:border-[#6C151E]/50 dark:hover:border-[#F5DABF]/50 transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center mb-3">
                            <Server className="w-4 h-4" />
                          </div>
                          <p className="font-display font-bold text-sm">
                            {isEn ? '10+ catalog servers' : '10+ serveurs intégrés'}
                          </p>
                          <p className="text-[11px] text-[#5B5C66] dark:text-white/65 mt-1 leading-snug">
                            {isEn
                              ? 'MP4, Anime, Frembed, CineFlix (25 servers), VidLink, VidSrc & more.'
                              : 'MP4, Anime, Frembed, CineFlix (25 serveurs), VidLink, VidSrc…'}
                          </p>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/8 dark:border-white/10 text-xs text-[#5B5C66] dark:text-white/60">
                        <Link2 className="w-3.5 h-3.5 shrink-0 text-[#6C151E] dark:text-[#F5DABF]" />
                        <span className="truncate font-mono text-[11px]">
                          https://youtube.com/watch?v=... · mon-film.mp4
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenAuth('signup')}
                          className="ml-auto px-3 py-1 rounded-full bg-[#111114] text-white dark:bg-white dark:text-[#111114] text-[10px] font-bold shrink-0 cursor-pointer"
                        >
                          {isEn ? 'Try' : 'Lancer'}
                        </button>
                      </div>
                    </div>
                  )}

                  {visionTab === 'interactive' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display font-bold text-lg">
                          {isEn ? 'Collaborative queue & vote' : 'File d’attente & vote en direct'}
                        </p>
                        <span className="text-[11px] font-semibold text-[#6C151E] dark:text-[#F5DABF]">
                          {isEn ? 'Tap to vote' : 'Cliquez pour voter'}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {demoQueueItems.map((item, idx) => {
                          const voted = demoVoted.includes(idx);
                          return (
                            <div
                              key={item.title}
                              className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#F5F5F7] dark:bg-white/[0.05] border border-black/6 dark:border-white/10"
                            >
                              <SafeImg
                                src={item.img}
                                alt={item.title}
                                className="w-11 h-14 rounded-xl object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-sm truncate">{item.title}</p>
                                <p className="text-[11px] text-[#5B5C66] dark:text-white/60 truncate">
                                  {item.tag} · {isEn ? 'Added by' : 'Ajouté par'} {item.by}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setDemoVoted((prev) =>
                                    prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                                  );
                                  setDemoVotes((prev) =>
                                    prev.map((v, i) => (i === idx ? v + (voted ? -1 : 1) : v))
                                  );
                                }}
                                className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums ${
                                  voted
                                    ? 'bg-[#6C151E] text-white'
                                    : 'bg-black/8 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15'
                                }`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                <span>{demoVotes[idx]}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[#6C151E]/[0.07] dark:bg-[#6C151E]/25 border border-[#6C151E]/20 dark:border-[#F5DABF]/20 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-[#6C151E] text-white flex items-center justify-center shrink-0">
                          <HelpCircle className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold">
                            {isEn ? 'Intermission quiz ready' : 'Quiz cinéma intégré'}
                          </p>
                          <p className="text-[11px] text-[#5B5C66] dark:text-white/70 truncate">
                            {isEn
                              ? 'Challenge your room on films, series & anime between episodes.'
                              : 'Défiez la salle sur le cinéma, les séries et les animés entre deux épisodes.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {visionTab === 'rooms' && (
                    <div>
                      <p className="font-display font-bold text-lg mb-4">
                        {isEn ? 'Open rooms & premieres' : 'Salles en direct & programmées'}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {previewRooms.map((room, idx) => {
                          const diagDelay = (Math.floor(idx / 3) + (idx % 3)) * 55;
                          return (
                            <button
                              key={room.title}
                              type="button"
                              onClick={() => onOpenAuth('signup')}
                              style={{ transitionDelay: `${diagDelay}ms` }}
                              className="group relative aspect-[4/5] rounded-2xl overflow-hidden text-left border border-black/8 dark:border-white/10 cursor-pointer"
                            >
                              <SafeImg
                                src={room.img}
                                alt={room.title}
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                              <div className="absolute inset-x-0 bottom-0 p-3">
                                <p className="font-semibold text-xs text-white truncate">{room.title}</p>
                                <p className="text-[10px] text-white/75 tabular-nums">{room.seats}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: Community Constellation — Staggered Off-Line Opposite-Drift 3D Character Stream (borderless) */}
      <section
        ref={communityRef}
        className="w-full py-20 sm:py-28 overflow-x-clip bg-[#FAFAFB] dark:bg-[#111218] border-y border-black/6 dark:border-white/8"
      >
        {/* Top Staggered Stream (cards on distinct vertical levels — never a straight horizontal row) */}
        <div
          className="relative py-8 sm:py-10 will-change-transform"
          style={{ transform: 'translate3d(calc(-90px + (var(--p, 0.5) - 0.5) * 240px), 0, 0)' }}
        >
          <div className="flex items-center gap-5 sm:gap-7 px-4 w-max">
            {charRowTop.map((ch, idx) => (
              <div
                key={ch.id}
                style={{
                  transform: `translate3d(0, ${topScatter[idx % topScatter.length]}px, 0) rotate(${tileTilts[idx % tileTilts.length]}deg)`,
                }}
                className={`shrink-0 ${tileSizes[idx % tileSizes.length]} rounded-[22px] overflow-hidden shadow-[0_18px_36px_-14px_rgba(0,0,0,0.34)] bg-[#1A1C24] will-change-transform`}
              >
                <SafeImg
                  src={ch.thumbUrl}
                  alt={ch.name}
                  fallbackBg={AVATAR_FALLBACK_GRADIENTS[idx % AVATAR_FALLBACK_GRADIENTS.length]}
                  fallbackLabel={ch.name.split(' ')[0]}
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Center Editorial Statement with GPU-only scroll zoom */}
        <div
          className="max-w-2xl mx-auto px-5 py-10 sm:py-14 text-center will-change-transform"
          style={{
            opacity: 'calc(0.45 + var(--pt, 1) * 0.55)',
            transform: 'scale(calc(0.88 + var(--pt, 1) * 0.12))',
          }}
        >
          <h2 className="font-display font-extrabold tracking-tight text-balance text-[clamp(2rem,4vw,3.3rem)] leading-[1.06]">
            {isEn ? (
              <>
                You will find your <span className="text-[#6E6F78] dark:text-white/50">crew among us</span>
              </>
            ) : (
              <>
                Vous trouverez votre <span className="text-[#6E6F78] dark:text-white/50">place parmi nous</span>
              </>
            )}
          </h2>
          <p className="text-sm sm:text-base text-[#4B4C56] dark:text-white/65 mt-3 max-w-md mx-auto leading-relaxed">
            {isEn
              ? 'Explore dozens of animated 3D characters, join movie clubs, and share your favorite screenings.'
              : 'Découvrez des dizaines de personnages 3D animés, rejoignez des clubs ciné et partagez vos soirées.'}
          </p>
          <button
            type="button"
            onClick={() => onOpenAuth('signup')}
            className="mt-6 min-h-[44px] px-6 py-2.5 rounded-full bg-[#111114] text-white dark:bg-white dark:text-[#111114] text-xs sm:text-sm font-bold hover:scale-[1.03] transition-transform cursor-pointer"
          >
            {isEn ? 'Explore 3D characters' : 'Découvrir la galerie 3D'}
          </button>
        </div>

        {/* Bottom Staggered Stream (Opposite Direction, distinct vertical levels) */}
        <div
          className="relative py-8 sm:py-10 flex justify-end will-change-transform"
          style={{ transform: 'translate3d(calc(90px - (var(--p, 0.5) - 0.5) * 240px), 0, 0)' }}
        >
          <div className="flex items-center gap-5 sm:gap-7 px-4 w-max">
            {charRowBottom.map((ch, idx) => (
              <div
                key={ch.id}
                style={{
                  transform: `translate3d(0, ${bottomScatter[idx % bottomScatter.length]}px, 0) rotate(${tileTilts[(idx + 2) % tileTilts.length]}deg)`,
                }}
                className={`shrink-0 ${tileSizes[(idx + 1) % tileSizes.length]} rounded-[22px] overflow-hidden shadow-[0_18px_36px_-14px_rgba(0,0,0,0.34)] bg-[#1A1C24] will-change-transform`}
              >
                <SafeImg
                  src={ch.thumbUrl}
                  alt={ch.name}
                  fallbackBg={AVATAR_FALLBACK_GRADIENTS[(idx + 2) % AVATAR_FALLBACK_GRADIENTS.length]}
                  fallbackLabel={ch.name.split(' ')[0]}
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 8: Asymmetric Storytelling Bento Grid (video 00:24–00:27) */}
      <section
        ref={bentoRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-28"
      >
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
          <Reveal>
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#6E6F78] dark:text-white/55 mb-2">
              {isEn ? 'Your storytelling' : 'Votre expérience'}
            </p>
            <h2 className="font-display font-extrabold tracking-tight text-balance text-[clamp(2rem,4vw,3.3rem)] leading-[1.06]">
              {isEn ? (
                <>
                  Every screening <span className="text-[#6E6F78] dark:text-white/50">tells a story</span>
                </>
              ) : (
                <>
                  Chaque séance <span className="text-[#6E6F78] dark:text-white/50">raconte une histoire</span>
                </>
              )}
            </h2>
          </Reveal>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Card 1: Top-Left Poster Stack — slides in from left + posters fan out */}
          <div
            className="lg:col-span-6 will-change-transform"
            style={{
              opacity: bentoInView ? 1 : 0,
              transform: bentoInView ? 'translate3d(0,0,0)' : 'translate3d(-52px,16px,0)',
              transition: 'opacity 680ms ease 40ms, transform 840ms cubic-bezier(0.16,1,0.3,1) 40ms',
            }}
          >
            <div className="relative h-full min-h-[340px] rounded-[28px] bg-[#F5F5F7] dark:bg-[#171821] border border-black/8 dark:border-white/10 p-6 sm:p-8 flex flex-col justify-between overflow-hidden">
              <FloatingMention
                label="@synchro"
                colorClass="bg-[#1E38F5] text-white"
                rotate={-8}
                visible={bentoInView}
                delayMs={320}
                className="absolute top-8 right-8 z-20"
              />

              <div className="relative h-44 flex items-center justify-center my-2">
                {[REAL_POSTERS.dune2, REAL_POSTERS.darkKnight, REAL_POSTERS.parasite].map((src, i) => {
                  const spread = bentoInView ? 1 : 0.12;
                  return (
                    <div
                      key={i}
                      style={{
                        transform: `translate3d(${(i - 1) * 52 * spread}px, ${Math.abs(i - 1) * 9 * spread}px, 0) rotate(${(i - 1) * 11 * spread}deg)`,
                        transition: `transform 820ms cubic-bezier(0.34,1.5,0.64,1) ${220 + i * 70}ms`,
                      }}
                      className="absolute w-28 sm:w-32 h-40 sm:h-44 rounded-2xl overflow-hidden shadow-xl border border-white/25 will-change-transform"
                    >
                      <SafeImg src={src} alt="" className="w-full h-full object-cover" />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-end justify-between gap-4 pt-4">
                <div>
                  <h3 className="font-display font-bold text-lg sm:text-xl">
                    {isEn ? 'Connect, Watch, React' : 'Connectez, regardez, réagissez'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5B5C66] dark:text-white/65 mt-1 max-w-sm">
                    {isEn
                      ? 'Invite friends via a short link and control playback together.'
                      : 'Invitez vos proches par lien court et contrôlez la séance ensemble.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="shrink-0 w-10 h-10 rounded-full bg-[#111114] text-white dark:bg-white dark:text-[#111114] flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                  aria-label={isEn ? 'Open room' : 'Ouvrir une salle'}
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Card 2: Top-Right Bold Cobalt Anime Card — slides in from right + image settles */}
          <div
            className="lg:col-span-6 will-change-transform"
            style={{
              opacity: bentoInView ? 1 : 0,
              transform: bentoInView ? 'translate3d(0,0,0)' : 'translate3d(52px,16px,0)',
              transition: 'opacity 680ms ease 140ms, transform 840ms cubic-bezier(0.16,1,0.3,1) 140ms',
            }}
          >
            <div className="relative h-full min-h-[340px] rounded-[28px] bg-[#1E38F5] text-white p-6 sm:p-8 flex flex-col justify-between overflow-hidden">
              <div
                className="absolute inset-0 will-change-transform"
                style={{
                  transform: bentoInView ? 'scale(1)' : 'scale(1.14)',
                  transition: 'transform 1100ms cubic-bezier(0.16,1,0.3,1) 180ms',
                }}
              >
                <SafeImg
                  src={animeClubImg}
                  alt="PopcornPlay Anime"
                  className="w-full h-full object-cover opacity-90"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#0E1E9A]/95 via-[#0E1E9A]/25 to-transparent" />
              <div className="relative z-10 flex items-end justify-between gap-4 mt-auto pt-44">
                <div>
                  <p className="text-xs font-semibold text-white/80">VF · VOSTFR</p>
                  <h3 className="font-display font-bold text-xl sm:text-2xl mt-0.5">
                    PopcornPlay Anime
                  </h3>
                  <p className="text-xs sm:text-sm text-white/85 mt-1 max-w-sm">
                    {isEn
                      ? 'Dedicated anime player with instant French dub and subtitled switching.'
                      : 'Lecteur dédié aux animés avec bascule instantanée entre VF et VOSTFR.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="shrink-0 min-h-[40px] px-4 py-2 rounded-full bg-white text-[#111114] text-xs font-bold hover:scale-[1.03] transition-transform cursor-pointer whitespace-nowrap"
                >
                  {isEn ? 'Explore' : 'Découvrir'}
                </button>
              </div>
            </div>
          </div>

          {/* Card 3: Bottom-Left Wide Panorama — lifts cleanly upward */}
          <div
            className="lg:col-span-7 will-change-transform"
            style={{
              opacity: bentoInView ? 1 : 0,
              transform: bentoInView ? 'translate3d(0,0,0)' : 'translate3d(0,52px,0)',
              transition: 'opacity 680ms ease 240ms, transform 860ms cubic-bezier(0.16,1,0.3,1) 240ms',
            }}
          >
            <div className="relative h-full min-h-[300px] rounded-[28px] overflow-hidden border border-black/8 dark:border-white/10 group">
              <SafeImg
                src={popcornCinemaDaytime}
                alt={isEn ? 'Turn nights into classics' : 'Transformez vos soirées'}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="relative z-10 h-full p-6 sm:p-8 flex flex-col justify-end">
                <h3 className="font-display font-bold text-xl sm:text-2xl text-white">
                  {isEn ? 'Turn movie nights into rituals' : 'Transformez vos soirées en rituels'}
                </h3>
                <p className="text-xs sm:text-sm text-white/80 mt-1.5 max-w-md">
                  {isEn
                    ? 'Schedule weekly screenings, build a shared queue, and keep every favorite in your library.'
                    : 'Planifiez vos séances hebdomadaires, créez une file commune et gardez vos favoris.'}
                </p>
              </div>
            </div>
          </div>

          {/* Card 4: Bottom-Right Obsidian Identity Card — rotates smoothly flat */}
          <div
            className="lg:col-span-5 will-change-transform"
            style={{
              opacity: bentoInView ? 1 : 0,
              transform: bentoInView
                ? 'translate3d(0,0,0) rotate(0deg)'
                : 'translate3d(28px,40px,0) rotate(4deg)',
              transition: 'opacity 700ms ease 320ms, transform 880ms cubic-bezier(0.16,1,0.3,1) 320ms',
            }}
          >
            <div className="relative h-full min-h-[300px] rounded-[28px] bg-[#121215] text-white border border-white/10 p-6 sm:p-8 flex flex-col justify-between overflow-hidden">
              <div className="flex items-start justify-between">
                <div className="flex -space-x-2">
                  {CHARACTER_PRESETS.slice(0, 3).map((c, idx) => (
                    <div
                      key={c.id}
                      style={{
                        transform: bentoInView ? 'translate3d(0,0,0) scale(1)' : 'scale(0.65)',
                        transition: `transform 460ms cubic-bezier(0.34,1.45,0.64,1) ${220 + idx * 60}ms`,
                      }}
                      className="w-12 h-12 rounded-2xl overflow-hidden shadow-lg"
                    >
                      <SafeImg
                        src={c.thumbUrl}
                        alt={c.name}
                        fallbackBg={AVATAR_FALLBACK_GRADIENTS[idx]}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  aria-label={isEn ? 'Customize avatar' : 'Personnaliser mon avatar'}
                  className="w-10 h-10 rounded-full bg-white text-[#121215] flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-10">
                <p className="text-xs font-semibold text-[#F5DABF]">
                  {isEn ? 'Personal identity' : 'Identité 3D'}
                </p>
                <h3 className="font-display font-bold text-2xl sm:text-3xl mt-1 leading-tight">
                  {isEn ? 'Stand out on every seat.' : 'Exprimez votre style en salle.'}
                </h3>
                <p className="text-xs sm:text-sm text-white/65 mt-2">
                  {isEn
                    ? 'Browse 3D avatars for free and equip them with Loge, VVIP, or the 3D pack.'
                    : 'Parcourez les avatars 3D gratuitement et équipez-les avec Loge, VVIP ou le pack 3D.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 9: Environments Carousel — Blur-to-sharp cascade (video 00:28–00:30) */}
      <section
        ref={worldsSectionRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-24"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <Reveal>
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#6E6F78] dark:text-white/55 mb-2">
              {isEn ? 'Custom atmosphere' : 'Décors sur mesure'}
            </p>
            <h2 className="font-display font-extrabold tracking-tight text-[clamp(1.9rem,3.6vw,3rem)] leading-[1.06]">
              {isEn ? 'Ambiances for every night' : 'Ambiances pour chaque soirée'}
            </h2>
          </Reveal>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => scrollHorizontal(worldsStripRef, -1)}
              aria-label={isEn ? 'Scroll left' : 'Précédent'}
              className="w-10 h-10 rounded-full border border-black/12 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollHorizontal(worldsStripRef, 1)}
              aria-label={isEn ? 'Scroll right' : 'Suivant'}
              className="w-10 h-10 rounded-full border border-black/12 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#6C151E] text-white text-xs font-bold hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
            >
              {isEn ? 'View all' : 'Voir tout'}
            </button>
          </div>
        </div>

        <div
          ref={worldsStripRef}
          className="flex items-stretch gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-3"
        >
          {worldsCarousel.map((world, idx) => (
            <button
              key={world.title}
              type="button"
              onClick={() => onOpenAuth('signup')}
              style={{
                opacity: worldsInView ? 1 : 0,
                transform: worldsInView ? 'translate3d(0,0,0)' : 'translate3d(48px,0,0)',
                filter: worldsInView ? 'blur(0px)' : 'blur(12px)',
                transition: `opacity 620ms ease ${idx * 110}ms, transform 760ms cubic-bezier(0.16,1,0.3,1) ${idx * 110}ms, filter 720ms ease ${idx * 110}ms`,
              }}
              className="group shrink-0 w-[250px] sm:w-[276px] text-left cursor-pointer will-change-transform"
            >
              <div className="relative aspect-square rounded-[24px] overflow-hidden border border-black/8 dark:border-white/10 bg-[#1A1C24]">
                {world.isLive && world.videoUrl ? (
                  <>
                    <LazyLoopVideo
                      src={world.videoUrl}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-[10px] font-bold text-white inline-flex items-center gap-1.5 shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-live-dot" />
                      Live
                    </span>
                  </>
                ) : (
                  <SafeImg
                    src={world.img}
                    alt={world.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                )}
              </div>
              <p className="font-display font-bold text-sm mt-3">{world.title}</p>
              <p className="text-xs text-[#6E6F78] dark:text-white/55">{world.subtitle}</p>
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 10: Interactive "Ma liste" Folder Mosaic with Real Official Movie Posters */}
      <section
        ref={spotlightMosaicRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-28 overflow-x-clip"
      >
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
          <Reveal>
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#6E6F78] dark:text-white/55 mb-2">
              {isEn ? 'Personal collection' : 'Votre collection'}
            </p>
            <h2 className="font-display font-extrabold tracking-tight text-balance text-[clamp(2rem,4vw,3.3rem)] leading-[1.06]">
              {isEn ? (
                <>
                  Every favorite saved in <span className="text-[#6C151E] dark:text-[#F5DABF]">My List</span>
                </>
              ) : (
                <>
                  Tous vos films préférés dans <span className="text-[#6C151E] dark:text-[#F5DABF]">Ma liste</span>
                </>
              )}
            </h2>
            <p className="text-sm sm:text-base text-[#4B4C56] dark:text-white/65 mt-3 max-w-lg mx-auto leading-relaxed">
              {isEn
                ? 'Bookmark movies, series, and VF/VOSTFR anime inside one sleek folder ready to launch in your next room.'
                : 'Regroupez vos films, séries et animés préférés dans un dossier dédié prêt à être lancé en salle en un clic.'}
            </p>
          </Reveal>
        </div>

        {/* Sculpted Dossier / Folder Shape with Real Movie Posters Rising Out on Scroll */}
        <div className="relative mx-auto max-w-[920px] pt-10 sm:pt-14 pb-4">
          {/* Flanking subtle real movie thumbnails for mosaic depth */}
          <div
            className="hidden lg:block absolute -left-8 top-28 w-24 h-36 rounded-2xl overflow-hidden shadow-2xl -rotate-12 opacity-90 will-change-transform"
            style={{ transform: 'translate3d(calc((1 - var(--pt, 1)) * 28px), calc((1 - var(--pt, 1)) * 20px), 0) rotate(-12deg)' }}
          >
            <SafeImg src={REAL_POSTERS.yourName} alt="Your Name" className="w-full h-full object-cover" />
          </div>
          <div
            className="hidden lg:block absolute -right-8 top-24 w-24 h-36 rounded-2xl overflow-hidden shadow-2xl rotate-12 opacity-90 will-change-transform"
            style={{ transform: 'translate3d(calc((1 - var(--pt, 1)) * -28px), calc((1 - var(--pt, 1)) * 20px), 0) rotate(12deg)' }}
          >
            <SafeImg src={REAL_POSTERS.spiritedAway} alt="Spirited Away" className="w-full h-full object-cover" />
          </div>

          <div className="group relative mx-auto w-full">
            {/* Folder Top-Left Tab */}
            <div className="relative z-10 inline-flex items-center gap-2.5 px-6 sm:px-8 h-12 sm:h-14 rounded-t-[22px] bg-[#201A1B] dark:bg-[#23242D] text-white shadow-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F5DABF]" />
              <span className="font-display font-bold text-sm sm:text-base tracking-tight">
                {isEn ? 'My List' : 'Ma liste'}
              </span>
              <span className="text-[11px] font-semibold text-white/60 tabular-nums">
                {myListFolderMovies.length} {isEn ? 'titles' : 'titres'}
              </span>
            </div>

            {/* Folder Back Body + Rising Movie Poster Mosaic */}
            <div className="relative rounded-b-[32px] rounded-tr-[32px] bg-[#201A1B] dark:bg-[#23242D] shadow-[0_38px_80px_-24px_rgba(0,0,0,0.5)] pt-6 sm:pt-10 px-4 sm:px-8 pb-6 overflow-visible">
              {/* Fanned real official movie posters emerging from inside the folder */}
              <div className="relative h-[220px] sm:h-[290px] md:h-[325px] flex items-end justify-center mb-[-88px] sm:mb-[-120px] z-10">
                {myListFolderMovies.map((movie, idx) => {
                  const center = (myListFolderMovies.length - 1) / 2;
                  const delta = idx - center;
                  const absD = Math.abs(delta);
                  const tx = delta * (isDesktop ? 82 : 34);
                  const ty = absD * absD * (isDesktop ? 9 : 7);
                  const rot = delta * (isDesktop ? 6.5 : 5);
                  const isHero = idx === 3;
                  return (
                    <div
                      key={movie.title}
                      style={{
                        transform: `translate3d(calc(${tx}px * (0.28 + var(--pt, 1) * 0.72)), calc(${ty}px - var(--pt, 1) * ${isHero ? 56 : 36 - absD * 4}px), 0) rotate(calc(${rot}deg * (0.25 + var(--pt, 1) * 0.75))) scale(${isHero ? 1.08 : 0.96 - absD * 0.03})`,
                        zIndex: 20 - Math.round(absD),
                      }}
                      className={`absolute bottom-4 ${
                        idx === 0 || idx === 6 ? 'hidden sm:block' : ''
                      } w-[112px] sm:w-[148px] md:w-[166px] aspect-[2/3] rounded-[18px] overflow-hidden shadow-[0_24px_48px_-14px_rgba(0,0,0,0.62)] transition-transform duration-500 will-change-transform`}
                    >
                      <SafeImg
                        src={movie.img}
                        alt={movie.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Front Folder Pocket */}
              <div className="relative z-30 -mx-4 sm:-mx-8 -mb-6 rounded-[28px] sm:rounded-[32px] bg-gradient-to-br from-[#2B1216] via-[#1C171B] to-[#121216] dark:from-[#26161B] dark:via-[#191A22] dark:to-[#111218] px-6 sm:px-10 py-7 sm:py-9 text-white shadow-[0_-14px_38px_-12px_rgba(0,0,0,0.55)]">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                  <div>
                    <div className="flex items-center gap-2 text-[#F5DABF] text-xs font-semibold mb-1.5">
                      <span>{isEn ? 'Synced folder' : 'Dossier synchronisé'}</span>
                      <span>·</span>
                      <span>{isEn ? 'Ready to screen' : 'Prêt à lancer'}</span>
                    </div>
                    <h3 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
                      {isEn ? 'My List' : 'Ma liste'}
                    </h3>
                    <p className="text-xs sm:text-sm text-white/75 mt-1.5 max-w-md">
                      {isEn
                        ? 'Save Dune II, Interstellar, Demon Slayer, Parasite and more — pick your next screening straight from your folder.'
                        : 'Conservez Dune II, Interstellar, Demon Slayer, Parasite et tous vos coups de cœur pour vos prochaines soirées.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLikedSpotlight((v) => !v)}
                      aria-label={isEn ? 'Save favorite' : 'Ajouter aux favoris'}
                      className="min-h-[44px] px-4 py-2 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Heart
                        className={`w-4 h-4 ${likedSpotlight ? 'fill-[#E11D48] text-[#E11D48]' : 'text-white'}`}
                      />
                      <span>{likedSpotlight ? '248' : '247'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      className="min-h-[44px] px-5 py-2 rounded-full bg-[#F5DABF] text-[#111114] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isEn ? 'Create my list' : 'Créer ma liste'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 11: Membership / Abonnements — Stacked-to-fanned deck (video 00:35–00:36) */}
      <section
        id="pricing"
        ref={pricingRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-28"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-4 space-y-5">
            <Reveal>
              <h2 className="font-display font-extrabold tracking-tight text-[clamp(2rem,3.6vw,3rem)] leading-[1.06]">
                {isEn ? 'Membership' : 'Abonnements'}
              </h2>
              <p className="text-sm text-[#4B4C56] dark:text-white/65 mt-3 leading-relaxed">
                {isEn
                  ? 'Start free with your friends. Upgrade to Premium or lock in VVIP Lifetime with a single payment.'
                  : 'Commencez gratuitement avec vos amis. Passez en Premium ou choisissez VVIP à vie en un seul paiement.'}
              </p>

              <div className="mt-6 inline-flex items-center gap-1 p-1 rounded-full bg-[#F2F2F5] dark:bg-white/10 border border-black/6 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    billingCycle === 'monthly'
                      ? 'bg-[#111114] text-white dark:bg-white dark:text-[#111114] shadow-sm'
                      : 'text-[#4B4C56] dark:text-white/75'
                  }`}
                >
                  {isEn ? 'Monthly' : 'Mensuel'}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    billingCycle === 'annual'
                      ? 'bg-[#111114] text-white dark:bg-white dark:text-[#111114] shadow-sm'
                      : 'text-[#4B4C56] dark:text-white/75'
                  }`}
                >
                  {isEn ? 'Annual (-20%)' : 'Annuel (-20 %)'}
                </button>
              </div>
            </Reveal>
          </div>

          <div className="lg:col-span-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {pricingCards.map((plan, idx) => {
                const stackedOffset = isDesktop ? (1 - idx) * 185 : 0;
                const settledTilt = isDesktop ? (idx === 0 ? -4 : idx === 2 ? 4 : 0) : 0;
                const settledY = isDesktop ? (plan.popular ? -14 : 8) : 0;
                const stackedY = isDesktop ? 16 : 36;
                const settledScale = plan.popular ? (isDesktop ? 1.05 : 1.01) : isDesktop ? 0.98 : 1;
                return (
                  <div
                    key={plan.name}
                    style={{
                      opacity: pricingInView ? 1 : idx === 1 ? 0.9 : 0.35,
                      transform: pricingInView
                        ? `translate3d(0, ${settledY}px, 0) rotate(${settledTilt}deg) scale(${settledScale})`
                        : `translate3d(${stackedOffset}px, ${stackedY}px, 0) rotate(${isDesktop ? (idx - 1) * 2 : 0}deg) scale(0.92)`,
                      transition: `transform 860ms cubic-bezier(0.34, 1.38, 0.64, 1) ${idx * 100}ms, opacity 580ms ease ${idx * 80}ms`,
                      zIndex: plan.popular ? 20 : 10,
                    }}
                    className="relative h-full will-change-transform"
                  >
                    <div
                      className={`h-full rounded-[26px] p-6 flex flex-col justify-between transition-all duration-300 hover:rotate-0 hover:-translate-y-2 ${
                        plan.popular
                          ? 'bg-gradient-to-br from-[#FF7847] via-[#D93829] to-[#6C151E] text-white shadow-[0_26px_54px_-16px_rgba(217,56,41,0.5)]'
                          : 'bg-[#F6F6F8] dark:bg-[#171820] border border-black/8 dark:border-white/10 text-[#111114] dark:text-white shadow-lg'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-display font-bold text-sm">{plan.name}</p>
                          {plan.popular && (
                            <span className="px-2.5 py-0.5 rounded-full bg-white text-[#6C151E] text-[10px] font-extrabold">
                              {isEn ? 'Popular' : 'Populaire'}
                            </span>
                          )}
                        </div>

                        <p className="font-display font-extrabold text-2xl sm:text-[26px] tabular-nums mt-4 leading-none">
                          {plan.price}
                        </p>
                        <p
                          className={`text-xs mt-1.5 ${
                            plan.popular ? 'text-white/85' : 'text-[#6E6F78] dark:text-white/55'
                          }`}
                        >
                          {plan.period}
                        </p>

                        <ul className="mt-5 space-y-2.5">
                          {plan.perks.map((perk) => (
                            <li key={perk} className="flex items-start gap-2 text-xs leading-snug">
                              <Check
                                className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                                  plan.popular ? 'text-[#F5DABF]' : 'text-[#6C151E] dark:text-[#F5DABF]'
                                }`}
                              />
                              <span className={plan.popular ? 'text-white/95' : ''}>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenAuth('signup')}
                        className={`mt-6 w-full min-h-[42px] px-4 py-2.5 rounded-full text-xs font-bold transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
                          plan.popular
                            ? 'bg-white text-[#6C151E] shadow-md'
                            : 'bg-[#111114] text-white dark:bg-white dark:text-[#111114]'
                        }`}
                      >
                        {plan.cta}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 12: High-Voltage Kinetic Marquee Banner with gravity-falling icon chips (video 00:37–00:39) */}
      <section
        ref={bannerRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-8 sm:py-12"
      >
        <div
          className="relative rounded-[30px] sm:rounded-[38px] bg-[#E9F95B] text-[#111114] overflow-hidden pt-8 sm:pt-12 pb-28 sm:pb-32 shadow-[0_24px_60px_-24px_rgba(200,220,30,0.45)] will-change-transform"
          style={{
            opacity: bannerInView ? 1 : 0,
            transform: bannerInView ? 'translate3d(0,0,0) scale(1)' : 'translate3d(0,26px,0) scale(0.97)',
            transition: 'opacity 480ms ease, transform 560ms cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          <div className="flex w-max animate-marquee-fast">
            {[0, 1].map((dup) => (
              <div
                key={dup}
                aria-hidden={dup === 1}
                className="flex items-center gap-8 sm:gap-12 pr-8 sm:pr-12 shrink-0"
              >
                {[
                  isEn ? 'Synchronized live' : 'Synchronisé en direct',
                  'VF & VOSTFR',
                  isEn ? '3D lounges' : 'Salles 3D',
                  isEn ? 'Inspired by cinema lovers' : 'Pensé pour les cinéphiles',
                  'PopcornPlay',
                ].map((phrase) => (
                  <span
                    key={`${dup}-${phrase}`}
                    className="font-display font-extrabold tracking-tight text-[clamp(1.85rem,4.6vw,3.9rem)] whitespace-nowrap"
                  >
                    {phrase} <span className="opacity-35 mx-3">•</span>
                  </span>
                ))}
              </div>
            ))}
          </div>

          <FallingBannerChips active={bannerInView} />
        </div>
      </section>

      {/* SECTION 13: Dual Finale Split Cards sliding inward (video 00:40–00:41) */}
      <section
        ref={finaleRef}
        className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-20 overflow-x-clip"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Left Vivid Crimson Portrait Card — slides in from left */}
          <div
            className="will-change-transform"
            style={{
              opacity: finaleInView ? 1 : 0,
              transform: finaleInView ? 'translate3d(0,0,0)' : 'translate3d(-56px,0,0)',
              transition: 'opacity 720ms ease, transform 880ms cubic-bezier(0.16,1,0.3,1)',
            }}
          >
            <div className="relative min-h-[380px] sm:min-h-[430px] rounded-[30px] overflow-hidden bg-[#9A1038] text-white group">
              <div
                className="absolute inset-0 will-change-transform"
                style={{
                  transform: finaleInView ? 'scale(1)' : 'scale(1.14)',
                  transition: 'transform 1150ms cubic-bezier(0.16,1,0.3,1) 120ms',
                }}
              >
                <SafeImg
                  src={friendsMovieNightImg}
                  alt={isEn ? 'Smiling friends sharing popcorn' : 'Amis souriants devant un film'}
                  className="w-full h-full object-cover object-center scale-[1.06] transition-transform duration-1000 group-hover:scale-[1.11]"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-r from-[#2D0914]/90 via-[#2D0914]/45 to-transparent" />
              <div className="relative z-10 h-full p-7 sm:p-10 flex flex-col justify-end max-w-sm">
                <h3 className="font-display font-extrabold text-3xl sm:text-4xl leading-[1.04]">
                  {isEn ? 'Meet your people' : 'Retrouvez vos amis'}
                </h3>
                <p className="text-sm text-white/85 mt-3 leading-relaxed">
                  {isEn
                    ? 'Create your room, share your code, and turn every premiere into a shared event.'
                    : 'Ouvrez votre salle, partagez votre code et transformez chaque sortie en soirée commune.'}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="mt-6 min-h-[44px] w-fit px-6 py-2.5 rounded-full bg-white text-[#111114] text-sm font-bold hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer"
                >
                  {isEn ? 'Let’s go' : 'Commencer'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Crisp Editorial Catalog Card — 4 vertical looping faded real movie columns */}
          <div
            className="will-change-transform"
            style={{
              opacity: finaleInView ? 1 : 0,
              transform: finaleInView ? 'translate3d(0,0,0)' : 'translate3d(56px,0,0)',
              transition: 'opacity 720ms ease 100ms, transform 880ms cubic-bezier(0.16,1,0.3,1) 100ms',
            }}
          >
            <div className="relative min-h-[380px] sm:min-h-[430px] rounded-[30px] overflow-hidden bg-[#F5F5F7] dark:bg-[#161720] border border-black/8 dark:border-white/10">
              {/* 4 Vertical Infinite Movie Poster Columns on the right with soft vertical & horizontal fade */}
              <div
                aria-hidden="true"
                className="absolute inset-y-0 right-0 w-[62%] sm:w-[58%] catalog-cols-fade-x pointer-events-none"
              >
                <div className="grid grid-cols-4 gap-2 sm:gap-2.5 h-full px-2 sm:px-3 catalog-cols-mask overflow-hidden">
                  {catalogColumns.map((col, colIdx) => {
                    const isUp = colIdx % 2 === 0;
                    const dur = 20 + colIdx * 3.5;
                    return (
                      <div key={colIdx} className="relative h-full overflow-hidden">
                        <div
                          className={isUp ? 'animate-marquee-v-up flex flex-col gap-2 sm:gap-2.5' : 'animate-marquee-v-down flex flex-col gap-2 sm:gap-2.5'}
                          style={{ ['--mv-dur' as string]: `${dur}s` }}
                        >
                          {[...col, ...col].map((posterUrl, pIdx) => (
                            <div
                              key={`${colIdx}-${pIdx}`}
                              className="w-full aspect-[2/3] rounded-xl overflow-hidden shadow-md bg-[#1A1C24] shrink-0"
                            >
                              <SafeImg
                                src={posterUrl}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Left legibility scrim for crisp headline over fading movie columns */}
              <div className="absolute inset-0 bg-gradient-to-r from-[#F5F5F7] via-[#F5F5F7]/90 to-transparent dark:from-[#161720] dark:via-[#161720]/88 dark:to-transparent pointer-events-none sm:w-[68%]" />

              <div className="relative z-10 h-full p-7 sm:p-10 flex flex-col justify-end max-w-[260px] sm:max-w-[300px]">
                <h3 className="font-display font-extrabold text-3xl sm:text-4xl leading-[1.04]">
                  {isEn ? 'Archive of cinema' : 'Catalogue films & animés'}
                </h3>
                <p className="text-sm text-[#4B4C56] dark:text-white/70 mt-3 leading-relaxed">
                  {isEn
                    ? 'Browse trending films, binge-worthy series, and dedicated VF/VOSTFR anime.'
                    : 'Parcourez les films tendance, les séries cultes et notre espace animé VF/VOSTFR.'}
                </p>
                <button
                  type="button"
                  onClick={handleFeaturedCatalog}
                  className="mt-6 min-h-[44px] w-fit px-6 py-2.5 rounded-full bg-[#111114] text-white dark:bg-white dark:text-[#111114] text-sm font-bold hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer"
                >
                  {isEn ? 'Browse' : 'Parcourir'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 14: Editorial Footer (video 00:42) */}
      <footer className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 pt-10 pb-14 border-t border-black/8 dark:border-white/10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10">
          <div className="md:col-span-5 space-y-4">
            <Logo size={34} glow={false} showWordmark />
            <h4 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight">
              {isEn ? 'Our platform, your cinema.' : 'Votre plateforme, votre cinéma.'}
            </h4>
            <p className="text-xs sm:text-sm text-[#5B5C66] dark:text-white/60 max-w-sm leading-relaxed">
              {isEn
                ? 'Private synchronized rooms, voice chat, animated 3D avatars, and VF/VOSTFR anime in one sleek experience.'
                : 'Salles synchronisées privées, audio en direct, personnages 3D animés et animés VF/VOSTFR réunis au même endroit.'}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onToggleTheme}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-black/12 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{theme === 'dark' ? (isEn ? 'Light mode' : 'Mode clair') : isEn ? 'Dark mode' : 'Mode sombre'}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleLang(isEn ? 'fr' : 'en')}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-black/12 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors uppercase"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang}</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-xs sm:text-sm">
            <p className="font-bold text-[#111114] dark:text-white">
              {isEn ? 'Discover' : 'Découvrir'}
            </p>
            <a href="#top" className="block text-[#5B5C66] dark:text-white/60 hover:text-[#6C151E] dark:hover:text-[#F5DABF]">
              {isEn ? 'Home' : 'Accueil'}
            </a>
            <a href="#showcase" className="block text-[#5B5C66] dark:text-white/60 hover:text-[#6C151E] dark:hover:text-[#F5DABF]">
              {isEn ? 'Rooms' : 'Salles'}
            </a>
            <a href="#pricing" className="block text-[#5B5C66] dark:text-white/60 hover:text-[#6C151E] dark:hover:text-[#F5DABF]">
              {isEn ? 'Plans' : 'Abonnements'}
            </a>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-xs sm:text-sm">
            <p className="font-bold text-[#111114] dark:text-white">
              {isEn ? 'Experience' : 'Expérience'}
            </p>
            <button
              type="button"
              onClick={onOpenHowItWorks}
              className="block text-left text-[#5B5C66] dark:text-white/60 hover:text-[#6C151E] dark:hover:text-[#F5DABF] cursor-pointer"
            >
              {isEn ? 'How it works' : 'Fonctionnement'}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="block text-left text-[#5B5C66] dark:text-white/60 hover:text-[#6C151E] dark:hover:text-[#F5DABF] cursor-pointer"
            >
              {isEn ? '3D Characters' : 'Personnages 3D'}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="block text-left text-[#5B5C66] dark:text-white/60 hover:text-[#6C151E] dark:hover:text-[#F5DABF] cursor-pointer"
            >
              PopcornPlay Anime
            </button>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-xs sm:text-sm">
            <p className="font-bold text-[#111114] dark:text-white">
              {isEn ? 'Account' : 'Compte'}
            </p>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="block text-left text-[#5B5C66] dark:text-white/60 hover:text-[#6C151E] dark:hover:text-[#F5DABF] cursor-pointer"
            >
              {isEn ? 'Sign in' : 'Connexion'}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="block text-left text-[#5B5C66] dark:text-white/60 hover:text-[#6C151E] dark:hover:text-[#F5DABF] cursor-pointer"
            >
              {isEn ? 'Create account' : 'Créer un compte'}
            </button>
          </div>
        </div>

        <div className="pt-6 border-t border-black/8 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6E6F78] dark:text-white/50">
          <p>© {new Date().getFullYear()} PopcornPlay. {isEn ? 'All rights reserved.' : 'Tous droits réservés.'}</p>
          <p>{isEn ? 'Built for shared cinema nights.' : 'Conçu pour vos soirées cinéma partagées.'}</p>
        </div>
      </footer>
    </div>
  );
}
