import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Copy,
  Crown,
  Diamond,
  Edit3,
  FileText,
  Gift,
  HelpCircle,
  Infinity as InfinityIcon,
  LogOut,
  MessageCircle,
  MessageSquare,
  Scale,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTER_PRESETS, resolveCharacterByAvatarUrl } from '../data/characters';
import {
  computeUserBadges,
  COSMETIC_PACKS,
  formatFcfa,
  getPlanPrice,
  getReferralCode,
  PASS_24H_PRICE_FCFA,
  VVIP_LIFETIME_PRICE_FCFA,
} from '../data/monetization';
import { PLAN_ORDER } from '../i18n';
import { usePopcorn } from '../store/usePopcornStore';
import type { BillingCycle, PlanTier } from '../types';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';
import { CharacterAvatar } from './CharacterAvatar';
import { PaymentCheckoutModal, type CheckoutTarget } from './PaymentCheckoutModal';
import { SketchfabLiveViewport } from './SketchfabViewport';

const PLAN_ICONS: Record<PlanTier, React.ComponentType<{ className?: string }>> = {
  free: Ticket,
  premium: Star,
  loge: Diamond,
  creator: Trophy,
  studio: InfinityIcon,
  vvip: Crown,
};

type LegalSupportTab = 'support' | 'privacy' | 'legal' | 'confidentiality';

