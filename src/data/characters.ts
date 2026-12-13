export interface CharacterPreset {
  id: string;
  uid: string;
  name: string;
  franchise: string;
  author: string;
  accentColor: string;
  avatarUrl: string;
  embedUrl: string;
  sketchfabUrl: string;
}

function makeSketchfabEmbedUrl(uid: string): string {
  return `https://sketchfab.com/models/${uid}/embed?autostart=1&transparent=1&ui_controls=0&ui_infos=0&ui_stop=0&ui_watermark=0&ui_hint=0&ui_ar=0&ui_help=0&ui_settings=0&ui_vr=0&ui_fullscreen=0&ui_annotations=0&dnt=1`;
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'rimuru',
    uid: '612ff2c805114744b66d3c29c7942371',
    name: 'Rimuru Tempest',
    franchise: 'Moi, quand je me réincarne en Slime',
    author: 'tommdraws',
    accentColor: '#38BDF8',
    avatarUrl:
      'https://media.sketchfab.com/models/612ff2c805114744b66d3c29c7942371/thumbnails/91aea67df67b47e7ad1b1ded82d3d6ff/e287679c43c1435298f71ecb499a995e.jpeg',
    embedUrl: makeSketchfabEmbedUrl('612ff2c805114744b66d3c29c7942371'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/rimuru-slime-612ff2c805114744b66d3c29c7942371',
  },
  {
    id: 'pochita',
    uid: '91023b6e85b4463eacad786496c233a0',
    name: 'Pochita',
    franchise: 'Chainsaw Man',
    author: 'ARKON MAREK',
    accentColor: '#FB923C',
    avatarUrl:
      'https://media.sketchfab.com/models/91023b6e85b4463eacad786496c233a0/thumbnails/62e60bd97b8e49fa935c80823e34f01a/74f1ab81aea2407b9c45c24bc440373c.jpeg',
    embedUrl: makeSketchfabEmbedUrl('91023b6e85b4463eacad786496c233a0'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/pochita-91023b6e85b4463eacad786496c233a0',
  },
  {
    id: 'pikachu',
    uid: '273766237c614ab1bbaf094c9fc72a3e',
    name: 'Pikachu',
    franchise: 'Pokémon',
    author: 'HarrisonHag1',
    accentColor: '#FACC15',
    avatarUrl:
      'https://media.sketchfab.com/models/273766237c614ab1bbaf094c9fc72a3e/thumbnails/b631748528744871af2d454d336f4fe8/819795e6a7e5472f8aa11c34916ca3f1.jpeg',
    embedUrl: makeSketchfabEmbedUrl('273766237c614ab1bbaf094c9fc72a3e'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/pikachu-273766237c614ab1bbaf094c9fc72a3e',
  },
  {
    id: 'totoro',
    uid: 'cb8e95b3cbc041cf967360432512a986',
    name: 'Totoro',
    franchise: 'Mon voisin Totoro',
    author: 'cgart.com',
    accentColor: '#94A3B8',
    avatarUrl:
      'https://media.sketchfab.com/models/cb8e95b3cbc041cf967360432512a986/thumbnails/5bbddc44b2db4067b3b2b9b5a271a07b/80c033c7e5eb42ccb2537435ff7e4b4.jpeg',
    embedUrl: makeSketchfabEmbedUrl('cb8e95b3cbc041cf967360432512a986'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/totoros-cb8e95b3cbc041cf967360432512a986',
  },
  {
    id: 'luffy',
    uid: '34f85d8affee46909ad7c5baebcd8aa7',
    name: 'Monkey D. Luffy',
    franchise: 'One Piece',
    author: 'Tigerar1',
    accentColor: '#EF4444',
    avatarUrl:
      'https://media.sketchfab.com/models/34f85d8affee46909ad7c5baebcd8aa7/thumbnails/d4efef6a718e496f999dee82c1e7ceb3/f7f1cc8c07f74b88a8d0b8b2a54ee6b8.jpeg',
    embedUrl: makeSketchfabEmbedUrl('34f85d8affee46909ad7c5baebcd8aa7'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/monkey-d-luffy-34f85d8affee46909ad7c5baebcd8aa7',
  },
  {
    id: 'gojo',
    uid: '40df4edf1b624b0b97da097e9b5b85c5',
    name: 'Satoru Gojo',
    franchise: 'Jujutsu Kaisen',
    author: 'K-',
    accentColor: '#60A5FA',
    avatarUrl:
      'https://media.sketchfab.com/models/40df4edf1b624b0b97da097e9b5b85c5/thumbnails/37ac6bf008724f3b98ada7c1fd1d6ca9/023445868b7c4c7fbf31e4338ecb6840.jpeg',
    embedUrl: makeSketchfabEmbedUrl('40df4edf1b624b0b97da097e9b5b85c5'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/gojo-wip-40df4edf1b624b0b97da097e9b5b85c5',
  },
  {
    id: 'naruto',
    uid: 'ea2e5dff481243b9973f2bb34a384031',
    name: 'Naruto Uzumaki',
    franchise: 'Naruto Shippuden',
    author: '3D Resource',
    accentColor: '#F97316',
    avatarUrl:
      'https://media.sketchfab.com/models/ea2e5dff481243b9973f2bb34a384031/thumbnails/a88ac0cfe7c04cb5b60d98bebec48d84/e3ff7e44f53f49648a1b76bc46b60a51.jpeg',
    embedUrl: makeSketchfabEmbedUrl('ea2e5dff481243b9973f2bb34a384031'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/naruto-shippuden-naruto-ea2e5dff481243b9973f2bb34a384031',
  },
  {
    id: 'stitch',
    uid: '7b9c8b1b126440a2a090fd7f9429bcac',
    name: 'Stitch',
    franchise: 'Lilo & Stitch',
    author: 'electronicfox',
    accentColor: '#3B82F6',
    avatarUrl:
      'https://media.sketchfab.com/models/7b9c8b1b126440a2a090fd7f9429bcac/thumbnails/77365686396744dbbe6f852e52c74c2f/64e583cef7fd44dbade3322748c32d84.jpeg',
    embedUrl: makeSketchfabEmbedUrl('7b9c8b1b126440a2a090fd7f9429bcac'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/stitch-7b9c8b1b126440a2a090fd7f9429bcac',
  },
  {
    id: 'baymax',
    uid: 'a6dab787e9094c348cd5ba77e8627b03',
    name: 'Baymax',
    franchise: 'Les Nouveaux Héros',
    author: 'Takoyakixote',
    accentColor: '#E2E8F0',
    avatarUrl:
      'https://media.sketchfab.com/models/a6dab787e9094c348cd5ba77e8627b03/thumbnails/4cd74f72f1864e648f7113871466c99a/b15bdf6a02374b4ea723585db5cda6e0.jpeg',
    embedUrl: makeSketchfabEmbedUrl('a6dab787e9094c348cd5ba77e8627b03'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/chibi-baymax-a6dab787e9094c348cd5ba77e8627b03',
  },
  {
    id: 'kirby',
    uid: '81926c42e7bf4bbab00b0b38bc08fef8',
    name: 'Kirby',
    franchise: 'Kirby',
    author: 'Nwilly_art',
    accentColor: '#F472B6',
    avatarUrl:
      'https://media.sketchfab.com/models/81926c42e7bf4bbab00b0b38bc08fef8/thumbnails/222e12c3561345ce8b9b4b5b1c1ef84b/ad31a7ac4f86466eb6c407f6bd2046ab.jpeg',
    embedUrl: makeSketchfabEmbedUrl('81926c42e7bf4bbab00b0b38bc08fef8'),
    sketchfabUrl: 'https://sketchfab.com/3d-models/real-kirby-81926c42e7bf4bbab00b0b38bc08fef8',
  },
];

export function resolveCharacterByAvatarUrl(avatarUrl: string | null | undefined): CharacterPreset | null {
  if (!avatarUrl) return null;
  const normalized = avatarUrl.trim().toLowerCase();
  return (
    CHARACTER_PRESETS.find(
      (c) =>
        normalized === c.id ||
        normalized === c.uid ||
        normalized === c.avatarUrl.toLowerCase() ||
        normalized.includes(c.uid) ||
        normalized.endsWith(`/characters/${c.id}.svg`)
    ) ?? null
  );
}

export function resolveCharacterPreset(
  avatarUrl: string | null | undefined,
  fallbackIndex = 0
): CharacterPreset {
  const matched = resolveCharacterByAvatarUrl(avatarUrl);
  if (matched) return matched;
  return CHARACTER_PRESETS[Math.abs(fallbackIndex) % CHARACTER_PRESETS.length];
}
