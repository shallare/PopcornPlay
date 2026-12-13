# Hive — Spécification produit & technique

Version 0.1 — 29 septembre 2026
Audience : équipe produit et développeurs qui construisent Hive.

---

## 1. Vision

Hive est une application mobile et web qui transforme n'importe quel film ou série en séance de cinéma partagée. Un hôte ouvre une salle, choisit une source vidéo (fichier uploadé ou lien de stream), et ses invités s'installent dans des sièges virtuels pour regarder en parfaite synchronisation. Ils parlent au micro, choisissent qui les entend, lancent du popcorn à l'écran et discutent dans le tchat.

Le nom renvoie à la ruche : l'abeille dorée du logo, l'essaim qui se rassemble, le bourdonnement d'une salle avant la séance. Hive est le lieu où l'on se retrouve pour vivre une histoire ensemble.

### Principes produit

1. **La séance avant tout.** Le mode cinéma est le cœur de l'app. Tout le reste (fil, profil, boutique) sert à y entrer plus vite.
2. **Synchro absolue.** Tous les spectateurs voient la même image au même instant. Seul l'hôte (ou un co-hôte désigné) contrôle la lecture.
3. **Parole maîtrisée.** Chacun décide à tout moment qui l'entend : une personne, un groupe ou toute la salle. Et chacun peut couper ce qu'il entend.
4. **Compte obligatoire.** Aucune salle n'est accessible sans profil. Cela protège les salles privées et rend la modération possible.
5. **Guidage permanent.** Chaque page porte des indications contextuelles (tooltips, coach marks) désactivables, car l'usage multi-utilisateur n'est pas évident au premier contact.

---

## 2. Personas et parcours clés

| Persona | Besoin | Parcours type |
|---|---|---|
| **Awa, l'hôte** | Regarder une série avec ses amis dispersés dans 3 villes | Crée une salle privée → colle un lien ou uploade un fichier → partage le lien WhatsApp → lance la lecture |
| **Kofi, le spectateur** | Rejoindre vite, sans friction | Ouvre le lien → se connecte → choisit un siège → regarde, parle, réagit |
| **Nadia, la curieuse** | Découvrir ce que les autres regardent | Parcourt le fil → voit « 12 spectateurs, Comédie, S2E4 » → demande à rejoindre une salle publique |
| **Yao, le créateur** | Organiser des projections payantes | Crée une salle publique à 50 places → fixe un prix de ticket → Hive prélève une commission |

### Parcours détaillés

