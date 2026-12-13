# Motions Hive Cinema

Deux motions avec voix off, prêts à partager, et leur conducteur pour un studio de motion design et une comédienne voix off.

- `motion-1-la-salle-est-a-vous.mp4` : présentation de la plateforme, 1080p, voix off française (voix neuronale « Vivienne »).
- `motion-2-le-match-ensemble.mp4` : promo de lancement Argentine – Bénin, 1080p, même voix.
- `hive-motions.html` : la page jouable qui a servi à générer les vidéos (image par image, pas un enregistrement d'écran). Ouvrir dans Chrome ou Edge, choisir l'onglet, cliquer **Lire**. Voix off synthétisée par le navigateur (voix françaises féminines : « Microsoft Denise / Eloise / Vivienne » sur Windows, « Amélie / Audrey » sur Mac). Sous l'écran : le conducteur complet (temps, plan, visuel, texte à l'écran, voix off) et les notes de production.
- `script-1-la-salle-est-a-vous.md` : motion 1, présentation de la plateforme (1 min 25).
- `script-2-le-match-ensemble.md` : motion 2, promo de lancement Argentine – Bénin (55 s).
- `captures/` : captures d'écran de la plateforme utilisées dans les motions (bureau 1152×720, téléphone 390×844).
- Éléments du logo : `assets/images/logo-clap.png`, `logo-bee-body.png`, `logo-bee-wings.png` (corps et ailes sur calques séparés pour l'animation).

## Régénérer les vidéos

Le générateur (`render.js`, dans l'espace de travail de l'agent) capture la page en mode `?render=1` image par image à 1920×1080, synthétise la voix off par plan (edge-tts, voix `fr-FR-VivienneMultilingualNeural`), cale la durée de chaque plan sur la voix et encode en H.264 avec ffmpeg. Pour une autre voix : `fr-FR-DeniseNeural` ou `fr-FR-EloiseNeural` ; échantillons dans `voix/`.

Pour une version studio : faire enregistrer le texte du conducteur par une comédienne et confier la page et les captures au motion designer.

## Charte

- Couleurs : or `#F4B13B`, sable `#F2E6D6`, encre `#0E0B08`, terre `#E0745E`.
- Polices : Lexend (titres), Poppins (texte).
- Abeille : battement d'ailes 10 à 12 cycles/s en vol, lent une fois posée ; pas de rebond ni d'élastique, courbes douces.
- Livrables : 16:9 1920×1080 25 i/s MP4 ; déclinaison 9:16 1080×1920 (TikTok, Reels, statuts WhatsApp) ; version sous-titrée sans voix ; carton final 2 s logo seul.

## Droits (promo match)

- Ne pas utiliser l'image de Messi, les maillots ni les logos des fédérations : silhouettes, couleurs et le libellé « ARG – BEN » suffisent.
- Le lien du match collé dans Hive Cinema doit venir d'une diffusion autorisée (diffuseur officiel, chaîne YouTube officielle).
- Indiquer la date et l'heure réelles du coup d'envoi dans la version finale.
