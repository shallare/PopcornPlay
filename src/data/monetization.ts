import type { BillingCycle, PaymentMethodId, PlanTier } from '../types';

export const PLAN_PRICES_MONTHLY: Record<PlanTier, number> = {
  free: 0,
  premium: 2500,
  loge: 5000,
  creator: 7500,
  studio: 15000,
  vvip: 60000,
};

export const PLAN_PRICES_ANNUAL: Record<PlanTier, number> = {
  free: 0,
  premium: 24000,
  loge: 48000,
  creator: 72000,
  studio: 144000,
  vvip: 60000,
};

export const VVIP_LIFETIME_PRICE_FCFA = 60000;
export const PASS_24H_PRICE_FCFA = 500;

export interface CosmeticPack {
  id: string;
  name: string;
  priceFcfa: number;
  description: string;
  perks: string[];
  accent: string;
}

export const COSMETIC_PACKS: CosmeticPack[] = [
  {
    id: 'pack_cinema_vip',
    name: 'Pack Fonds Live & Ambiance VIP',
    priceFcfa: 1000,
    description: 'Débloque les arrière-plans vidéo Live (.mp4 & Pinterest) même en plan gratuit.',
    perks: ['Fonds vidéo Live en boucle débloqués', 'Lien Pinterest vidéo personnalisé', 'Badge Mécène Ciné'],
    accent: 'from-[#6C151E] to-[#B45309]',
  },
  {
    id: 'pack_reactions_3d',
    name: 'Pack Réactions 3D Luxe',
    priceFcfa: 1500,
    description: 'Débloquez les salves animées premium en séance.',
    perks: ['Étoiles, Abeille & Clap 3D', 'Confettis d’écran', 'Accès permanent'],
    accent: 'from-[#4C1D95] to-[#6C151E]',
  },
  {
    id: 'pack_anime_night',
    name: 'Pack Personnages 3D & Anime',
    priceFcfa: 1200,
    description: 'Débloque l’accès aux personnages 3D animés dans la galerie et sur vos fauteuils.',
    perks: ['Tous les personnages 3D débloqués', 'Personnage assis animé en salle', 'Badge Otaku Club'],
    accent: 'from-[#0F766E] to-[#1E3A8A]',
  },
];

export const PAYMENT_METHODS: {
  id: Exclude<PaymentMethodId, 'promo_code'>;
  label: string;
  short: string;
  color: string;
}[] = [
  { id: 'wave', label: 'Wave', short: 'Wave', color: 'bg-sky-500/20 text-sky-200 border-sky-400/40' },
  {
    id: 'orange_money',
    label: 'Orange Money',
    short: 'Orange Money',
    color: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
  },
  {
    id: 'mtn_momo',
    label: 'MTN MoMo',
    short: 'MTN MoMo',
    color: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/40',
  },
  {
    id: 'moov_money',
    label: 'Moov Money',
    short: 'Moov Money',
    color: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
  },
  {
    id: 'whatsapp',
    label: 'Arrangement WhatsApp',
    short: 'WhatsApp',
    color: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  },
];

export function formatFcfa(amount: number): string {
  if (amount <= 0) return 'Gratuit';
  return `${amount.toLocaleString('fr-FR')} FCFA`;
}

export function getPlanPrice(plan: PlanTier, cycle: BillingCycle): number {
  if (plan === 'free') return 0;
  if (plan === 'vvip' || cycle === 'lifetime') return VVIP_LIFETIME_PRICE_FCFA;
  return cycle === 'annual' ? PLAN_PRICES_ANNUAL[plan] : PLAN_PRICES_MONTHLY[plan];
}

export function generatePaymentRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'PP-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function getReferralCode(username: string, uid: string): string {
  const base = (username || 'POP')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  const tail = uid.slice(-4).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  return `${base || 'POP'}${tail}`;
}

export interface BadgeItem {
  id: string;
  label: string;
  detail: string;
  unlocked: boolean;
}

