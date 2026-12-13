# Hive Cinema

Le cinéma, ensemble, où que vous soyez. Application mobile (iOS, Android) et web pour regarder un film ou une série en synchro avec ses amis, parler au micro de façon ciblée et réagir en direct.

Spécification complète : [docs/SPEC.md](docs/SPEC.md).

## Stack

- Expo SDK 57, React Native, React Native Web, TypeScript, expo-router
- Supabase (Auth, Postgres, Realtime, Storage, Edge Functions)
- LiveKit Cloud pour la voix
- Cloudflare R2 pour le stockage temporaire des vidéos
- TanStack Query, Zustand, Reanimated, expo-video

## Démarrer

```bash
cp .env.example .env     # puis renseigner la clé publishable Supabase
npm install
npx expo start           # puis w (web), a (Android), i (iOS)
```

Sur mobile, la voix et les notifications nécessitent un development build (pas Expo Go) :
`npx eas-cli@latest build --profile development --platform android`, puis `npx expo start`.
Profils disponibles dans `eas.json` : `development`, `preview` (APK autonome), `production`.

## Secrets côté serveur

À renseigner dans Supabase → Edge Functions → Secrets, jamais dans `.env` ni dans le code :

- Voix : `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
- Vidéos : `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`
- Paiement : `PAWAPAY_API_TOKEN`, `PAWAPAY_BASE_URL`

## Base de données

Le schéma complet (tables, RLS, RPC, buckets, produits de base) est dans
`supabase/migrations/20260929000000_griot_core.sql`.

Pour l'appliquer au projet `xazvxnyeawdlagxqgycv` :

1. Authentifier le serveur MCP Supabase (`claude /mcp` dans un terminal) puis demander à Claude d'appliquer la migration, **ou**
2. Coller le fichier dans l'éditeur SQL du dashboard Supabase, **ou**
3. Avec la CLI : `npx supabase link --project-ref xazvxnyeawdlagxqgycv && npx supabase db push`.

État au 2026-10-04 : toutes les migrations du dossier `supabase/migrations/` sont appliquées sur le projet distant.

Puis régénérer les types :

```bash
npx supabase gen types typescript --project-id xazvxnyeawdlagxqgycv > src/types/database.types.ts
```

## Structure

```
src/app/            routes expo-router : (auth), (tabs), cinema/[code], invite/[code], plans, legal/[doc], reset-password
src/features/       auth, account, feed, rooms, cinema (lecteur, sièges, audio, réactions), media, voice, billing
src/i18n/           six langues : locales/<langue>/<espace>.ts
src/components/     UI partagée + coach marks d'aide
src/theme/          tokens (Golden Hour, Noir, Terracotta, Warm Sand) + ThemeProvider clair/sombre
src/content/        textes d'aide par page, textes légaux
supabase/           migrations, fonctions edge (livekit-token, r2-media, checkout, pawapay-webhook, delete-account, link-preview)
docs/               spécification produit et technique
```

## Commandes utiles

```bash
npx tsc --noEmit     # typecheck
npx expo lint        # lint
npx expo-doctor      # diagnostic des dépendances
```
