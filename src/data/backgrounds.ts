import popcornCinemaDaytime from '../assets/images/popcorn_cinema_wide_daytime.jpg';
import popcornCinemaInterior from '../assets/images/popcorn_cinema_interior.png';
import bgTokyoNeon from '../assets/images/bg_tokyo_neon_1797072934259.jpg';
import bgMidnightAurora from '../assets/images/bg_midnight_aurora_1797072936999.jpg';
import bgObsidianImax from '../assets/images/bg_obsidian_imax_1797072936317.jpg';
import bgParisRooftop from '../assets/images/bg_paris_rooftop_1797072935809.jpg';
import bgRainAtelier from '../assets/images/bg_rain_atelier_1797072935647.jpg';
import bgDaylightVilla from '../assets/images/bg_daylight_villa_1797078461587.jpg';
import bgSunlitBotanical from '../assets/images/bg_sunlit_botanical_1797078461200.jpg';
import bgDaytimeSkyline from '../assets/images/bg_daytime_skyline_1797078460434.jpg';

export type BackgroundThemeId =
  | 'lounge'
  | 'daylight_villa'
  | 'sunlit_botanical'
  | 'daytime_skyline'
  | 'golden_loft'
  | 'velvet_hall'
  | 'tokyo_neon'
  | 'midnight_aurora'
  | 'obsidian_imax'
  | 'paris_rooftop'
  | 'rain_atelier';

export interface BackgroundPreset {
  id: BackgroundThemeId;
  name: string;
  subtitle: string;
  period: 'day' | 'night';
  imageUrl: string;
  overlayCss: string;
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'lounge',
    name: 'Salon PopcornPlay',
    subtitle: 'Ambiance chaleureuse d’origine',
    period: 'night',
    imageUrl: '/assets/aistudio/image_fbc75f92.png',
    overlayCss:
      'radial-gradient(ellipse 85% 75% at 50% 42%, rgba(28, 20, 14, 0.22) 0%, rgba(18, 13, 10, 0.56) 100%)',
  },
  {
    id: 'daylight_villa',
    name: 'Terrasse Côtière (Jour)',
    subtitle: 'Cinéma en plein air face à la mer',
    period: 'day',
    imageUrl: bgDaylightVilla,
    overlayCss:
      'radial-gradient(ellipse 85% 75% at 50% 42%, rgba(22, 18, 14, 0.30) 0%, rgba(12, 10, 9, 0.54) 100%)',
  },
  {
    id: 'sunlit_botanical',
    name: 'Serre Ensoleillée (Jour)',
    subtitle: 'Verrière tropicale & lumière naturelle',
    period: 'day',
    imageUrl: bgSunlitBotanical,
    overlayCss:
      'radial-gradient(ellipse 85% 75% at 50% 42%, rgba(18, 22, 16, 0.32) 0%, rgba(10, 12, 10, 0.56) 100%)',
  },
  {
    id: 'daytime_skyline',
    name: 'Penthouse Alpin (Jour)',
    subtitle: 'Grandes baies vitrées plein jour',
    period: 'day',
    imageUrl: bgDaytimeSkyline,
    overlayCss:
      'radial-gradient(ellipse 85% 75% at 50% 42%, rgba(18, 20, 24, 0.30) 0%, rgba(10, 11, 14, 0.54) 100%)',
  },
  {
    id: 'golden_loft',
    name: 'Loft Panoramique (Jour)',
    subtitle: 'Lumière dorée d’après-midi',
    period: 'day',
    imageUrl: popcornCinemaDaytime,
    overlayCss:
      'radial-gradient(ellipse 85% 75% at 50% 40%, rgba(45, 32, 22, 0.22) 0%, rgba(14, 11, 10, 0.58) 100%)',
  },
  {
    id: 'velvet_hall',
    name: 'Grande Salle Carmin',
    subtitle: 'Fauteuils rouges et projecteur IMAX',
    period: 'night',
    imageUrl: popcornCinemaInterior,
    overlayCss:
      'radial-gradient(ellipse 80% 70% at 50% 35%, rgba(108, 21, 30, 0.24) 0%, rgba(8, 6, 8, 0.68) 100%)',
  },
  {
    id: 'tokyo_neon',
    name: 'Tokyo Nocturne',
    subtitle: 'Terrasse vitrée & néons cyan/magenta',
    period: 'night',
    imageUrl: bgTokyoNeon,
    overlayCss:
      'radial-gradient(ellipse 80% 70% at 50% 35%, rgba(14, 24, 48, 0.25) 0%, rgba(6, 9, 18, 0.62) 100%)',
  },
  {
    id: 'midnight_aurora',
    name: 'Aurore Boréale',
    subtitle: 'Fjord nordique sous aurore émeraude',
    period: 'night',
    imageUrl: bgMidnightAurora,
    overlayCss:
      'radial-gradient(ellipse 80% 70% at 50% 35%, rgba(6, 26, 28, 0.24) 0%, rgba(5, 8, 15, 0.64) 100%)',
  },
  {
    id: 'obsidian_imax',
    name: 'Salle Privée Obsidienne',
    subtitle: 'Salon IMAX privé & éclairage doré',
    period: 'night',
    imageUrl: bgObsidianImax,
    overlayCss:
      'radial-gradient(ellipse 80% 70% at 50% 35%, rgba(20, 14, 10, 0.22) 0%, rgba(5, 5, 7, 0.66) 100%)',
  },
  {
    id: 'paris_rooftop',
    name: 'Rooftop Parisien',
    subtitle: 'Cinéma en plein air face à Paris',
    period: 'night',
    imageUrl: bgParisRooftop,
    overlayCss:
      'radial-gradient(ellipse 80% 70% at 50% 35%, rgba(36, 16, 22, 0.22) 0%, rgba(9, 7, 12, 0.62) 100%)',
  },
  {
    id: 'rain_atelier',
    name: 'Penthouse sous la Pluie',
    subtitle: 'Baies vitrées nocturnes & lumières chaudes',
    period: 'night',
    imageUrl: bgRainAtelier,
    overlayCss:
      'radial-gradient(ellipse 80% 70% at 50% 35%, rgba(24, 18, 14, 0.22) 0%, rgba(8, 7, 10, 0.62) 100%)',
  },
];

export function getBackgroundPreset(id: string | null | undefined): BackgroundPreset {
  return BACKGROUND_PRESETS.find((b) => b.id === id) ?? BACKGROUND_PRESETS[0];
}
