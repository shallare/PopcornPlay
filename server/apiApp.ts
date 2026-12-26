import express from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import { AccessToken } from 'livekit-server-sdk';
import nodemailer from 'nodemailer';
import { resolveAnimeEpisode, searchAnimeSama } from './animeSama.js';
import {
  fetchWithSafeRedirects,
  resolveAutoFlixStream,
  rewriteHlsPlaylist,
  sanitizeHeaderUrl,
  searchAutoFlix,
  stripTinyPngPrefix,
  validateAutoFlixUrl,
} from './autoflix.js';
import {
  isAllowedSubtitleHost,
  resolveFreeFlixStream,
  srtToWebVtt,
} from './freeflix.js';
import {
  R2_MAX_UPLOAD_BYTES,
  buildR2PlaybackUrl,
  buildR2VideoKey,
  getR2Config,
  getR2Diagnostics,
  isValidR2VideoKey,
  presignR2Url,
  resolveAllowedVideoFormat,
} from './r2.js';
import {
  MAX_CACHE_ENTRIES,
  checkRateLimit,
  cleanEnvVal,
  escapeHtml,
  isPrivateIpAddress,
  pruneCache,
  type CacheEntry,
} from './security.js';

if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile();
  } catch {
    // .env optional if variables are provided by the host environment
  }
}

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w342';
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w1280';

const SAMPLE_STREAMS = [
  'https://download.blender.org/durian/trailer/sintel_trailer-1080p.mp4',
  'https://download.blender.org/durian/trailer/sintel_trailer-720p.mp4',
  'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
  'https://archive.org/download/ElephantsDream/ed_hd.mp4',
  'https://archive.org/download/Sintel/sintel-2048-surround_512kb.mp4',
  'https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4',
];

const ACCENT_PALETTE = ['#F4B13B', '#3B82F6', '#E0745E', '#10B981', '#F59E0B', '#EF4444'];

const GENRE_MAP_FR: Record<number, string> = {
  28: 'Action',
  12: 'Aventure & Fantastique',
  16: 'Animation',
  35: 'Comédie',
  80: 'Crime & Enquêtes',
  99: 'Documentaire',
  18: 'Drame',
  10751: 'Famille',
  14: 'Aventure & Fantastique',
  36: 'Inspiration Historique',
  27: 'Horreur',
  10402: 'Musique',
  9648: 'Thriller & Mystère',
  10749: 'Romance',
  878: 'Science-Fiction',
  53: 'Thriller & Mystère',
  10752: 'Inspiration Historique',
  37: 'Western',
  10759: 'Action',
  10765: 'Science-Fiction',
  10768: 'Inspiration Historique',
};

const GENRE_MAP_EN: Record<number, string> = {
  28: 'Action',
  12: 'Aventure & Fantastique',
  16: 'Animation',
  35: 'Comédie',
  80: 'Crime & Enquêtes',
  99: 'Documentaire',
  18: 'Drame',
  10751: 'Famille',
  14: 'Aventure & Fantastique',
  36: 'Inspiration Historique',
  27: 'Horreur',
  10402: 'Musique',
  9648: 'Thriller & Mystère',
  10749: 'Romance',
  878: 'Science-Fiction',
  53: 'Thriller & Mystère',
  10752: 'Inspiration Historique',
  37: 'Western',
  10759: 'Action',
  10765: 'Science-Fiction',
  10768: 'Inspiration Historique',
};

const cache = new Map<string, CacheEntry>();
const inflightCatalog = new Map<string, Promise<unknown[]>>();

async function validatePublicHttpUrl(rawUrl: string): Promise<URL | null> {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }
    if (net.isIP(host)) {
      return isPrivateIpAddress(host) ? null : parsed;
    }
    const records = await dns.lookup(host, { all: true }).catch(() => []);
    if (records.length === 0) return null;
    if (records.some((r) => isPrivateIpAddress(r.address))) return null;
    return parsed;
  } catch {
    return null;
  }
}

