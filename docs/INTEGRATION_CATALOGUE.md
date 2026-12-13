# Catalogue TMDB dans la création de salle

## Ce que ça fait
Dans « Ouvrir une salle », section « Le film » : bouton « Chercher la fiche dans le catalogue ».
La recherche (films et séries) remplit le titre, la catégorie, l'affiche, et pour une série la saison et l'épisode.
**Métadonnées seulement** : TMDB ne fournit aucune source de lecture. La source reste celle déjà choisie
dans la section « Source » (fichier, lien direct, page web). Rien n'est hébergé par Hive.
Aucune table, aucune migration, aucun quota ni plan modifié : la salle utilise les colonnes existantes
(`title`, `category`, `season`, `episode`, `poster_url`).

## Fichiers
- Créés : `supabase/functions/tmdb-search/index.ts`, `src/features/media/catalog.ts`, `src/features/media/CatalogPicker.tsx`, ce document.
- Modifiés : `src/app/(tabs)/create.tsx` (picker + priorité de l'affiche du catalogue), `src/i18n/locales/*/create.ts` (clés `create.catalog.*`, 6 langues).

## Mise en route
1. Créer un compte sur themoviedb.org, générer un « API Read Access Token ».
2. `npx supabase secrets set TMDB_API_READ_TOKEN=...` (jamais dans `.env` ni dans le code).
3. `npx supabase functions deploy tmdb-search`
4. Rebuild de l'app (web : `expo export -p web` sur Vercel).

## Appels TMDB utilisés
`GET /3/search/multi` et `GET /3/tv/{id}` depuis la fonction edge uniquement (jeton côté serveur, utilisateur connecté exigé,
requête limitée à 100 caractères, 5 pages max, délai 6 s, id numérique validé).

## Licence TMDB (à vérifier avant mise en production)
L'API TMDB est gratuite pour un usage non commercial ; Hive ayant des plans payants, demandez la licence commerciale TMDB.
L'attribution obligatoire est affichée dans le sélecteur. Ne pas stocker les images/métadonnées au-delà du nécessaire.

## Désactiver
Retirer les deux lignes `<CatalogPicker … />` de `create.tsx` (ou `supabase functions delete tmdb-search`).
Les salles déjà créées ne sont pas affectées.

## Tests
Exécutés : `tsc --noEmit` (aucune erreur dans les fichiers touchés).
NON exécutés (pas d'accès réseau ni d'appareil ici) : appel réel à TMDB, déploiement de la fonction, rendu mobile/web,
création de salle de bout en bout, non-régression Watch Party. À faire sur votre environnement.

## Accueil « catalogue »
Sous les séances en direct : bannière (titre en tendance) et rangées d'affiches (tendances, films / séries populaires, mieux notés, 6 genres).
Un clic ouvre la fiche détaillée (synopsis, durée ou saisons, genres, distribution, bande-annonce YouTube, « où regarder » dans le pays du profil,
titres similaires). « Ouvrir une salle avec ce titre » ouvre la création de salle avec la fiche préremplie ; la source de lecture reste à choisir
(le bouton « Allumer le projecteur » reste grisé tant qu'aucun fichier, lien ou page n'est indiqué, un message l'explique).
Fichiers : `src/features/catalog/CatalogHome.tsx`, `TitleSheet.tsx` ; branchement dans `src/app/(tabs)/index.tsx`.
Redéployer la fonction : `npx supabase functions deploy tmdb-search --no-verify-jwt --project-ref <ref>`.
Rangées retirables : supprimer `<CatalogHome />` dans `index.tsx`.

## Refonte de l'accueil (3 zones)
1. **Barre fixe** (hors du ScrollView, translucide, marges de sécurité) : Séances → création de salle ; Rejoindre avec un code → fenêtre existante ; Salles disponibles → défile jusqu'à la zone 2. État actif : la fenêtre de code quand elle est ouverte, sinon la zone des salles.
2. **Salles disponibles** : cartes horizontales (vue `live_rooms_feed`), alignées, la carte suivante dépasse ; flèches discrètes sur ordinateur ; état vide / erreur / chargement.
3. **Catalogue** : « À la une » puis rangées (Ma liste, Tendances, Populaires, Nouveautés, Action et aventure, SF et fantastique, Comédie et romance, Séries, Suggestions). Une rangée sans données n'est pas affichée. Les rangées se montent au fil du défilement.
Fiche : couverture, affiche, durée, genres, note, classification, synopsis, distribution, réalisation, saisons/épisodes, offres légales, similaires ; « Regarder ensemble » (identifiant TMDB et métadonnées transmis à la création de salle) et « Ajouter à ma liste ».

### « Ma liste » et « Suggestions pour vous »
Nécessitent `supabase/migrations/20261025000000_watchlist.sql` (table `watchlist`, RLS : chacun ne voit que la sienne) :
`npx supabase db push --project-ref <ref>` (ou coller le fichier dans l'éditeur SQL). Sans elle, ces deux éléments sont masqués.
Les suggestions sont les recommandations TMDB des 3 derniers titres de la liste ; rien n'est inventé.
Redéployer la fonction : `npx supabase functions deploy tmdb-search --no-verify-jwt --project-ref <ref>`.
