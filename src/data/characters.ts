export type CharacterCategory =
  | 'Animés & Shōnen'
  | 'Héros & Comics'
  | 'Mascottes & Créatures'
  | 'Robots & Méchas';

export interface CharacterPreset {
  id: string;
  uid: string;
  legacyUid?: string;
  name: string;
  author: string;
  category: CharacterCategory;
  animationCount: number;
  thumbUrl: string;
  avatarUrl: string;
  embedUrl: string;
}

export const CHARACTER_CATEGORIES: ('Tout' | CharacterCategory)[] = [
  'Tout',
  'Animés & Shōnen',
  'Héros & Comics',
  'Mascottes & Créatures',
  'Robots & Méchas',
];

interface RawSketchfabItem {
  id: string;
  uid: string;
  legacyUid?: string;
  name: string;
  author: string;
  category: CharacterCategory;
  animationCount: number;
  thumbUrl: string;
}

export function buildSketchfabEmbedUrl(uid: string): string {
  const params = new URLSearchParams({
    autostart: '1',
    autospin: '0.2',
    transparent: '1',
    ui_controls: '0',
    ui_infos: '0',
    ui_stop: '0',
    ui_inspector: '0',
    ui_watermark: '0',
    ui_watermark_link: '0',
    ui_hint: '0',
    ui_help: '0',
    ui_settings: '0',
    ui_vr: '0',
    ui_fullscreen: '0',
    ui_annotations: '0',
    dnt: '1',
  });
  return `https://sketchfab.com/models/${uid}/embed?${params.toString()}`;
}