export function computeUserBadges(params: {
  hostedCount: number;
  friendsCount: number;
  watchlistCount: number;
  effectivePlan: PlanTier;
  ownedPacksCount: number;
}): BadgeItem[] {
  return [
    {
      id: 'first_session',
      label: 'Premier Clap',
      detail: 'Ouvrir au moins 1 salle',
      unlocked: params.hostedCount >= 1,
    },
    {
      id: 'host_regular',
      label: 'Hôte Régulier',
      detail: 'Ouvrir 5 séances',
      unlocked: params.hostedCount >= 5,
    },
    {
      id: 'social_circle',
      label: 'Cercle Ciné',
      detail: 'Avoir 3 amis ou plus',
      unlocked: params.friendsCount >= 3,
    },
    {
      id: 'cinephile',
      label: 'Cinéphile',
      detail: '5 titres dans Ma liste',
      unlocked: params.watchlistCount >= 5,
    },
    {
      id: 'vip_supporter',
      label: 'Soutien PopcornPlay',
      detail: 'Plan payant ou pack débloqué',
      unlocked: params.effectivePlan !== 'free' || params.ownedPacksCount > 0,
    },
  ];
}

export interface QuizQuestion {
  q: string;
  options: string[];
  answerIndex: number;
  tag: string;
}

export const CINEMA_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    q: 'Dans quel film d’animation suit-on Chihiro dans un monde d’esprits ?',
    options: ['Le Château Ambulant', 'Le Voyage de Chihiro', 'Mon Voisin Totoro', 'Your Name'],
    answerIndex: 1,
    tag: 'Animation',
  },
  {
    q: 'Quel réalisateur a signé « Inception » et « Interstellar » ?',
    options: ['Denis Villeneuve', 'Christopher Nolan', 'Steven Spielberg', 'David Fincher'],
    answerIndex: 1,
    tag: 'Cinéma',
  },
  {
    q: 'Dans One Piece, quel est le nom du chapeau signature de Luffy ?',
    options: ['Chapeau de paille', 'Chapeau noir', 'Bandeau bleu', 'Béret rouge'],
    answerIndex: 0,
    tag: 'Animé',
  },
  {
    q: 'Quelle série raconte l’histoire d’un professeur de chimie nommé Walter White ?',
    options: ['Narcos', 'Ozark', 'Breaking Bad', 'Peaky Blinders'],
    answerIndex: 2,
    tag: 'Série',
  },
  {
    q: 'Dans « Attack on Titan », quel est le prénom du héros principal ?',
    options: ['Armin', 'Levi', 'Eren', 'Erwin'],
    answerIndex: 2,
    tag: 'Animé',
  },
  {
    q: 'Quel film détient le record du plus grand nombre d’Oscars (11 victoires ex æquo) avec Ben-Hur et Titanic ?',
    options: ['Gladiator', 'Le Retour du Roi', 'Avatar', 'Oppenheimer'],
    answerIndex: 1,
    tag: 'Cinéma',
  },
  {
    q: 'Dans « Jujutsu Kaisen », qui est le professeur aux yeux bandés ?',
    options: ['Megumi Fushiguro', 'Satoru Gojo', 'Yuji Itadori', 'Kento Nanami'],
    answerIndex: 1,
    tag: 'Animé',
  },
  {
    q: 'Quel studio a créé « Toy Story » et « Vice-Versa » ?',
    options: ['DreamWorks', 'Pixar', 'Illumination', 'Ghibli'],
    answerIndex: 1,
    tag: 'Animation',
  },
  {
    q: 'Dans « Stranger Things », comment s’appelle la ville où se passe l’histoire ?',
    options: ['Derry', 'Hawkins', 'Riverdale', 'Twin Peaks'],
    answerIndex: 1,
    tag: 'Série',
  },
  {
    q: 'Dans « Spider-Man: Across the Spider-Verse », qui est le héros principal ?',
    options: ['Peter Parker', 'Miles Morales', 'Miguel O’Hara', 'Ben Reilly'],
    answerIndex: 1,
    tag: 'Animation',
  },
];
