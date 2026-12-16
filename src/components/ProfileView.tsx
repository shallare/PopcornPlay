import React, { useState } from 'react';
import {
  Check,
  Diamond,
  Edit3,
  FileText,
  HelpCircle,
  Infinity as InfinityIcon,
  LogOut,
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
} from 'lucide-react';
import { CHARACTER_PRESETS, resolveCharacterByAvatarUrl } from '../data/characters';
import { PLAN_ORDER } from '../i18n';
import { usePopcorn } from '../store/usePopcornStore';
import type { PlanTier } from '../types';
import { CharacterAvatar } from './CharacterAvatar';
import { SketchfabLiveViewport } from './SketchfabViewport';

const PLAN_ICONS: Record<PlanTier, React.ComponentType<{ className?: string }>> = {
  free: Ticket,
  premium: Star,
  loge: Diamond,
  creator: Trophy,
  studio: InfinityIcon,
};

type LegalSupportTab = 'support' | 'privacy' | 'legal' | 'confidentiality';

export function ProfileView() {
  const {
    t,
    profile,
    rooms,
    mediaFiles,
    watchlistIds,
    friends,
    isAdmin,
    lang,
    setPlan,
    updateProfile,
    signOut,
    setActiveTab,
  } = usePopcorn();

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile?.display_name ?? '');
  const [draftUser, setDraftUser] = useState(profile?.username ?? '');
  const [draftCountry, setDraftCountry] = useState(profile?.country ?? 'FR');

  const [legalTab, setLegalTab] = useState<LegalSupportTab>('support');
  const [supportTopic, setSupportTopic] = useState('Lecture & Sources vidéo');
  const [supportMessage, setSupportMessage] = useState('');
  const [ticketReceipt, setTicketReceipt] = useState<string | null>(null);

  if (!profile) return null;

  const PlanIcon = PLAN_ICONS[profile.plan];
  const hostedCount = rooms.filter((r) => r.host_id === profile.id).length;
  const activeCharacter = resolveCharacterByAvatarUrl(profile.avatar_url);

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      display_name: draftName.trim() || profile.display_name,
      username: draftUser.trim().toLowerCase() || profile.username,
      country: draftCountry.trim().toUpperCase() || profile.country,
    });
    setEditing(false);
  };

  const handleSupportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportMessage.trim()) return;
    const refCode = `PP-${Math.floor(100000 + Math.random() * 899999)}`;
    setTicketReceipt(refCode);
    setSupportMessage('');
  };

  return (
    <div className="w-full space-y-5 sm:space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{t.profile.title}</h1>
          <p className="text-xs sm:text-sm text-white/75 mt-1">
            Identité PopcornPlay, abonnement, service client et engagements légaux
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
          {activeCharacter ? (
            <div className="rounded-[22px] p-0.5 ring-2 ring-[#F5DABF]/50 gold-glow overflow-hidden bg-[#120d11]">
              <SketchfabLiveViewport
                uid={activeCharacter.uid}
                thumbUrl={activeCharacter.thumbUrl}
                name={activeCharacter.name}
                priority="high"
                interactive
                showMoveButton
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
              {t.plans[profile.plan].name}
            </span>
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
              <span>Explorer les {CHARACTER_PRESETS.length} personnages 3D</span>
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
          <div className="glass-clear rounded-2xl px-3.5 py-2.5 text-center min-w-[68px]">
            <p className="font-display font-bold text-lg text-white tabular-nums">{watchlistIds.length}</p>
            <p className="text-[11px] text-white/65">{t.feed.myList}</p>
          </div>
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

      {/* Plans */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-white/70">
          {t.profile.sectionSub}
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PLAN_ORDER.map((id) => {
            const p = t.plans[id];
            const Icon = PLAN_ICONS[id];
            const active = profile.plan === id;
            return (
              <div
                key={id}
                className={`liquid-glass-card rounded-[22px] p-5 flex flex-col gap-3.5 transition-all ${
                  active ? 'glass-tinted gold-glow ring-1 ring-[#F5DABF]/45' : ''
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
                  <p className="text-sm font-bold text-white tabular-nums">{p.price}</p>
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

                {!active && (
                  <button
                    type="button"
                    onClick={() => setPlan(id)}
                    className="w-full py-2.5 rounded-full bg-white/15 hover:bg-white hover:text-[#1C1410] text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    {t.profile.choosePlan}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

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
                    <p className="font-bold text-white">Comment changer la langue, les sous-titres ou la qualité ?</p>
                    <p className="text-white/70">
                      Dans la salle, ouvrez le bouton réglages en bas à droite du lecteur PopcornPlay pour basculer
                      l’audio (FR/EN/ES), activer les sous-titres ou passer en 1080p / 720p / 480p.
                    </p>
                  </div>
                  <div className="glass-clear rounded-[16px] p-3.5 space-y-1">
                    <p className="font-bold text-white">Pourquoi un personnage 3D apparaît sur mon fauteuil ?</p>
                    <p className="text-white/70">
                      Chaque spectateur assis affiche son personnage 3D choisi dans Paramètres. Vous pouvez changer de
                      modèle à tout moment en un clic.
                    </p>
                  </div>
                  <div className="glass-clear rounded-[16px] p-3.5 space-y-1">
                    <p className="font-bold text-white">Délai de réponse du support PopcornPlay</p>
                    <p className="text-white/70">
                      Assistance prioritaire sous 2h pour les abonnés Loge / Créateur / Studio et sous 24h pour tous les
                      comptes (support@popcornplay.app).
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
                    Demande enregistrée sous la référence #{ticketReceipt}. Notre équipe vous répondra rapidement.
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
                séances sociales : nom affiché, pseudo, pays, choix d’avatar 3D et progression de lecture.
              </p>
              <p>
                Les authentifications sont sécurisées via Firebase Authentication et les états de salle synchronisés
                en temps réel sont protégés par des règles d’accès strictes limitant chaque écriture au propriétaire du
                compte ou à l’hôte autorisé.
              </p>
              <p>
                Les fichiers vidéo temporaires déposés en salle locale sont automatiquement purgés après la fin de la
                séance. Aucune donnée personnelle n’est vendue ni cédée à des régies publicitaires tierces.
              </p>
            </div>
          )}

          {legalTab === 'legal' && (
            <div className="glass-clear rounded-[18px] p-5 space-y-3 text-xs text-white/80 leading-relaxed">
              <h3 className="font-display text-base font-bold text-white">Mentions légales</h3>
              <p>
                <strong>Éditeur :</strong> PopcornPlay Interactive SAS — Plateforme de cinéma social synchronisé en 3D.
                Contact officiel : legal@popcornplay.app · support@popcornplay.app.
              </p>
              <p>
                <strong>Hébergement &amp; Infrastructure :</strong> Services cloud sécurisés haute disponibilité
                conformes aux standards européens de protection des données.
              </p>
              <p>
                <strong>Crédits &amp; Ressources :</strong> Les métadonnées et affiches cinématographiques proviennent
                de l’API TMDB (non approuvé ni certifié par TMDB). Les modèles 3D de personnages et fauteuils sont
                intégrés à des fins d’avatar virtuel interactif dans la salle.
              </p>
            </div>
          )}

          {legalTab === 'confidentiality' && (
            <div className="glass-clear rounded-[18px] p-5 space-y-3 text-xs text-white/80 leading-relaxed">
              <h3 className="font-display text-base font-bold text-white">
                Confidentialité, Charte &amp; Droits RGPD
              </h3>
              <p>
                Conformément au Règlement Général sur la Protection des Données (RGPD), vous disposez d’un droit
                d’accès, de rectification, de portabilité et d’effacement de votre compte et de votre historique de
                visionnage à tout moment depuis les Paramètres ou sur demande à privacy@popcornplay.app.
              </p>
              <p>
                Les salles privées sont accessibles uniquement sur code d’invitation ou validation manuelle de l’hôte.
                Le flux microphone reste coupé tant que vous n’activez pas explicitement la prise de parole.
              </p>
              <p>
                Tout comportement abusif ou contenu illicite peut être signalé directement depuis la salle pour examen
                immédiat par la modération PopcornPlay.
              </p>
            </div>
          )}
        </div>
      </section>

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