export function ProfileView() {
  const {
    t,
    profile,
    effectivePlan,
    canUse3DChars,
    rooms,
    mediaFiles,
    watchlistIds,
    friends,
    isAdmin,
    lang,
    paymentRequests,
    setPlan,
    redeemPromoCode,
    updateProfile,
    signOut,
    setActiveTab,
  } = usePopcorn();

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile?.display_name ?? '');
  const [draftUser, setDraftUser] = useState(profile?.username ?? '');
  const [draftCountry, setDraftCountry] = useState(profile?.country ?? 'CI');

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [checkoutTarget, setCheckoutTarget] = useState<CheckoutTarget | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const [legalTab, setLegalTab] = useState<LegalSupportTab>('support');
  const [supportTopic, setSupportTopic] = useState('Lecture & Sources vidéo');
  const [supportMessage, setSupportMessage] = useState('');
  const [ticketReceipt, setTicketReceipt] = useState<string | null>(null);

  const hostedCount = rooms.filter((r) => r.host_id === profile?.id).length;
  const ownedPacks = profile?.owned_packs ?? [];
  const badges = useMemo(
    () =>
      computeUserBadges({
        hostedCount,
        friendsCount: friends.length,
        watchlistCount: watchlistIds.length,
        effectivePlan,
        ownedPacksCount: ownedPacks.length,
      }),
    [hostedCount, friends.length, watchlistIds.length, effectivePlan, ownedPacks.length]
  );

  if (!profile) return null;

  const PlanIcon = PLAN_ICONS[effectivePlan];
  const activeCharacter = resolveCharacterByAvatarUrl(profile.avatar_url);
  const referralCode = getReferralCode(profile.username, profile.id);
  const referralLink = `${window.location.origin}/?ref=${referralCode}`;
  const passActive = Boolean(profile.pass_expires_at && profile.pass_expires_at > Date.now());
  const passHoursLeft = passActive
    ? Math.max(1, Math.ceil(((profile.pass_expires_at as number) - Date.now()) / 3600000))
    : 0;

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      display_name: draftName.trim() || profile.display_name,
      username: draftUser.trim().toLowerCase() || profile.username,
      country: draftCountry.trim().toUpperCase() || profile.country,
    });
    setEditing(false);
  };

  const handlePromoRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim() || promoLoading) return;
    setPromoLoading(true);
    setPromoMsg(null);
    try {
      const res = await redeemPromoCode(promoInput);
      setPromoMsg({ ok: res.ok, text: res.message });
      if (res.ok) setPromoInput('');
    } finally {
      setPromoLoading(false);
    }
  };

  const handleCopyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
    } catch {
      // ignore
    }
    setCopiedRef(true);
    window.setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleSupportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportMessage.trim()) return;
    const refCode = `PP-${Math.floor(100000 + Math.random() * 899999)}`;
    setTicketReceipt(refCode);
    setSupportMessage('');
  };

  const myRequests = paymentRequests.filter((r) => r.userId === profile.id);

  return (
    <div className="w-full space-y-5 sm:space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{t.profile.title}</h1>
          <p className="text-xs sm:text-sm text-white/75 mt-1">
            Identité PopcornPlay, abonnements, boutique 3D, parrainage et assistance
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="min-h-[40px] sm:min-h-0 justify-center glass-clear px-3.5 sm:px-4 py-2 rounded-full inline-flex items-center gap-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
            <span>Paramètres</span>
          </button>

          <button
            type="button"
            onClick={signOut}
            className="min-h-[40px] sm:min-h-0 justify-center liquid-glass-card px-3.5 sm:px-4 py-2 rounded-full inline-flex items-center gap-2 text-xs font-semibold text-[#F5DABF] hover:bg-[#6C151E]/60 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Se déconnecter</span>
          </button>
        </div>
      </div>

      {/* Identity Hero Card */}
      <div className="liquid-glass-card rounded-[22px] sm:rounded-[24px] p-4 sm:p-6 flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
        <div className="relative shrink-0">
          {activeCharacter && canUse3DChars ? (
            <div className="rounded-[22px] p-0.5 ring-2 ring-[#F5DABF]/50 gold-glow overflow-hidden bg-[#120d11]">
              <SketchfabLiveViewport
                uid={activeCharacter.uid}
                name={activeCharacter.name}
                interactive
                className="w-32 h-32 sm:w-36 sm:h-36 rounded-[20px]"
              />
            </div>
          ) : (
            <div className="rounded-full p-0.5 ring-2 ring-[#F5DABF]/50 gold-glow">
              <CharacterAvatar
                avatarUrl={profile.avatar_url}
                displayName={profile.display_name}
                size={84}
              />
            </div>
          )}
          <span className="absolute -top-1.5 -left-1.5 w-8 h-8 rounded-full bg-black text-[#F5DABF] flex items-center justify-center border border-[#F5DABF]/40 z-20 pointer-events-none">
            <PlanIcon className="w-4 h-4" />
          </span>
        </div>

        <div className="flex-1 text-center sm:text-left space-y-1.5">
          <div className="flex items-center justify-center sm:justify-start gap-2.5 flex-wrap">
            <h2 className="font-display text-2xl font-bold text-white">{profile.display_name}</h2>
            {isAdmin && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-[#1C1410] text-[11px] font-extrabold inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Admin
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full bg-[#6C151E]/80 text-[#F5DABF] text-[11px] font-bold">
              {t.plans[effectivePlan].name}
            </span>
            {passActive && (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-[11px] font-bold inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Pass 24h · {passHoursLeft}h
              </span>
            )}
            {activeCharacter && (
              <span className="px-2.5 py-0.5 rounded-full glass-clear text-[11px] font-semibold text-white/90 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#F5DABF]" />
                {activeCharacter.name}
              </span>
            )}
          </div>
          <p className="text-sm text-white/80">
            @{profile.username} · {profile.country}
          </p>
          <p className="text-xs text-white/60">
            {t.profile.memberSince.replace(
              '{date}',
              new Date(profile.created_at).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', {
                month: 'long',
                year: 'numeric',
              })
            )}
          </p>
          <div className="pt-1 flex justify-center sm:justify-start">
            <button
              type="button"
              onClick={() => setActiveTab('characters')}
              className="text-xs font-semibold text-[#F5DABF] hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>
                {canUse3DChars
                  ? `Explorer les ${CHARACTER_PRESETS.length} personnages 3D`
                  : `Aperçu des ${CHARACTER_PRESETS.length} persos 3D (sélection Loge+ / Pack 3D)`}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex gap-2.5 sm:flex-wrap justify-center w-full sm:w-auto">
          <div className="glass-clear rounded-2xl px-3.5 py-2.5 text-center min-w-[68px]">
            <p className="font-display font-bold text-lg text-white tabular-nums">{hostedCount}</p>
            <p className="text-[11px] text-white/65">{t.profile.statsRooms}</p>
          </div>
          <div className="glass-clear rounded-2xl px-3.5 py-2.5 text-center min-w-[68px]">
            <p className="font-display font-bold text-lg text-white tabular-nums">{friends.length}</p>
            <p className="text-[11px] text-white/65">Amis</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className="glass-clear rounded-2xl px-3.5 py-2.5 text-center min-w-[68px] hover:bg-white/20 transition-colors cursor-pointer"
          >
            <p className="font-display font-bold text-lg text-white tabular-nums">{watchlistIds.length}</p>
            <p className="text-[11px] text-white/65">{t.feed.myList}</p>
          </button>
          <div className="glass-clear rounded-2xl px-3.5 py-2.5 text-center min-w-[68px]">
            <p className="font-display font-bold text-lg text-white tabular-nums">{mediaFiles.length}</p>
            <p className="text-[11px] text-white/65">{t.profile.statsFiles}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setDraftName(profile.display_name);
            setDraftUser(profile.username);
            setDraftCountry(profile.country);
            setEditing(true);
          }}
          className="w-full sm:w-auto justify-center min-h-[42px] sm:min-h-0 glass-clear px-4 py-2.5 rounded-full inline-flex items-center gap-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer shrink-0"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>{t.profile.edit}</span>
        </button>
      </div>

      {/* Admin-Only Payment Verification & Mobile Money Config */}
      {isAdmin && <AdminPaymentsPanel />}

      {/* Badges Strip */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white/70 flex items-center gap-1.5">
          <Award className="w-4 h-4 text-[#F5DABF]" />
          <span>Mes badges de cinéphile</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          {badges.map((b) => (
            <div
              key={b.id}
              title={b.detail}
              className={`px-3 py-2 rounded-2xl text-xs flex items-center gap-2 border ${
                b.unlocked
                  ? 'bg-[#6C151E]/55 border-[#F5DABF]/45 text-white'
                  : 'bg-white/5 border-white/10 text-white/45'
              }`}
            >
              <Award className={`w-3.5 h-3.5 ${b.unlocked ? 'text-[#F5DABF]' : 'text-white/35'}`} />
              <div>
                <p className="font-bold leading-none">{b.label}</p>
                <p className="text-[10px] opacity-75 mt-0.5">{b.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pass Soirée 24h + Subscriptions */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/70">
            {t.profile.sectionSub}
          </h2>
          <div className="inline-flex items-center p-1 rounded-full bg-black/35 border border-white/12">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                billingCycle === 'monthly' ? 'bg-white text-[#1C1410]' : 'text-white/75 hover:text-white'
              }`}
            >
              Mensuel
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                billingCycle === 'annual' ? 'bg-[#F5DABF] text-[#1C1410]' : 'text-white/75 hover:text-white'
              }`}
            >
              Annuel (-20 %)
            </button>
          </div>
        </div>

        {/* Pass Soirée 24h Quick Offer */}
        <div className="rounded-[22px] p-4 sm:p-5 bg-gradient-to-r from-[#6C151E]/85 via-[#4A0F18]/85 to-[#2D1418]/85 border border-[#F5DABF]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#F5DABF]">
              <Zap className="w-3.5 h-3.5" />
              <span>Pass Soirée · Sans abonnement</span>
            </div>
            <h3 className="font-display font-bold text-lg text-white">
              Débloquez 10 places + 1080p + Fonds Live pendant 24h pour {formatFcfa(PASS_24H_PRICE_FCFA)}
            </h3>
            <p className="text-xs text-white/75">
              Idéal pour une soirée entre amis ou un marathon d’animés. Paiement simple Wave, Orange Money, MTN MoMo ou WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setCheckoutTarget({
                plan: 'premium',
                itemType: 'pass_24h',
                itemId: 'pass_24h',
                itemLabel: 'Pass Soirée 24h (10 places · 1080p)',
                billingCycle: 'once',
                amountFcfa: PASS_24H_PRICE_FCFA,
              })
            }
            className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-full bg-[#F5DABF] text-[#1C1410] hover:bg-white font-bold text-xs shrink-0 cursor-pointer transition-colors"
          >
            Prendre un Pass 24h
          </button>
        </div>

        {/* Featured VVIP Lifetime Offer (60 000 FCFA) */}
        <div className="rounded-[22px] p-4 sm:p-5 bg-gradient-to-r from-[#3B2606]/90 via-[#5A3908]/85 to-[#2D1418]/90 border border-amber-300/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 gold-glow">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              <Crown className="w-3.5 h-3.5" />
              <span>Accès VVIP à vie · Paiement unique</span>
            </div>
            <h3 className="font-display font-bold text-lg text-white">
              Tout PopcornPlay à vie pour {formatFcfa(VVIP_LIFETIME_PRICE_FCFA)}
            </h3>
            <p className="text-xs text-white/80">
              50 places, 4K HDR, 500 Go, tous les packs 3D et réactions inclus, badge doré VVIP et zéro renouvellement mensuel.
            </p>
          </div>
          <button
            type="button"
            disabled={effectivePlan === 'vvip' && !isAdmin}
            onClick={() => {
              if (isAdmin) {
                setPlan('vvip');
              } else {
                setCheckoutTarget({
                  plan: 'vvip',
                  itemType: 'subscription',
                  itemId: 'vvip',
                  itemLabel: 'Accès VVIP à vie (Paiement unique)',
                  billingCycle: 'lifetime',
                  amountFcfa: VVIP_LIFETIME_PRICE_FCFA,
                });
              }
            }}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-full bg-amber-300 text-[#1C1410] hover:bg-amber-200 disabled:opacity-60 font-extrabold text-xs shrink-0 cursor-pointer transition-colors"
          >
            {effectivePlan === 'vvip' && !isAdmin
              ? 'VVIP actif'
              : isAdmin
                ? 'Activer VVIP (Admin)'
                : `Devenir VVIP · ${formatFcfa(VVIP_LIFETIME_PRICE_FCFA)}`}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {PLAN_ORDER.map((id) => {
            const p = t.plans[id];
            const Icon = PLAN_ICONS[id];
            const active = effectivePlan === id;
            const amount = getPlanPrice(id, id === 'vvip' ? 'lifetime' : billingCycle);
            const priceLabel =
              id === 'free'
                ? 'Gratuit'
                : id === 'vvip'
                  ? `${formatFcfa(amount)} · À vie`
                  : billingCycle === 'annual'
                    ? `${formatFcfa(amount)} / an`
                    : `${formatFcfa(amount)} / mois`;
            return (
              <div
                key={id}
                className={`liquid-glass-card rounded-[22px] p-5 flex flex-col gap-3.5 transition-all ${
                  active
                    ? 'glass-tinted gold-glow ring-1 ring-[#F5DABF]/45'
                    : id === 'vvip'
                      ? 'ring-1 ring-amber-300/45 bg-amber-500/10'
                      : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      active ? 'bg-white text-[#1C1410]' : 'bg-[#6C151E]/60 text-white'
                    }`}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  {active && (
                    <span className="text-[11px] font-bold text-[#F5DABF]">{t.profile.currentPlan}</span>
                  )}
                </div>

                <div>
                  <h3 className="font-display font-bold text-lg text-white">{p.name}</h3>
                  <p className="text-sm font-bold text-white tabular-nums">{priceLabel}</p>
                  <p className="text-xs text-white/65 mt-1">{p.tagline}</p>
                </div>

                <ul className="space-y-1.5 flex-1">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2 text-xs text-white/80">
                      <Check className="w-3.5 h-3.5 text-[#F5DABF] shrink-0 mt-0.5" />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>

                {!active && id !== 'free' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isAdmin) {
                        setPlan(id);
                      } else {
                        setCheckoutTarget({
                          plan: id,
                          itemType: 'subscription',
                          itemId: id,
                          itemLabel:
                            id === 'vvip'
                              ? 'Accès VVIP à vie (Paiement unique)'
                              : `Abonnement ${p.name} (${billingCycle === 'annual' ? 'Annuel -20%' : 'Mensuel'})`,
                          billingCycle: id === 'vvip' ? 'lifetime' : billingCycle,
                          amountFcfa: amount,
                        });
                      }
                    }}
                    className="w-full py-2.5 rounded-full bg-white/15 hover:bg-white hover:text-[#1C1410] text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    {isAdmin ? 'Activer (Admin)' : t.profile.choosePlan}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Cosmetic Packs Boutique */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white/70 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[#F5DABF]" />
          <span>Boutique Packs 3D & Ambiances</span>
        </h2>
        <div className="grid sm:grid-cols-3 gap-4">
          {COSMETIC_PACKS.map((pack) => {
            const owned = isAdmin || effectivePlan === 'vvip' || ownedPacks.includes(pack.id);
            return (
              <div key={pack.id} className="liquid-glass-card rounded-[22px] p-4 flex flex-col gap-3">
                <div className={`h-2 rounded-full bg-gradient-to-r ${pack.accent}`} />
                <div className="space-y-1 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-white">{pack.name}</h3>
                    <span className="text-xs font-bold text-[#F5DABF] tabular-nums">
                      {formatFcfa(pack.priceFcfa)}
                    </span>
                  </div>
                  <p className="text-[11px] text-white/65 leading-snug">{pack.description}</p>
                  <ul className="space-y-1 pt-1">
                    {pack.perks.map((pk) => (
                      <li key={pk} className="text-[11px] text-white/80 flex items-center gap-1.5">
                        <Check className="w-3 h-3 text-[#F5DABF] shrink-0" />
                        <span>{pk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={owned}
                  onClick={() =>
                    setCheckoutTarget({
                      plan: effectivePlan,
                      itemType: 'pack',
                      itemId: pack.id,
                      itemLabel: pack.name,
                      billingCycle: 'once',
                      amountFcfa: pack.priceFcfa,
                    })
                  }
                  className={`w-full py-2 rounded-full text-xs font-bold transition-all ${
                    owned
                      ? 'bg-emerald-500/20 text-emerald-200 cursor-default'
                      : 'bg-white/12 hover:bg-white hover:text-[#1C1410] text-white cursor-pointer'
                  }`}
                >
                  {owned ? 'Débloqué' : 'Débloquer ce pack'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Referral & Promo Code Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="liquid-glass-card rounded-[22px] p-5 space-y-3">
          <div className="space-y-1">
            <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-300" />
              <span>Parrainage · 1 ami = 7 jours Fauteuil offerts</span>
            </h3>
            <p className="text-xs text-white/70">
              Partagez votre lien sur WhatsApp ou TikTok pour agrandir vos soirées cinéma gratuitement.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-black/35 border border-white/15 rounded-full px-3.5 py-2">
            <span className="font-mono text-xs text-[#F5DABF] truncate flex-1">{referralLink}</span>
            <button
              type="button"
              onClick={handleCopyReferral}
              className="px-3 py-1 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedRef ? 'Copié' : 'Copier'}</span>
            </button>
          </div>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Rejoins mes soirées cinéma & animés synchronisés en 3D sur PopcornPlay ! Utilise mon lien : ${referralLink}`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-600/80 hover:bg-emerald-500 text-white text-xs font-bold"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Inviter sur WhatsApp</span>
          </a>
        </div>

        <form onSubmit={handlePromoRedeem} className="liquid-glass-card rounded-[22px] p-5 space-y-3">
          <div className="space-y-1">
            <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#F5DABF]" />
              <span>Code Promo ou Carte Cadeau</span>
            </h3>
            <p className="text-xs text-white/70">
              Vous avez reçu un code revendeur ou concours ? Saisissez-le ici pour activer votre avantage.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
              placeholder="EX : VIP2026"
              className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-black/35 border border-white/20 font-mono text-xs text-white uppercase focus:outline-none focus:border-[#F5DABF]"
            />
            <button
              type="submit"
              disabled={promoLoading || !promoInput.trim()}
              className="px-4 py-2 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] disabled:opacity-50 text-xs font-bold cursor-pointer shrink-0"
            >
              Valider
            </button>
          </div>
          {promoMsg && (
            <p className={`text-xs font-semibold ${promoMsg.ok ? 'text-emerald-300' : 'text-[#E0745E]'}`}>
              {promoMsg.text}
            </p>
          )}
        </form>
      </div>

      {/* User's Payment Requests Status */}
      {!isAdmin && myRequests.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white/70">
            Mes demandes de paiement & codes
          </h2>
          <div className="space-y-2">
            {myRequests.map((req) => (
              <div
                key={req.id}
                className="liquid-glass-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-white">{req.itemLabel}</p>
                  <p className="text-white/65">
                    Réf <span className="font-mono text-[#F5DABF]">{req.referenceCode}</span> · {formatFcfa(req.amountFcfa)}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    req.status === 'approved'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : req.status === 'rejected'
                        ? 'bg-[#E0745E]/20 text-[#E0745E]'
                        : 'bg-amber-400/20 text-amber-200'
                  }`}
                >
                  {req.status === 'approved' ? 'Activé' : req.status === 'rejected' ? 'Refusé' : 'En attente'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Customer Support, Privacy Policy, Legal Notices & Confidentiality */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white/70">
          Service client, confidentialité &amp; informations légales
        </h2>

        <div className="liquid-glass-card rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 space-y-5">
          <div className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar gap-2 pb-1 sm:pb-0">
            {(
              [
                { id: 'support', label: 'Service client & Assistance', icon: HelpCircle },
                { id: 'privacy', label: 'Politique de confidentialité', icon: ShieldCheck },
                { id: 'legal', label: 'Mentions légales', icon: Scale },
                { id: 'confidentiality', label: 'Confidentialité & CGU (RGPD)', icon: FileText },
              ] as const
            ).map((item) => {
              const TabIcon = item.icon;
              const active = legalTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLegalTab(item.id)}
                  className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-[#1C1410] shadow-md'
                      : 'glass-clear text-white/85 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {legalTab === 'support' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-1">
              <div className="space-y-3">
                <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#F5DABF]" />
                  <span>Questions fréquentes</span>
                </h3>
                <div className="space-y-2.5 text-xs text-white/80 leading-relaxed">
                  <div className="glass-clear rounded-[16px] p-3.5 space-y-1">
                    <p className="font-bold text-white">Comment payer sans carte bancaire ni agrégateur ?</p>
                    <p className="text-white/70">
                      Choisissez une offre ou un Pass 24h, transférez via Wave, Orange Money, MTN MoMo ou Moov Money
                      puis renseignez votre référence SMS. L’activation est validée directement par l’administrateur.
                    </p>
                  </div>
                  <div className="glass-clear rounded-[16px] p-3.5 space-y-1">
                    <p className="font-bold text-white">Comment changer d’épisode dans une salle ?</p>
                    <p className="text-white/70">
                      Dans les salles de séries et d’animés, utilisez le bouton Épisodes dans l’en-tête ou Ép. suiv.
                      dans la barre de lecture.
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleSupportSubmit} className="glass-clear rounded-[18px] p-4 space-y-3">
                <h3 className="font-display text-base font-bold text-white">Contacter le service client</h3>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-white/70">Objet de la demande</label>
                  <select
                    value={supportTopic}
                    onChange={(e) => setSupportTopic(e.target.value)}
                    className="w-full px-3 py-2 rounded-[12px] bg-black/40 border border-white/20 text-xs text-white focus:outline-none"
                  >
                    <option value="Lecture & Sources vidéo">Lecture &amp; Sources vidéo</option>
                    <option value="Compte & Abonnement PopcornPlay">Compte &amp; Abonnement PopcornPlay</option>
                    <option value="Audio / Salle 3D / Modération">Audio / Salle 3D / Modération</option>
                    <option value="Confidentialité & Données personnelles">Confidentialité &amp; Données personnelles</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-white/70">Votre message</label>
                  <textarea
                    rows={4}
                    required
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Décrivez votre besoin ou question..."
                    className="w-full px-3 py-2 rounded-[12px] bg-black/40 border border-white/20 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[#F5DABF]/60 resize-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-full bg-[#6C151E] hover:brightness-110 text-[#F5DABF] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Envoyer au support</span>
                </button>
                {ticketReceipt && (
                  <p className="text-xs font-semibold text-emerald-300">
                    Demande enregistrée sous la référence #{ticketReceipt}.
                  </p>
                )}
              </form>
            </div>
          )}

          {legalTab === 'privacy' && (
            <div className="glass-clear rounded-[18px] p-5 space-y-3 text-xs text-white/80 leading-relaxed">
              <h3 className="font-display text-base font-bold text-white">Politique de confidentialité</h3>
              <p>
                PopcornPlay collecte uniquement les informations strictement nécessaires au fonctionnement de vos
                séances sociales et au suivi de vos demandes d’abonnement.
              </p>
            </div>
          )}

          {legalTab === 'legal' && (
            <div className="glass-clear rounded-[18px] p-5 space-y-3 text-xs text-white/80 leading-relaxed">
              <h3 className="font-display text-base font-bold text-white">Mentions légales</h3>
              <p>
                <strong>Éditeur :</strong> PopcornPlay Interactive — Plateforme de cinéma social synchronisé en 3D.
                Contact officiel : support@popcornplay.app.
              </p>
            </div>
          )}

          {legalTab === 'confidentiality' && (
            <div className="glass-clear rounded-[18px] p-5 space-y-3 text-xs text-white/80 leading-relaxed">
              <h3 className="font-display text-base font-bold text-white">
                Confidentialité, Charte &amp; Droits RGPD
              </h3>
              <p>
                Conformément aux règles de protection des données, vous pouvez demander l’accès ou la suppression de
                votre compte à tout moment.
              </p>
            </div>
          )}
        </div>
      </section>

      {checkoutTarget && (
        <PaymentCheckoutModal
          target={checkoutTarget}
          onClose={() => setCheckoutTarget(null)}
        />
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setEditing(false)}
        >
          <form
            onSubmit={saveEdit}
            onClick={(e) => e.stopPropagation()}
            className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-sm p-5 sm:p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-white">{t.profile.edit}</h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="w-9 h-9 rounded-full glass-clear flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-white/70">{t.auth.displayName}</label>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[12px] bg-black/30 border border-white/20 focus:outline-none focus:border-white text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-white/70">{t.auth.username}</label>
              <input
                type="text"
                value={draftUser}
                onChange={(e) => setDraftUser(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[12px] bg-black/30 border border-white/20 focus:outline-none focus:border-white text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-white/70">Pays (code ISO)</label>
              <input
                type="text"
                maxLength={4}
                value={draftCountry}
                onChange={(e) => setDraftCountry(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[12px] bg-black/30 border border-white/20 focus:outline-none focus:border-white text-sm text-white uppercase"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] font-bold text-sm cursor-pointer"
            >
              {t.common.save}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