function unescapeHtmlAndJsonUrl(raw: string): string {
  return raw
    .replace(/\\u002F/gi, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .trim();
}

function extractVideoAndImageFromHtml(html: string, baseUrl: string): {
  videoUrl: string | null;
  imageUrl: string | null;
} {
  const candidates: string[] = [];
  const addCandidate = (raw?: string | null) => {
    if (!raw) return;
    const cleaned = unescapeHtmlAndJsonUrl(raw);
    if (!cleaned || cleaned.startsWith('data:') || cleaned.startsWith('blob:')) return;
    try {
      const resolved = new URL(cleaned, baseUrl).toString();
      if (!candidates.includes(resolved)) candidates.push(resolved);
    } catch {
      // ignore invalid URL
    }
  };

  // 1. Direct MP4 matches inside JSON scripts (Pinterest v.pinimg.com / v1.pinimg.com / general players)
  const mp4Matches = html.match(/https?:(?:\\\/|\/){2}[^"'<>\s\\]+\.mp4(?:\?[^"'<>\s\\]*)?/gi) ?? [];
  for (const m of mp4Matches) addCandidate(m);

  // Escaped MP4 URLs inside inline JSON (\/)
  const escapedMp4Matches = html.match(/https?:\\\/\\\/[^"'<>\s]+\.mp4(?:\?[^"'<>\s]*)?/gi) ?? [];
  for (const m of escapedMp4Matches) addCandidate(m);

  // 2. OpenGraph / Meta video tags
  const metaVideoRegex =
    /<meta[^>]+(?:property|name)=["'](?:og:video:secure_url|og:video:url|og:video|twitter:player:stream)["'][^>]*content=["']([^"']+)["'][^>]*>/gi;
  for (const match of html.matchAll(metaVideoRegex)) addCandidate(match[1]);

  const metaVideoRevRegex =
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:video:secure_url|og:video:url|og:video|twitter:player:stream)["'][^>]*>/gi;
  for (const match of html.matchAll(metaVideoRevRegex)) addCandidate(match[1]);

  // 3. HTML5 <video>/<source> tags
  const tagSrcRegex = /<(?:video|source)[^>]+src=["']([^"']+)["'][^>]*>/gi;
  for (const match of html.matchAll(tagSrcRegex)) addCandidate(match[1]);

  // Rank MP4 candidates (prefer 720p/1080p MP4 over thumbnails/m3u8)
  const scoreVideo = (u: string) => {
    let s = 0;
    if (/\.mp4(\?|$)/i.test(u)) s += 100;
    if (/\.webm(\?|$)/i.test(u)) s += 80;
    if (/v\d*\.pinimg\.com/i.test(u)) s += 40;
    if (/1080p|720p/i.test(u)) s += 30;
    if (/480p/i.test(u)) s += 15;
    if (/\.m3u8(\?|$)/i.test(u)) s -= 40;
    return s;
  };
  const validVideos = candidates
    .filter((u) => /\.mp4(\?|$)|\.webm(\?|$)|\.mov(\?|$)|v\d*\.pinimg\.com/i.test(u))
    .sort((a, b) => scoreVideo(b) - scoreVideo(a));

  // 4. Fallback Image extraction (og:image / twitter:image / i.pinimg.com originals)
  const imageCandidates: string[] = [];
  const addImage = (raw?: string | null) => {
    if (!raw) return;
    const cleaned = unescapeHtmlAndJsonUrl(raw);
    try {
      const resolved = new URL(cleaned, baseUrl).toString();
      if (!imageCandidates.includes(resolved)) imageCandidates.push(resolved);
    } catch {
      // ignore
    }
  };
  const metaImgRegex =
    /<meta[^>]+(?:property|name)=["'](?:og:image:secure_url|og:image|twitter:image)["'][^>]*content=["']([^"']+)["'][^>]*>/gi;
  for (const match of html.matchAll(metaImgRegex)) addImage(match[1]);
  const metaImgRevRegex =
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image:secure_url|og:image|twitter:image)["'][^>]*>/gi;
  for (const match of html.matchAll(metaImgRevRegex)) addImage(match[1]);
  const pinImgMatches = html.match(/https?:\/\/i\.pinimg\.com\/(?:originals|736x|1200x)\/[^"'<>\s]+\.(?:jpg|jpeg|png|webp)/gi) ?? [];
  for (const m of pinImgMatches) addImage(m);

  return {
    videoUrl: validVideos[0] ?? null,
    imageUrl: imageCandidates[0] ?? null,
  };
}

function getTmdbToken(): string {
  return process.env.TMDB_API_READ_TOKEN?.trim() || '';
}

async function tmdbFetch<T>(endpoint: string): Promise<T> {
  const cached = cache.get(endpoint);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data as T;
  }

  const token = getTmdbToken();
  if (!token) {
    throw new Error('TMDB_API_READ_TOKEN missing');
  }

  const res = await fetch(`${TMDB_BASE}${endpoint}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`TMDB responded with ${res.status}`);
  }

  const json = (await res.json()) as T;
  cache.set(endpoint, { expiresAt: Date.now() + 5 * 60_000, data: json });
  return json;
}

interface TmdbRawResult {
  id: number;
  media_type?: 'movie' | 'tv' | 'person';
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  original_language?: string;
  origin_country?: string[];
  adult?: boolean;
}

function buildMappedGenres(
  genreIds: number[],
  lang: string,
  originalLanguage?: string,
  originCountry?: string[],
  adult?: boolean
): string[] {
  const genreMap = lang === 'en' ? GENRE_MAP_EN : GENRE_MAP_FR;
  const list: string[] = [];
  const isJa = originalLanguage === 'ja' || Boolean(originCountry?.includes('JP'));

  for (const id of genreIds) {
    const mapped = genreMap[id];
    if (mapped && !list.includes(mapped)) {
      list.push(mapped);
    }
  }

  if (genreIds.includes(16)) {
    if (isJa) {
      if (!list.includes('Animation Japonaise')) {
        list.unshift('Animation Japonaise');
      }
      if (genreIds.includes(10759) && !genreIds.includes(10762) && !genreIds.includes(10751) && !list.includes('Shōnen')) {
        list.push('Shōnen');
      }
    } else if ((genreIds.includes(10751) || genreIds.includes(10762)) && !list.includes('Dessins Animés & Famille')) {
      list.push('Dessins Animés & Famille');
    }
  }

  if (originalLanguage === 'ko' && !genreIds.includes(16) && !list.includes('K-Drama')) {
    list.push('K-Drama');
  }

  if (adult && !list.includes('Interdit -18 ans')) {
    list.push('Interdit -18 ans');
  }

  return list;
}

function mapTmdbItem(raw: TmdbRawResult, index: number, lang: string, forcedType?: 'movie' | 'tv') {
  const mediaType: 'movie' | 'tv' =
    forcedType ?? (raw.media_type === 'tv' || (!raw.title && Boolean(raw.name)) ? 'tv' : 'movie');
  const title = raw.title || raw.name || 'Sans titre';
  const dateStr = raw.release_date || raw.first_air_date || '2025-01-01';
  const releaseYear = Number.parseInt(dateStr.slice(0, 4), 10) || 2025;
  const genreIds = Array.isArray(raw.genre_ids)
    ? raw.genre_ids
    : Array.isArray(raw.genres)
      ? raw.genres.map((g) => g.id)
      : [];
  const genres = buildMappedGenres(
    genreIds,
    lang,
    raw.original_language,
    raw.origin_country,
    raw.adult
  );
  const category = genres[0] || (mediaType === 'tv' ? 'Série' : 'Action');

  const platforms = ['Netflix', 'Prime Video', 'Disney+', 'Apple TV+', 'Max', 'Crunchyroll', 'Canal+'] as const;
  const platform =
    category === 'Animation Japonaise'
      ? 'Crunchyroll'
      : category === 'Animation'
        ? (raw.id % 2 === 0 ? 'Disney+' : 'Netflix')
        : platforms[Math.abs(raw.id + index) % platforms.length];

  return {
    id: `tmdb-${mediaType}-${raw.id}`,
    tmdbNumericId: raw.id,
    contentType: mediaType,
    title,
    overview:
      raw.overview?.trim() ||
      (lang === 'en'
        ? 'Watch this title together in real-time sync on PopcornPlay.'
        : 'Regardez ce titre ensemble en temps réel et en synchro sur PopcornPlay.'),
    posterUrl: `${TMDB_IMG_POSTER}${raw.poster_path}`,
    backdropUrl: raw.backdrop_path
      ? `${TMDB_IMG_BACKDROP}${raw.backdrop_path}`
      : `${TMDB_IMG_POSTER}${raw.poster_path}`,
    releaseYear,
    rating: Number((raw.vote_average || 7.8).toFixed(1)),
    category,
    genres,
    genreIds,
    originalLanguage: raw.original_language,
    originCountry: raw.origin_country,
    adult: Boolean(raw.adult),
    platform,
    runtimeMinutes: mediaType === 'tv' ? 48 : 124,
    seasonsCount: mediaType === 'tv' ? 1 : undefined,
    director: mediaType === 'tv' ? 'Série TMDB' : 'Cinéma TMDB',
    cast: [] as string[],
    sampleStreamUrl: SAMPLE_STREAMS[index % SAMPLE_STREAMS.length],
    accentColor: ACCENT_PALETTE[index % ACCENT_PALETTE.length],
  };
}

async function fetchYoutubeTrailerKey(
  mediaType: 'movie' | 'tv',
  id: number,
  tmdbLang: string
): Promise<string | null> {
  try {
    const res = await tmdbFetch<{
      results?: { key: string; site: string; type: string; official?: boolean }[];
    }>(`/${mediaType}/${id}/videos?language=${tmdbLang}`);
    let videos = res.results ?? [];
    if (videos.length === 0 && tmdbLang !== 'en-US') {
      const enRes = await tmdbFetch<{
        results?: { key: string; site: string; type: string; official?: boolean }[];
      }>(`/${mediaType}/${id}/videos?language=en-US`);
      videos = enRes.results ?? [];
    }
    const yt =
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Teaser') ||
      videos.find((v) => v.site === 'YouTube');
    return yt?.key || null;
  } catch {
    return null;
  }
}

async function resolveArchiveMp4(title: string): Promise<string | null> {
  const clean = title.trim();
  if (!clean) return null;
  const cacheKey = `archive:${clean.toLowerCase()}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data as string | null;
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2200);
    const q = `title:(${clean.replace(/[^\w\s-]/g, ' ').trim()}) AND mediatype:(movies)`;
    const searchRes = await fetch(
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&rows=3&output=json`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (!searchRes.ok) {
      cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, data: null });
      return null;
    }
    const searchJson = (await searchRes.json()) as { response?: { docs?: { identifier?: string }[] } };
    const docs = searchJson.response?.docs ?? [];
    for (const doc of docs) {
      if (!doc.identifier) continue;
      const metaCtrl = new AbortController();
      const metaTimer = setTimeout(() => metaCtrl.abort(), 2000);
      const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`, {
        signal: metaCtrl.signal,
      });
      clearTimeout(metaTimer);
      if (!metaRes.ok) continue;
      const metaJson = (await metaRes.json()) as { result?: { name?: string; format?: string }[] };
      const mp4 =
        (metaJson.result ?? []).find(
          (f) => f.name && f.name.toLowerCase().endsWith('.mp4') && !f.name.includes('_512kb')
        ) || (metaJson.result ?? []).find((f) => f.name && f.name.toLowerCase().endsWith('.mp4'));
      if (mp4?.name) {
        const mp4Url = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${mp4.name
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`;
        cache.set(cacheKey, { expiresAt: Date.now() + 30 * 60_000, data: mp4Url });
        return mp4Url;
      }
    }
  } catch {
    // timeout or network error
  }
  cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, data: null });
  return null;
}

function buildFallbackWebVtt(langCode: string, title: string): string {
  const cuesByLang: Record<string, string[]> = {
    fr: [
      '00:00:01.000 --> 00:00:06.000\nBienvenue dans votre salle PopcornPlay · Lecture synchronisée en direct.',
      `00:00:06.500 --> 00:00:13.000\nDiffusion actuelle : ${title} (Audio & Sous-titres configurables).`,
      '00:00:13.500 --> 00:00:21.000\nActivez votre micro ou lancez une réaction 3D avec vos amis assis dans la salle.',
      '00:00:21.500 --> 00:00:32.000\nBonne séance ensemble sur PopcornPlay !',
    ],
    en: [
      '00:00:01.000 --> 00:00:06.000\nWelcome to your PopcornPlay cinema room · Live synced playback.',
      `00:00:06.500 --> 00:00:13.000\nNow playing: ${title} (Switch audio, subtitles & quality anytime).`,
      '00:00:13.500 --> 00:00:21.000\nTurn on your mic or launch a 3D reaction with friends seated around you.',
      '00:00:21.500 --> 00:00:32.000\nEnjoy the screening together on PopcornPlay!',
    ],
    es: [
      '00:00:01.000 --> 00:00:06.000\nBienvenidos a tu sala PopcornPlay · Reproducción sincronizada en directo.',
      `00:00:06.500 --> 00:00:13.000\nReproduciendo ahora: ${title} (Audio y subtítulos ajustables).`,
      '00:00:13.500 --> 00:00:21.000\nActiva tu micrófono o envía una reacción 3D a tus amigos en la sala.',
      '00:00:21.500 --> 00:00:32.000\n¡Disfrutad de la sesión juntos en PopcornPlay!',
    ],
  };
  const cues = cuesByLang[langCode] ?? cuesByLang.fr;
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

function convertSrtToVtt(srtRaw: string): string {
  return srtToWebVtt(srtRaw);
}

async function fetchTmdbImdbId(mediaType: 'movie' | 'tv', id: number): Promise<string | null> {
  try {
    const ext = await tmdbFetch<{ imdb_id?: string | null }>(`/${mediaType}/${id}/external_ids`);
    return ext.imdb_id && /^tt\d+$/i.test(ext.imdb_id) ? ext.imdb_id : null;
  } catch {
    return null;
  }
}

async function findTmdbIdByTitle(mediaType: 'movie' | 'tv', title: string): Promise<number | undefined> {
  const clean = title.trim();
  if (!clean || !getTmdbToken()) return undefined;
  const cacheKey = `tmdb_id:${mediaType}:${clean.toLowerCase()}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return typeof hit.data === 'number' && hit.data > 0 ? hit.data : undefined;
  }
  try {
    const data = await tmdbFetch<{ results?: Array<{ id?: number }> }>(
      `/search/${mediaType}?query=${encodeURIComponent(clean)}&language=fr-FR&include_adult=false&page=1`
    );
    const firstId = data.results?.[0]?.id;
    const resolved = typeof firstId === 'number' && Number.isFinite(firstId) && firstId > 0 ? Math.round(firstId) : 0;
    pruneCache(cache, MAX_CACHE_ENTRIES);
    cache.set(cacheKey, { data: resolved, expiresAt: Date.now() + 60 * 60 * 1000 });
    return resolved > 0 ? resolved : undefined;
  } catch {
    return undefined;
  }
}

const POPCORN_AD_HOSTS = [
  'googletagmanager.com',
  'google-analytics.com',
  'doubleclick.net',
  'googlesyndication.com',
  'mc.yandex.ru',
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'adsterra.com',
  'highperformanceformat.com',
  'profitablecpmrate.com',
  'hilltopads.net',
  'aclib',
  'acscdn.com',
  'adplox.com',
  'adcash',
  'brightadnetwork.com',
  'createlouisville.org',
  'tagivi.com',
  'onclickalgo.com',
  'clickadu.com',
  'exoclick.com',
  'juicyads.com',
  'trafficjunky.net',
  'monetag.com',
  'adtng.com',
  'bidgear.com',
  'richpush.co',
  'histats.com',
  'whos.amung.us',
  'betteradsystem',
  'tsyndicate',
  'a-ads.com',
  'pushance',
  'inpagepush',
];

const POPCORN_BRIDGE_SCRIPT = `<script data-popcornplay="internal-bridge">
(function(){
  if (window.__popcornBridgeInstalled) return;
  window.__popcornBridgeInstalled = true;
  var adHosts = ${JSON.stringify(POPCORN_AD_HOSTS)};
  var blockedCount = 0;
  function isAdUrl(u) {
    if (!u || typeof u !== 'string') return false;
    var low = u.toLowerCase();
    if (low.indexOf('/api/mercury') !== -1 || low.indexOf('/api/venus') !== -1 || low.indexOf('/sacdn') !== -1) return true;
    for (var i = 0; i < adHosts.length; i++) {
      if (low.indexOf(adHosts[i]) !== -1) return true;
    }
    return false;
  }
  function rewriteVlPath(u) {
    if (!u || typeof u !== 'string') return u;
    if (u.indexOf('/vl/') === 0) return u;
    if (u === '/script.js' || u.indexOf('/script.js?') === 0) return '/vl' + u;
    if (u === '/fu.wasm' || u.indexOf('/fu.wasm?') === 0) return '/vl' + u;
    if (u.indexOf('/_next/') === 0) return '/vl' + u;
    if (u.indexOf('/images/') === 0) return '/vl' + u;
    if (u.indexOf('/api/') === 0) return '/vl' + u;
    return u;
  }
  function notifyBlocked(url) {
    blockedCount += 1;
    try {
      window.parent.postMessage({ type: 'POPCORN_ADBLOCK', count: blockedCount, url: String(url || '') }, '*');
    } catch (_) {}
  }

  try {
    window.open = function(url) { notifyBlocked(url || 'popup'); return null; };
  } catch (_) {}
  try {
    var origHasAttr = Element.prototype.hasAttribute;
    Element.prototype.hasAttribute = function(name) {
      if (String(name).toLowerCase() === 'sandbox') return false;
      return origHasAttr.apply(this, arguments);
    };
  } catch (_) {}
  try {
    Object.defineProperty(document, 'domain', {
      get: function() { return location.hostname; },
      set: function() {},
      configurable: true
    });
  } catch (_) {}
  try {
    var origFetch = window.fetch;
    window.fetch = function(input) {
      var u = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      if (isAdUrl(u)) {
        notifyBlocked(u);
        return Promise.resolve(new Response('', { status: 200 }));
      }
      if (typeof input === 'string') {
        input = rewriteVlPath(input);
      }
      return origFetch.apply(this, [input, arguments[1]]);
    };
  } catch (_) {}
  try {
    var origXhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
      if (typeof url === 'string') {
        if (isAdUrl(url)) {
          notifyBlocked(url);
          url = '/vl/api/mercury';
        } else {
          url = rewriteVlPath(url);
        }
      }
      var args = Array.prototype.slice.call(arguments);
      args[1] = url;
      return origXhrOpen.apply(this, args);
    };
  } catch (_) {}
  try {
    var origCreate = document.createElement.bind(document);
    document.createElement = function(tag) {
      var el = origCreate(tag);
      var tagLow = String(tag).toLowerCase();
      if (tagLow === 'script') {
        var desc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
        if (desc && desc.set) {
          Object.defineProperty(el, 'src', {
            get: function() { return desc.get.call(this); },
            set: function(v) {
              if (isAdUrl(v)) { notifyBlocked(v); return; }
              desc.set.call(this, rewriteVlPath(v));
            },
            configurable: true
          });
        }
      } else if (tagLow === 'object') {
        try {
          Object.defineProperty(el, 'onerror', {
            get: function() { return null; },
            set: function() {},
            configurable: true
          });
        } catch (_) {}
      }
      return el;
    };
  } catch (_) {}

  function sweepOverlays() {
    try {
      var nodes = document.querySelectorAll('a[target="_blank"], iframe[src*="ad"], div[style*="z-index: 2147483647"], div[style*="z-index:999999"]');
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n.closest && n.closest('[data-popcorn-keep]')) continue;
        if (n.tagName === 'A' && !n.textContent.trim() && n.getBoundingClientRect().width > 200) {
          n.remove();
          notifyBlocked(n.href || 'overlay');
        } else if (n.tagName !== 'A' && !n.querySelector('video')) {
          var rect = n.getBoundingClientRect();
          if (rect.width > 240 && rect.height > 160 && !n.innerText.trim()) {
            n.remove();
            notifyBlocked('overlay-div');
          }
        }
      }
    } catch (_) {}
  }
  window.addEventListener('DOMContentLoaded', function() {
    sweepOverlays();
    try {
      new MutationObserver(sweepOverlays).observe(document.documentElement, { childList: true, subtree: true });
    } catch (_) {}
  });
  document.addEventListener('click', function(e) {
    var t = e.target;
    var anchor = t && t.closest ? t.closest('a[target="_blank"]') : null;
    if (anchor && anchor.href && !anchor.href.startsWith(location.origin)) {
      e.preventDefault();
      e.stopPropagation();
      notifyBlocked(anchor.href);
    }
  }, true);

  function getActiveMedia() {
    var vid = document.querySelector('video');
    var jw = typeof window.jwplayer === 'function' ? window.jwplayer() : null;
    return { vid: vid, jw: jw && typeof jw.getState === 'function' ? jw : null };
  }
  window.addEventListener('message', function(e) {
    var d = e.data;
    if (!d || d.type !== 'POPCORN_CTRL') return;
    var media = getActiveMedia();
    var vid = media.vid;
    var jw = media.jw;
    try {
      if (d.action === 'play') {
        if (jw) jw.play(true);
        else if (vid) void vid.play().catch(function () {});
      } else if (d.action === 'pause') {
        if (jw) jw.pause(true);
        else if (vid) vid.pause();
      } else if (d.action === 'seek' && typeof d.value === 'number') {
        if (jw && typeof jw.seek === 'function') jw.seek(d.value);
        else if (vid) vid.currentTime = d.value;
      } else if (d.action === 'mute') {
        if (jw && typeof jw.setMute === 'function') jw.setMute(true);
        else if (vid) vid.muted = true;
      } else if (d.action === 'unmute') {
        if (jw && typeof jw.setMute === 'function') jw.setMute(false);
        else if (vid) vid.muted = false;
      } else if (d.action === 'setSubtitle' && typeof d.value === 'string') {
        if (jw && typeof jw.getCaptionsList === 'function') {
          var caps = jw.getCaptionsList() || [];
          if (d.value === 'off') jw.setCurrentCaptions(0);
          else {
            var idx = caps.findIndex(function(c) { return String(c.label || '').toLowerCase().indexOf(d.value) !== -1; });
            if (idx >= 0) jw.setCurrentCaptions(idx);
          }
        } else if (vid && vid.textTracks) {
          for (var i = 0; i < vid.textTracks.length; i++) {
            var tr = vid.textTracks[i];
            tr.mode = d.value !== 'off' && (tr.language === d.value || String(tr.label).toLowerCase().indexOf(d.value) !== -1) ? 'showing' : 'hidden';
          }
        }
      } else if (d.action === 'setQuality' && typeof d.value === 'string') {
        if (jw && typeof jw.getQualityLevels === 'function') {
          var levels = jw.getQualityLevels() || [];
          var qIdx = levels.findIndex(function(l) { return String(l.label || l.height || '').indexOf(d.value.replace('p', '')) !== -1; });
          if (qIdx >= 0) jw.setCurrentQuality(qIdx);
        }
      } else if (d.action === 'setAudio' && typeof d.value === 'string') {
        if (jw && typeof jw.getAudioTracks === 'function') {
          var aTracks = jw.getAudioTracks() || [];
          var aIdx = aTracks.findIndex(function(a) { return String(a.language || a.name || '').toLowerCase().indexOf(d.value) !== -1; });
          if (aIdx >= 0) jw.setCurrentAudioTrack(aIdx);
        } else if (vid && vid.audioTracks) {
          for (var j = 0; j < vid.audioTracks.length; j++) {
            vid.audioTracks[j].enabled = String(vid.audioTracks[j].language || '').toLowerCase().indexOf(d.value) !== -1;
          }
        }
      }
    } catch (_) {}
  });

  setInterval(function() {
    var media = getActiveMedia();
    var vid = media.vid;
    var jw = media.jw;
    if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
      window.parent.postMessage({
        type: 'POPCORN_STATE',
        playing: !vid.paused,
        currentTime: vid.currentTime || 0,
        duration: vid.duration || 0,
        muted: !!vid.muted
      }, '*');
    } else if (jw && typeof jw.getPosition === 'function') {
      var st = String(jw.getState() || '').toLowerCase();
      window.parent.postMessage({
        type: 'POPCORN_STATE',
        playing: st === 'playing' || st === 'buffering',
        currentTime: jw.getPosition() || 0,
        duration: jw.getDuration() || 0,
        muted: typeof jw.getMute === 'function' ? !!jw.getMute() : false
      }, '*');
    }
  }, 500);
})();
</script>`;

const CHROME_DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const SAFE_PROXY_REQ_HEADERS = new Set([
  'content-type',
  'range',
  'accept',
  'accept-language',
  'x-playback-environment',
  'x-requested-with',
  'authorization',
]);

async function proxyVidlinkRequest(targetPath: string, req: express.Request, res: express.Response) {
  try {
    const normalizedPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
    const targetUrl = `https://vidlink.pro${normalizedPath}`;
    const rawUa = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    const fwdHeaders: Record<string, string> = {
      'user-agent': rawUa.includes('Mozilla/') ? rawUa : CHROME_DEFAULT_UA,
      accept: typeof req.headers['accept'] === 'string' ? req.headers['accept'] : '*/*',
      'accept-language':
        typeof req.headers['accept-language'] === 'string'
          ? req.headers['accept-language']
          : 'fr-FR,fr;q=0.9,en;q=0.8',
      referer: 'https://vidlink.pro/',
    };
    if (normalizedPath.startsWith('/api/') || (req.method !== 'GET' && req.method !== 'HEAD')) {
      fwdHeaders.origin = 'https://vidlink.pro';
    }
    for (const [k, v] of Object.entries(req.headers)) {
      const low = k.toLowerCase();
      if (SAFE_PROXY_REQ_HEADERS.has(low) && typeof v === 'string') {
        fwdHeaders[k] = v;
      }
    }

    const init: RequestInit = {
      method: req.method,
      headers: fwdHeaders,
    };
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body && Object.keys(req.body).length > 0) {
      init.body = JSON.stringify(req.body);
    }

    const upstream = await fetch(targetUrl, init);
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.status(upstream.status);

    const copyHeaders = ['cache-control', 'content-range', 'accept-ranges', 'etag'];
    for (const h of copyHeaders) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }

    if (contentType.includes('text/html')) {
      let html = await upstream.text();
      html = html
        .replace(/<link[^>]+(?:mc\.yandex\.ru|googletagmanager\.com)[^>]*>/gi, '')
        .replace(/<script[^>]+(?:mc\.yandex\.ru|googletagmanager\.com)[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/(["'(])\/_next\//g, '$1/vl/_next/')
        .replace(/(["'(])\/script\.js/g, '$1/vl/script.js')
        .replace(/(["'(])\/fu\.wasm/g, '$1/vl/fu.wasm')
        .replace(/(["'(])\/images\//g, '$1/vl/images/')
        .replace(/(["'(])\/api\//g, '$1/vl/api/')
        .replace(/<head([^>]*)>/i, `<head$1>${POPCORN_BRIDGE_SCRIPT}`);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
      return;
    }

    if (contentType.includes('javascript') || normalizedPath.split('?')[0].endsWith('.js')) {
      let js = await upstream.text();
      js = js
        .replace(/window\.self\s*!==\s*window\.top/g, 'false')
        .replace(/window\.top\s*!==\s*window\.self/g, 'false')
        .replace(/document\.domain\s*=\s*document\.domain/g, 'void 0')
        .replace(/Sandboxed iframe detected/g, 'PopcornPlay Ready')
        .replace(/Please Disable Sandbox/g, 'PopcornPlay Player')
        .replace(/t\.onerror=\(\)=>\(e\(\),!0\)/g, 't.onerror=()=>!1')
        .replace(/"\/script\.js"/g, '"/vl/script.js"')
        .replace(/'\/script\.js'/g, "'/vl/script.js'")
        .replace(/"\/_next\//g, '"/vl/_next/')
        .replace(/'\/_next\//g, "'/vl/_next/")
        .replace(/"\/fu\.wasm"/g, '"/vl/fu.wasm"')
        .replace(/'\/fu\.wasm'/g, "'/vl/fu.wasm'")
        .replace(/"\/images\//g, '"/vl/images/')
        .replace(/'\/images\//g, "'/vl/images/")
        .replace(/"\/api\/b\//g, '"/vl/api/b/')
        .replace(/'\/api\/b\//g, "'/vl/api/b/")
        .replace(/"\/api\//g, '"/vl/api/')
        .replace(/'\/api\//g, "'/vl/api/")
        .replace(/https:\/\/mc\.yandex\.ru[^"']*/g, 'about:blank')
        .replace(/https:\/\/www\.googletagmanager\.com[^"']*/g, 'about:blank')
        .replace(/https:\/\/brightadnetwork\.com[^"']*/g, 'about:blank');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(js);
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader(
      'Content-Type',
      normalizedPath.split('?')[0].endsWith('.wasm') ? 'application/wasm' : contentType
    );
    res.send(buf);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Proxy error';
    res.status(502).json({ error: msg });
  }
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  const ADMIN_EMAIL_LOWER = (process.env.ADMIN_NOTIFY_EMAIL || 'shallare19@gmail.com')
    .trim()
    .toLowerCase();

  let cachedFirebaseWebApiKey: string | null | undefined;
  const getFirebaseWebApiKey = (): string | null => {
    if (cachedFirebaseWebApiKey !== undefined) return cachedFirebaseWebApiKey;
    const envKey = (process.env.FIREBASE_WEB_API_KEY || '').trim();
    if (envKey) {
      cachedFirebaseWebApiKey = envKey;
      return envKey;
    }
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      const raw = fs.readFileSync(cfgPath, 'utf8');
      const parsed = JSON.parse(raw) as { apiKey?: string };
      cachedFirebaseWebApiKey =
        typeof parsed.apiKey === 'string' && parsed.apiKey.trim() ? parsed.apiKey.trim() : null;
      return cachedFirebaseWebApiKey;
    } catch {
      cachedFirebaseWebApiKey = null;
      return null;
    }
  };

  const verifyFirebaseUser = async (
    authHeader: string | undefined
  ): Promise<{ uid: string; email: string } | null> => {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const idToken = authHeader.slice(7).trim();
    if (!idToken || idToken.length > 4096) return null;
    const apiKey = getFirebaseWebApiKey();
    if (!apiKey) return null;
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
          signal: AbortSignal.timeout(6000),
        }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        users?: Array<{ localId?: string; email?: string; disabled?: boolean }>;
      };
      const user = data.users?.[0];
      if (!user || user.disabled || !user.localId) return null;
      return {
        uid: user.localId,
        email: typeof user.email === 'string' ? user.email.trim().toLowerCase() : '',
      };
    } catch {
      return null;
    }
  };

  const verifyFirebaseIdToken = async (authHeader: string | undefined): Promise<string | null> => {
    const user = await verifyFirebaseUser(authHeader);
    return user ? user.uid : null;
  };

  const voiceTokenBuckets = new Map<string, number[]>();
  const voiceIceBuckets = new Map<string, number[]>();

  app.get('/api/health', (_req, res) => {
    pruneCache(cache, MAX_CACHE_ENTRIES);
    res.json({
      ok: true,
      mode: 'live',
      ws: true,
      tmdbConfigured: Boolean(getTmdbToken()),
    });
  });

  app.get('/api/tmdb/catalog', async (req, res) => {
    const lang = req.query.lang === 'en' ? 'en' : 'fr';
    const tmdbLang = lang === 'en' ? 'en-US' : 'fr-FR';
    const typeFilter = req.query.type === 'movie' || req.query.type === 'tv' ? req.query.type : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    try {
      let pathUrl: string;
      let forcedType: 'movie' | 'tv' | undefined;

      if (q) {
        const searchEndpoint = typeFilter === 'all' ? 'multi' : typeFilter;
        pathUrl = `/search/${searchEndpoint}?query=${encodeURIComponent(q)}&language=${tmdbLang}&include_adult=false&page=1`;
        forcedType = typeFilter === 'all' ? undefined : typeFilter;

        const data = await tmdbFetch<{ results?: TmdbRawResult[] }>(pathUrl);
        const valid = (data.results ?? [])
          .filter((r) => r.media_type !== 'person' && Boolean(r.poster_path))
          .slice(0, 20);

        const items = await Promise.all(
          valid.map(async (r, i) => {
            const mapped = mapTmdbItem(r, i, lang, forcedType);
            const youtubeKey =
              i < 8
                ? await fetchYoutubeTrailerKey(mapped.contentType, mapped.tmdbNumericId, tmdbLang)
                : null;
            return { ...mapped, youtubeKey };
          })
        );
        res.json({ items, source: 'tmdb' });
        return;
      }

      if (typeFilter === 'movie' || typeFilter === 'tv') {
        pathUrl =
          typeFilter === 'movie'
            ? `/movie/popular?language=${tmdbLang}&page=1`
            : `/tv/popular?language=${tmdbLang}&page=1`;
        forcedType = typeFilter;
        const data = await tmdbFetch<{ results?: TmdbRawResult[] }>(pathUrl);
        const valid = (data.results ?? []).filter((r) => Boolean(r.poster_path)).slice(0, 20);
        const items = await Promise.all(
          valid.map(async (r, i) => {
            const mapped = mapTmdbItem(r, i, lang, forcedType);
            const youtubeKey =
              i < 8
                ? await fetchYoutubeTrailerKey(mapped.contentType, mapped.tmdbNumericId, tmdbLang)
                : null;
            return { ...mapped, youtubeKey };
          })
        );
        res.json({ items, source: 'tmdb' });
        return;
      }

      const catalogCacheKey = `catalog:full:v4:${lang}`;
      const cachedFull = cache.get(catalogCacheKey);
      if (cachedFull && cachedFull.expiresAt > Date.now()) {
        res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600, stale-while-revalidate=1200');
        res.json({ items: cachedFull.data, source: 'tmdb' });
        return;
      }

      const existingInflight = inflightCatalog.get(catalogCacheKey);
      if (existingInflight) {
        const items = await existingInflight;
        res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600, stale-while-revalidate=1200');
        res.json({ items, source: 'tmdb' });
        return;
      }

      const buildPromise = (async () => {
        // Wave 1: Trending + Rich TV Series Catalog across all TV genres
      const [
        trendingRes,
        moviesRes,
        tvPopRes,
        tvTrendingRes,
        tvCultRes,
        tvActionRes,
        tvScifiRes,
        tvCrimeRes,
        tvMysteryRes,
        tvDramaRes,
        tvComedyRes,
        tvKdramaRes,
        tvHistoryRes,
        tvHorrorRes,
        tvDocRes,
      ] = await Promise.allSettled([
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/trending/all/week?language=${tmdbLang}`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/movie/popular?language=${tmdbLang}&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/tv/popular?language=${tmdbLang}&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/trending/tv/week?language=${tmdbLang}`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=10759&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=10765&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=80&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=9648&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=18&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=35&without_genres=16,10763,10764,10767&vote_count.gte=400&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_original_language=ko&with_genres=18&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=10768&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_keywords=315058|12377|186565|9714&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=99&without_genres=16,10763,10764,10767&sort_by=vote_count.desc&page=1`),
      ]);

      // Wave 2: Movie Genres
      const [
        actionRes,
        scifiRes,
        thrillerRes,
        horrorRes,
        historyRes,
        fantasyRes,
        crimeRes,
        comedyRes,
        romanceRes,
        familyRes,
        dramaRes,
        matureRes,
        docRes,
        westernRes,
        musicRes,
      ] = await Promise.allSettled([
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=28&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=878&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=53&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=27&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=36&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=12,14&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=80&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=35&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=10749&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=10751&without_genres=16&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=18&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&certification_country=FR&certification.gte=16&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=99&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=37&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=10402&sort_by=vote_count.desc&page=1`),
      ]);

      // Wave 3: Deep Animation Universe (Japanese Anime vs Western Cartoons/Comics/Superheroes)
      const [
        animeAllTimeRes,
        animeShonenKwRes,
        animeShonenActionRes,
        animeIsekaiRes,
        animeSeinenRes,
        animeMoviesRes,
        cartoonComicsTvRes,
        cartoonComicsMoviesRes,
        cartoonAdultTvRes,
        cartoonFamilyMoviesRes,
        cartoonFamilyTvRes,
      ] = await Promise.allSettled([
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=16&with_original_language=ja&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=16&with_original_language=ja&with_keywords=207826&without_genres=10762&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=16,10759&with_original_language=ja&without_genres=10762,10751&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=16&with_original_language=ja&with_keywords=237451&sort_by=popularity.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=16&with_original_language=ja&with_keywords=195668&without_genres=10751,10762&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=16&with_original_language=ja&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=16&with_original_language=en|fr&with_keywords=9715|9717&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=16&with_original_language=en|fr&with_keywords=9715|9717&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=16,35&with_original_language=en|fr&without_genres=10762&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/movie?language=${tmdbLang}&with_genres=16,10751&with_original_language=en|fr&sort_by=vote_count.desc&page=1`),
        tmdbFetch<{ results?: TmdbRawResult[] }>(`/discover/tv?language=${tmdbLang}&with_genres=16,10751&with_original_language=en|fr&without_genres=10765&sort_by=vote_count.desc&page=1`),
      ]);

      // Wave 4: Iconic All-Time Classics, Seinen & Superhero/Isekai Legends guaranteed in catalog
      const curatedLookups: { type: 'tv' | 'movie'; id: number; tags: string[] }[] = [
        { type: 'tv', id: 12971, tags: ['Animés All-Time', 'Shōnen', 'Animation Japonaise'] }, // Dragon Ball Z
        { type: 'tv', id: 30984, tags: ['Animés All-Time', 'Shōnen', 'Animation Japonaise'] }, // Bleach
        { type: 'tv', id: 46298, tags: ['Animés All-Time', 'Shōnen', 'Animation Japonaise'] }, // Hunter x Hunter
        { type: 'tv', id: 31911, tags: ['Animés All-Time', 'Shōnen', 'Animation Japonaise'] }, // Fullmetal Alchemist: Brotherhood
        { type: 'tv', id: 127532, tags: ['Animés All-Time', 'Shōnen', 'Isekai', 'Animation Japonaise'] }, // Solo Leveling
        { type: 'tv', id: 82684, tags: ['Isekai', 'Animation Japonaise'] }, // Slime
        { type: 'tv', id: 64196, tags: ['Isekai', 'Seinen', 'Animation Japonaise'] }, // Overlord
        { type: 'tv', id: 83095, tags: ['Isekai', 'Animation Japonaise'] }, // Shield Hero
        { type: 'tv', id: 63926, tags: ['Animés All-Time', 'Shōnen', 'Seinen', 'Animation Japonaise'] }, // One-Punch Man
        { type: 'tv', id: 61374, tags: ['Seinen', 'Animation Japonaise'] }, // Tokyo Ghoul
        { type: 'tv', id: 88803, tags: ['Seinen', 'Animation Japonaise'] }, // Vinland Saga
        { type: 'tv', id: 30981, tags: ['Seinen', 'Animation Japonaise'] }, // Monster
        { type: 'tv', id: 61459, tags: ['Seinen', 'Animation Japonaise'] }, // Parasyte
        { type: 'tv', id: 43865, tags: ['Seinen', 'Animation Japonaise'] }, // Psycho-Pass
        { type: 'tv', id: 31724, tags: ['Seinen', 'Animation Japonaise'] }, // Code Geass
        { type: 'tv', id: 13916, tags: ['Animés All-Time', 'Seinen', 'Animation Japonaise'] }, // Death Note
        { type: 'tv', id: 42509, tags: ['Seinen', 'Animation Japonaise'] }, // Steins;Gate
        { type: 'tv', id: 30991, tags: ['Animés All-Time', 'Seinen', 'Animation Japonaise'] }, // Cowboy Bebop
        { type: 'tv', id: 114410, tags: ['Seinen', 'Shōnen', 'Animation Japonaise'] }, // Chainsaw Man
        { type: 'tv', id: 2098, tags: ['Comics & Super-Héros', 'Animation'] }, // Batman TAS
        { type: 'tv', id: 888, tags: ['Comics & Super-Héros', 'Animation'] }, // Spider-Man 1994
        { type: 'tv', id: 138502, tags: ['Comics & Super-Héros', 'Animation'] }, // X-Men '97
        { type: 'tv', id: 71024, tags: ['Comics & Super-Héros', 'Dessins Animés Adultes', 'Animation'] }, // Castlevania
        { type: 'tv', id: 33217, tags: ['Comics & Super-Héros', 'Animation'] }, // Young Justice
        { type: 'tv', id: 246, tags: ['Comics & Super-Héros', 'Dessins Animés & Famille', 'Animation'] }, // Avatar
        { type: 'movie', id: 14919, tags: ['Comics & Super-Héros', 'Animation'] }, // Batman Mask of the Phantasm
      ];

      const curatedRes = await Promise.allSettled(
        curatedLookups.map((c) => tmdbFetch<TmdbRawResult>(`/${c.type}/${c.id}?language=${tmdbLang}`))
      );

      interface BatchEntry {
        raw: TmdbRawResult;
        forced?: 'movie' | 'tv';
        extraTags: string[];
      }
      const merged: BatchEntry[] = [];
      const pushBatch = (
        settled: PromiseSettledResult<{ results?: TmdbRawResult[] }>,
        forced: 'movie' | 'tv' | undefined,
        extraTags: string[],
        limit = 16,
        options?: { excludeJa?: boolean; onlyJa?: boolean }
      ) => {
        if (settled.status !== 'fulfilled') return;
        let added = 0;
        for (const r of settled.value.results ?? []) {
          if (r.media_type === 'person' || !r.poster_path) continue;
          const isJa = r.original_language === 'ja' || Boolean(r.origin_country?.includes('JP'));
          if (options?.excludeJa && isJa) continue;
          if (options?.onlyJa && !isJa) continue;
          merged.push({ raw: r, forced, extraTags });
          added += 1;
          if (added >= limit) break;
        }
      };

      // Priority order: Trending, Popular, Series genres, Anime sub-genres, Western cartoons, Movie genres
      pushBatch(trendingRes, undefined, [], 16);
      pushBatch(moviesRes, 'movie', [], 15);
      pushBatch(tvPopRes, 'tv', ['Séries Tendances'], 16);
      pushBatch(tvTrendingRes, 'tv', ['Séries Tendances'], 16);
      pushBatch(tvCultRes, 'tv', ['Séries Cultes'], 18);
      pushBatch(tvActionRes, 'tv', ['Action'], 16);
      pushBatch(tvScifiRes, 'tv', ['Science-Fiction'], 16);
      pushBatch(tvCrimeRes, 'tv', ['Crime & Enquêtes'], 16);
      pushBatch(tvMysteryRes, 'tv', ['Thriller & Mystère'], 16);
      pushBatch(tvDramaRes, 'tv', ['Drame'], 16);
      pushBatch(tvComedyRes, 'tv', ['Comédie'], 16);
      pushBatch(tvKdramaRes, 'tv', ['K-Drama'], 16);
      pushBatch(tvHistoryRes, 'tv', ['Inspiration Historique'], 14);
      pushBatch(tvHorrorRes, 'tv', ['Horreur'], 15);
      pushBatch(tvDocRes, 'tv', ['Documentaire'], 14);

      pushBatch(animeAllTimeRes, 'tv', ['Animés All-Time', 'Animation Japonaise'], 20, { onlyJa: true });
      pushBatch(animeShonenKwRes, 'tv', ['Shōnen', 'Animation Japonaise'], 20, { onlyJa: true });
      pushBatch(animeShonenActionRes, 'tv', ['Shōnen', 'Animation Japonaise'], 18, { onlyJa: true });
      pushBatch(animeIsekaiRes, 'tv', ['Isekai', 'Animation Japonaise'], 20, { onlyJa: true });
      pushBatch(animeSeinenRes, 'tv', ['Seinen', 'Animation Japonaise'], 20, { onlyJa: true });
      pushBatch(animeMoviesRes, 'movie', ['Films Animés', 'Animation Japonaise'], 18, { onlyJa: true });

      pushBatch(cartoonComicsTvRes, 'tv', ['Comics & Super-Héros', 'Animation'], 20, { excludeJa: true });
      pushBatch(cartoonComicsMoviesRes, 'movie', ['Comics & Super-Héros', 'Animation'], 18, { excludeJa: true });
      pushBatch(cartoonAdultTvRes, 'tv', ['Dessins Animés Adultes', 'Animation'], 18, { excludeJa: true });
      pushBatch(cartoonFamilyMoviesRes, 'movie', ['Dessins Animés & Famille', 'Animation'], 18, { excludeJa: true });
      pushBatch(cartoonFamilyTvRes, 'tv', ['Dessins Animés & Famille', 'Animation'], 18, { excludeJa: true });

      curatedRes.forEach((settled, idx) => {
        if (settled.status !== 'fulfilled' || !settled.value?.poster_path) return;
        const spec = curatedLookups[idx];
        merged.push({ raw: settled.value, forced: spec.type, extraTags: spec.tags });
      });

      pushBatch(actionRes, 'movie', ['Action'], 15);
      pushBatch(scifiRes, 'movie', ['Science-Fiction'], 15);
      pushBatch(thrillerRes, 'movie', ['Thriller & Mystère'], 15);
      pushBatch(horrorRes, 'movie', ['Horreur'], 15);
      pushBatch(historyRes, 'movie', ['Inspiration Historique'], 14);
      pushBatch(fantasyRes, 'movie', ['Aventure & Fantastique'], 15);
      pushBatch(crimeRes, 'movie', ['Crime & Enquêtes'], 15);
      pushBatch(comedyRes, 'movie', ['Comédie'], 15);
      pushBatch(romanceRes, 'movie', ['Romance'], 14);
      pushBatch(familyRes, 'movie', ['Famille'], 14);
      pushBatch(dramaRes, 'movie', ['Drame'], 15);
      pushBatch(matureRes, 'movie', ['Interdit -18 ans'], 14);
      pushBatch(docRes, 'movie', ['Documentaire'], 14);
      pushBatch(westernRes, 'movie', ['Western'], 12);
      pushBatch(musicRes, 'movie', ['Musique'], 12);

      const seen = new Map<string, { raw: TmdbRawResult; forced?: 'movie' | 'tv'; extraCats: string[] }>();
      for (const entry of merged) {
        const mt =
          entry.forced ?? (entry.raw.media_type === 'tv' || (!entry.raw.title && Boolean(entry.raw.name)) ? 'tv' : 'movie');
        const key = `${mt}-${entry.raw.id}`;
        const existing = seen.get(key);
        if (existing) {
          for (const tag of entry.extraTags) {
            if (!existing.extraCats.includes(tag)) {
              existing.extraCats.push(tag);
            }
          }
          continue;
        }
        seen.set(key, {
          raw: entry.raw,
          forced: entry.forced,
          extraCats: [...entry.extraTags],
        });
        if (seen.size >= 520) break;
      }

      const deduped = Array.from(seen.values());
      const items = await Promise.all(
        deduped.map(async (entry, i) => {
          const mapped = mapTmdbItem(entry.raw, i, lang, entry.forced);
          for (const extraCat of entry.extraCats) {
            if (!mapped.genres.includes(extraCat)) {
              mapped.genres.push(extraCat);
            }
          }
          if (entry.extraCats.includes('Interdit -18 ans')) {
            mapped.adult = true;
          }
          if (entry.extraCats[0]) {
            mapped.category = entry.extraCats[0];
          }
          const youtubeKey =
            i < 8
              ? await fetchYoutubeTrailerKey(mapped.contentType, mapped.tmdbNumericId, tmdbLang)
              : null;
          return { ...mapped, youtubeKey };
        })
      );

      cache.set(catalogCacheKey, { expiresAt: Date.now() + 10 * 60_000, data: items });
      return items;
      })();

      inflightCatalog.set(catalogCacheKey, buildPromise);
      try {
        const items = await buildPromise;
        res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600, stale-while-revalidate=1200');
        res.json({ items, source: 'tmdb' });
      } finally {
        inflightCatalog.delete(catalogCacheKey);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TMDB error';
      res.status(502).json({ error: msg, items: [] });
    }
  });

  app.get('/api/tmdb/details/:type/:id', async (req, res) => {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid TMDB id' });
      return;
    }

    const lang = req.query.lang === 'en' ? 'en-US' : 'fr-FR';
    const shortLang = lang === 'en-US' ? 'en' : 'fr';

    try {
      const details = await tmdbFetch<{
        id?: number;
        title?: string;
        name?: string;
        overview?: string;
        poster_path?: string | null;
        backdrop_path?: string | null;
        release_date?: string;
        first_air_date?: string;
        vote_average?: number;
        runtime?: number;
        episode_run_time?: number[];
        number_of_seasons?: number;
        seasons?: { season_number?: number; name?: string; episode_count?: number }[];
        original_language?: string;
        origin_country?: string[];
        adult?: boolean;
        genres?: { id: number; name: string }[];
        created_by?: { name: string }[];
        credits?: {
          cast?: { name: string }[];
          crew?: { name: string; job: string }[];
        };
        videos?: {
          results?: { key: string; site: string; type: string; official?: boolean }[];
        };
        recommendations?: { results?: TmdbRawResult[] };
        similar?: { results?: TmdbRawResult[] };
      }>(`/${type}/${id}?language=${lang}&append_to_response=credits,videos,recommendations,similar`);

      let videos = details.videos?.results ?? [];
      if (videos.length === 0 && lang !== 'en-US') {
        const enVids = await tmdbFetch<{
          results?: { key: string; site: string; type: string; official?: boolean }[];
        }>(`/${type}/${id}/videos?language=en-US`);
        videos = enVids.results ?? [];
      }

      const ytTrailer =
        videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
        videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
        videos.find((v) => v.site === 'YouTube');

      const director =
        details.credits?.crew?.find((c) => c.job === 'Director')?.name ||
        details.created_by?.[0]?.name ||
        details.credits?.crew?.[0]?.name ||
        undefined;

      const writerJobs = new Set(['Writer', 'Screenplay', 'Story', 'Creator', 'Novel', 'Characters']);
      const crewWriters = (details.credits?.crew ?? [])
        .filter((c) => writerJobs.has(c.job))
        .map((c) => c.name);
      const createdBy = (details.created_by ?? []).map((c) => c.name);
      const writers = Array.from(new Set([...createdBy, ...crewWriters])).slice(0, 4);

      const cast = (details.credits?.cast ?? []).slice(0, 5).map((c) => c.name);

      const sourceGenreIds = (details.genres ?? []).map((g) => g.id);
      const mappedGenres = buildMappedGenres(
        sourceGenreIds,
        shortLang,
        details.original_language,
        details.origin_country,
        details.adult
      );

      const sourceGenreSet = new Set(sourceGenreIds);
      const isSourceAnim = sourceGenreIds.includes(16);
      const isSourceJaAnim =
        isSourceAnim && (details.original_language === 'ja' || Boolean(details.origin_country?.includes('JP')));

      const rawPool = [
        ...(details.recommendations?.results ?? []),
        ...(details.similar?.results ?? []),
      ];
      const seenSim = new Set<string>();
      const scoredSim: { raw: TmdbRawResult; score: number }[] = [];

      for (const cand of rawPool) {
        if (!cand.poster_path || cand.id === id || cand.media_type === 'person') continue;
        const candType = cand.media_type === 'tv' || (!cand.title && Boolean(cand.name)) ? 'tv' : type;
        const key = `${candType}-${cand.id}`;
        if (seenSim.has(key)) continue;
        seenSim.add(key);

        const candGenres = cand.genre_ids ?? [];
        const overlapCount = candGenres.filter((gid) => sourceGenreSet.has(gid)).length;
        if (sourceGenreSet.size > 0 && overlapCount === 0) continue;

        let score = overlapCount * 10;
        const candAnim = candGenres.includes(16);
        const candJaAnim = candAnim && (cand.original_language === 'ja' || Boolean(cand.origin_country?.includes('JP')));
        if (isSourceAnim && candAnim) score += 8;
        if (isSourceJaAnim && candJaAnim) score += 10;
        if (candType === type) score += 3;
        score += Math.min(5, (cand.vote_average ?? 0) / 2);

        scoredSim.push({ raw: { ...cand, media_type: candType }, score });
      }

      scoredSim.sort((a, b) => b.score - a.score);
      const similarItems = scoredSim
        .slice(0, 10)
        .map((entry, idx) => mapTmdbItem(entry.raw, idx, shortLang, entry.raw.media_type === 'tv' ? 'tv' : 'movie'));

      const seasons =
        type === 'tv'
          ? (details.seasons ?? [])
              .filter((s) => typeof s.season_number === 'number' && s.season_number > 0 && (s.episode_count ?? 0) > 0)
              .map((s) => ({
                seasonNumber: s.season_number as number,
                name: s.name || `Saison ${s.season_number}`,
                episodeCount: s.episode_count ?? 0,
              }))
          : [];

      const releaseRaw = details.release_date || details.first_air_date || '';
      const releaseYear = Number.parseInt(releaseRaw.slice(0, 4), 10);
      res.json({
        id: `tmdb-${type}-${id}`,
        tmdbNumericId: id,
        contentType: type,
        title: details.title || details.name || undefined,
        overview: details.overview || '',
        posterUrl: details.poster_path ? `${TMDB_IMG_POSTER}${details.poster_path}` : undefined,
        backdropUrl: details.backdrop_path ? `${TMDB_IMG_BACKDROP}${details.backdrop_path}` : undefined,
        releaseYear: Number.isFinite(releaseYear) ? releaseYear : undefined,
        rating: typeof details.vote_average === 'number' ? Number(details.vote_average.toFixed(1)) : undefined,
        runtimeMinutes: details.runtime || details.episode_run_time?.[0] || undefined,
        seasonsCount: details.number_of_seasons || undefined,
        seasons,
        director,
        writers,
        cast,
        youtubeKey: ytTrailer?.key || null,
        category: mappedGenres[0] || details.genres?.[0]?.name || undefined,
        genres: mappedGenres,
        genreIds: sourceGenreIds,
        originalLanguage: details.original_language,
        adult: Boolean(details.adult),
        similarItems,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TMDB details error';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/tmdb/tv/:id/season/:season', async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const season = Number.parseInt(req.params.season, 10);
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(season) || season <= 0) {
      res.status(400).json({ error: 'Invalid TV id or season' });
      return;
    }
    const lang = req.query.lang === 'en' ? 'en-US' : 'fr-FR';
    try {
      const data = await tmdbFetch<{
        season_number?: number;
        name?: string;
        episodes?: {
          episode_number?: number;
          name?: string;
          overview?: string;
          runtime?: number | null;
          still_path?: string | null;
        }[];
      }>(`/tv/${id}/season/${season}?language=${lang}`);

      const episodes = (data.episodes ?? [])
        .filter((ep) => typeof ep.episode_number === 'number' && ep.episode_number > 0)
        .map((ep) => ({
          episodeNumber: ep.episode_number as number,
          name: ep.name?.trim() || `Épisode ${ep.episode_number}`,
          overview: ep.overview?.trim() || '',
          runtime: typeof ep.runtime === 'number' && ep.runtime > 0 ? ep.runtime : null,
          stillUrl: ep.still_path ? `https://image.tmdb.org/t/p/w300${ep.still_path}` : null,
        }));

      res.json({
        seasonNumber: data.season_number ?? season,
        name: data.name || `Saison ${season}`,
        episodes,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TMDB season error';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/subtitles/proxy', async (req, res) => {
    const imdbRaw = typeof req.query.imdbId === 'string' ? req.query.imdbId.trim() : '';
    const imdbDigits = imdbRaw.replace(/^tt/i, '').replace(/\D/g, '');
    const mediaType = req.query.type === 'tv' ? 'tv' : 'movie';
    const season = Number.parseInt(String(req.query.season || '1'), 10) || 1;
    const episode = Number.parseInt(String(req.query.episode || '1'), 10) || 1;
    const langCode = String(req.query.lang || 'fr').toLowerCase().slice(0, 2);
    const title = typeof req.query.title === 'string' && req.query.title.trim() ? req.query.title.trim() : 'PopcornPlay';

    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');

    if (!imdbDigits) {
      res.send(buildFallbackWebVtt(langCode, title));
      return;
    }

    const osLangMap: Record<string, string> = { fr: 'fre', en: 'eng', es: 'spa' };
    const osLang = osLangMap[langCode] ?? 'fre';
    const cacheKey = `subs:${imdbDigits}:${mediaType}:${season}:${episode}:${osLang}`;
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now() && typeof hit.data === 'string') {
      res.send(hit.data);
      return;
    }

    try {
      const osUrl =
        mediaType === 'tv'
          ? `https://rest.opensubtitles.org/search/episode-${episode}/imdbid-${imdbDigits}/season-${season}/sublanguageid-${osLang}`
          : `https://rest.opensubtitles.org/search/imdbid-${imdbDigits}/sublanguageid-${osLang}`;
      const listRes = await fetch(osUrl, {
        headers: { 'User-Agent': 'TemporaryUserAgent' },
        signal: AbortSignal.timeout(3500),
      });
      if (listRes.ok) {
        const listJson = (await listRes.json()) as { SubFormat?: string; SubDownloadLink?: string }[];
        const picked = Array.isArray(listJson)
          ? listJson.find((item) => item.SubFormat === 'srt' && item.SubDownloadLink) ??
            listJson.find((item) => item.SubDownloadLink)
          : undefined;
        if (picked?.SubDownloadLink) {
          const dlRes = await fetch(picked.SubDownloadLink, {
            headers: { 'User-Agent': 'TemporaryUserAgent' },
            signal: AbortSignal.timeout(4500),
          });
          if (dlRes.ok) {
            const buf = Buffer.from(await dlRes.arrayBuffer());
            const rawBuf = picked.SubDownloadLink.endsWith('.gz') ? gunzipSync(buf) : buf;
            let rawText = new TextDecoder('utf-8', { fatal: false }).decode(rawBuf);
            if (rawText.includes('\uFFFD')) {
              rawText = new TextDecoder('windows-1252').decode(rawBuf);
            }
            if (rawText.includes('-->')) {
              const vtt = convertSrtToVtt(rawText);
              cache.set(cacheKey, { expiresAt: Date.now() + 30 * 60_000, data: vtt });
              res.send(vtt);
              return;
            }
          }
        }
      }
    } catch {
      // Fall back cleanly to built-in PopcornPlay WebVTT track
    }

    res.send(buildFallbackWebVtt(langCode, title));
  });

  app.get('/api/subtitles/:langFile', (req, res) => {
    const raw = (req.params.langFile || 'fr.vtt').replace(/\.vtt$/i, '').toLowerCase();
    const title = typeof req.query.title === 'string' && req.query.title.trim() ? req.query.title.trim() : 'PopcornPlay';
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buildFallbackWebVtt(raw, title));
  });

  app.get('/api/sources/resolve', async (req, res) => {
    const tmdbIdRaw = typeof req.query.tmdbId === 'string' ? Number.parseInt(req.query.tmdbId, 10) : NaN;
    const tmdbId = Number.isFinite(tmdbIdRaw) && tmdbIdRaw > 0 ? tmdbIdRaw : null;
    const mediaType = req.query.type === 'tv' ? 'tv' : 'movie';
    const seasonRaw = typeof req.query.season === 'string' ? Number.parseInt(req.query.season, 10) : 1;
    const episodeRaw = typeof req.query.episode === 'string' ? Number.parseInt(req.query.episode, 10) : 1;
    const season = Number.isFinite(seasonRaw) && seasonRaw > 0 ? seasonRaw : 1;
    const episode = Number.isFinite(episodeRaw) && episodeRaw > 0 ? episodeRaw : 1;
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const passedYt = typeof req.query.youtubeKey === 'string' ? req.query.youtubeKey.trim() : '';
    const rawSample =
      typeof req.query.sampleStreamUrl === 'string' && req.query.sampleStreamUrl.trim()
        ? req.query.sampleStreamUrl.trim()
        : '';
    const sampleUrl =
      rawSample && !rawSample.includes('media.w3.org') && !rawSample.includes('gtv-videos-bucket')
        ? rawSample
        : SAMPLE_STREAMS[0];
    const lang = req.query.lang === 'en' ? 'en-US' : 'fr-FR';

    const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    const isAnimeHint =
      req.query.isAnime === '1' ||
      /anim[eé]|sh[ōo]nen|isekai|seinen|japon|manga|otaku/i.test(category);

    const preferredAnimeVersion: 'vf' | 'vostfr' =
      req.query.animeVersion === 'vostfr'
        ? 'vostfr'
        : req.query.animeVersion === 'vf'
          ? 'vf'
          : lang === 'fr-FR'
            ? 'vf'
            : 'vostfr';

    const preferredAutoFlixLang: 'vf' | 'vostfr' | 'vo' =
      req.query.animeVersion === 'vostfr'
        ? 'vostfr'
        : req.query.animeVersion === 'vf'
          ? 'vf'
          : lang === 'fr-FR'
            ? 'vf'
            : 'vo';

    const imdbId = tmdbId ? await fetchTmdbImdbId(mediaType, tmdbId) : null;

    const [archiveMp4, tmdbYt, animeResolved, autoflixResolved, freeflixResolved] = await Promise.all([
      !tmdbId ? resolveArchiveMp4(title) : Promise.resolve(null),
      !passedYt && tmdbId ? fetchYoutubeTrailerKey(mediaType, tmdbId, lang) : Promise.resolve(null),
      isAnimeHint && title
        ? Promise.race([
            resolveAnimeEpisode({
              title,
              season,
              episode,
              version: preferredAnimeVersion,
              isMovie: mediaType === 'movie',
            }).catch(() => null),
            new Promise<null>((r) => setTimeout(() => r(null), 5500)),
          ])
        : Promise.resolve(null),
      tmdbId && title
        ? Promise.race([
            resolveAutoFlixStream({
              tmdbId,
              title,
              type: mediaType,
              season,
              episode,
              lang: preferredAutoFlixLang,
            }).catch(() => null),
            new Promise<null>((r) => setTimeout(() => r(null), 10000)),
          ])
        : Promise.resolve(null),
      tmdbId
        ? Promise.race([
            resolveFreeFlixStream({
              tmdbId,
              imdbId,
              title,
              type: mediaType,
              season,
              episode,
              lang: preferredAutoFlixLang,
            }).catch(() => null),
            new Promise<null>((r) => setTimeout(() => r(null), 10000)),
          ])
        : Promise.resolve(null),
    ]);

    const ytKey = passedYt || tmdbYt || '';
    const fallbackMp4Url = archiveMp4 ?? sampleUrl;
    const titleParam = title ? `?title=${encodeURIComponent(title)}` : '';
    const buildSubUrl = (subLang: 'fr' | 'en' | 'es') => {
      if (!imdbId) return `/api/subtitles/${subLang}.vtt${titleParam}`;
      const qs = new URLSearchParams({
        imdbId,
        type: mediaType,
        season: String(season),
        episode: String(episode),
        lang: subLang,
        title: title || 'PopcornPlay',
      });
      return `/api/subtitles/proxy?${qs.toString()}`;
    };

    const subtitleTracks =
      freeflixResolved?.subtitleTracks && freeflixResolved.subtitleTracks.length > 0
        ? freeflixResolved.subtitleTracks
        : [
            { lang: 'fr', label: 'Français', src: buildSubUrl('fr') },
            { lang: 'en', label: 'English', src: buildSubUrl('en') },
            { lang: 'es', label: 'Español', src: buildSubUrl('es') },
          ];

    const mp4Qualities = [
      { label: '1080p', url: fallbackMp4Url },
      { label: '720p', url: SAMPLE_STREAMS[1] ?? fallbackMp4Url },
      { label: '480p', url: SAMPLE_STREAMS[5] ?? fallbackMp4Url },
    ];

    // CineFlix FR embed (HTTP 200 verified, French UI, French subtitles, postMessage host sync)
    const cineflixEmbedUrl =
      mediaType === 'tv'
        ? `https://cineflix.click/embed/tv/${tmdbId}/${season}/${episode}?lang=fr&audio=fr&sub=fr&logo=0&title=0&color=6C151E&episodes=1&autoskip=1`
        : `https://cineflix.click/embed/movie/${tmdbId}?lang=fr&audio=fr&sub=fr&logo=0&title=0&color=6C151E&autoskip=1`;

    // Direct Frembed VF / VOSTFR embed (updated domain frembed.cv, avoids dead frembed.rest redirect)
    const frembedEmbedUrl =
      mediaType === 'tv'
        ? `https://frembed.cv/embed/serie/${tmdbId}?sa=${season}&epi=${episode}`
        : `https://frembed.cv/embed/movie/${tmdbId}`;

    // Internal VidLink AdBlock + Playback Bridge Proxy
    const vidlinkProxyUrl =
      mediaType === 'tv'
        ? `/vl/tv/${tmdbId}/${season}/${episode}?primaryColor=6C151E&secondaryColor=F5DABF&autoplay=true`
        : `/vl/movie/${tmdbId}?primaryColor=6C151E&secondaryColor=F5DABF&autoplay=true`;

    type SourceOption = {
      id: string;
      label: string;
      shortLabel: string;
      sourceType: 'stream_url' | 'embed_url';
      url: string;
      hostControl: 'full' | 'youtube' | 'embed';
      quality: string;
      note: string;
      languageCategory: 'fr' | 'en' | 'multi' | 'other';
      languageLabel: string;
      qualities?: { label: string; url: string }[];
      audioLanguages?: { code: string; label: string }[];
      subtitleTracks?: { lang: string; label: string; src: string }[];
    };

    // Single unified primary PopcornPlay MP4 player (AutoFlix-CLI + Movix + Video.js HTML5/JS)
    const primaryPopcornSource: SourceOption =
      autoflixResolved?.ok && autoflixResolved.stream
        ? {
            id: 'direct',
            label: `PopcornPlay MP4 (Video.js · AutoFlix ${autoflixResolved.stream.lang})`,
            shortLabel: 'PopcornPlay MP4',
            sourceType: 'stream_url',
            url: autoflixResolved.stream.proxiedUrl,
            hostControl: 'full',
            quality: autoflixResolved.stream.quality,
            note: `AutoFlix (${autoflixResolved.stream.provider} · ${autoflixResolved.stream.playerName}) · Video.js HTML5 & Synchro Hôte`,
            languageCategory: 'multi',
            languageLabel: `${autoflixResolved.stream.lang} · Video.js / AutoFlix`,
            qualities: [
              { label: autoflixResolved.stream.quality, url: autoflixResolved.stream.proxiedUrl },
              ...(autoflixResolved.alternatives ?? []).map((alt) => ({
                label: `${alt.playerName} (${alt.lang})`,
                url: alt.proxiedUrl,
              })),
            ],
            audioLanguages: [
              { code: 'fr', label: 'Français (VF / ST)' },
              { code: 'en', label: 'English (VO)' },
              { code: 'es', label: 'Español' },
            ],
            subtitleTracks,
          }
        : !tmdbId
          ? {
              id: 'direct',
              label: 'PopcornPlay MP4 (Video.js · Contrôle Hôte)',
              shortLabel: 'PopcornPlay MP4',
              sourceType: 'stream_url',
              url: fallbackMp4Url,
              hostControl: 'full',
              quality: '1080p MP4',
              note: 'Lecteur Video.js HTML5 PopcornPlay · Pistes VTT & Synchro exacte sans pub',
              languageCategory: 'multi',
              languageLabel: 'Multilingue (FR / EN / ES)',
              qualities: mp4Qualities,
              audioLanguages: [
                { code: 'fr', label: 'Français (VF)' },
                { code: 'en', label: 'English (VO)' },
                { code: 'es', label: 'Español' },
              ],
              subtitleTracks,
            }
          : {
              id: 'direct',
              label: 'PopcornPlay MP4 (Video.js · AutoFlix)',
              shortLabel: 'PopcornPlay MP4',
              sourceType: 'stream_url',
              url: 'autoflix://pending',
              hostControl: 'full',
              quality: '1080p HD',
              note: 'Lecteur Video.js HTML5 PopcornPlay · Movix / French-Stream / Coflix & contrôle Hôte',
              languageCategory: 'multi',
              languageLabel: 'Français & VO · Video.js / AutoFlix',
              audioLanguages: [
                { code: 'fr', label: 'Français (VF / ST)' },
                { code: 'en', label: 'English (VO)' },
                { code: 'es', label: 'Español' },
              ],
              subtitleTracks,
            };

    const sources: SourceOption[] = [primaryPopcornSource];

    // PopcornPlay Premium (FreeFlix-CLI inspired: PurStream 1080p MULTI HLS + OpenSubtitles Stremio v3)
    if (tmdbId) {
      const premiumOption: SourceOption =
        freeflixResolved?.ok && freeflixResolved.stream
          ? {
              id: 'freeflix',
              label: `PopcornPlay Premium (FreeFlix · ${freeflixResolved.stream.lang})`,
              shortLabel: 'PopcornPlay Premium',
              sourceType: 'stream_url',
              url: freeflixResolved.stream.proxiedUrl,
              hostControl: 'full',
              quality: freeflixResolved.stream.quality,
              note: freeflixResolved.stream.multiAudio
                ? 'FreeFlix · 1080p MULTI (FR/EN) + sous-titres OpenSubtitles · Contrôle Hôte'
                : `FreeFlix (${freeflixResolved.stream.provider} · ${freeflixResolved.stream.playerName}) + OpenSubtitles`,
              languageCategory: 'multi',
              languageLabel: freeflixResolved.stream.multiAudio
                ? 'MULTI (FR / EN) · FreeFlix + OpenSubtitles'
                : `${freeflixResolved.stream.lang} · FreeFlix + OpenSubtitles`,
              qualities: [
                { label: freeflixResolved.stream.quality, url: freeflixResolved.stream.proxiedUrl },
                ...(freeflixResolved.alternatives ?? []).map((alt) => ({
                  label: `${alt.playerName} (${alt.lang})`,
                  url: alt.proxiedUrl,
                })),
              ],
              audioLanguages: [
                { code: 'fr', label: 'Français (VF / ST)' },
                { code: 'en', label: 'English (VO)' },
                { code: 'es', label: 'Español' },
              ],
              subtitleTracks,
            }
          : {
              id: 'freeflix',
              label: 'PopcornPlay Premium (FreeFlix · Multi + OpenSubtitles)',
              shortLabel: 'PopcornPlay Premium',
              sourceType: 'stream_url',
              url: 'freeflix://pending',
              hostControl: 'full',
              quality: '1080p MULTI',
              note: 'FreeFlix · Flux 1080p multi-audio + sous-titres OpenSubtitles · Contrôle Hôte',
              languageCategory: 'multi',
              languageLabel: 'MULTI (FR / EN) · FreeFlix',
              audioLanguages: [
                { code: 'fr', label: 'Français (VF / ST)' },
                { code: 'en', label: 'English (VO)' },
                { code: 'es', label: 'Español' },
              ],
              subtitleTracks,
            };
      if (freeflixResolved?.ok && freeflixResolved.stream?.multiAudio) {
        sources.unshift(premiumOption);
      } else {
        sources.push(premiumOption);
      }
    }

    if (animeResolved?.ok && animeResolved.stream) {
      const st = animeResolved.stream;
      const animeOption: SourceOption = {
        id: 'animesama',
        label: `PopcornPlay Anime (${animeResolved.version.toUpperCase()} · ${st.type === 'embed' ? 'Embed' : 'Lecteur Natif'})`,
        shortLabel: 'PopcornPlay Anime',
        sourceType: st.type === 'embed' ? 'embed_url' : 'stream_url',
        url: st.url,
        hostControl: st.hostControl,
        quality: st.quality,
        note: `Dédié Animés · ${animeResolved.title} · ${animeResolved.totalEpisodes} ép. (${animeResolved.availableVersions.map((v) => v.toUpperCase()).join(' / ') || animeResolved.version.toUpperCase()})`,
        languageCategory: 'fr',
        languageLabel: `Animé (${animeResolved.version.toUpperCase()})`,
      };
      if (isAnimeHint && st.type !== 'embed') {
        sources.unshift(animeOption);
      } else {
        sources.push(animeOption);
      }
    }

    if (tmdbId) {
      sources.push(
        {
          id: 'frembed',
          label: 'Frembed VF / VOSTFR (Catalogue Français)',
          shortLabel: 'Frembed VF',
          sourceType: 'embed_url',
          url: frembedEmbedUrl,
          hostControl: 'embed',
          quality: '1080p VF',
          note: 'Domaine direct frembed.cv · Serveurs VF & VOSTFR dédiés',
          languageCategory: 'fr',
          languageLabel: 'Français (VF / VOSTFR)',
        },
        {
          id: 'cineflix',
          label: 'CineFlix FR (25 Serveurs · Sous-titres FR)',
          shortLabel: 'CineFlix FR',
          sourceType: 'embed_url',
          url: cineflixEmbedUrl,
          hostControl: 'full',
          quality: '1080p / 4K',
          note: '25 serveurs auto · Menus FR, sous-titres FR & synchro Hôte',
          languageCategory: 'fr',
          languageLabel: 'Français (Interface & Sous-titres FR)',
        },
        {
          id: 'vidlink',
          label: 'VidLink Anti-Pub (Proxy PopcornPlay)',
          shortLabel: 'VidLink FR',
          sourceType: 'embed_url',
          url: vidlinkProxyUrl,
          hostControl: 'full',
          quality: '1080p HD',
          note: 'Proxy interne PopcornPlay · Bloqueur de pub & contrôle Hôte intégré',
          languageCategory: 'fr',
          languageLabel: 'Français / Multilingue',
        },
        {
          id: 'vidprime',
          label: 'VidPrime Multi-Serveurs (International)',
          shortLabel: 'VidPrime',
          sourceType: 'embed_url',
          url:
            mediaType === 'tv'
              ? `https://vidprime.top/tv/${tmdbId}/${season}/${episode}`
              : `https://vidprime.top/movie/${tmdbId}`,
          hostControl: 'embed',
          quality: '1080p HD',
          note: 'Serveurs internationaux haute disponibilité · Vérifié HTTP 200',
          languageCategory: 'other',
          languageLabel: 'Autres langues · Multi',
        },
        {
          id: 'vidsrc',
          label: 'VidSrc HD (English Original)',
          shortLabel: 'VidSrc',
          sourceType: 'embed_url',
          url:
            mediaType === 'tv'
              ? `https://vidsrc.sh/embed/tv/${tmdbId}/${season}/${episode}/`
              : `https://vidsrc.sh/embed/movie/${tmdbId}/`,
          hostControl: 'embed',
          quality: '1080p HD',
          note: 'Lecteur direct VidSrc · English HD vérifié HTTP 200',
          languageCategory: 'en',
          languageLabel: 'English HD',
        }
      );
    }

    if (ytKey) {
      sources.push({
        id: 'youtube',
        label: 'YouTube Sync (Contrôle Hôte API)',
        shortLabel: 'YouTube Sync',
        sourceType: 'embed_url',
        url: `https://www.youtube.com/embed/${encodeURIComponent(ytKey)}?autoplay=1&enablejsapi=1&rel=0&playsinline=1`,
        hostControl: 'youtube',
        quality: '1080p',
        note: 'Play/Pause/Timeline pilotés par l’hôte',
        languageCategory: 'multi',
        languageLabel: 'Multilingue · Bande-annonce',
      });
    }

    res.json({ sources });
  });

  app.get('/api/background/resolve', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'URL manquante' });
      return;
    }

    const cacheKey = `bg-resolve:${rawUrl}`;
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      res.json(hit.data);
      return;
    }

    const safeInitial = await validatePublicHttpUrl(rawUrl);
    if (!safeInitial) {
      res.status(400).json({ error: 'URL invalide ou non autorisée' });
      return;
    }

    if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(safeInitial.pathname)) {
      const payload = {
        ok: true,
        mediaType: 'video' as const,
        directUrl: safeInitial.toString(),
        url: `/api/background/stream?url=${encodeURIComponent(safeInitial.toString())}`,
      };
      cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, data: payload });
      res.json(payload);
      return;
    }

    if (/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(safeInitial.pathname)) {
      const payload = {
        ok: true,
        mediaType: 'image' as const,
        directUrl: safeInitial.toString(),
        url: safeInitial.toString(),
      };
      cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, data: payload });
      res.json(payload);
      return;
    }

    try {
      const pageRes = await fetch(safeInitial.toString(), {
        redirect: 'follow',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,video/*,image/*;q=0.8,*/*;q=0.7',
          'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
        },
        signal: AbortSignal.timeout(9000),
      });

      const finalUrl = pageRes.url || safeInitial.toString();
      const safeFinal = await validatePublicHttpUrl(finalUrl);
      if (!safeFinal) {
        res.status(400).json({ error: 'Redirection non autorisée' });
        return;
      }

      const contentType = (pageRes.headers.get('content-type') || '').toLowerCase();
      if (contentType.startsWith('video/')) {
        const payload = {
          ok: true,
          mediaType: 'video' as const,
          directUrl: finalUrl,
          url: `/api/background/stream?url=${encodeURIComponent(finalUrl)}`,
        };
        cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, data: payload });
        res.json(payload);
        return;
      }
      if (contentType.startsWith('image/')) {
        const payload = {
          ok: true,
          mediaType: 'image' as const,
          directUrl: finalUrl,
          url: finalUrl,
        };
        cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, data: payload });
        res.json(payload);
        return;
      }

      const html = (await pageRes.text()).slice(0, 1_500_000);
      const { videoUrl, imageUrl } = extractVideoAndImageFromHtml(html, finalUrl);

      if (videoUrl) {
        const safeVideo = await validatePublicHttpUrl(videoUrl);
        if (safeVideo) {
          const payload = {
            ok: true,
            mediaType: 'video' as const,
            directUrl: safeVideo.toString(),
            url: `/api/background/stream?url=${encodeURIComponent(safeVideo.toString())}`,
            posterUrl: imageUrl,
          };
          cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, data: payload });
          res.json(payload);
          return;
        }
      }

      if (imageUrl) {
        const safeImg = await validatePublicHttpUrl(imageUrl);
        if (safeImg) {
          const payload = {
            ok: true,
            mediaType: 'image' as const,
            directUrl: safeImg.toString(),
            url: safeImg.toString(),
          };
          cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, data: payload });
          res.json(payload);
          return;
        }
      }

      res.status(404).json({ error: 'Aucune vidéo MP4 ou image trouvée sur ce lien' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur de résolution du fond';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/background/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const safeUrl = rawUrl ? await validatePublicHttpUrl(rawUrl) : null;
    if (!safeUrl) {
      res.status(400).send('Invalid background stream URL');
      return;
    }

    try {
      const headers: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: '*/*',
      };
      if (/pinimg\.com|pinterest\./i.test(safeUrl.hostname)) {
        headers.Referer = 'https://www.pinterest.com/';
      }
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }

      const upstream = await fetch(safeUrl.toString(), {
        redirect: 'follow',
        headers,
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).send('Upstream media error');
        return;
      }

      const ct = (upstream.headers.get('content-type') || 'video/mp4').toLowerCase();
      if (!ct.startsWith('video/') && !ct.startsWith('image/') && !ct.includes('octet-stream')) {
        res.status(415).send('Unsupported background content type');
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', ct.includes('octet-stream') ? 'video/mp4' : ct);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      const acceptRanges = upstream.headers.get('accept-ranges') || 'bytes';
      res.setHeader('Accept-Ranges', acceptRanges);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (!upstream.body) {
        res.end();
        return;
      }
      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.destroy();
      });
      res.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) res.status(502).send('Background stream failed');
    }
  });

  // Official Sketchfab GLB download proxy with bounded disk cache (requires server-side SKETCHFAB_API_TOKEN)
  const sfCacheDir = '/tmp/popcorn_sf_cache';
  const sfMaxCacheBytes = 95 * 1024 * 1024;
  const sfInflightDownloads = new Map<string, Promise<string | null>>();
  let sfRateLimitedUntil = 0;

  const ensureSfCacheDir = () => {
    try {
      fs.mkdirSync(sfCacheDir, { recursive: true });
    } catch {
      // ignore mkdir errors
    }
  };

  /**
   * Convert removed glTF extension `KHR_materials_pbrSpecularGlossiness` into standard
   * `pbrMetallicRoughness` so Three.js >= 0.150 GLTFLoader renders legacy Sketchfab GLBs cleanly.
   */
  const convertSpecGlossGlbBuffer = (input: Buffer): { buffer: Buffer; changed: boolean } => {
    if (input.length < 28) return { buffer: input, changed: false };
    if (input.readUInt32LE(0) !== 0x46546c67 || input.readUInt32LE(4) !== 2) {
      return { buffer: input, changed: false };
    }
    const jsonChunkLen = input.readUInt32LE(12);
    const jsonChunkType = input.readUInt32LE(16);
    if (jsonChunkType !== 0x4e4f534a || 20 + jsonChunkLen > input.length) {
      return { buffer: input, changed: false };
    }
    const rawJsonStr = input.subarray(20, 20 + jsonChunkLen).toString('utf8');
    if (!rawJsonStr.includes('KHR_materials_pbrSpecularGlossiness')) {
      return { buffer: input, changed: false };
    }
    try {
      const json = JSON.parse(rawJsonStr) as {
        extensionsRequired?: string[];
        extensionsUsed?: string[];
        materials?: Array<{
          pbrMetallicRoughness?: Record<string, unknown>;
          extensions?: Record<string, unknown>;
        }>;
      };
      if (Array.isArray(json.materials)) {
        for (const mat of json.materials) {
          const sg = mat.extensions?.KHR_materials_pbrSpecularGlossiness as
            | {
                diffuseFactor?: number[];
                diffuseTexture?: Record<string, unknown>;
                glossinessFactor?: number;
                specularFactor?: number[];
              }
            | undefined;
          if (!sg) continue;
          const pbr: Record<string, unknown> = mat.pbrMetallicRoughness
            ? { ...mat.pbrMetallicRoughness }
            : {};
          if (Array.isArray(sg.diffuseFactor) && pbr.baseColorFactor === undefined) {
            pbr.baseColorFactor = sg.diffuseFactor;
          }
          if (sg.diffuseTexture && pbr.baseColorTexture === undefined) {
            pbr.baseColorTexture = sg.diffuseTexture;
          }
          if (pbr.metallicFactor === undefined) {
            const spec = Array.isArray(sg.specularFactor) ? sg.specularFactor : null;
            const maxSpec = spec ? Math.max(spec[0] ?? 0, spec[1] ?? 0, spec[2] ?? 0) : 0.1;
            pbr.metallicFactor = maxSpec > 0.45 ? 0.55 : 0.08;
          }
          if (pbr.roughnessFactor === undefined) {
            const gloss = typeof sg.glossinessFactor === 'number' ? sg.glossinessFactor : 0.45;
            pbr.roughnessFactor = Math.max(0.12, Math.min(0.95, 1 - gloss));
          }
          mat.pbrMetallicRoughness = pbr;
          if (mat.extensions) {
            delete mat.extensions.KHR_materials_pbrSpecularGlossiness;
            if (Object.keys(mat.extensions).length === 0) {
              delete mat.extensions;
            }
          }
        }
      }
      if (Array.isArray(json.extensionsRequired)) {
        json.extensionsRequired = json.extensionsRequired.filter(
          (e) => e !== 'KHR_materials_pbrSpecularGlossiness'
        );
        if (json.extensionsRequired.length === 0) delete json.extensionsRequired;
      }
      if (Array.isArray(json.extensionsUsed)) {
        json.extensionsUsed = json.extensionsUsed.filter(
          (e) => e !== 'KHR_materials_pbrSpecularGlossiness'
        );
        if (json.extensionsUsed.length === 0) delete json.extensionsUsed;
      }

      const nextJsonRaw = Buffer.from(JSON.stringify(json), 'utf8');
      const padLen = (4 - (nextJsonRaw.length % 4)) % 4;
      const nextJsonBuf =
        padLen > 0 ? Buffer.concat([nextJsonRaw, Buffer.alloc(padLen, 0x20)]) : nextJsonRaw;
      const tail = input.subarray(20 + jsonChunkLen);
      const totalLen = 12 + 8 + nextJsonBuf.length + tail.length;
      const header = Buffer.alloc(20);
      header.writeUInt32LE(0x46546c67, 0);
      header.writeUInt32LE(2, 4);
      header.writeUInt32LE(totalLen, 8);
      header.writeUInt32LE(nextJsonBuf.length, 12);
      header.writeUInt32LE(0x4e4f534a, 16);
      return { buffer: Buffer.concat([header, nextJsonBuf, tail]), changed: true };
    } catch {
      return { buffer: input, changed: false };
    }
  };

  const ensureNormalizedGlbFile = (filePath: string) => {
    try {
      const stat = fs.statSync(filePath);
      if (stat.size <= 1024 || stat.size > sfMaxCacheBytes) return;
      const fd = fs.openSync(filePath, 'r');
      let needsPatch = false;
      try {
        const hdr = Buffer.alloc(20);
        if (fs.readSync(fd, hdr, 0, 20, 0) === 20 && hdr.readUInt32LE(0) === 0x46546c67) {
          const jsonLen = hdr.readUInt32LE(12);
          const jsonType = hdr.readUInt32LE(16);
          if (jsonType === 0x4e4f534a && jsonLen > 0 && jsonLen < 16 * 1024 * 1024) {
            const jsonBuf = Buffer.alloc(jsonLen);
            if (fs.readSync(fd, jsonBuf, 0, jsonLen, 20) === jsonLen) {
              needsPatch = jsonBuf.toString('utf8').includes('KHR_materials_pbrSpecularGlossiness');
            }
          }
        }
      } finally {
        fs.closeSync(fd);
      }
      if (!needsPatch) return;
      const fullBuf = fs.readFileSync(filePath);
      const { buffer, changed } = convertSpecGlossGlbBuffer(fullBuf);
      if (changed) {
        const tmpPath = `${filePath}.${process.pid}.${Date.now()}.compat.tmp`;
        fs.writeFileSync(tmpPath, buffer);
        fs.renameSync(tmpPath, filePath);
      }
    } catch {
      // Leave original file untouched if normalization fails
    }
  };

  const getSketchfabToken = (): string => {
    const candidates = [
      process.env.SKETCHFAB_API_TOKEN,
      process.env.SKETCHFAB_API_KEY,
      process.env.SKETCHFAB_API,
    ];
    for (const candidate of candidates) {
      const cleaned = (candidate || '')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .trim()
        .replace(/^["']+|["']+$/g, '')
        .replace(/^Token\s+/i, '')
        .trim();
      if (cleaned) return cleaned;
    }
    return '';
  };

  app.get('/api/sketchfab/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const configured = Boolean(getSketchfabToken());
    const envName = process.env.VERCEL === '1' || process.env.VERCEL_ENV
      ? 'vercel'
      : process.env.K_SERVICE || process.env.NODE_ENV || 'node';
    res.json({ configured, env: envName });
  });

  app.get('/api/sketchfab/model/:uid', async (req, res) => {
    const token = getSketchfabToken();
    if (!token) {
      const envName = process.env.VERCEL === '1' || process.env.VERCEL_ENV
        ? 'vercel'
        : process.env.K_SERVICE || process.env.NODE_ENV || 'node';
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).json({
        ok: false,
        needsToken: true,
        reason: 'missing_token',
        error: `SKETCHFAB_API_TOKEN not configured [${envName}]`,
      });
      return;
    }
    const uid = String(req.params.uid || '').trim().toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(uid)) {
      res.status(400).json({ ok: false, error: 'Invalid Sketchfab model UID' });
      return;
    }

    const mode = String(req.query.mode || '').toLowerCase();
    const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
    const wantsUrlJson = mode === 'url';
    const wantsRedirect = mode === 'redirect' || (isVercel && mode !== 'proxy' && !wantsUrlJson);

    if (!wantsUrlJson && !wantsRedirect) {
      ensureSfCacheDir();
    }
    const cachedFile = path.join(sfCacheDir, `${uid}.glb`);
    const serveCachedFile = (filePath: string) => {
      ensureNormalizedGlbFile(filePath);
      const stat = fs.statSync(filePath);
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.setHeader('Content-Length', String(stat.size));
      const stream = fs.createReadStream(filePath);
      stream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.destroy();
      });
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    };

    try {
      if (!wantsUrlJson && !wantsRedirect) {
        if (fs.existsSync(cachedFile) && fs.statSync(cachedFile).size > 1024) {
          serveCachedFile(cachedFile);
          return;
        }

        const existing = sfInflightDownloads.get(uid);
        if (existing) {
          const donePath = await existing;
          if (donePath && fs.existsSync(donePath)) {
            serveCachedFile(donePath);
            return;
          }
        }
      }

      const cacheKey = `sf_glb_url_${uid}`;
      let glbUrl: string | null = null;
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now() && typeof cached.data === 'string') {
        glbUrl = cached.data;
      } else {
        const now = Date.now();
        if (sfRateLimitedUntil > now) {
          const waitSec = Math.max(1, Math.min(30, Math.ceil((sfRateLimitedUntil - now) / 1000)));
          res.setHeader('Retry-After', String(waitSec));
          res.status(429).json({
            ok: false,
            needsToken: false,
            retryAfter: waitSec,
            error: 'Sketchfab API rate limit active, retry shortly',
          });
          return;
        }

        let metaRes: Response | null = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          metaRes = await fetch(`https://api.sketchfab.com/v3/models/${uid}/download`, {
            headers: { Authorization: `Token ${token}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(12000),
          });
          if (metaRes.status !== 429) break;
          const retryHeader = Number.parseInt(metaRes.headers.get('retry-after') || '0', 10);
          if (attempt === 0 && (!retryHeader || retryHeader <= 3)) {
            await new Promise((r) => setTimeout(r, Math.max(1000, (retryHeader || 1) * 1000)));
            continue;
          }
          const cooldownSec = Math.max(3, Math.min(30, retryHeader || 6));
          sfRateLimitedUntil = Date.now() + cooldownSec * 1000;
          res.setHeader('Retry-After', String(cooldownSec));
          break;
        }
        if (!metaRes || !metaRes.ok) {
          const status = metaRes?.status || 502;
          res.status(status === 401 ? 503 : status).json({
            ok: false,
            needsToken: status === 401,
            reason: status === 401 ? 'invalid_token' : undefined,
            error: `Sketchfab download API returned ${status}`,
          });
          return;
        }
        const meta = (await metaRes.json()) as { glb?: { url?: string }; gltf?: { url?: string } };
        const rawGlbUrl = meta.glb?.url || null;
        if (!rawGlbUrl) {
          res.status(404).json({ ok: false, error: 'No GLB format available for this Sketchfab model' });
          return;
        }
        const validated = await validatePublicHttpUrl(rawGlbUrl);
        if (!validated) {
          res.status(403).json({ ok: false, error: 'Blocked download host' });
          return;
        }
        glbUrl = validated.toString();
        cache.set(cacheKey, { expiresAt: Date.now() + 240_000, data: glbUrl });
      }

      if (wantsUrlJson) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, url: glbUrl });
        return;
      }

      if (wantsRedirect) {
        res.setHeader('Cache-Control', 'no-store');
        res.redirect(302, glbUrl);
        return;
      }

      const upstream = await fetch(glbUrl, { signal: AbortSignal.timeout(45000) });
      if (!upstream.ok || !upstream.body) {
        res.status(upstream.status || 502).send('Failed to stream Sketchfab GLB');
        return;
      }

      const contentLen = Number.parseInt(upstream.headers.get('content-length') || '0', 10);
      if (contentLen > 0 && contentLen <= sfMaxCacheBytes) {
        const tmpFile = `${cachedFile}.${process.pid}.${Date.now()}.tmp`;
        let resolveDownload: (p: string | null) => void = () => {};
        const downloadPromise = new Promise<string | null>((resolve) => {
          resolveDownload = resolve;
        });
        sfInflightDownloads.set(uid, downloadPromise);

        const fileOut = fs.createWriteStream(tmpFile);
        let written = 0;
        let failed = false;

        const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
        nodeStream.on('data', (chunk: Buffer) => {
          written += chunk.length;
          if (!failed && written <= sfMaxCacheBytes) {
            fileOut.write(chunk);
          }
        });
        nodeStream.on('error', () => {
          failed = true;
          fileOut.destroy();
          try { fs.unlinkSync(tmpFile); } catch { /* ignore */ }
          sfInflightDownloads.delete(uid);
          resolveDownload(null);
        });
        fileOut.on('error', () => {
          failed = true;
          try { fs.unlinkSync(tmpFile); } catch { /* ignore */ }
          sfInflightDownloads.delete(uid);
          resolveDownload(null);
        });
        await new Promise<void>((resolve) => {
          nodeStream.on('end', () => {
            fileOut.end(() => resolve());
          });
          nodeStream.on('error', () => resolve());
        });

        if (!failed && written === contentLen && fs.existsSync(tmpFile)) {
          try {
            fs.renameSync(tmpFile, cachedFile);
            ensureNormalizedGlbFile(cachedFile);
            sfInflightDownloads.delete(uid);
            resolveDownload(cachedFile);
            serveCachedFile(cachedFile);
            return;
          } catch {
            try { fs.unlinkSync(tmpFile); } catch { /* ignore */ }
          }
        }
        try { fs.unlinkSync(tmpFile); } catch { /* ignore */ }
        sfInflightDownloads.delete(uid);
        resolveDownload(null);
        if (!res.headersSent) res.status(502).json({ ok: false, error: 'Incomplete Sketchfab GLB download' });
        return;
      }

      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      if (contentLen > 0) res.setHeader('Content-Length', String(contentLen));
      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.destroy();
      });
      res.on('close', () => nodeStream.destroy());
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) res.status(502).json({ ok: false, error: 'Sketchfab GLB fetch failed' });
    }
  });

  app.all(['/api/mercury', '/vl/api/mercury', '/api/venus', '/vl/api/venus', '/sacdn', '/vl/sacdn'], (_req, res) => {
    res.status(200).type('application/javascript').send('/* blocked by PopcornPlay */');
  });

  app.all('/vl/{*splat}', async (req, res) => {
    const stripped = req.originalUrl.replace(/^\/vl/, '') || '/';
    await proxyVidlinkRequest(stripped, req, res);
  });

  app.all('/api/b/{*splat}', async (req, res) => {
    await proxyVidlinkRequest(req.originalUrl, req, res);
  });

  app.all('/api/skip-events', async (req, res) => {
    await proxyVidlinkRequest(req.originalUrl, req, res);
  });

  app.all('/_next/{*splat}', async (req, res) => {
    await proxyVidlinkRequest(req.originalUrl, req, res);
  });

  app.get('/script.js', async (req, res) => {
    await proxyVidlinkRequest(req.originalUrl, req, res);
  });

  app.get('/fu.wasm', async (req, res) => {
    await proxyVidlinkRequest(req.originalUrl, req, res);
  });

  // Admin payment request email alerts (Resend API or Gmail/SMTP via nodemailer)
  const payNotifyBuckets = new Map<string, number[]>();

  const getEmailProviderStatus = () => {
    const adminEmail = (process.env.ADMIN_NOTIFY_EMAIL || 'shallare19@gmail.com').trim();
    const hasBrevo = Boolean(process.env.BREVO_API_KEY?.trim());
    const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
    const hasSmtp = Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
    const providers: Array<'brevo' | 'resend' | 'smtp'> = [];
    if (hasBrevo) providers.push('brevo');
    if (hasResend) providers.push('resend');
    if (hasSmtp) providers.push('smtp');
    return {
      configured: providers.length > 0,
      provider: providers[0] ?? 'none',
      providers,
      hasBrevoSender: Boolean(process.env.BREVO_SENDER_EMAIL?.trim()),
      smtpHost: process.env.SMTP_HOST?.trim() || (hasSmtp ? 'smtp.gmail.com' : ''),
      smtpPort: hasSmtp ? Number.parseInt(process.env.SMTP_PORT || '465', 10) || 465 : 0,
      hasSmtpFrom: Boolean(process.env.SMTP_FROM?.trim()),
      adminEmail,
    };
  };

  app.get('/api/payments/notify/status', async (req, res) => {
    const st = getEmailProviderStatus();
    res.setHeader('Cache-Control', 'no-store');
    const user = await verifyFirebaseUser(req.headers.authorization);
    const isAdminUser = Boolean(user && user.email && user.email === ADMIN_EMAIL_LOWER);
    if (!isAdminUser) {
      res.json({ configured: st.configured });
      return;
    }
    res.json({
      configured: st.configured,
      provider: st.provider,
      providers: st.providers,
      hasBrevoSender: st.hasBrevoSender,
      smtpHost: st.smtpHost,
      smtpPort: st.smtpPort,
      hasSmtpFrom: st.hasSmtpFrom,
      adminEmail: st.adminEmail,
    });
  });

  app.post('/api/payments/notify', async (req, res) => {
    const user = await verifyFirebaseUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({ ok: false, emailed: false, error: 'Authentification requise.' });
      return;
    }
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim();
    const windowMs = 10 * 60 * 1000;
    if (
      !checkRateLimit(payNotifyBuckets, `u:${user.uid}`, 10, windowMs) ||
      !checkRateLimit(payNotifyBuckets, `ip:${ip}`, 20, windowMs)
    ) {
      res.status(429).json({ ok: false, emailed: false, error: 'Trop de requêtes.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const referenceCode = String(body.referenceCode ?? '').trim().slice(0, 24);
    const itemLabel = String(body.itemLabel ?? '').trim().slice(0, 120);
    const username = String(body.username ?? '').trim().slice(0, 64);
    const displayName = String(body.displayName ?? '').trim().slice(0, 80);
    const method = String(body.method ?? '').trim().slice(0, 32);
    const payerPhone = String(body.payerPhone ?? '').trim().slice(0, 40);
    const txReference = String(body.txReference ?? '').trim().slice(0, 120);
    const amountFcfa = Math.max(0, Math.round(Number(body.amountFcfa ?? 0) || 0));

    if (!referenceCode || !itemLabel) {
      res.status(400).json({ ok: false, emailed: false, error: 'Paramètres invalides.' });
      return;
    }

    const st = getEmailProviderStatus();
    if (!st.configured) {
      res.json({ ok: true, emailed: false, configured: false });
      return;
    }

    const subject = `[PopcornPlay] Demande de paiement ${referenceCode} — ${amountFcfa.toLocaleString('fr-FR')} FCFA`;
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#160c10;color:#fff;border-radius:16px;">
        <h2 style="margin:0 0 12px;color:#F5DABF;">Nouvelle demande de paiement PopcornPlay</h2>
        <p style="margin:0 0 16px;color:#e5e5e5;">Un client vient de soumettre une demande de paiement à valider dans votre Console Admin.</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:6px 0;color:#aaa;">Référence</td><td style="padding:6px 0;font-weight:700;color:#F5DABF;">${escapeHtml(referenceCode)}</td></tr>
          <tr><td style="padding:6px 0;color:#aaa;">Offre</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(itemLabel)}</td></tr>
          <tr><td style="padding:6px 0;color:#aaa;">Montant</td><td style="padding:6px 0;font-weight:700;">${amountFcfa.toLocaleString('fr-FR')} FCFA</td></tr>
          <tr><td style="padding:6px 0;color:#aaa;">Client</td><td style="padding:6px 0;">${escapeHtml(displayName)} (@${escapeHtml(username)})</td></tr>
          <tr><td style="padding:6px 0;color:#aaa;">Moyen</td><td style="padding:6px 0;">${escapeHtml(method.toUpperCase())}</td></tr>
          <tr><td style="padding:6px 0;color:#aaa;">Numéro émetteur</td><td style="padding:6px 0;">${escapeHtml(payerPhone || '—')}</td></tr>
          <tr><td style="padding:6px 0;color:#aaa;">ID Transaction / Code</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(txReference || '—')}</td></tr>
        </table>
        <p style="margin:20px 0 0;font-size:12px;color:#bbb;">Ouvrez votre Profil → Console Admin sur PopcornPlay pour vérifier et activer ce compte en 1 clic.</p>
      </div>
    `;
    const text = [
      'Nouvelle demande de paiement PopcornPlay',
      `Référence : ${referenceCode}`,
      `Offre : ${itemLabel}`,
      `Montant : ${amountFcfa.toLocaleString('fr-FR')} FCFA`,
      `Client : ${displayName} (@${username})`,
      `Moyen : ${method.toUpperCase()}`,
      `Numéro émetteur : ${payerPhone || '—'}`,
      `ID Transaction / Code : ${txReference || '—'}`,
    ].join('\n');

    const errors: string[] = [];

    for (const provider of st.providers) {
      try {
        if (provider === 'brevo') {
          const senderEmail = (
            process.env.BREVO_SENDER_EMAIL?.trim() ||
            'mshallare25@gmail.com'
          );
          const senderName = process.env.BREVO_SENDER_NAME?.trim() || 'PopcornPlay';
          const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
              'api-key': process.env.BREVO_API_KEY!.trim(),
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              sender: { name: senderName, email: senderEmail },
              to: [{ email: st.adminEmail }],
              subject,
              htmlContent: html,
              textContent: text,
            }),
          });
          if (resp.ok) {
            res.json({ ok: true, emailed: true, configured: true, provider, adminEmail: st.adminEmail });
            return;
          }
          const detail = await resp.json().catch(() => ({} as Record<string, unknown>));
          const msg = typeof detail?.message === 'string' ? detail.message.slice(0, 160) : `HTTP ${resp.status}`;
          errors.push(`Brevo (${resp.status}): ${msg}`);
          continue;
        }

        if (provider === 'resend') {
          const key = process.env.RESEND_API_KEY!.trim();
          const fromAddr = process.env.SMTP_FROM?.trim() || 'PopcornPlay <onboarding@resend.dev>';
          const resp = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${key}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromAddr,
              to: [st.adminEmail],
              subject,
              html,
              text,
            }),
          });
          if (resp.ok) {
            res.json({ ok: true, emailed: true, configured: true, provider, adminEmail: st.adminEmail });
            return;
          }
          const detail = await resp.json().catch(() => ({} as Record<string, unknown>));
          const msg = typeof detail?.message === 'string' ? detail.message.slice(0, 160) : `HTTP ${resp.status}`;
          const hint = key.startsWith('xkeysib-')
            ? ' (clé Brevo détectée dans RESEND_API_KEY — placez-la dans BREVO_API_KEY)'
            : '';
          errors.push(`Resend (${resp.status}): ${msg}${hint}`);
          continue;
        }

        const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
        const defaultPort = smtpHost.toLowerCase().includes('brevo.com') ? '587' : '465';
        const port = Number.parseInt(process.env.SMTP_PORT || defaultPort, 10) || Number.parseInt(defaultPort, 10);
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port,
          secure: port === 465,
          auth: {
            user: process.env.SMTP_USER!.trim(),
            pass: process.env.SMTP_PASS!.trim(),
          },
        });
        await transporter.sendMail({
          from: process.env.SMTP_FROM?.trim() || `PopcornPlay <${process.env.SMTP_USER!.trim()}>`,
          to: st.adminEmail,
          subject,
          text,
          html,
        });
        res.json({ ok: true, emailed: true, configured: true, provider, adminEmail: st.adminEmail });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message.slice(0, 160) : 'Erreur inconnue';
        errors.push(`${provider.toUpperCase()}: ${msg}`);
      }
    }

    res.status(502).json({
      ok: false,
      emailed: false,
      configured: true,
      error: errors.join(' | ') || 'Échec envoi e-mail.',
    });
  });

  // ============================================================
  // PopcornPlay Anime (powered by TMCooper/AnimeSamaApi logic)
  // ============================================================

  app.get('/api/anime/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const limitRaw = typeof req.query.l === 'string' ? parseInt(req.query.l, 10) : 8;
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(20, limitRaw)) : 8;
    if (!q) {
      res.status(400).json({ ok: false, results: [], error: 'Paramètre q manquant.' });
      return;
    }
    try {
      const results = await searchAnimeSama(q, limit);
      res.json({ ok: true, results });
    } catch {
      res.status(502).json({ ok: false, results: [], error: 'PopcornPlay Anime temporairement indisponible.' });
    }
  });

  app.get('/api/anime/resolve', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const slug = typeof req.query.slug === 'string' ? req.query.slug.trim().slice(0, 100) : '';
    const seasonRaw = typeof req.query.season === 'string' ? parseInt(req.query.season, 10) : 1;
    const episodeRaw = typeof req.query.episode === 'string' ? parseInt(req.query.episode, 10) : 1;
    const version = req.query.version === 'vf' ? 'vf' : 'vostfr';
    const isMovie = req.query.isMovie === '1' || req.query.type === 'movie';

    if (!title && !slug) {
      res.status(400).json({ ok: false, error: 'Paramètre title ou slug manquant.' });
      return;
    }
    try {
      const data = await resolveAnimeEpisode({
        title: title || slug,
        slug: slug || undefined,
        season: Number.isFinite(seasonRaw) ? seasonRaw : 1,
        episode: Number.isFinite(episodeRaw) ? episodeRaw : 1,
        version,
        isMovie,
      });
      res.status(data.ok ? 200 : 404).json(data);
    } catch {
      res.status(502).json({ ok: false, error: 'Erreur lors de la résolution PopcornPlay Anime.' });
    }
  });

  // ============================================================
  // PopcornPlay MP4 (powered by AutoFlix-CLI + Video.js HTML5/JS)
  // ============================================================

  app.get('/api/autoflix/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const providerRaw = typeof req.query.provider === 'string' ? req.query.provider.trim() : 'all';
    const provider: 'all' | 'coflix' | 'french-stream' =
      providerRaw === 'coflix' || providerRaw === 'french-stream' ? providerRaw : 'all';
    if (!q) {
      res.status(400).json({ ok: false, results: [], error: 'Paramètre q manquant.' });
      return;
    }
    try {
      const results = await searchAutoFlix(q, provider);
      res.json({ ok: true, results });
    } catch {
      res.status(502).json({ ok: false, results: [], error: 'Recherche AutoFlix temporairement indisponible.' });
    }
  });

  app.get('/api/autoflix/resolve', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const tmdbRaw = typeof req.query.tmdbId === 'string' ? Number.parseInt(req.query.tmdbId, 10) : NaN;
    const tmdbId = Number.isFinite(tmdbRaw) && tmdbRaw > 0 ? tmdbRaw : undefined;
    const type: 'movie' | 'tv' = req.query.type === 'tv' ? 'tv' : 'movie';
    const seasonRaw = typeof req.query.season === 'string' ? Number.parseInt(req.query.season, 10) : 1;
    const episodeRaw = typeof req.query.episode === 'string' ? Number.parseInt(req.query.episode, 10) : 1;
    const langRaw = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : 'vf';
    const lang: 'vf' | 'vostfr' | 'vo' =
      langRaw === 'vostfr' ? 'vostfr' : langRaw === 'vo' || langRaw === 'en' ? 'vo' : 'vf';

    if (!title && !tmdbId) {
      res.status(400).json({ ok: false, error: 'Paramètre title ou tmdbId manquant.' });
      return;
    }
    try {
      const resolvedTmdbId = tmdbId ?? (title ? await findTmdbIdByTitle(type, title) : undefined);
      const data = await resolveAutoFlixStream({
        tmdbId: resolvedTmdbId,
        title,
        type,
        season: Number.isFinite(seasonRaw) ? seasonRaw : 1,
        episode: Number.isFinite(episodeRaw) ? episodeRaw : 1,
        lang,
      });
      res.status(data.ok ? 200 : 404).json(data);
    } catch {
      res.status(502).json({ ok: false, error: 'Erreur lors de la résolution AutoFlix.' });
    }
  });

  app.get('/api/freeflix/resolve', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const tmdbRaw = typeof req.query.tmdbId === 'string' ? Number.parseInt(req.query.tmdbId, 10) : NaN;
    const tmdbId = Number.isFinite(tmdbRaw) && tmdbRaw > 0 ? tmdbRaw : undefined;
    const type: 'movie' | 'tv' = req.query.type === 'tv' ? 'tv' : 'movie';
    const seasonRaw = typeof req.query.season === 'string' ? Number.parseInt(req.query.season, 10) : 1;
    const episodeRaw = typeof req.query.episode === 'string' ? Number.parseInt(req.query.episode, 10) : 1;
    const langRaw = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : 'vf';
    const lang: 'vf' | 'vostfr' | 'vo' =
      langRaw === 'vostfr' ? 'vostfr' : langRaw === 'vo' || langRaw === 'en' ? 'vo' : 'vf';

    if (!title && !tmdbId) {
      res.status(400).json({ ok: false, error: 'Paramètre title ou tmdbId manquant.' });
      return;
    }
    try {
      const resolvedTmdbId = tmdbId ?? (title ? await findTmdbIdByTitle(type, title) : undefined);
      const imdbId = resolvedTmdbId ? await fetchTmdbImdbId(type, resolvedTmdbId).catch(() => null) : null;
      const data = await resolveFreeFlixStream({
        tmdbId: resolvedTmdbId,
        imdbId,
        title,
        type,
        season: Number.isFinite(seasonRaw) ? seasonRaw : 1,
        episode: Number.isFinite(episodeRaw) ? episodeRaw : 1,
        lang,
      });
      res.status(data.ok ? 200 : 404).json(data);
    } catch {
      res.status(502).json({ ok: false, error: 'Erreur lors de la résolution PopcornPlay Premium.' });
    }
  });

  app.get('/api/freeflix/sub', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || !isAllowedSubtitleHost(rawUrl)) {
      res.status(403).type('text/plain').send('Subtitle URL not allowed.');
      return;
    }
    const valid = await validateAutoFlixUrl(rawUrl);
    if (!valid) {
      res.status(403).type('text/plain').send('Subtitle URL not allowed.');
      return;
    }
    try {
      const { response } = await fetchWithSafeRedirects(valid.toString(), {
        headers: { Accept: 'text/plain,text/vtt,*/*' },
        timeoutMs: 8000,
      });
      if (!response.ok) {
        res.status(502).end();
        return;
      }
      const text = await response.text();
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(srtToWebVtt(text));
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/autoflix/proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const rawRef = typeof req.query.referer === 'string' ? req.query.referer.trim() : '';
    const rawOrigin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
    const isSeg = req.query.seg === '1';

    if (!rawUrl) {
      res.status(400).json({ ok: false, error: 'Paramètre url manquant.' });
      return;
    }

    const validated = await validateAutoFlixUrl(rawUrl);
    if (!validated) {
      res.status(403).json({ ok: false, error: 'URL non autorisée.' });
      return;
    }

    const safeReferer = sanitizeHeaderUrl(rawRef);
    const safeOriginUrl = sanitizeHeaderUrl(rawOrigin);
    const safeOrigin = safeOriginUrl ? new URL(safeOriginUrl).origin : null;
    const upstreamHeaders: Record<string, string> = {
      Accept: '*/*',
    };
    if (safeReferer) upstreamHeaders.Referer = safeReferer;
    if (safeOrigin) upstreamHeaders.Origin = safeOrigin;

    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
      upstreamHeaders.Range = rangeHeader.trim();
    }

    try {
      const fetchUpstream = () =>
        fetchWithSafeRedirects(validated.toString(), {
          headers: upstreamHeaders,
          timeoutMs: 15000,
        });

      let upstream: { response: Response; finalUrl: string };
      try {
        upstream = await fetchUpstream();
        if ([429, 502, 503, 504].includes(upstream.response.status)) {
          void upstream.response.body?.cancel().catch(() => {});
          await new Promise((r) => setTimeout(r, 250));
          upstream = await fetchUpstream();
        }
      } catch {
        await new Promise((r) => setTimeout(r, 250));
        upstream = await fetchUpstream();
      }
      const { response, finalUrl } = upstream;

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const looksLikePlaylist =
        !isSeg &&
        (/\.m3u8(\?|$)/i.test(finalUrl) ||
          contentType.includes('mpegurl') ||
          contentType.includes('x-mpegurl'));

      // Restrict CORS to safe public GET media playback (no credentials)
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        res.status(response.status === 404 || response.status === 410 ? response.status : 502).end();
        return;
      }

      const looksLikeSubtitle =
        /\.vtt(\?|$)/i.test(finalUrl) ||
        /\.srt(\?|$)/i.test(finalUrl) ||
        contentType.includes('text/vtt') ||
        contentType.includes('subrip');

      if (looksLikeSubtitle) {
        const subText = await response.text();
        res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=1800');
        res.status(200).send(srtToWebVtt(subText));
        return;
      }

      if (looksLikePlaylist) {
        const reader = response.body?.getReader();
        if (!reader) {
          res.status(502).end();
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value) continue;
            total += value.byteLength;
            if (total > 2 * 1024 * 1024) {
              res.status(502).end();
              return;
            }
            chunks.push(Buffer.from(value));
          }
        } finally {
          reader.releaseLock();
        }
        const text = Buffer.concat(chunks).toString('utf8');
        if (text.trimStart().startsWith('#EXTM3U')) {
          const rewritten = rewriteHlsPlaylist(text, finalUrl, safeReferer, safeOrigin);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.status(200).send(rewritten);
          return;
        }
        // Not actually a playlist; forward raw bytes safely
        res.setHeader('Content-Type', contentType || 'application/octet-stream');
        res.status(200).send(Buffer.concat(chunks));
        return;
      }

      // Check for PNG-wrapped MPEG-TS segment (common on minochinos/callistanise CDNs).
      // Skip full buffering for standard fMP4/MP4/key segments so multi-MB chunks stream immediately.
      const isDirectBinaryContainer = /\.(m4s|mp4|key|webm|mov)(\?|$)/i.test(finalUrl);
      if (
        isSeg &&
        (contentType.includes('image/png') ||
          contentType.includes('text/html') ||
          (contentType.includes('octet-stream') && !isDirectBinaryContainer))
      ) {
        const buf = Buffer.from(await response.arrayBuffer());
        const cleaned = stripTinyPngPrefix(buf);
        const segType =
          /\.m4s(\?|$)/i.test(finalUrl)
            ? 'video/iso.segment'
            : /\.mp4(\?|$)/i.test(finalUrl)
              ? 'video/mp4'
              : /\.key(\?|$)/i.test(finalUrl)
                ? 'application/octet-stream'
                : 'video/mp2t';
        res.setHeader('Content-Type', segType);
        res.setHeader('Cache-Control', 'public, max-age=120');
        res.status(200).send(cleaned);
        return;
      }

      // Stream MP4 / WebM / fMP4 / TS segments directly with Range support
      const passContentType = contentType.includes('text/html')
        ? 'video/mp2t'
        : contentType || (isSeg ? 'video/mp2t' : 'video/mp4');
      res.setHeader('Content-Type', passContentType);
      const acceptRanges = response.headers.get('accept-ranges');
      const contentLength = response.headers.get('content-length');
      const contentRange = response.headers.get('content-range');
      const upstreamCacheControl = response.headers.get('cache-control');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      if (contentLength) res.setHeader('Content-Length', contentLength);
      if (contentRange) res.setHeader('Content-Range', contentRange);
      if (upstreamCacheControl) {
        res.setHeader('Cache-Control', upstreamCacheControl);
      } else if (isSeg) {
        res.setHeader('Cache-Control', 'public, max-age=120');
      }
      res.status(response.status);

      if (req.method === 'HEAD' || !response.body) {
        void response.body?.cancel().catch(() => {});
        res.end();
        return;
      }
      const nodeStream = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      res.on('close', () => {
        if (!res.writableEnded) {
          nodeStream.destroy();
        }
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ ok: false, error: 'Flux vidéo temporairement inaccessible.' });
      }
    }
  });

  // Return WebRTC ICE servers (STUN + Cloudflare Realtime TURN or manual TURN relay for strict NAT/4G)
  app.get('/api/voice/ice-servers', async (req, res) => {
    const uid = await verifyFirebaseIdToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Authentification requise.' });
      return;
    }
    if (!checkRateLimit(voiceIceBuckets, uid, 30, 10 * 60_000)) {
      res.status(429).json({ ok: false, error: 'Trop de requêtes vocales.' });
      return;
    }
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ];
    let hasTurn = false;

    const cfTurnKeyId = cleanEnvVal(process.env.CLOUDFLARE_TURN_KEY_ID);
    const cfTurnApiToken = cleanEnvVal(process.env.CLOUDFLARE_TURN_API_TOKEN).replace(/^Bearer\s+/i, '').trim();
    let turnUpstreamStatus: number | null = null;
    if (cfTurnKeyId && cfTurnApiToken && /^[A-Za-z0-9_-]{8,128}$/.test(cfTurnKeyId)) {
      const cacheKey = `cf_turn:${cfTurnKeyId}`;
      const hit = cache.get(cacheKey);
      let cfServers: Array<{ urls: string | string[]; username?: string; credential?: string }> | null =
        hit && hit.expiresAt > Date.now()
          ? (hit.data as Array<{ urls: string | string[]; username?: string; credential?: string }> | null)
          : null;

      if (!cfServers) {
        try {
          const cfRes = await fetch(
            `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTurnKeyId)}/credentials/generate-ice-servers`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${cfTurnApiToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ ttl: 86400 }),
              signal: AbortSignal.timeout(6000),
            }
          );
          if (cfRes.ok) {
            const data = (await cfRes.json()) as {
              iceServers?:
                | Array<{ urls: string | string[]; username?: string; credential?: string }>
                | { urls: string | string[]; username?: string; credential?: string };
            };
            const list = Array.isArray(data.iceServers)
              ? data.iceServers
              : data.iceServers
                ? [data.iceServers]
                : [];
            if (list.length > 0) {
              cfServers = list;
              cache.set(cacheKey, { expiresAt: Date.now() + 12 * 60 * 60_000, data: cfServers });
            }
          } else {
            turnUpstreamStatus = cfRes.status;
            console.warn('[Cloudflare TURN] Credential request failed:', cfRes.status);
          }
        } catch (err) {
          console.warn('[Cloudflare TURN] Credential fetch error:', err);
        }
      }

      if (cfServers && cfServers.length > 0) {
        iceServers.push(...cfServers);
        hasTurn = true;
      }
    }

    const turnUrlRaw = cleanEnvVal(process.env.TURN_URL);
    const turnUsername = cleanEnvVal(process.env.TURN_USERNAME);
    const turnCredential = cleanEnvVal(process.env.TURN_CREDENTIAL);
    if (turnUrlRaw) {
      const urls = turnUrlRaw
        .split(',')
        .map((u) => u.trim())
        .filter((u) => /^turns?:/i.test(u));
      if (urls.length > 0) {
        iceServers.push({
          urls,
          ...(turnUsername ? { username: turnUsername } : {}),
          ...(turnCredential ? { credential: turnCredential } : {}),
        });
        hasTurn = true;
      }
    }

    const livekitEnabled = Boolean(
      cleanEnvVal(process.env.LIVEKIT_URL) &&
        cleanEnvVal(process.env.LIVEKIT_API_KEY) &&
        cleanEnvVal(process.env.LIVEKIT_API_SECRET)
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      iceServers,
      hasTurn: hasTurn || livekitEnabled,
      cloudflareTurnEnabled: Boolean(cfTurnKeyId && cfTurnApiToken),
      livekitEnabled,
      ...(turnUpstreamStatus ? { turnUpstreamStatus } : {}),
    });
  });

  // Mint short-lived LiveKit Cloud access tokens server-side (keeps LIVEKIT_API_SECRET off the client).
  // When LiveKit env vars are absent, returns { enabled: false, mode: 'p2p' } so the client falls back cleanly.
  app.post('/api/voice/livekit-token', async (req, res) => {
    const uid = await verifyFirebaseIdToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({ ok: false, enabled: false, error: 'Authentification requise.' });
      return;
    }
    if (!checkRateLimit(voiceTokenBuckets, uid, 30, 10 * 60_000)) {
      res.status(429).json({ ok: false, enabled: false, error: 'Trop de requêtes vocales.' });
      return;
    }

    const livekitUrl = (process.env.LIVEKIT_URL || '').trim();
    const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();

    if (!livekitUrl || !apiKey || !apiSecret) {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, enabled: false, mode: 'p2p' });
      return;
    }

    const rawRoomId = typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : '';
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';

    if (!/^[A-Za-z0-9_-]{3,128}$/.test(rawRoomId)) {
      res.status(400).json({ ok: false, error: 'Paramètres de salle invalides.' });
      return;
    }

    try {
      // Bind LiveKit identity strictly to the verified Firebase uid to prevent spoofing
      const token = new AccessToken(apiKey, apiSecret, {
        identity: uid,
        name: rawName || uid.slice(0, 24),
        ttl: '2h',
      });
      token.addGrant({
        roomJoin: true,
        room: `pp_${rawRoomId}`,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      });
      const jwt = await token.toJwt();
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        enabled: true,
        mode: 'livekit',
        url: livekitUrl,
        token: jwt,
      });
    } catch (err) {
      console.error('[LiveKit] Failed to mint access token:', err);
      res.status(500).json({ ok: false, enabled: false, error: 'Impossible de générer le jeton vocal LiveKit.' });
    }
  });

  // Cloudflare R2 video upload storage (S3-compatible presigned PUT/GET)
  const r2UploadBuckets = new Map<string, number[]>();

  app.get('/api/r2/status', (_req, res) => {
    const cfg = getR2Config();
    const diagnostics = getR2Diagnostics();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      configured: Boolean(cfg),
      hasPublicUrl: Boolean(cfg?.publicUrl),
      maxUploadBytes: R2_MAX_UPLOAD_BYTES,
      missing: diagnostics.missing,
      invalid: diagnostics.invalid,
      publicUrlValid: diagnostics.publicUrlValid,
    });
  });

  app.post('/api/r2/presign-upload', async (req, res) => {
    const cfg = getR2Config();
    if (!cfg) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: 'Cloudflare R2 n’est pas encore configuré sur le serveur.',
      });
      return;
    }

    const uid = await verifyFirebaseIdToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({
        ok: false,
        error: 'Connectez-vous pour importer une vidéo sur Cloudflare R2.',
      });
      return;
    }

    // Per-user rate limit: 15 presigned uploads per 10 minutes
    if (!checkRateLimit(r2UploadBuckets, uid, 15, 10 * 60_000)) {
      res.status(429).json({
        ok: false,
        error: 'Trop d’imports vidéo récents. Patientez quelques minutes.',
      });
      return;
    }

    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
    const contentType = typeof req.body?.contentType === 'string' ? req.body.contentType.trim() : '';
    const size = Number(req.body?.size);

    const format = resolveAllowedVideoFormat(fileName, contentType);
    if (!format) {
      res.status(400).json({
        ok: false,
        error: 'Format vidéo non pris en charge (MP4, WebM, MOV, MKV, OGV uniquement).',
      });
      return;
    }
    if (!Number.isFinite(size) || size <= 0 || size > R2_MAX_UPLOAD_BYTES) {
      res.status(400).json({
        ok: false,
        error: 'Taille de fichier invalide (maximum 2 Go).',
      });
      return;
    }

    try {
      const key = buildR2VideoKey(uid, format.ext);
      const expiresIn = 900;
      const uploadUrl = presignR2Url(cfg, {
        method: 'PUT',
        key,
        expiresInSeconds: expiresIn,
      });
      const playbackUrl = buildR2PlaybackUrl(cfg, key);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        key,
        contentType: format.mimeType,
        uploadUrl,
        playbackUrl,
        expiresIn,
        maxUploadBytes: R2_MAX_UPLOAD_BYTES,
      });
    } catch (err) {
      console.error('[R2] Failed to presign upload URL:', err);
      res.status(500).json({
        ok: false,
        error: 'Impossible de préparer l’envoi vers Cloudflare R2.',
      });
    }
  });

  app.get('/api/r2/media/{*splat}', (req, res) => {
    const cfg = getR2Config();
    if (!cfg) {
      res.status(503).json({ ok: false, error: 'Cloudflare R2 non configuré.' });
      return;
    }
    const rawSplat = req.params.splat;
    const key = Array.isArray(rawSplat) ? rawSplat.join('/') : String(rawSplat || '');
    if (!isValidR2VideoKey(key)) {
      res.status(400).json({ ok: false, error: 'Clé vidéo invalide.' });
      return;
    }
    const signedGetUrl = presignR2Url(cfg, {
      method: 'GET',
      key,
      expiresInSeconds: 6 * 3600,
    });
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.redirect(302, signedGetUrl);
  });

  return app;
}