**Créer une salle (hôte)**
1. Bouton « + Ouvrir une salle » (toujours visible, couleur Golden Hour).
2. Choisir la source : *Uploader un fichier* / *Coller un lien de stream* / *Ma bibliothèque* (Premium).
3. Renseigner le titre, la catégorie, la saison et l'épisode (pré-rempli si détecté dans le lien ou le nom du fichier).
4. Choisir : publique ou privée (cadenas), nombre de places (jauge selon le plan), skin de salle.
5. Écran de chargement avec animation 3D (projecteur qui s'allume) pendant la préparation du média.
6. Arrivée dans la salle avec le lien de partage déjà copié et une fiche « Comment inviter ».

**Rejoindre une salle (spectateur)**
1. Depuis un lien `hive.app/c/<code>` ou depuis le fil.
2. Si non connecté → écran d'auth, puis retour automatique vers la salle.
3. Salle privée sans invitation → écran « Cette séance est privée » avec option *Demander une invitation*.
4. Salle pleine → file d'attente avec position et notification quand une place se libère.
5. Choisir un siège libre → entrée avec animation (lumières qui baissent).

---

## 3. Identité visuelle

### 3.1 Palette

Ordre de priorité demandé : Golden Hour en premier, Noir en second, puis le reste.

| Nom | Hex | RGB | Rôle |
|---|---|---|---|
| **Golden Hour** | `#F4B13B` | 244, 177, 59 | Couleur primaire : CTA, éléments actifs, lueur de l'écran, badge « LIVE », micro actif |
| **Noir** | `#000000` | 0, 0, 0 | Couleur secondaire : fond du mode sombre, texte principal du mode clair, barres de navigation |
| **Terracotta Clay** | `#E0745E` | 224, 116, 94 | Accent : alertes douces, réactions, badge « Places limitées », erreurs non bloquantes |
| **Warm Sand** | `#F2E6D6` | 242, 230, 214 | Fond du mode clair, cartes, texte sur fond sombre |

### 3.2 Tokens de thème

```ts
// Mode clair
background:        #F2E6D6   // Warm Sand
surface:           #FFFFFF
surfaceElevated:   #FAF4EA
textPrimary:       #000000   // Noir
textSecondary:     #4F6B68
primary:           #F4B13B   // Golden Hour
onPrimary:         #000000
secondary:         #000000
accent:            #E0745E   // Terracotta
border:            #E3D6C2
success:           #2E8B57
danger:            #C94C3B

// Mode sombre
background:        #000000   // Noir
surface:           #111111
surfaceElevated:   #1C1C1E
textPrimary:       #F2E6D6   // Warm Sand
textSecondary:     #B8B2A7
primary:           #F4B13B
onPrimary:         #000000
secondary:         #F2E6D6
accent:            #E0745E
border:            #262626
success:           #5BC98A
danger:            #F08A77
```

Le mode cinéma force toujours le thème sombre, quel que soit le réglage de l'utilisateur, pour reproduire l'obscurité d'une salle.

### 3.3 Typographie et formes

- Titres : **Inter** (ou **Plus Jakarta Sans**) en graisse 700, comme sur les cartes de la planche couleur.
- Corps : Inter 400/500.
- Rayons : cartes 20 px, boutons 14 px, puces 999 px. Les coins très arrondis des cartes de la palette sont la signature.
- Ombres douces et chaudes (teinte Noir à 12 % d'opacité) plutôt que grises.

**Matière : Liquid Glass.** Toutes les surfaces flottantes (barre d'onglets, cartes de salle, puces, champs, bulles d'aide, contrôles du lecteur, barre audio, feuilles modales) sont en verre : sur iOS 26+ via `expo-glass-effect` (vrai Liquid Glass, interactif, qui fusionne dans un `GlassContainer`) ; sur Android et web via `expo-blur` avec voile translucide, liseré clair en haut et bords arrondis. Le composant unique est `Glass` (`src/components/ui/Glass.tsx`). Pour que le verre ait de la matière, chaque écran pose un arrière-plan `Ambient` : halos dorés et terracotta très diffus sur le noir (ou sur le sable en mode clair). Règle : jamais de verre sur verre à plus de deux niveaux, et l'élément actif d'un groupe (onglet, puce, bouton principal) est doré opaque avec lueur, jamais en verre.

### 3.4 Référence UI/UX : cinova.online

Éléments repris de Cinova :
- Grille de cartes posters avec badge de qualité / saison-épisode en coin.
- Page de lecture avec le lecteur en pleine largeur, méta-données sous le lecteur, sélecteur de saison/épisode en onglets.
- Barre de recherche persistante en haut, navigation par catégories horizontales.
- Fond sombre profond et accents chauds. Hive garde la structure mais remplace la palette par la sienne.

### 3.5 Animations 3D (Spline / Blender)

| Écran | Animation | Format |
|---|---|---|
| Splash / démarrage | Logo Hive : le clap qui se ferme et l'abeille dorée qui s'envole | Spline (web : `@splinetool/react-spline`, mobile : WebView) ou Lottie exporté de Blender |
| Préparation de salle | Seau de popcorn qui se remplit (progression réelle de l'upload) | Spline avec variable `progress` |
| Entrée en salle | Lumières de la salle qui baissent, rideau qui s'ouvre | Lottie (plus léger sur mobile) |
| Réactions | Popcorn, cœurs, rires qui jaillissent du bas de l'écran | Lottie + particules natives |
| Erreur / vide | Ticket de cinéma poinçonné « Rien ici pour l'instant » | Lottie |

Règle : Spline uniquement là où l'interactivité 3D apporte quelque chose (splash, préparation). Partout ailleurs, Lottie pour la performance. Tous les assets ont un fallback statique PNG.

### 3.6 Guidage dans l'app

Chaque page expose un bouton `?` discret en haut à droite qui relance les coach marks. Au premier passage, une séquence de 2 à 4 bulles explique les actions clés. Les textes sont centralisés dans `src/content/help.ts` pour faciliter la traduction (français par défaut, anglais prévu).

---

## 4. Architecture des écrans

```
(auth)
  ├── welcome          Présentation + CTA « Créer un compte » / « Se connecter »
  ├── sign-in
  ├── sign-up
  ├── forgot-password
  └── onboarding       3 slides : Salles, Écoute-moi, Popcorn

(tabs)
  ├── feed             Fil d'actualité des salles en live
  ├── explore          Recherche + catégories + salles à venir
  ├── create           Création de salle (modal plein écran)
  ├── library          Mes salles, historique, bibliothèque (Premium)
  └── profile          Profil, abonnement, boutique, réglages, thème

cinema/[code]          Mode cinéma (plein écran, thème sombre forcé)
  ├── waiting-room     Salle pleine ou en attente de l'hôte
  ├── request-access   Salle privée
  └── settings         Paramètres de la salle (hôte uniquement)

shop                   Boutique : skins, packs de réactions, tickets
subscription           Plans et paiement
invite/[code]          Deep link universel → redirige vers cinema/[code]
```

### 4.1 Fil d'actualité

Liste de cartes « salle en live », triées par activité :

- Poster ou vignette extraite de la vidéo, badge **LIVE** pulsant en Golden Hour.
- Titre, saison / épisode en cours (`S2 · E4`), catégorie en puce.
- Nombre de spectateurs et jauge de places (`8 / 10`).
- Cadenas fermé si privée (carte floutée, bouton « Demander une invitation »).
- Bouton « Rejoindre » ou « Demander à rejoindre ».
- Avatars empilés des spectateurs (3 visibles + `+5`).

Mise à jour en temps réel via Supabase Realtime (changements sur `rooms` et `room_members`).

### 4.2 Mode cinéma (cœur de l'application)

```
┌──────────────────────────────────────────────────────┐
│  ← Quitter      Titre · S2E4       🔒  8/10   ⚙ (hôte) │
├──────────────────────────────────────────────────────┤
│                                                      │
│                                                      │
│                  GRAND ÉCRAN (16:9)                  │
│        lueur Golden Hour autour du cadre             │
│                                                      │
│   ▶ ⏸  ──────●──────────  12:34 / 1:42:10  🔊  ⛶     │
│   (contrôles visibles par tous, actifs pour l'hôte)  │
├──────────────────────────────────────────────────────┤
│   🍿 Popcorn   ❤️   😂   👏        💬 Tchat (3)        │
├──────────────────────────────────────────────────────┤
│                                                      │
│      ⬚  ⬚  ⬚  ⬚  ⬚      rangée B (places libres)    │
│      🧑 🧑 🧑 🧑 🧑      rangée A (spectateurs)       │
│      ↑ anneau Golden Hour = parle en ce moment        │
│                                                      │
├──────────────────────────────────────────────────────┤
│   🎙 Micro   👂 Écoute-moi : [Tous ▾]   🔇 Sourdine   │
└──────────────────────────────────────────────────────┘
```

**Le Grand Écran**
- Lecteur `expo-video` pour fichiers et HLS/MP4 directs, `WebView`/`iframe` pour les pages de lecture tierces (voir §5.4).
- Lueur Golden Hour animée autour du cadre quand la lecture est en cours, éteinte en pause.
- Les contrôles affichent l'état pour tous, mais seuls l'hôte et les co-hôtes peuvent agir. Un spectateur qui tape sur Play voit « Seul l'hôte contrôle la séance ».
- Resynchronisation automatique : si un client dérive de plus de 1,5 s, il se recale silencieusement.

**L'espace spectateurs**
- Sièges en rangées (5 par rangée sur mobile, jusqu'à 10 sur web). Le nombre total de sièges correspond aux places de la salle.
- Chaque spectateur = avatar sur un siège. Siège libre = contour pointillé. Siège réservé en file d'attente = sablier.
- Anneau Golden Hour animé autour de l'avatar quand la personne parle.
- Petite icône au-dessus de l'avatar : micro barré (muet), oreille (écoute ciblée active), couronne (hôte).
- Appui long sur un avatar : *Écouter uniquement cette personne*, *Couper cette personne*, *Inviter à co-animer* (hôte), *Exclure* (hôte).

**Audio : « Écoute-moi »**
- Sélecteur à trois états : **Tout le monde**, **Un groupe** (multi-sélection d'avatars), **Une personne**.
- Côté réception, chacun peut couper tout le monde (**Sourdine**) ou couper individuellement.
- Techniquement : LiveKit publie la piste audio une seule fois ; le ciblage est appliqué par les abonnements des récepteurs, pilotés par la table `audio_targets` (voir §6). Le serveur Supabase reste la source de vérité de « qui entend qui ».

**Popcorn et réactions**
- Bouton Popcorn : envoie une réaction éphémère diffusée en Broadcast. Chez tous les spectateurs, des popcorns jaillissent du bas de l'écran.
- Réactions de base gratuites (popcorn, cœur, rire, applaudissements). Packs premium en boutique.
- Anti-spam : 5 réactions / 10 s par utilisateur.

**Places limitées**
- Jauge `8 / 10` dans l'en-tête, en Terracotta quand il reste 2 places ou moins.
- Quand la salle est pleine : file d'attente FIFO, position affichée, notification push à la libération.

**Tchat**
- Panneau latéral (web) ou bottom sheet (mobile), messages en Broadcast + persistance dans `messages`.
- Réponses rapides, mention `@pseudo`, horodatage relatif au film (« à 12:34 »).

---

## 5. Architecture technique

### 5.1 Stack

| Couche | Choix | Pourquoi |
|---|---|---|
| App | **Expo SDK 54+**, React Native, **React Native Web**, TypeScript | Une base pour iOS, Android, web |
| Navigation | **expo-router** (file-based, deep links natifs) | Liens `hive.app/c/<code>` universels |
| État serveur | **TanStack Query** + client Supabase | Cache, revalidation, offline léger |
| État local | **Zustand** | Simple, performant pour l'état de la salle |
| Style | **StyleSheet + tokens** (pas de Tailwind) | Contrôle total du thème clair/sombre |
| Vidéo | **expo-video** (natif + web) ; `react-native-webview` / `iframe` pour sources tierces | |
| Voix | **LiveKit Cloud** (`@livekit/react-native`, `livekit-client` web) | WebRTC, routage par participant |
| Backend | **Supabase** : Auth, Postgres, Realtime, Storage, Edge Functions | |
| Paiement | **Stripe** (cartes, international) + **Paystack ou CinetPay** (Mobile Money : Wave, Orange Money, MTN MoMo) | Marché africain francophone |
| Push | **expo-notifications** + Edge Function | File d'attente, invitations |
| Animations | Spline (web + WebView), Lottie (`lottie-react-native`), Reanimated 3 | |
| Analytics | PostHog | Événements produit, funnels |

### 5.2 Structure du dépôt

```
Hive/
├── app/                      # routes expo-router
│   ├── (auth)/
│   ├── (tabs)/
│   ├── cinema/[code]/
│   ├── invite/[code].tsx
│   └── _layout.tsx
├── src/
│   ├── components/           # UI réutilisable (Button, Card, Seat, Avatar…)
│   ├── features/
│   │   ├── auth/
│   │   ├── feed/
│   │   ├── cinema/           # player, seats, audio, reactions, chat
│   │   ├── rooms/
│   │   ├── shop/
│   │   └── subscription/
│   ├── lib/                  # supabase.ts, livekit.ts, query.ts
│   ├── theme/                # tokens, ThemeProvider, useTheme
│   ├── content/              # help.ts (coach marks), copy
│   ├── hooks/
│   └── types/                # database.types.ts (généré)
├── supabase/
│   ├── migrations/
│   ├── functions/            # edge functions
│   └── seed.sql
├── assets/                   # images, lottie, spline
├── docs/
└── .mcp.json
```

### 5.3 Authentification

- Supabase Auth : e-mail + mot de passe, Google, Apple (obligatoire sur iOS si Google est présent).
- Un trigger crée la ligne `profiles` à l'inscription.
- Session persistée avec `expo-secure-store` (mobile) et `localStorage` (web).
- Route guard dans `app/_layout.tsx` : toute route hors `(auth)` redirige vers `welcome` si non connecté, en mémorisant la destination (`?next=/cinema/ABC123`).

### 5.4 Sources vidéo

Trois types de source, stockés dans `rooms.source_type` :

| Type | Lecture | Synchro |
|---|---|---|
| `upload` | Fichier dans Storage `media/`, servi en URL signée (durée 2 h, renouvelée). Transcodage HLS en tâche de fond pour les fichiers > 500 Mo (Edge Function + service de transcodage, phase 2). | Complète : `expo-video` expose `currentTime`, play/pause/seek |
| `stream_url` | Lien direct `.m3u8` / `.mp4` collé par l'hôte | Complète |
| `embed_url` | Page de lecture tierce (ex. `cinova.online/watch/...`) dans WebView / iframe | **Partielle** : l'app ne peut pas lire la position du lecteur tiers. Hive synchronise alors uniquement les événements *lancé / pause / reprise* envoyés par l'hôte et affiche un bandeau « Synchro manuelle ». Une Edge Function tente d'abord d'extraire un flux direct `.m3u8` de la page ; en cas de succès, la source devient `stream_url`. |

**Point d'attention juridique.** Les sites de type moviebox.ph ou cinova.online diffusent majoritairement des contenus sans licence. Hive ne stocke ni ne redistribue ces flux, mais héberger des salles qui les lisent expose la plateforme à des demandes de retrait. Il faut prévoir dès le départ : des CGU claires (l'utilisateur est responsable des sources qu'il fournit), un bouton de signalement sur chaque salle, et une procédure de retrait. À terme, un catalogue licencié (accords avec distributeurs africains, contenus libres) réduit cette dépendance.

### 5.5 Synchronisation de lecture

Canal Realtime `room:<id>` par salle.

- **Presence** : qui est connecté, sur quel siège, état du micro. Source de la jauge et des avatars.
- **Broadcast** `playback` : émis par l'hôte à chaque action et toutes les 5 s en heartbeat : `{ state: 'playing'|'paused', position: 754.2, sentAt: 1727640000000 }`. Les clients calculent la position cible = `position + (now - sentAt)` si `playing`, et se recalent au-delà de 1,5 s de dérive.
- **Broadcast** `reaction` : `{ type: 'popcorn', userId, seat }`.
- **Broadcast** `chat` : message, avec persistance asynchrone en base.
- **Postgres Changes** sur `rooms` (changement d'épisode, fermeture) et `audio_targets` (ciblage audio).

Un nouvel arrivant reçoit l'état courant depuis la table `rooms.playback_state` (mise à jour par l'hôte toutes les 5 s) puis s'aligne sur le prochain heartbeat.

### 5.6 Voix (LiveKit)

- Une room LiveKit par salle Hive, même identifiant.
- Edge Function `livekit-token` : vérifie que l'utilisateur est membre de la salle, génère un JWT avec `canPublish` (micro) et `canSubscribe`.
- Ciblage « Écoute-moi » : quand Awa choisit *Une personne : Kofi*, l'app écrit dans `audio_targets (speaker=Awa, mode='users', targets=[Kofi])`. Les clients reçoivent le changement et appliquent `setSubscribed(true/false)` sur la piste d'Awa. Un spectateur non ciblé ne reçoit donc jamais le flux.
- Sourdine locale : `setSubscribed(false)` sur toutes les pistes ou sur une piste précise.
- Mode « Tout le monde » = ligne `audio_targets` avec `mode='all'`.

---

## 6. Schéma Supabase

### 6.1 Enums

```sql
create type plan_tier as enum ('free', 'premium', 'creator');
create type room_visibility as enum ('public', 'private');
create type room_status as enum ('scheduled', 'live', 'ended');
create type source_type as enum ('upload', 'stream_url', 'embed_url');
create type member_role as enum ('host', 'cohost', 'viewer');
create type member_status as enum ('seated', 'waiting', 'left', 'kicked');
create type audio_mode as enum ('all', 'users', 'none');
create type join_request_status as enum ('pending', 'accepted', 'declined');
create type product_kind as enum ('room_skin', 'reaction_pack', 'ticket');
```

### 6.2 Tables

| Table | Colonnes principales | Notes |
|---|---|---|
| `profiles` | `id (= auth.users.id)`, `username unique`, `display_name`, `avatar_url`, `plan plan_tier`, `plan_expires_at`, `theme_pref`, `help_seen jsonb`, `created_at` | Créée par trigger à l'inscription |
| `rooms` | `id`, `code char(8) unique`, `host_id`, `title`, `category`, `season int`, `episode int`, `visibility`, `status`, `capacity int`, `source_type`, `source_url`, `media_id`, `poster_url`, `skin_id`, `ticket_price_cents`, `playback_state jsonb`, `started_at`, `ended_at`, `created_at` | `playback_state = {state, position, updated_at}` |
| `room_members` | `room_id`, `user_id`, `role`, `status`, `seat_index int`, `mic_enabled bool`, `joined_at`, `left_at` | PK `(room_id, user_id)` ; unique `(room_id, seat_index)` where status = 'seated' |
| `room_invites` | `id`, `room_id`, `token unique`, `created_by`, `max_uses`, `uses`, `expires_at` | Lien de partage des salles privées |
| `join_requests` | `id`, `room_id`, `user_id`, `status`, `message`, `created_at`, `resolved_at` | Demandes pour salles privées |
| `audio_targets` | `room_id`, `speaker_id`, `mode audio_mode`, `target_ids uuid[]`, `updated_at` | PK `(room_id, speaker_id)` |
| `messages` | `id`, `room_id`, `user_id`, `body`, `movie_position`, `created_at` | Tchat persistant |
| `reactions_log` | `id`, `room_id`, `user_id`, `type`, `created_at` | Agrégats et anti-spam uniquement (purgé à 7 jours) |
| `media` | `id`, `owner_id`, `storage_path`, `original_name`, `size_bytes`, `duration_s`, `hls_path`, `status`, `created_at` | Fichiers uploadés |
| `products` | `id`, `kind`, `name`, `description`, `price_cents`, `currency`, `asset_url`, `active` | Catalogue boutique |
| `purchases` | `id`, `user_id`, `product_id`, `provider`, `provider_ref`, `amount_cents`, `created_at` | |
| `subscriptions` | `id`, `user_id`, `plan`, `provider`, `provider_ref`, `status`, `current_period_end` | Source de `profiles.plan` via trigger |
| `tickets` | `id`, `room_id`, `buyer_id`, `price_cents`, `platform_fee_cents`, `provider_ref`, `created_at` | Billetterie des salles payantes |
| `payouts` | `id`, `creator_id`, `amount_cents`, `status`, `provider_ref`, `created_at` | Reversements aux créateurs |
| `reports` | `id`, `room_id`, `reporter_id`, `reason`, `created_at`, `handled_at` | Signalement de contenu |

### 6.3 Row Level Security (résumé)

- `profiles` : lecture publique des champs d'affichage, écriture par le propriétaire.
- `rooms` : lecture si `visibility = 'public'` **ou** si l'utilisateur est membre **ou** détient une invitation valide ; insertion par tout utilisateur connecté (quota selon plan via fonction `can_create_room()`) ; mise à jour / suppression par l'hôte.
- `room_members` : lecture par les membres de la même salle ; insertion via RPC `join_room(code, invite_token)` qui vérifie visibilité, capacité, invitation et ticket ; mise à jour de sa propre ligne (micro, siège) ; l'hôte peut modifier toutes les lignes de sa salle.
- `audio_targets` : lecture par les membres de la salle ; écriture par le `speaker_id` lui-même.
- `messages` / `reactions_log` : lecture et insertion par les membres de la salle, statut `seated`.
- `media` : propriétaire uniquement en base ; **Storage** bucket `media` privé, lecture via URL signée générée par l'Edge Function `media-url` qui vérifie l'appartenance à une salle live utilisant ce média.
- `products` : lecture publique. `purchases`, `subscriptions`, `tickets`, `payouts` : lecture par le propriétaire, écriture uniquement par les Edge Functions (service role) sur webhook de paiement.

### 6.4 Fonctions et RPC

- `generate_room_code()` : 8 caractères sans ambiguïté (sans O/0/I/1).
- `can_create_room(user_id)` : vérifie plan et nombre de salles live simultanées.
- `join_room(code text, invite_token text default null)` : transactionnelle, attribue le premier siège libre ou place en file d'attente ; retourne `{ room_id, seat_index, status }`.
- `leave_room(room_id)` : libère le siège, promeut le premier en file d'attente, notifie.
- `set_audio_target(room_id, mode, target_ids)` : upsert avec validation que les cibles sont membres.
- Trigger `on_auth_user_created` → `profiles`.
- Trigger `on_subscription_change` → `profiles.plan`.
- Cron (pg_cron) : fermer les salles sans heartbeat depuis 10 min, purger `reactions_log`.

### 6.5 Edge Functions

| Fonction | Rôle |
|---|---|
| `livekit-token` | JWT LiveKit pour un membre vérifié |
| `media-url` | URL signée Storage avec contrôle d'accès |
| `resolve-source` | Analyse un lien collé : détecte `.m3u8`/`.mp4`, tente l'extraction depuis une page tierce, récupère titre / saison / épisode / poster |
| `payments-webhook` | Stripe + Paystack/CinetPay : abonnements, achats, tickets |
| `notify` | Push Expo : place libérée, invitation, demande d'accès |
| `transcode-callback` | Réception du résultat HLS (phase 2) |

---

## 7. Modèle économique (plan de rémunération)

Les coûts dominants sont la bande passante vidéo (upload + lecture), les minutes audio LiveKit et le stockage. Le modèle doit faire payer ce qui coûte (places, qualité, stockage) et monétiser l'émotion (réactions, skins, événements). Tarifs proposés pour le marché francophone africain et la diaspora, en FCFA avec équivalent euro.

### 7.1 Gratuit — « Strapontin »

- Rejoindre toute salle publique, sans limite.
- Créer 1 salle privée à la fois, **5 places**, 720p max, fichiers uploadés limités à 2 Go et supprimés 24 h après la fin de la séance.
- Réactions de base, 1 skin de salle.
- Publicité : un spot de 15 s avant le lancement (hôte et spectateurs) et bannière discrète dans le fil.

**Intégration de la publicité (régie Google).** Hive étant une app Expo (et non Capacitor), AdMob s'intègre avec `react-native-google-mobile-ads`, qui fournit un config plugin Expo : il suffit de déclarer les identifiants d'application iOS / Android dans `app.json` et de faire un development build (AdMob ne fonctionne pas dans Expo Go). Sur le web, la même place est servie par Google AdSense (balise dans la page, chargée uniquement pour les comptes gratuits). Formats retenus :

| Emplacement | Mobile (AdMob) | Web (AdSense) | Cible |
|---|---|---|---|
| Fil d'actualité, toutes les 6 cartes | Bannière native (`NativeAd`) habillée comme une carte de salle, marquée « Sponsorisé » | Bloc display responsive | Gratuits uniquement |
| Avant l'entrée en salle | Interstitiel vidéo 15 s, maximum 1 par séance et par heure | Interstitiel AdSense | Gratuits uniquement |
| Jamais | Aucune publicité pendant la lecture, ni dans le mode cinéma | | |

Un abonné Fauteuil ou Loge ne voit aucune publicité, et ses invités non plus pendant sa séance (c'est l'argument de vente du plan). Le composant `AdSlot` lit `profiles.plan` et le plan de l'hôte de la salle pour décider s'il s'affiche. Ordre de grandeur : avec un eCPM de 0,5 à 1,5 $ sur le marché africain francophone, la publicité couvre une partie des coûts Supabase des comptes gratuits mais ne constitue pas le revenu principal, d'où la priorité donnée aux abonnements et aux micro-transactions.

### 7.2 Premium — « Fauteuil » : 2 500 FCFA / mois (≈ 3,99 €), ou 25 000 FCFA / an

- Salles jusqu'à **20 places**, 1080p, 3 salles simultanées.
- Bibliothèque personnelle 50 Go, fichiers conservés.
- Zéro publicité, pour l'hôte **et** pour tous ses spectateurs (argument de vente fort : « j'offre la séance sans pub à mes amis »).
- 5 skins de salle, pack de réactions Premium, badge doré sur l'avatar.
- Priorité dans les files d'attente.

### 7.3 Créateur — « Loge » : 7 500 FCFA / mois (≈ 11,99 €)

- Salles jusqu'à **100 places**, 4K si la source le permet, salles simultanées illimitées.
- Bibliothèque 250 Go, transcodage HLS prioritaire.
- **Billetterie** activée : salles payantes avec tickets de 200 à 5 000 FCFA. Commission Hive **20 %** (15 % au-delà de 500 tickets / mois). Reversement hebdomadaire par Mobile Money ou virement.
- Salles programmées avec page d'événement, rappels push aux inscrits, co-hôtes.
- Statistiques d'audience.

### 7.4 Micro-transactions — « Le Comptoir »

| Produit | Prix indicatif | Marge |
|---|---|---|
| Pack de réactions 3D (popcorn doré, feu d'artifice, confettis) | 500 FCFA | ~95 % |
| Skin de salle (Drive-in, Rétro, Cyberpunk, Plage de nuit) | 1 000 FCFA | ~95 % |
| « Offrir une place » : débloquer temporairement +5 places pour une séance | 300 FCFA | couvre la bande passante |
| Ticket d'une salle Créateur | fixé par le créateur | 20 % |
| Pourboire au créateur pendant la séance | libre | 10 % |

Les achats passent par un portefeuille de **Pièces Hive** (1 pièce = 10 FCFA), rechargeable par Mobile Money, carte ou achat in-app. Le portefeuille lisse les frais de transaction et permet les achats impulsifs pendant la séance. Sur iOS et Android, les biens numériques consommés dans l'app doivent passer par les achats in-app des stores (commission 15 à 30 %) ; les abonnements web et les recharges web sont libres de cette commission. Il faut donc proposer des tarifs légèrement différents sur le web et pousser la souscription web.

### 7.5 Projection et seuils

Hypothèse à 12 mois : 50 000 inscrits, 4 % Premium, 0,5 % Créateur, 8 % achetant au moins une micro-transaction par mois.

| Source | Mensuel estimé |
|---|---|
| Premium (2 000 × 2 500) | 5 000 000 FCFA |
| Créateur (250 × 7 500) | 1 875 000 FCFA |
| Micro-transactions (4 000 × ~700) | 2 800 000 FCFA |
| Commission billetterie | 1 000 000 FCFA |
| Publicité (gratuits) | 600 000 FCFA |
| **Total** | **≈ 11,3 M FCFA (≈ 17 200 €)** |

Coûts infrastructure à cette échelle (Supabase Pro + bande passante, LiveKit, transcodage, stores) : environ 3 à 4 M FCFA / mois. Le modèle est rentable à partir d'environ 1 500 abonnés Premium.

### 7.6 Leviers de croissance intégrés au produit

- Chaque lien de salle est un canal d'acquisition : page d'invitation publique avec aperçu riche (Open Graph).
- Parrainage : 1 semaine de Premium offerte à l'hôte quand 3 invités créent un compte.
- Essai Premium automatique de 7 jours à la première création de salle.

---

## 8. Feuille de route

| Phase | Contenu | Durée indicative |
|---|---|---|
| **0 — Fondations** (cette étape) | Spec, scaffold Expo, thème clair/sombre, auth Supabase, navigation, schéma SQL + RLS, coach marks | 1 semaine |
| **1 — Séance de base** | Création de salle (upload + lien direct), fil d'actualité temps réel, mode cinéma avec synchro, sièges, tchat, réactions de base | 3 semaines |
| **2 — Voix** | LiveKit, micro, « Écoute-moi » ciblé, sourdine, indicateurs de parole | 2 semaines |
| **3 — Sources tierces & média** | `resolve-source`, embed WebView, transcodage HLS, bibliothèque | 2 semaines |
| **4 — Monétisation** | Abonnements (Stripe + Mobile Money), portefeuille, boutique, skins | 3 semaines |
| **5 — Créateurs** | Billetterie, salles programmées, statistiques, reversements | 2 semaines |
| **6 — Polish & lancement** | Animations Spline/Lottie finales, i18n anglais, stores, modération, CGU | 2 semaines |

---

## 9. Décisions prises et questions ouvertes

**Décisions**
- Expo + React Native Web, une seule base de code.
- LiveKit Cloud pour la voix.
- Supabase (projet `xazvxnyeawdlagxqgycv`) pour auth, base, temps réel, stockage, fonctions.
- Golden Hour primaire, Noir secondaire, Terracotta accent, Warm Sand fond clair.
- Mode cinéma toujours en thème sombre.

**Questions ouvertes**
1. Nom de domaine et préfixe des liens (`hive.app/c/…` est une hypothèse).
2. Fournisseur Mobile Money prioritaire (Paystack couvre Ghana/Nigeria/Côte d'Ivoire, CinetPay couvre plus largement l'Afrique francophone).
3. Transcodage HLS : service managé (Mux, Cloudflare Stream) ou ffmpeg sur un worker maison.
4. Langue par défaut : français, avec anglais en phase 6. Confirmer l'ordre.

## 10 bis. Upload de fichiers (implémenté le 2026-10-03)

> Mis à jour le 2026-10-04 : les fichiers sont désormais un **stockage temporaire** hébergé sur Cloudflare R2 (voir la section 10 septies). Ce qui suit décrit le repli sur le stockage Supabase, encore utilisé tant que R2 n’est pas configuré.

- Sélection : `expo-document-picker` (vidéo uniquement, copie dans le cache). Le titre, la saison et l'épisode sont devinés depuis le nom du fichier (`Blood.Sisters.S01E03.1080p.mp4` → « Blood Sisters », S1, E3).
- Envoi : natif via `new File(uri).createUploadTask()` d'`expo-file-system` (binaire, progression, reprise iOS en arrière-plan) vers `POST /storage/v1/object/media/<uid>/<fichier>` ; web via supabase-js. Une ligne `media` est créée ensuite.
- Lecture : le bucket `media` est privé et seul le propriétaire lit son dossier. À la création de la salle, l'hôte génère une URL signée valable 24 h, stockée dans `rooms.source_url`, que tous les spectateurs utilisent. Une salle de plus de 24 h devra regénérer l'URL (à faire : rafraîchissement automatique par l'hôte).
- Bibliothèque : liste des fichiers avec quota par plan (2 Go gratuit, 50 Go Fauteuil, 200 Go Loge, appliqué côté client pour l'instant), relance d'une séance en un geste, suppression (objet Storage + ligne).
- Limites Supabase : le plan gratuit plafonne à 50 Mo par fichier et 1 Go de stockage ; le plan Pro autorise les gros fichiers (jusqu'à 50 Go avec l'upload résumable TUS). Passer au Pro avant d'ouvrir l'upload au public, et basculer sur TUS (`tus-js-client`) pour les fichiers > 500 Mo.
- Pas de transcodage : lecture progressive du MP4 d'origine. HLS (phase 3) via une fonction edge + FFmpeg ou un service externe.


## 10 ter. Voix LiveKit (intégrée le 2026-10-03)

- Jeton : fonction edge `livekit-token` (secrets `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` côté Supabase uniquement ; l'app n'embarque que l'URL). Délivré seulement à un utilisateur assis dans la salle ; identité LiveKit = id Supabase ; micro seul (`canPublishSources: ['microphone']`).
- Client : `livekit-client` (web et natif) + `@livekit/react-native` / `@livekit/react-native-webrtc` avec les plugins Expo `@livekit/react-native-expo-plugin` et `@config-plugins/react-native-webrtc`. **Development build obligatoire** (pas Expo Go). Hook `useVoice` dans `src/features/voice/`.
- « Écoute-moi » : connexion avec `autoSubscribe: false` ; chaque spectateur ne s'abonne qu'aux pistes des locuteurs dont la ligne `audio_targets` le cible (mode `all`, ou `users` avec son id). Changement de cible → réabonnement immédiat via Realtime.
- Sourdine : volume 0 sur tous les participants distants, le micro reste indépendant. Indicateur « parle » : `ActiveSpeakersChanged` (repli broadcast si la voix est indisponible).
- Web : si le navigateur bloque la lecture automatique, le bouton « Son » relance l'audio (`room.startAudio()`).

## 10 quater. Décisions produit du 2026-10-03

- **Pas de tchat** dans la salle : la voix et les réactions suffisent. Le composant `Chat` reste dans le code mais n'est plus branché.
- **Plein écran et diffusion** : bouton plein écran sur le Grand Écran (iOS, Android, web via `VideoView.enterFullscreen()`), bouton AirPlay natif sur iOS (`VideoAirPlayButton`). Chromecast n'est pas couvert par expo-video : prévoir `react-native-google-cast` (development build) si la demande se confirme.
- **Autorisations au premier lancement** : micro, photos/vidéos et notifications sont demandées une seule fois derrière l'écran de chargement (`requestStartupPermissions`), jamais sur le web (les navigateurs exigent un geste).
- **Marque** : le mot « Hive » n'apparaît plus à côté du logo. Le logo seul, centré, sur connexion, inscription, onboarding et en haut du fil. Juste après une connexion ou une inscription, un écran « Bienvenue sur Hive, <nom> » s'affiche 2,6 s.
- **Illustrations 3D** : réservées aux réactions (Fluent Emoji 3D). Partout ailleurs, icônes Ionicons. Les vraies illustrations 3D (Spline) restent à produire.

## 10 quinquies. Mode « Page web » piloté (2026-10-03)

- À la création, un lien qui n'est pas un fichier vidéo direct (`.m3u8`, `.mp4`, `.webm`, `.mov`, `.mpd`) bascule automatiquement en mode Page web (`isDirectMediaUrl`).
- Dans la salle, la page s'ouvre dans une WebView où Hive injecte `EMBED_BRIDGE` : le plus grand `<video>` (sinon la plus grande `<iframe>`) est isolé en plein cadre, tout le reste de la page est masqué et désactivé (pubs, menus).
- Si le lecteur est un `<video>` accessible : l'hôte le pilote vraiment (lecture, pause, ±10 s), la position remonte chaque seconde, et les spectateurs se calent dessus comme pour un lien direct.
- Si le lecteur est une `<iframe>` d'un autre domaine (fréquent sur les sites de streaming) : impossible d'agir dessus. Lecture / pause de l'hôte informent les spectateurs, qui lancent eux-mêmes. Sur le web (notre app dans un navigateur), c'est toujours ce cas.
- Plein écran géré par l'app pour les deux modes (le plein écran natif Android suspend le JavaScript, donc la synchro). Le lecteur passe en absolu plein cadre sans être remonté : la page web ne se recharge pas.

## 10 sexies. Paiement : pawaPay (décision du 2026-10-03)

- Prestataire retenu : **pawaPay** (mobile money, 23 marchés africains, 1 % + frais opérateur). Pas de carte bancaire : la diaspora et le reste du monde passeront par la facturation des stores (RevenueCat) et, sur le web, par un prestataire de cartes à ajouter plus tard.
- `checkout` (fonction edge, JWT requis) : calcule le montant côté serveur, crée la ligne `payments` (id = `depositId` UUID), appelle `POST /v2/paymentpage` et renvoie `redirectUrl` (valable 15 min).
- `pawapay-webhook` (sans JWT) : en POST, reçoit le callback de dépôt ; en GET, sert de page de retour. Dans les deux cas, relit le dépôt via `GET /v2/deposits/{depositId}` avant d'appeler `apply_payment` (jamais de confiance dans le corps reçu). Vérifie la devise et le montant.
- Secrets Supabase : `PAWAPAY_API_TOKEN`, `PAWAPAY_BASE_URL` (bac à sable par défaut), `APP_WEB_URL` (optionnel).
- À configurer dans le tableau de bord pawaPay : l'URL de callback des dépôts → `https://xazvxnyeawdlagxqgycv.supabase.co/functions/v1/pawapay-webhook`.
- Prix exprimés en XOF : à étendre (XAF, GHS, KES…) quand d'autres zones monétaires seront ouvertes.
- L'ancienne fonction `cinetpay-webhook` reste déployée mais inerte (aucun secret CinetPay) ; à supprimer depuis le dashboard.

## 10 septies. Décisions et ajouts du 2026-10-04

- **Nom** : l'application s'appelle « Hive Cinema » (nom affiché sous l'icône, `app.json`). Projet EAS `@unseptzerotrois/hive`, profils `development`, `preview` et `production` dans `eas.json`.
- **Fichiers temporaires** : une vidéo envoyée n'est pas une bibliothèque. Elle sert le temps de la séance, puis est supprimée automatiquement (`purgeFinishedMedia`, appelée à l'ouverture de l'app et de « Ma salle »), 30 minutes après la fin pour laisser le temps de programmer la suite. Une séance terminée reste dans « Vos séances » sans son fichier et se supprime à part.
- **Fin du film** (lien direct ou fichier) : quand la vidéo de l'hôte atteint sa dernière seconde, un décompte de 120 s est diffusé à toute la salle (événement Realtime `ending`). À zéro, l'hôte clôt la séance et le fichier envoyé est supprimé. Il peut aussi terminer tout de suite, ou garder la salle ouverte (le décompte s'annule aussi s'il relance la lecture).
- **Cloudflare R2** : le plan Supabase gratuit refuse tout fichier de plus de 50 Mo. Les vidéos passent donc par R2 (jusqu'à 5 Go par fichier, pas de frais de lecture) via la fonction edge `r2-media`, qui délivre des URL pré-signées d'envoi, de lecture (24 h) et supprime les objets. Secrets : `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Sans ces secrets, l'app retombe sur le stockage Supabase. `media.storage_path` est préfixé `r2:` pour un fichier R2. Limite : envoi en une fois, sans reprise.
- **Langues** : français (référence), anglais, espagnol, portugais, arabe, swahili. Dictionnaires dans `src/i18n/locales/<langue>/<espace>.ts`. L'arabe garde une mise en page de gauche à droite. Traductions automatiques, à faire relire.
- **Plein écran** : la vidéo occupe toute la fenêtre et pivote en paysage quand le téléphone est tenu droit (rotation par transformation, sans module natif). Deux boutons sur la vidéo : micro avec choix du destinataire, et réactions.
- **Mode page web** : sur le web, YouTube passe par son lecteur intégrable, piloté par messages (lecture, pause, position synchronisées). Vimeo et Dailymotion sont convertis en adresse intégrable, sans pilotage. Les spectateurs ne peuvent pas interagir avec le lecteur.
- **Mode cinéma sur ordinateur** : colonne de 1100 px maximum, écran limité à la moitié de la hauteur de la fenêtre.
- **Écran de chargement** : l'abeille arrive en vol, ailes battantes, et se pose sur le clap pour former le logo (`LogoAssembly`, calques `logo-clap`, `logo-bee-body`, `logo-bee-wings`).
- **Compte** : mot de passe oublié (e-mail puis écran `/reset-password`), changement de mot de passe, suppression définitive du compte (fonction edge `delete-account`), conditions d'utilisation et politique de confidentialité (`/legal/terms`, `/legal/privacy`, textes de départ en français et en anglais dans `src/content/legal.ts`, à faire relire par un juriste).
- **Signalement** : bouton drapeau dans la salle pour les spectateurs, enregistré dans la table `reports` (motif, précisions). Il n'existe pas encore d'outil pour traiter ces signalements : ils se consultent dans le tableau de bord Supabase.
- **Micro coupé par l'hôte** : l'hôte (ou un co-hôte) coupe le micro d'un spectateur depuis sa fiche, ou de toute la salle sauf lui-même (bouton près des sièges). `room_members.mic_muted_by_host`, fonction `host_mute`, déclencheur `enforce_host_mute` : un spectateur coupé ne peut pas rouvrir son micro tant que l'hôte n'a pas levé la coupure.
- **Places en cours de séance** : l'hôte propriétaire touche la jauge « n / capacité » pour ajuster le nombre de places entre le nombre d'assis et la limite de son plan (`set_room_capacity`) ; la file d'attente monte dans les places ouvertes. Plan de salle : écran en haut, rangées A, B, C… de taille constante, nombre de sièges par rangée selon la largeur, mode compact (sans nom) au-delà de 12 places, défilement au-delà de 380 px.
- **Guide de la salle** : à la première entrée dans une salle (une fois par compte, `help_seen.cinema`), puis via « ? », un guide pas à pas (`CoachMarks`) éclaire chaque bouton avec une flèche et une explication : écran, réactions, sièges, micro, écoute-moi, son, places, inviter, terminer (hôte), quitter. Aucun texte n'est écrit sur l'écran vidéo pour le spectateur. Téléphone : sièges en deux rangées qui défilent horizontalement, et l'écran ne peut pas grandir au-delà de la hauteur de la fenêtre moins 460 px, pour que réactions, sièges et audio restent visibles. Sièges : hôte et plan au-dessus de la tête, micro coupé et « écoute » en bas à droite.
- **Administrateurs** : table `admin_emails` (invisible par l'API). Ces adresses reçoivent le plan Royaume à l'inscription, sans expiration, et la synchronisation des abonnements ne les touche jamais.
- **Code de confirmation** : l'e-mail d'inscription contient un code (6 à 8 chiffres selon le réglage Supabase « Email OTP length ») saisi dans l'app.
- **Sécurité** : migration `hardening_v2` appliquée. Les fonctions de la base ne sont plus appelables sans être connecté ; déclencheurs, `apply_payment` et `notify_users` ne sont plus appelables par l'API.

### Reste à faire (au 2026-10-04)

- Configuration : secrets LiveKit et R2, clé LiveKit à régénérer, adresses de retour d'authentification (`hive://**` et l'adresse du site) dans Supabase, service d'envoi d'e-mails, protection contre les mots de passe compromis, suppression de `cinetpay-webhook`.
- Paiement : compte pawaPay en attente de documents d'entreprise ; facturation des stores (RevenueCat) pour iOS et Android.
- Stores : nom de domaine pour les liens d'invitation, build de production, fiches, comptes développeur, hébergement de la version web, outil de modération.
- Produit : billetterie, boutique, publicité, statistiques créateurs, limite de qualité vidéo par plan, Chromecast, aperçu riche des liens, mise en page de droite à gauche pour l'arabe, envoi par morceaux avec reprise, conversion vidéo.
- Qualité : aucun test automatique ; rien de ce qui a été ajouté le 2026-10-04 n'a encore été vérifié sur un appareil.
