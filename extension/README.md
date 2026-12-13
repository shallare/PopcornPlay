# Extension Hive Cinema (navigateurs d'ordinateur)

Synchronise la vidéo d'un site de streaming avec une salle Hive Cinema. Le site s'ouvre dans son
propre onglet (aucun site ne peut le refuser), l'extension y repère la vidéo et lui applique la
lecture, la pause et la position de l'hôte. Chaque spectateur utilise son propre accès au site.

## Installer pour tester (gratuit, sans boutique)

1. Ouvrir `chrome://extensions` (Chrome, Brave) ou `edge://extensions` (Edge).
2. Activer le « Mode développeur ».
3. Cliquer sur « Charger l'extension non empaquetée » et choisir ce dossier `extension/`.
4. Recharger la page de Hive Cinema.

## Fichiers

- `hive.js` : relais entre la page de la salle et l'extension.
- `background.js` : associe l'onglet de la salle à l'onglet du site, fait passer les messages.
- `site.js` : injecté dans l'onglet du site lié, pilote la plus grande vidéo de la page.

## Publier

- Edge Add-ons et Firefox Add-ons : gratuits. Chrome Web Store : 5 $ une seule fois.
- Avant publication : remplacer `http://localhost/*` et ajouter le domaine définitif dans `manifest.json`.