const RAW_SKETCHFAB_CHARACTERS: RawSketchfabItem[] = [
  {
    "id": "sf_3d9fb8bd86",
    "uid": "3d9fb8bd86854aa69ee6f69fcbeaca51",
    "legacyUid": "34f85d8affee46909ad7c5baebcd8aa7",
    "name": "Monkey D. Luffy",
    "author": "nitwit.friends",
    "category": "Animés & Shōnen",
    "animationCount": 9,
    "thumbUrl": "https://media.sketchfab.com/models/3d9fb8bd86854aa69ee6f69fcbeaca51/thumbnails/cee8fbd133ce407f80c23cd319f66946/d9860750fe3642d593d3cf74589b35fd.jpeg"
  },
  {
    "id": "sf_61c3c0f2d6",
    "uid": "61c3c0f2d62e4c4f933ee011f95ba97a",
    "legacyUid": "40df4edf1b624b0b97da097e9b5b85c5",
    "name": "Commission rhulanimawila10 Jujutsu kaisen Satoru",
    "author": "Autistic Badass Conceptual Artist",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/61c3c0f2d62e4c4f933ee011f95ba97a/thumbnails/c83fdf34931c471983f75f5f87c73934/4ce393ff141e4afcb77350623946499f.jpeg"
  },
  {
    "id": "sf_c911efac5f",
    "uid": "c911efac5f124c5e8a21957c0a8dfba3",
    "legacyUid": "612ff2c805114744b66d3c29c7942371",
    "name": "Rimuru Tempest",
    "author": "Witsanu Superball",
    "category": "Animés & Shōnen",
    "animationCount": 11,
    "thumbUrl": "https://media.sketchfab.com/models/c911efac5f124c5e8a21957c0a8dfba3/thumbnails/9d1bd0ce88234cacb7c18229d21b430e/97de48af61b648b7b9edca9cd41e6965.jpeg"
  },
  {
    "id": "sf_5d18257529",
    "uid": "5d1825752999421889af2643b65341af",
    "legacyUid": "91023b6e85b4463eacad786496c233a0",
    "name": "Pochita",
    "author": "ZFOU",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/5d1825752999421889af2643b65341af/thumbnails/d38bc8bd888b43d19e98f5370cb012d5/f9356f4ab87847138a3b59768e38d738.jpeg"
  },
  {
    "id": "sf_e18903ef37",
    "uid": "e18903ef372b4be6b4d1935815f21a6f",
    "legacyUid": "ea2e5dff481243b9973f2bb34a384031",
    "name": "Naruto Uzumaki (Running Animation)",
    "author": "Monhoo",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/e18903ef372b4be6b4d1935815f21a6f/thumbnails/8d8c74bd8957437cb5764654e7940003/1732e00e584044628b06d2d294f877b1.jpeg"
  },
  {
    "id": "sf_37c740f674",
    "uid": "37c740f674cd4719a1d1d2970bbe8c30",
    "legacyUid": "273766237c614ab1bbaf094c9fc72a3e",
    "name": "Pikachu",
    "author": "Raghav Gupta",
    "category": "Mascottes & Créatures",
    "animationCount": 4,
    "thumbUrl": "https://media.sketchfab.com/models/37c740f674cd4719a1d1d2970bbe8c30/thumbnails/519c88c7e01c413e8d737361043abc12/ee0712212beb4af99e1b78db1acef3bf.jpeg"
  },
  {
    "id": "sf_669d0b2b8d",
    "uid": "669d0b2b8d2148ce8d4091209876dfca",
    "legacyUid": "81926c42e7bf4bbab00b0b38bc08fef8",
    "name": "Kirby In a Jar",
    "author": "radiergummi",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/669d0b2b8d2148ce8d4091209876dfca/thumbnails/00da20c0d4eb4dadaf9756d2a8efef09/c7efbd88642941ff96d0a952a8f95268.jpeg"
  },
  {
    "id": "sf_ffb11769e0",
    "uid": "ffb11769e03e4a9395416d714ccd66ce",
    "legacyUid": "cb8e95b3cbc041cf967360432512a986",
    "name": "My Neighbor Totoro [Studio Ghibli]",
    "author": "VanillaBurp",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/ffb11769e03e4a9395416d714ccd66ce/thumbnails/a606747f408e40d192be0cf95aa1a198/166c3e8a7fa44149a47f1d4b304424e8.jpeg"
  },
  {
    "id": "sf_05e4fb059f",
    "uid": "05e4fb059f6c4c39b3536dc9b2b5e442",
    "legacyUid": "7b9c8b1b126440a2a090fd7f9429bcac",
    "name": "Stitch",
    "author": "SidewalkNZ",
    "category": "Mascottes & Créatures",
    "animationCount": 50,
    "thumbUrl": "https://media.sketchfab.com/models/05e4fb059f6c4c39b3536dc9b2b5e442/thumbnails/04e3385574574c4394de3051752bb795/d4b0112a49924165abe5ec7211c0c9e5.jpeg"
  },
  {
    "id": "sf_1bed0eab53",
    "uid": "1bed0eab53be4397a1c44e661b74896f",
    "legacyUid": "a6dab787e9094c348cd5ba77e8627b03",
    "name": "BayMax",
    "author": "afaqkhan362",
    "category": "Robots & Méchas",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/1bed0eab53be4397a1c44e661b74896f/thumbnails/829cba36165e4d41808cc6f79610fb58/db4b4af121014273998edb9cfb4170a5.jpeg"
  },
  {
    "id": "sf_83cd05afcc",
    "uid": "83cd05afccc14d0bbd003ec93fe85639",
    "name": "てまり (Temari) from Naruto",
    "author": "赤米 暁  𝓐𝓴𝓲𝓻𝓪",
    "category": "Animés & Shōnen",
    "animationCount": 10,
    "thumbUrl": "https://media.sketchfab.com/models/83cd05afccc14d0bbd003ec93fe85639/thumbnails/826e200a202f47d9b7a2b3adabd44ec9/c4f012312c0e4965ab0bd02acf13a17b.jpeg"
  },
  {
    "id": "sf_b650b60a7b",
    "uid": "b650b60a7bbd4f11b05a435e65116168",
    "name": "Naruto & Sasuke Low Poly + Rig + Texture",
    "author": "ronildo.facanha",
    "category": "Animés & Shōnen",
    "animationCount": 6,
    "thumbUrl": "https://media.sketchfab.com/models/b650b60a7bbd4f11b05a435e65116168/thumbnails/d0515449a8d54337b20127a5af727fca/818042cddcf946689decd5440102f8b8.jpeg"
  },
  {
    "id": "sf_3ed060df9f",
    "uid": "3ed060df9f4a4134963e61f3ca95ee7d",
    "name": "Goku (Rigged & Animated)",
    "author": "Kari",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/3ed060df9f4a4134963e61f3ca95ee7d/thumbnails/55e931b28b654b3a9c66b8e83daaf2d9/775aafc032804fa3a520c790b795dded.jpeg"
  },
  {
    "id": "sf_338ea5a381",
    "uid": "338ea5a381a34210b13d89cfe049c410",
    "name": "Luffy",
    "author": "ᗰOᑎKEY ᗪ. ᒪᑌᖴᖴY",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/338ea5a381a34210b13d89cfe049c410/thumbnails/0ed7587f36a449c4917e7a1a91773a10/dcbd4350d4994fc1bd9f5aa9379ab87f.jpeg"
  },
  {
    "id": "sf_4030630f2e",
    "uid": "4030630f2e6a4fd69456918750a3dd0d",
    "name": "Gol D. Ace",
    "author": "nitwit.friends",
    "category": "Animés & Shōnen",
    "animationCount": 7,
    "thumbUrl": "https://media.sketchfab.com/models/4030630f2e6a4fd69456918750a3dd0d/thumbnails/6295d2b2d0a046e8904caab3dc72eb6f/f7da19bbfec94a03b925ca63989c8e92.jpeg"
  },
  {
    "id": "sf_a1deaf6e00",
    "uid": "a1deaf6e000a41ab85d1f04c7fe06567",
    "name": "Ichigo (PW Seeker)",
    "author": "SilverEchoGames",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/a1deaf6e000a41ab85d1f04c7fe06567/thumbnails/928fa5783a7a4ae3acd017cc0cba5e6d/9ff2aa2e6ba64f64ae8e92aca40d2c15.jpeg"
  },
  {
    "id": "sf_55a7578143",
    "uid": "55a75781432240b7b42ffc788eb28f8f",
    "name": "Ichigo_Kurosaki_Shinigami_Adventures",
    "author": "20062020year",
    "category": "Animés & Shōnen",
    "animationCount": 16,
    "thumbUrl": "https://media.sketchfab.com/models/55a75781432240b7b42ffc788eb28f8f/thumbnails/c211621860e74630907836eba5ff1221/b3b9366a190740eca82172613caafda4.jpeg"
  },
  {
    "id": "sf_8a7ad4b2c4",
    "uid": "8a7ad4b2c4f247fc967a9bf066b53d23",
    "name": "Quincy Ichigo",
    "author": "Witsanu Superball",
    "category": "Animés & Shōnen",
    "animationCount": 20,
    "thumbUrl": "https://media.sketchfab.com/models/8a7ad4b2c4f247fc967a9bf066b53d23/thumbnails/a2028b08d8ee4cdd9fccea1000e61317/e67c662831794bfa873c687e348d91d4.jpeg"
  },
  {
    "id": "sf_dfebaddf7e",
    "uid": "dfebaddf7ec442cc8cf81f561fcb465b",
    "name": "tanjiro kamado demon slayer",
    "author": "K-",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/dfebaddf7ec442cc8cf81f561fcb465b/thumbnails/424f770f62fd4bb3b3abeda7175b0982/47ed0d7d5b754d688606951275f3c98d.jpeg"
  },
  {
    "id": "sf_65d26171f9",
    "uid": "65d26171f9da49399757ad6ce8b935c9",
    "name": "Tanjiro Kamado",
    "author": "Autistic Badass Conceptual Artist",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/65d26171f9da49399757ad6ce8b935c9/thumbnails/275dd2179dde4ecfafe3999e4ab0d789/eb5022a37ccc4a54b3c7e7eb85fec223.jpeg"
  },
  {
    "id": "sf_7b69fee69b",
    "uid": "7b69fee69bfc4351bb79625ffe128e29",
    "name": "Animation Titan Eren Jaeger Attack on Titan",
    "author": "Detmant",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/7b69fee69bfc4351bb79625ffe128e29/thumbnails/8d4bcb03758345879ff51d0bdc8b9539/917267a0f7d84c8e9bc2db7ea867fa04.jpeg"
  },
  {
    "id": "sf_4b2b36889d",
    "uid": "4b2b36889d834382b377d4dd02e7212e",
    "name": "Killua",
    "author": "Simon Eberl",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/4b2b36889d834382b377d4dd02e7212e/thumbnails/c82c286ac60449a49839d258e601db99/971361e09a854041aab6975a62639f49.jpeg"
  },
  {
    "id": "sf_815389a67c",
    "uid": "815389a67c1e49808400b0b86a7ea17f",
    "name": "[Etrian Odyssey 3] Monk",
    "author": "Chavafei",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/815389a67c1e49808400b0b86a7ea17f/thumbnails/7318b7dda1df4c9abfb45876257c6719/a74353a723d14cfd8eb94e9b264e6cc6.jpeg"
  },
  {
    "id": "sf_5092e20e84",
    "uid": "5092e20e84754029ab1c49848a007639",
    "name": "GIRL CARTOON CYBER BY Oscar Creativo",
    "author": "OSCAR CREATIVO",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/5092e20e84754029ab1c49848a007639/thumbnails/f96593baf08240cb932ca3226901b253/400517ae7abd4c549942147381fa1f0d.jpeg"
  },
  {
    "id": "sf_216ade7854",
    "uid": "216ade78547a483fa055b15dae0c4ab0",
    "name": "Elaina - The Witch's Journey(SummerWhiteDress)",
    "author": "ScarletJadeDream",
    "category": "Animés & Shōnen",
    "animationCount": 2,
    "thumbUrl": "https://media.sketchfab.com/models/216ade78547a483fa055b15dae0c4ab0/thumbnails/40a79192c48f43e69463b9120d94974a/c1351b2bec7948dda73bfa65ac1c9bf9.jpeg"
  },
  {
    "id": "sf_5058601835",
    "uid": "505860183544421a898c132d09dcd2b7",
    "name": "Naruto Walking 3D Animation by SG Studio",
    "author": "Nytherix",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/505860183544421a898c132d09dcd2b7/thumbnails/b064e3d22b3f41cc855da6db7f231d9c/52714b9979d64058a9de8d2b9034ac1b.jpeg"
  },
  {
    "id": "sf_17d64b7e3b",
    "uid": "17d64b7e3ba847caa3645d083b0207a9",
    "name": "Rida sidi ben ali Naruto ninja Run",
    "author": "Rida.Sidi.Ben.Ali",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/17d64b7e3ba847caa3645d083b0207a9/thumbnails/617ff24a87cf46e3bd9c863f0a081e4a/136aebf1637644bf9512828e5d5e069e.jpeg"
  },
  {
    "id": "sf_533adf71b6",
    "uid": "533adf71b6d546d094b1d5481f12b578",
    "name": "Roronoa Zoro (Post timeskip)",
    "author": "Cyrone™",
    "category": "Animés & Shōnen",
    "animationCount": 86,
    "thumbUrl": "https://media.sketchfab.com/models/533adf71b6d546d094b1d5481f12b578/thumbnails/ff391b9952d147a7b908ea7e6aca9e86/14b61c4b4622420d83e2848953f63104.jpeg"
  },
  {
    "id": "sf_0717a870f5",
    "uid": "0717a870f54249f787f09fea928d8baf",
    "name": "Roronoa Zoro (Post timeskip)",
    "author": "Cyrone™",
    "category": "Animés & Shōnen",
    "animationCount": 31,
    "thumbUrl": "https://media.sketchfab.com/models/0717a870f54249f787f09fea928d8baf/thumbnails/f053cc90bfc5491c9bfb7c970d48a08f/3240e960b638442894d912ca9b0fd299.jpeg"
  },
  {
    "id": "sf_b27280cc38",
    "uid": "b27280cc388c467c947592445f2329e7",
    "name": "Kid Buu",
    "author": "Igli Faslija",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/b27280cc388c467c947592445f2329e7/thumbnails/81afcdee3a5147fc8ed1fe2eb676d357/71f3e5f2619d49fd9f92516c624af078.jpeg"
  },
  {
    "id": "sf_5389895f26",
    "uid": "5389895f26414403b7516397867155f0",
    "name": "Kid Bu Walk",
    "author": "sander-ndreca",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/5389895f26414403b7516397867155f0/thumbnails/6dd4b3cfac0941fdab0cdc1accc90a55/640x360.jpeg"
  },
  {
    "id": "sf_3ae23ef22b",
    "uid": "3ae23ef22be841cbad23ec6d1a4c94c9",
    "name": "Nezuko Kamado— (Standing Idle)",
    "author": "ᗰOᑎKEY ᗪ. ᒪᑌᖴᖴY",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/3ae23ef22be841cbad23ec6d1a4c94c9/thumbnails/60d1c89b7cda48d19d654fd8b7908336/b2bde60548f449a5981122b54c52710c.jpeg"
  },
  {
    "id": "sf_0f4029ba80",
    "uid": "0f4029ba805c4751933bba24dc72dd24",
    "name": "Shiteyanyo - Hatsune Miku",
    "author": "Seafoam",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/0f4029ba805c4751933bba24dc72dd24/thumbnails/e4ae9150dac44a2483aa7d61a57c9c04/1a2c7b58b4f54446824385b024ddfcb5.jpeg"
  },
  {
    "id": "sf_3e25df90d0",
    "uid": "3e25df90d0b64cac93d7a6b8335ee2b1",
    "name": "Hatsune Miku LBX ver (Yuki custom & redesign)",
    "author": "Yuki",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/3e25df90d0b64cac93d7a6b8335ee2b1/thumbnails/cd94bc3f68404354ad89a108e1c5fc6d/e3fedc7a829c440db04d5a7880ed9365.jpeg"
  },
  {
    "id": "sf_716ce44590",
    "uid": "716ce44590ab4077be93708a01a0634a",
    "name": "Eren Jeager 3d Model (give credits pslpslpsl)",
    "author": "hmanasure",
    "category": "Animés & Shōnen",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/716ce44590ab4077be93708a01a0634a/thumbnails/818afabd1a934d4794179f21d1d7d905/cc16a42896d84ee0be8c4011f40b1e27.jpeg"
  },
  {
    "id": "sf_0fa766b60f",
    "uid": "0fa766b60f8b4d7db3eb75bb51fcc918",
    "name": "Chainsaw Man",
    "author": "korbenhall",
    "category": "Animés & Shōnen",
    "animationCount": 7,
    "thumbUrl": "https://media.sketchfab.com/models/0fa766b60f8b4d7db3eb75bb51fcc918/thumbnails/d059d7b5f7c0479eb5ac3e44c54d2680/ad4f3eae731d460f81e812928a07cb5f.jpeg"
  },
  {
    "id": "sf_fd9385343d",
    "uid": "fd9385343d14477a979d0269b3015e1e",
    "name": "The Amazing Spider Man 2 Rigged Model",
    "author": "Sherlock_Holmy221",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/fd9385343d14477a979d0269b3015e1e/thumbnails/83970e1c173e434a952a6220756e15e3/d1807a07e81d47bcab5715310fce3ac1.jpeg"
  },
  {
    "id": "sf_856e7d72d2",
    "uid": "856e7d72d2bf41e1af32a4d7b1456daf",
    "name": "Cage Spider",
    "author": "SpatialNeglect",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/856e7d72d2bf41e1af32a4d7b1456daf/thumbnails/9120cab8e52a4ab88967ab7fbd48c0cd/e9194ee6ba1e4f16a32714787500fdd2.jpeg"
  },
  {
    "id": "sf_d4dcc913d1",
    "uid": "d4dcc913d1ac4982a44573acdf138c55",
    "name": "Spider-Man | Fortnite Chapter 2 Season 1 BP Skin",
    "author": "SketchSupreme",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/d4dcc913d1ac4982a44573acdf138c55/thumbnails/55f0a43b88974c03a78b82bbf59ab801/f6b50689eb154738946e0a28fe387326.jpeg"
  },
  {
    "id": "sf_8420acb523",
    "uid": "8420acb5236e4da68f53fc691997f1cc",
    "name": "Catwoman",
    "author": "DshGames",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/8420acb5236e4da68f53fc691997f1cc/thumbnails/55d92a4e2fe74c1bb8875e9209bb9b0a/6fcc1056a1524efbb7498555955fa3b9.jpeg"
  },
  {
    "id": "sf_b76ed38daf",
    "uid": "b76ed38dafec4f84ac1f48d4a17243eb",
    "name": "Venom | Marvel Rivals",
    "author": "King_45",
    "category": "Héros & Comics",
    "animationCount": 190,
    "thumbUrl": "https://media.sketchfab.com/models/b76ed38dafec4f84ac1f48d4a17243eb/thumbnails/7f85739e397343bca967ecd3c57cbdea/fcf96f755f2c40b5bb6dbca3eb8f4a61.jpeg"
  },
  {
    "id": "sf_34e52222bd",
    "uid": "34e52222bd5c4d78af6e0bf2936caed5",
    "name": "Iron Man | Fortnite BP Skin | Fortnite X Marvel",
    "author": "SketchSupreme",
    "category": "Héros & Comics",
    "animationCount": 8,
    "thumbUrl": "https://media.sketchfab.com/models/34e52222bd5c4d78af6e0bf2936caed5/thumbnails/8244d185f04c4e1ca1e5f5078a6f1ca2/471a9f36777248d5849aa7b507ef598e.jpeg"
  },
  {
    "id": "sf_7686cfc26b",
    "uid": "7686cfc26b68477cb64d33a467c9f9bf",
    "name": "Iron-Man Mark 85 | Nano-Tech Arc Reactor | Free",
    "author": "9A Films / Nihar Arora",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/7686cfc26b68477cb64d33a467c9f9bf/thumbnails/4c299929ad2e43c6b0bc9f1baee25e4b/d6b0dc5cd4174094907f5c174daa7545.jpeg"
  },
  {
    "id": "sf_31662c5ba7",
    "uid": "31662c5ba7f54b66974780f0466124a7",
    "name": "Proletheus (animated character)",
    "author": "Jungle Jim",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/31662c5ba7f54b66974780f0466124a7/thumbnails/40ca474b47dc4346a4403cbee0de72b9/622c753973204e42a6eee8e1e049ab76.jpeg"
  },
  {
    "id": "sf_58a0d7b89e",
    "uid": "58a0d7b89e5e4281af89dec7c07e11af",
    "name": "LADY DEADPOOL FREE 3D BY Oscar Creativo",
    "author": "OSCAR CREATIVO",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/58a0d7b89e5e4281af89dec7c07e11af/thumbnails/b97c362892224f49be253546249fae1b/098dca5ba1cd47f29091f61ff53423aa.jpeg"
  },
  {
    "id": "sf_9566cf9c9c",
    "uid": "9566cf9c9c3a4bac85e74ca7ac2e746d",
    "name": "Lady deadpool",
    "author": "Asiri_Cg",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/9566cf9c9c3a4bac85e74ca7ac2e746d/thumbnails/08d939422a8943aba75330140f3899cc/6191e57a6c334a5b8ff53c39abbff97f.jpeg"
  },
  {
    "id": "sf_c23cead36d",
    "uid": "c23cead36d9349988a4981b92eabf208",
    "name": "Sonic-HD",
    "author": "alexandelyt",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/c23cead36d9349988a4981b92eabf208/thumbnails/d88eda5073d44a4d97c0beb6fa60676f/206f9eee80df4b9cbc5cd2563f7a8a91.jpeg"
  },
  {
    "id": "sf_d6d71193ea",
    "uid": "d6d71193eaf7498e81d84ec10eb2b576",
    "name": "Ugandan Knuckles",
    "author": "wardd",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/d6d71193eaf7498e81d84ec10eb2b576/thumbnails/6b218f335404475b95a7a759e4cc5d8f/cd8da2a981454c6aacdcac1d89291114.jpeg"
  },
  {
    "id": "sf_999eb44bcc",
    "uid": "999eb44bcc2c4fd28f426eb3056d1405",
    "name": "Classic Sonic HD+FULL RIGGED",
    "author": "Electrogamer777",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/999eb44bcc2c4fd28f426eb3056d1405/thumbnails/65e565de17d74656af4b1e5697ce3e0a/720x405.jpeg"
  },
  {
    "id": "sf_d40d0bfbbc",
    "uid": "d40d0bfbbc904ed88d85a9d25d0502a4",
    "name": "Luma - Super Mario Galaxy Fan Art",
    "author": "Caio Stange",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/d40d0bfbbc904ed88d85a9d25d0502a4/thumbnails/f8160eff050047f4b9ce4ff81bcfb42e/fb120edca0ea4f70ab2783611a2815a2.jpeg"
  },
  {
    "id": "sf_ce8425ea1c",
    "uid": "ce8425ea1cfb40e492906bb62d970969",
    "name": "Fairy | The Legend of Zelda: BOTW",
    "author": "Lumhax",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/ce8425ea1cfb40e492906bb62d970969/thumbnails/02eca2e2d55c4aaf91278d62dcd1d51f/bc5e4c5d8aa74d2dadb3dd52a9c03857.jpeg"
  },
  {
    "id": "sf_672d106635",
    "uid": "672d106635084ed7beed94128d0d7ae2",
    "name": "Riamu Yumemi (THE iDOLM@STER)",
    "author": "chained_tan",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/672d106635084ed7beed94128d0d7ae2/thumbnails/28c52f6d75a547c581a6c16962c54975/8cb4a226a71e495882f15744211e5637.jpeg"
  },
  {
    "id": "sf_afc0941d31",
    "uid": "afc0941d31b746adb18baaf243d12fb1",
    "name": "Midoriya Rigged (HatchXR)",
    "author": "nitwit.friends",
    "category": "Héros & Comics",
    "animationCount": 12,
    "thumbUrl": "https://media.sketchfab.com/models/afc0941d31b746adb18baaf243d12fb1/thumbnails/c40dcdbb907346f4a6d381acc7dfa624/5c9825443ae24e24932954e31f02f963.jpeg"
  },
  {
    "id": "sf_ceb2f89d93",
    "uid": "ceb2f89d935248109322daf33aebc7b7",
    "name": "Deadpool Cartoon Style",
    "author": "Hallebarde",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/ceb2f89d935248109322daf33aebc7b7/thumbnails/2fc9da329a57445386cca19dd0cb160b/4401db9c5b6e414080e0a23a1e7587ab.jpeg"
  },
  {
    "id": "sf_7acad31236",
    "uid": "7acad31236674c7ca1f813bd71b6bbfb",
    "name": "Lady Deadpool - Superhero",
    "author": "Furniture Supply",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/7acad31236674c7ca1f813bd71b6bbfb/thumbnails/cefb2d0ca9dc474086e0aeec0d0b8b5d/f399d53cf9f940819373f9a1f1c167b0.jpeg"
  },
  {
    "id": "sf_ef75d04c0a",
    "uid": "ef75d04c0a42413692a5b59f938428b7",
    "name": "Marin Kitagawa from Dress up Darling",
    "author": "Lappy",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/ef75d04c0a42413692a5b59f938428b7/thumbnails/1936b0e71a7248288511187ceb3a0294/0d7d6d7dce7443cca72239e82666b0b3.jpeg"
  },
  {
    "id": "sf_3fa82b4978",
    "uid": "3fa82b4978de454789fd705ecbbc214c",
    "name": "Marin the Robot Shark (Low poly)",
    "author": "TWISTED Y",
    "category": "Héros & Comics",
    "animationCount": 5,
    "thumbUrl": "https://media.sketchfab.com/models/3fa82b4978de454789fd705ecbbc214c/thumbnails/057fc9680630477da3010f196818e58b/dc45a2594a79478cbf47bab6cc91db66.jpeg"
  },
  {
    "id": "sf_1c8c79a9a4",
    "uid": "1c8c79a9a46a4cc7bcf410ae3ac69a4b",
    "name": "Link From OOT: Smash Bros Interpretation",
    "author": "totidoki",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/1c8c79a9a46a4cc7bcf410ae3ac69a4b/thumbnails/2bb4c4be12894071996a17ad47fb9c37/40ab0890882d49df9c492e7003442a7d.jpeg"
  },
  {
    "id": "sf_9e593c4a28",
    "uid": "9e593c4a28694af89817c261c9cadf5d",
    "name": "Makar from Wind Waker - The Legend Of Zelda",
    "author": "Jaspreet Singh",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/9e593c4a28694af89817c261c9cadf5d/thumbnails/273deff2ef494f5cbc9269303d61cdef/07c3abfb9f5141e28a413a4c5ccd4cdf.jpeg"
  },
  {
    "id": "sf_ce17a42d97",
    "uid": "ce17a42d97c14fe39b898011b4d21589",
    "name": "Captain America",
    "author": "MAXDESIGN-3D",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/ce17a42d97c14fe39b898011b4d21589/thumbnails/85d23fbc58af4b4c9fc064f4eeba0deb/4b516ccbdbc74a7bbb9968c1ca18839c.jpeg"
  },
  {
    "id": "sf_5bf43af919",
    "uid": "5bf43af9198f46318d96e23587338913",
    "name": "Captain America",
    "author": "alexseagle2004",
    "category": "Héros & Comics",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/5bf43af9198f46318d96e23587338913/thumbnails/a7ac3cd5783244ada4355f3718e70b19/241eaff5ac3c4a4ca04f2632617b4d20.jpeg"
  },
  {
    "id": "sf_9c3a038275",
    "uid": "9c3a038275034c82942c99204bf128dc",
    "name": "Thor | Marvel Rivals",
    "author": "King_45",
    "category": "Héros & Comics",
    "animationCount": 10,
    "thumbUrl": "https://media.sketchfab.com/models/9c3a038275034c82942c99204bf128dc/thumbnails/6ce19670e6ae48d89d79b6aad159da94/8f10c610684a4fdeba541497908cd085.jpeg"
  },
  {
    "id": "sf_37fdd54adb",
    "uid": "37fdd54adb234339befa45cd6308252d",
    "name": "Mimikkyu Pokemon!",
    "author": "Lizzy Koopa",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/37fdd54adb234339befa45cd6308252d/thumbnails/5abf91b9fe334984bc11d29123fdd915/0c8f208e06cb4777afd0594084c9dff8.jpeg"
  },
  {
    "id": "sf_4abf0b1059",
    "uid": "4abf0b10596544e7bed789c58f809897",
    "name": "Pika",
    "author": "virums",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/4abf0b10596544e7bed789c58f809897/thumbnails/f7eb60d8122c4d1db8485b63b94c6bb8/9148720d3a7b4fc8bbe36b59e6c45b71.jpeg"
  },
  {
    "id": "sf_2ddcfe9520",
    "uid": "2ddcfe9520574fe9a130eda2bb8a20a5",
    "name": "Hilda_Regular_00",
    "author": "Pixartist",
    "category": "Mascottes & Créatures",
    "animationCount": 39,
    "thumbUrl": "https://media.sketchfab.com/models/2ddcfe9520574fe9a130eda2bb8a20a5/thumbnails/4433967a2ff140ce8f25ab7555428f56/3d3939c35f844673b46c1ad5571e0fb6.jpeg"
  },
  {
    "id": "sf_5478ddd14b",
    "uid": "5478ddd14bf044e59e02bda57ec46edb",
    "name": "Mei",
    "author": "cgart.com",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/5478ddd14bf044e59e02bda57ec46edb/thumbnails/3c82f5594ea445589147554dc5a7e85e/60a23082f79e4e53a10268123cb55bf5.jpeg"
  },
  {
    "id": "sf_bcdea5e7e4",
    "uid": "bcdea5e7e4e74a4a9be2c39590c8dadf",
    "name": "Hello Kitty",
    "author": "Spark Games",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/bcdea5e7e4e74a4a9be2c39590c8dadf/thumbnails/0b92edf1bfaf4e96a30cf8360f32a979/6e04f6136cd54637ac7c16e137d1e35a.jpeg"
  },
  {
    "id": "sf_62cc3ea9db",
    "uid": "62cc3ea9db7749a29a5dc4fcf48598b4",
    "name": "SSRBs_2.0_Hololive",
    "author": "Armored Interactive",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/62cc3ea9db7749a29a5dc4fcf48598b4/thumbnails/af4a393d7e644d789a00f176407e4c25/f443db2cfac546668eb1eabb8285f03c.jpeg"
  },
  {
    "id": "sf_6b5b90dc52",
    "uid": "6b5b90dc52ae4933a103d0a71777ecbd",
    "name": "Poddy M1 - Stylized Floating Robot - Posed",
    "author": "Exmoor beast",
    "category": "Mascottes & Créatures",
    "animationCount": 6,
    "thumbUrl": "https://media.sketchfab.com/models/6b5b90dc52ae4933a103d0a71777ecbd/thumbnails/3a2536b39a64425f9eee93afbb2a8677/b482528bef11407884ffe9cfc4a06bbf.jpeg"
  },
  {
    "id": "sf_7b493d23a7",
    "uid": "7b493d23a7d941639b92cb162c175611",
    "name": "Squidward (Spongebob)",
    "author": "Yanez Designs",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/7b493d23a7d941639b92cb162c175611/thumbnails/cab5fc286849472783c53a3916d66692/f35652cf3f6d458eb47247cb7d657604.jpeg"
  },
  {
    "id": "sf_48bc8882ae",
    "uid": "48bc8882ae714099ac33e2d372e2024d",
    "name": "Spongebob : Bikini City",
    "author": "jossbdn",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/48bc8882ae714099ac33e2d372e2024d/thumbnails/a26c29601a08439e944b766a0566f242/37e570d14f4f4318bdb2e4d5ded56915.jpeg"
  },
  {
    "id": "sf_eae87f26bf",
    "uid": "eae87f26bfd24417ab2eff4e4ee09d08",
    "name": "Chibi Charmander",
    "author": "ThadeuJ",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/eae87f26bfd24417ab2eff4e4ee09d08/thumbnails/c6f12974c1d747bfba4831cc99f19fa5/d89653dcc1f741649623acdd4f446302.jpeg"
  },
  {
    "id": "sf_831941677d",
    "uid": "831941677d554cc997c50b707b2dd1c4",
    "name": "0007 Squirtle 3D",
    "author": "anak3d",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/831941677d554cc997c50b707b2dd1c4/thumbnails/256c487694ec4140bbfaac7ebde74774/2cd57371a642468ba9bcfc82679aa39e.jpeg"
  },
  {
    "id": "sf_7deb2ee3b4",
    "uid": "7deb2ee3b4da42769c2578e5d761a73c",
    "name": "Rigged Anime Girl [Outfits + Facial Expressions]",
    "author": "murilo.kleine",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/7deb2ee3b4da42769c2578e5d761a73c/thumbnails/852a14f211de4a36b174e2d1b6514d94/b30318696449461c9aa218f591a97f98.jpeg"
  },
  {
    "id": "sf_6dbe3e3dc6",
    "uid": "6dbe3e3dc6704a36bb3acef80b0bc5e4",
    "name": "Mint Swimsuit Animated- Neverness To Everness",
    "author": "Jun Hungry",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/6dbe3e3dc6704a36bb3acef80b0bc5e4/thumbnails/bc4cda79ead44d1b82b9386efdba3f7d/d2ef266ca49d4365b9c43cc734ac25fa.jpeg"
  },
  {
    "id": "sf_df14ec7476",
    "uid": "df14ec74767c4598920132758dab8a49",
    "name": "Cute Dragon",
    "author": "shakiller",
    "category": "Mascottes & Créatures",
    "animationCount": 1,
    "thumbUrl": "https://media.sketchfab.com/models/df14ec74767c4598920132758dab8a49/thumbnails/968da7ae846a42f99e71905f1d5db809/0dae1417dd71497a97d98494a5985fcc.jpeg"
  }
];

