# Intégration des sources vidéo — Hive Cinéma

## État de cette version

La Watch Party et le parcours de création de salle existants sont conservés. La recherche des sources est appelée depuis `src/features/media/catalog.ts` via la fonction Edge Supabase `catalog-sources`.

### Fournisseurs branchés dans cette version

- **Internet Archive** : recherche par titre, vérification de la licence déclarée dans les métadonnées, filtrage des fichiers vidéo directs et exclusion des fichiers privés. Seules les licences ouvertes explicitement autorisées par le code sont retenues.
- **Wikimedia Commons** : recherche de fichiers vidéo publics via l’API MediaWiki, contrôle du type MIME, de l’URL HTTPS et des métadonnées de licence. Seules les licences Public Domain Mark, CC0, CC BY et CC BY-SA prises en charge par le registre sont retenues.

Les résultats sont dédupliqués, puis présentés dans Hive par langue détectable et triés par qualité lorsqu’elle est inscrite dans le nom ou les métadonnées. Le format vidéo est affiché. La langue et la qualité restent « inconnues » si le fournisseur ne donne pas assez d’informations : Hive ne les invente pas.

## Limites explicites

- Ces deux catalogues ne couvrent pas tous les films et ne sont pas censés fournir les épisodes récents des séries/animes. Pour éviter de présenter un extrait comme un épisode, la fonction actuelle ne retourne pas de résultats pour les titres de type série.
- Les plateformes de streaming par abonnement présentes dans les métadonnées TMDB sont des offres externes, pas des URL de flux lisibles par Hive.
- La recherche de sources directes pour des films commerciaux ou des épisodes nécessitera des fournisseurs dont l’API et l’intégration sont accessibles et autorisées. Aucun adaptateur vers des sites de streaming tiers n’existe dans Hive : seules les copies sous licence ouverte (Internet Archive, Wikimedia Commons) sont proposées.
- Le test de type TypeScript du frontend passe. Le lint existant de `CatalogPicker.tsx` conserve une erreur `react-hooks/set-state-in-effect` sur la gestion préexistante des saisons, indépendante du regroupement des sources. Le déploiement Supabase et les tests de lecture en salle restent à effectuer.

## Déploiement

Depuis le dossier du projet :

```bash
supabase functions deploy catalog-sources
```

La fonction attend les secrets habituels du projet Supabase (`SUPABASE_URL` et `SUPABASE_ANON_KEY`, fournis automatiquement dans l’environnement des Edge Functions). Elle nécessite un utilisateur connecté et utilise les API publiques des fournisseurs côté serveur.


## Règles de correspondance (v2)

- Titre identique (accents, ponctuation et année retirés) : plus de simple « contient ».
- Année : écart maximal d’un an quand elle est connue.
- Durée : au moins 40 minutes (Internet Archive : champ `length` du fichier ; Commons : métadonnées vidéo). Durée inconnue = écarté.
- Aucune source n’est choisie automatiquement : l’hôte clique « Utiliser cette source ».