export const CHARACTER_PRESETS: CharacterPreset[] = RAW_SKETCHFAB_CHARACTERS.map((item) => ({
  ...item,
  avatarUrl: item.thumbUrl,
  embedUrl: buildSketchfabEmbedUrl(item.uid),
}));

const LEGACY_CHAR_ID_TO_UID: Record<string, string> = {
  rimuru: 'c911efac5f124c5e8a21957c0a8dfba3',
  pochita: '5d1825752999421889af2643b65341af',
  pikachu: '37c740f674cd4719a1d1d2970bbe8c30',
  totoro: 'ffb11769e03e4a9395416d714ccd66ce',
  luffy: '3d9fb8bd86854aa69ee6f69fcbeaca51',
  gojo: '61c3c0f2d62e4c4f933ee011f95ba97a',
  naruto: 'e18903ef372b4be6b4d1935815f21a6f',
  stitch: '05e4fb059f6c4c39b3536dc9b2b5e442',
  baymax: '1bed0eab53be4397a1c44e661b74896f',
  kirby: '669d0b2b8d2148ce8d4091209876dfca',
};

export function resolveCharacterByAvatarUrl(avatarUrl: string | null | undefined): CharacterPreset | undefined {
  if (!avatarUrl) return undefined;
  const trimmed = avatarUrl.trim();
  const charId = trimmed.startsWith('char://') ? trimmed.slice(7) : null;
  const mappedUid = charId ? LEGACY_CHAR_ID_TO_UID[charId] : undefined;
  const preset = CHARACTER_PRESETS.find(
    (c) =>
      c.avatarUrl === trimmed ||
      c.thumbUrl === trimmed ||
      c.uid === trimmed ||
      c.legacyUid === trimmed ||
      c.id === trimmed ||
      (charId !== null && (c.id === charId || c.uid === charId)) ||
      (mappedUid !== undefined && c.uid === mappedUid) ||
      trimmed.includes(c.uid) ||
      (c.legacyUid ? trimmed.includes(c.legacyUid) : false)
  );
  if (preset) return preset;

  const sfMatch = trimmed.match(/media\.sketchfab\.com\/models\/([a-f0-9]{32})\//i);
  if (sfMatch?.[1]) {
    const uid = sfMatch[1];
    return {
      id: `sf_${uid.slice(0, 10)}`,
      uid,
      name: 'Personnage 3D',
      author: 'Sketchfab',
      category: 'Animés & Shōnen',
      animationCount: 1,
      thumbUrl: trimmed,
      avatarUrl: trimmed,
      embedUrl: buildSketchfabEmbedUrl(uid),
    };
  }
  return undefined;
}

export function resolveCharacterPreset(
  avatarUrl: string | null | undefined,
  fallbackIndex = 0
): CharacterPreset {
  return (
    resolveCharacterByAvatarUrl(avatarUrl) ??
    CHARACTER_PRESETS[Math.abs(fallbackIndex) % CHARACTER_PRESETS.length]
  );
}

export async function searchFreeSketchfabCharacters(
  query: string
): Promise<CharacterPreset[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const url = `https://api.sketchfab.com/v3/search?type=models&q=${encodeURIComponent(
      q
    )}&downloadable=true&animated=true&sort_by=-likeCount&count=24`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: {
        uid: string;
        name?: string;
        isRestricted?: boolean;
        animationCount?: number;
        user?: { displayName?: string; username?: string };
        thumbnails?: { images?: { url: string; width: number }[] };
      }[];
    };
    const out: CharacterPreset[] = [];
    for (const m of data.results || []) {
      if (!m.uid || m.isRestricted || !m.name) continue;
      const imgs = [...(m.thumbnails?.images || [])].sort((a, b) => b.width - a.width);
      const thumb = imgs.find((i) => i.width >= 256 && i.width <= 720)?.url || imgs[0]?.url;
      if (!thumb) continue;
      out.push({
        id: `sf_${m.uid.slice(0, 10)}`,
        uid: m.uid,
        name: m.name.replace(/\s+/g, ' ').trim(),
        author: m.user?.displayName || m.user?.username || 'Sketchfab',
        category: 'Animés & Shōnen',
        animationCount: m.animationCount || 1,
        thumbUrl: thumb,
        avatarUrl: thumb,
        embedUrl: buildSketchfabEmbedUrl(m.uid),
      });
    }
    return out;
  } catch {
    return [];
  }
}
