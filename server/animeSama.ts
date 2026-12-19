// TypeScript port of https://github.com/TMCooper/AnimeSamaApi
// Powers the dedicated "PopcornPlay Anime" player (VOSTFR / VF) with direct HLS/MP4 resolution.

const ANIME_SAMA_MIRRORS = [
  'https://anime-sama.tv',
  'https://anime-sama.to',
  'https://anime-sama.si',
  'https://anime-sama.org',
];

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const BASE_HEADERS: Record<string, string> = {
  'User-Agent': UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
};

export interface AnimeSearchResult {
  title: string;
  slug: string;
  url: string;
  coverUrl: string;
  score: number;
}

export interface AnimeResolvedStream {
  url: string;
  type: 'm3u8' | 'mp4' | 'embed';
  playerName: string;
  hostControl: 'full' | 'embed';
  quality: string;
}

export interface AnimeEpisodeResolution {
  ok: boolean;
  title: string;
  slug: string;
  season: number;
  episode: number;
  version: 'vostfr' | 'vf';
  totalEpisodes: number;
  availableVersions: Array<'vostfr' | 'vf'>;
  stream: AnimeResolvedStream | null;
  alternatives: AnimeResolvedStream[];
  coverUrl?: string;
  error?: string;
}

const cache = new Map<string, { expiresAt: number; value: unknown }>();
let cachedBaseUrl: { url: string; expiresAt: number } | null = null;

function getCache<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit || hit.expiresAt < Date.now()) {
    if (hit) cache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setCache(key: string, value: unknown, ttlMs: number) {
  if (cache.size > 400) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function isSafePublicHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^169\.254\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fuzzyScore(query: string, candidate: string): number {
  const q = normalizeText(query);
  const c = normalizeText(candidate);
  if (!q || !c) return 0;
  if (c === q) return 100;
  if (c.startsWith(q)) return 90;
  if (c.includes(q)) return 75;
  const qTokens = q.split(' ').filter((t) => t.length >= 2);
  const cTokens = new Set(c.split(' ').filter((t) => t.length >= 2));
  if (qTokens.length === 0) return 0;
  let hits = 0;
  for (const t of qTokens) {
    if (cTokens.has(t) || c.includes(t)) hits += 1;
  }
  return Math.round((hits / qTokens.length) * 65);
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, num) => String.fromCharCode(parseInt(num, 10)));
}

async function fetchWithTimeout(
  url: string,
  opts: RequestInit = {},
  timeoutMs = 7000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...opts,
      signal: controller.signal,
      headers: { ...BASE_HEADERS, ...(opts.headers ?? {}) },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function getActiveAnimeSamaUrl(): Promise<string> {
  if (cachedBaseUrl && cachedBaseUrl.expiresAt > Date.now()) {
    return cachedBaseUrl.url;
  }
  for (const mirror of ANIME_SAMA_MIRRORS) {
    try {
      const resp = await fetchWithTimeout(`${mirror}/catalogue/`, { redirect: 'follow' }, 4500);
      if (resp.ok) {
        const finalOrigin = new URL(resp.url).origin;
        cachedBaseUrl = { url: finalOrigin, expiresAt: Date.now() + 30 * 60 * 1000 };
        return finalOrigin;
      }
    } catch {
      // try next mirror
    }
  }
  return ANIME_SAMA_MIRRORS[0];
}

function parseAnimeCards(html: string, baseUrl: string, query: string): AnimeSearchResult[] {
  const results: AnimeSearchResult[] = [];
  const seen = new Set<string>();
  const cardRegex = /<div[^>]*class="[^"]*as-carte[^"]*"[^>]*>([\s\S]*?)<\/div>\s*(?=<div[^>]*class="[^"]*as-carte|$)/gi;

  // Attribute-based fast pass (matches Anime-Sama modern fragment.php markup)
  const attrRegex = /<div[^>]*class="[^"]*as-carte[^"]*"([^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(html)) !== null) {
    const attrs = match[1] || '';
    const urlMatch = attrs.match(/data-url="([^"]+)"/i);
    const nomMatch = attrs.match(/data-nom="([^"]+)"/i);
    const imgMatch = attrs.match(/data-img="([^"]+)"/i);
    const rawUrl = urlMatch ? decodeHtmlEntities(urlMatch[1]).trim() : '';
    const title = nomMatch ? decodeHtmlEntities(nomMatch[1]).trim() : '';
    if (!rawUrl || !title) continue;
    const catMatch = attrs.match(/data-cat="([^"]+)"/i);
    const cat = catMatch ? catMatch[1].toLowerCase() : '';
    if (cat && cat !== 'oeuvre') continue;

    let path = rawUrl;
    try {
      path = new URL(rawUrl, baseUrl).pathname;
    } catch {
      // keep raw
    }
    const slugMatch = path.match(/\/catalogue\/([^/?#]+)/i);
    const slug = slugMatch ? slugMatch[1] : '';
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);

    const coverRaw = imgMatch ? decodeHtmlEntities(imgMatch[1]).trim() : '';
    const coverUrl = coverRaw.startsWith('http')
      ? coverRaw
      : coverRaw.startsWith('/')
        ? `${baseUrl}${coverRaw}`
        : '';

    results.push({
      title,
      slug,
      url: `${baseUrl}/catalogue/${slug}/`,
      coverUrl,
      score: fuzzyScore(query, title) || fuzzyScore(query, slug.replace(/-/g, ' ')),
    });
  }

  // Fallback legacy card match
  if (results.length === 0) {
    while ((match = cardRegex.exec(html)) !== null) {
      const chunk = match[1] || '';
      const hrefMatch = chunk.match(/href="([^"]*\/catalogue\/([^/"?#]+)[^"]*)"/i);
      const titleMatch = chunk.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i);
      if (!hrefMatch || !titleMatch) continue;
      const slug = hrefMatch[2];
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      const title = decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '').trim());
      results.push({
        title,
        slug,
        url: `${baseUrl}/catalogue/${slug}/`,
        coverUrl: '',
        score: fuzzyScore(query, title) || fuzzyScore(query, slug.replace(/-/g, ' ')),
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

export async function searchAnimeSama(query: string, limit = 8): Promise<AnimeSearchResult[]> {
  const clean = query.trim().slice(0, 100);
  if (!clean) return [];
  const cacheKey = `as-search:${normalizeText(clean)}:${limit}`;
  const hit = getCache<AnimeSearchResult[]>(cacheKey);
  if (hit) return hit;

  const baseUrl = await getActiveAnimeSamaUrl();
  const candidates: string[] = [clean];
  // Also try shortened query (before ":" or "(") for TMDB localized titles like "Demon Slayer: Kimetsu no Yaiba"
  const shortTitle = clean.split(/[:(\[-]/)[0]?.trim();
  if (shortTitle && shortTitle.length >= 3 && shortTitle.toLowerCase() !== clean.toLowerCase()) {
    candidates.push(shortTitle);
  }
  const secondPart = clean.split(/[:\-]/)[1]?.trim();
  if (secondPart && secondPart.length >= 4) {
    candidates.push(secondPart);
  }

  const merged = new Map<string, AnimeSearchResult>();
  for (const term of candidates) {
    try {
      const url = `${baseUrl}/catalogue/fragment.php?search=${encodeURIComponent(term)}&page=1`;
      const resp = await fetchWithTimeout(url, { headers: { Referer: `${baseUrl}/catalogue/` } }, 6000);
      if (!resp.ok) continue;
      const data = (await resp.json()) as { liste?: string };
      const html = typeof data?.liste === 'string' ? data.liste : '';
      const parsed = parseAnimeCards(html, baseUrl, clean);
      for (const item of parsed) {
        const existing = merged.get(item.slug);
        if (!existing || item.score > existing.score) {
          merged.set(item.slug, item);
        }
      }
      if (merged.size > 0 && parsed[0]?.score >= 75) break;
    } catch {
      // continue to next candidate
    }
  }

  const sorted = Array.from(merged.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(20, limit)));

  setCache(cacheKey, sorted, 15 * 60 * 1000);
  return sorted;
}

// ============================================================
// Video Host Resolvers (ported from src/utils/resolvers.py)
// ============================================================

function toBaseN(num: number, base: number): string {
  if (num === 0) return '0';
  const chars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let n = num;
  let res = '';
  while (n > 0) {
    res = chars[n % base] + res;
    n = Math.floor(n / base);
  }
  return res;
}

function decodePack(p: string, a: number, c: number, kStr: string): string {
  const kList = kStr.split('|');
  let out = p;
  for (let i = c - 1; i >= 0; i--) {
    if (i < kList.length && kList[i]) {
      const alias = toBaseN(i, a);
      out = out.replace(new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), kList[i]);
    }
  }
  return out;
}

async function resolveAnsembed(url: string): Promise<AnimeResolvedStream | null> {
  if (!isSafePublicHttpsUrl(url)) return null;
  try {
    const resp = await fetchWithTimeout(url, { headers: { Referer: url } }, 6500);
    if (!resp.ok) return null;
    const text = await resp.text();
    const m =
      text.match(/file\s*:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/i) ||
      text.match(/["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/i);
    if (m && isSafePublicHttpsUrl(m[1])) {
      return {
        url: m[1].trim(),
        type: 'm3u8',
        playerName: 'PopcornPlay Anime HD',
        hostControl: 'full',
        quality: '1080p HLS',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

async function resolveVidmoly(url: string): Promise<AnimeResolvedStream | null> {
  const target = url.replace('vidmoly.to', 'vidmoly.net');
  if (!isSafePublicHttpsUrl(target)) return null;
  try {
    let resp = await fetchWithTimeout(target, { headers: { Referer: target } }, 6500);
    if (!resp.ok) return null;
    let text = await resp.text();
    const redir = text.match(/window\.location\.replace\('([^']+)'\)/i);
    if (redir && isSafePublicHttpsUrl(redir[1])) {
      resp = await fetchWithTimeout(redir[1], { headers: { Referer: target } }, 6500);
      if (!resp.ok) return null;
      text = await resp.text();
    }
    const m = text.match(/file\s*:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/i);
    if (m && isSafePublicHttpsUrl(m[1])) {
      return {
        url: m[1].trim(),
        type: 'm3u8',
        playerName: 'PopcornPlay Anime · VidMoly',
        hostControl: 'full',
        quality: '1080p HLS',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

async function resolveSmoothpre(url: string): Promise<AnimeResolvedStream | null> {
  if (!isSafePublicHttpsUrl(url)) return null;
  try {
    const base = new URL(url).origin;
    const resp = await fetchWithTimeout(url, { headers: { Referer: `${base}/` } }, 6500);
    if (!resp.ok) return null;
    const text = await resp.text();
    const evalMatch = text.match(
      /eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('([\s\S]*?)',(\d+),(\d+),'([\s\S]*?)'\.split\('\|'\)\)\)/
    );
    if (evalMatch) {
      const decoded = decodePack(
        evalMatch[1],
        parseInt(evalMatch[2], 10),
        parseInt(evalMatch[3], 10),
        evalMatch[4]
      );
      for (const key of ['hls4', 'hls3', 'hls2']) {
        const m = decoded.match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`));
        if (m) {
          let targetUrl = m[1].replace(/\\/g, '');
          if (targetUrl.startsWith('/')) targetUrl = `${base}${targetUrl}`;
          if (isSafePublicHttpsUrl(targetUrl)) {
            return {
              url: targetUrl,
              type: 'm3u8',
              playerName: 'PopcornPlay Anime · HLS',
              hostControl: 'full',
              quality: '1080p HLS',
            };
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function resolveSendvid(url: string): Promise<AnimeResolvedStream | null> {
  if (!isSafePublicHttpsUrl(url)) return null;
  try {
    const resp = await fetchWithTimeout(url, { headers: { Referer: 'https://sendvid.com/' } }, 6500);
    if (!resp.ok) return null;
    const text = await resp.text();
    const m =
      text.match(/<source\s+src="([^"]+\.mp4[^"]*)"/i) ||
      text.match(/property="og:video(?::url)?"\s+content="([^"]+)"/i);
    if (m) {
      const videoUrl = m[1].startsWith('//') ? `https:${m[1]}` : m[1];
      if (isSafePublicHttpsUrl(videoUrl)) {
        return {
          url: videoUrl,
          type: 'mp4',
          playerName: 'PopcornPlay Anime · MP4',
          hostControl: 'full',
          quality: '720p MP4',
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function resolveEmbed4me(url: string): Promise<AnimeResolvedStream | null> {
  if (!isSafePublicHttpsUrl(url)) return null;
  try {
    const resp = await fetchWithTimeout(url, { headers: { Referer: url } }, 6500);
    if (resp.ok) {
      const text = await resp.text();
      const m =
        text.match(/file\s*:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/i) ||
        text.match(/["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/i);
      if (m && isSafePublicHttpsUrl(m[1])) {
        return {
          url: m[1].trim(),
          type: 'm3u8',
          playerName: 'PopcornPlay Anime · LPlayer',
          hostControl: 'full',
          quality: '1080p HLS',
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    url,
    type: 'embed',
    playerName: 'PopcornPlay Anime · Embed',
    hostControl: 'embed',
    quality: '1080p',
  };
}

async function resolveVideoUrl(rawUrl: string): Promise<AnimeResolvedStream | null> {
  const url = rawUrl.trim();
  if (!isSafePublicHttpsUrl(url)) return null;
  if (/\.m3u8(\?|$)/i.test(url)) {
    return {
      url,
      type: 'm3u8',
      playerName: 'PopcornPlay Anime HLS',
      hostControl: 'full',
      quality: '1080p HLS',
    };
  }
  if (/\.mp4(\?|$)/i.test(url)) {
    return {
      url,
      type: 'mp4',
      playerName: 'PopcornPlay Anime MP4',
      hostControl: 'full',
      quality: '1080p MP4',
    };
  }
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }

  if (host === 'ansembed.net' || host === 'ansembed.com') {
    const direct = await resolveAnsembed(url);
    return direct ?? { url, type: 'embed', playerName: 'PopcornPlay Anime · AnsEmbed', hostControl: 'embed', quality: '1080p' };
  }
  if (host === 'vidmoly.to' || host === 'vidmoly.net' || host === 'vidmoly.me') {
    const direct = await resolveVidmoly(url);
    return direct ?? { url, type: 'embed', playerName: 'PopcornPlay Anime · VidMoly', hostControl: 'embed', quality: '1080p' };
  }
  if (
    host === 'smoothpre.com' ||
    host === 'vidhide.com' ||
    host === 'vidhidepro.com' ||
    host === 'streamwish.com' ||
    host === 'streamwish.to'
  ) {
    const direct = await resolveSmoothpre(url);
    return direct ?? { url, type: 'embed', playerName: 'PopcornPlay Anime · Stream', hostControl: 'embed', quality: '1080p' };
  }
  if (host === 'sendvid.com') {
    const direct = await resolveSendvid(url);
    return direct ?? { url, type: 'embed', playerName: 'PopcornPlay Anime · SendVid', hostControl: 'embed', quality: '720p' };
  }
  if (host === 'lpayer.embed4me.com' || host === 'embed4me.com' || host === 'player.embed4me.com') {
    return resolveEmbed4me(url);
  }
  // Sibnet / Uqload / other embed players as fallback
  if (host.includes('sibnet.ru') || host.includes('uqload.') || host.includes('derricknation') || host.includes('myvi')) {
    return {
      url,
      type: 'embed',
      playerName: `PopcornPlay Anime · ${host.split('.')[0]}`,
      hostControl: 'embed',
      quality: 'HD',
    };
  }
  return {
    url,
    type: 'embed',
    playerName: `PopcornPlay Anime · ${host}`,
    hostControl: 'embed',
    quality: 'HD',
  };
}

function parseEpisodesSource(epsSource: string): {
  lists: Record<string, string[]>;
  jeton: string;
  meta: Record<string, string[]>;
} {
  const jetonMatch = epsSource.match(/var\s+epsJeton\s*=\s*["']([^"']+)["']/);
  const jeton = jetonMatch ? jetonMatch[1] : '';

  let meta: Record<string, string[]> = {};
  const metaMatch = epsSource.match(/var\s+epsMeta\s*=\s*(\{[\s\S]*?\});/);
  if (metaMatch) {
    try {
      meta = JSON.parse(metaMatch[1]) as Record<string, string[]>;
    } catch {
      meta = {};
    }
  }

  const lists: Record<string, string[]> = {};
  const arrayRegex = /var\s+(eps\w+)\s*=\s*\[([\s\S]*?)\];/g;
  let m: RegExpExecArray | null;
  while ((m = arrayRegex.exec(epsSource)) !== null) {
    const name = m[1];
    const body = m[2];
    const entries: string[] = [];
    const entryRegex = /['"]((?:https?:\/\/|lien:)[^'"]+)['"]/g;
    let e: RegExpExecArray | null;
    while ((e = entryRegex.exec(body)) !== null) {
      entries.push(e[1]);
    }
    if (entries.length > 0) lists[name] = entries;
  }

  return { lists, jeton, meta };
}

async function fetchLienUrl(baseUrl: string, pageUrl: string, jeton: string, entry: string): Promise<string> {
  if (!entry.startsWith('lien:')) return entry;
  if (!jeton) return '';
  const lienId = entry.slice(5);
  try {
    const resp = await fetchWithTimeout(
      `${baseUrl}/api/lien.php?j=${encodeURIComponent(jeton)}&l=${encodeURIComponent(lienId)}`,
      { headers: { Referer: pageUrl } },
      6000
    );
    if (!resp.ok) return '';
    const data = (await resp.json()) as { u?: string };
    return typeof data?.u === 'string' ? data.u.trim() : '';
  } catch {
    return '';
  }
}

function getEntryHint(entry: string, meta: Record<string, string[]>): string {
  if (entry.startsWith('lien:')) {
    const id = entry.slice(5);
    const domains = meta[id];
    if (Array.isArray(domains) && domains.length > 0) return String(domains[0]).toLowerCase();
  }
  return entry.toLowerCase();
}

function playerPriority(hint: string): number {
  if (hint.includes('ansembed')) return 0;
  if (hint.includes('vidmoly')) return 1;
  if (hint.includes('smoothpre') || hint.includes('vidhide') || hint.includes('streamwish')) return 2;
  if (hint.includes('sendvid')) return 3;
  if (hint.includes('embed4me')) return 4;
  if (hint.includes('sibnet')) return 5;
  return 6;
}

export async function resolveAnimeEpisode(params: {
  title: string;
  slug?: string;
  season?: number;
  episode?: number;
  version?: 'vostfr' | 'vf';
  isMovie?: boolean;
}): Promise<AnimeEpisodeResolution> {
  const safeSeason = Math.max(1, Math.round(params.season ?? 1));
  const safeEpisode = Math.max(1, Math.round(params.episode ?? 1));
  const version: 'vostfr' | 'vf' = params.version === 'vf' ? 'vf' : 'vostfr';
  const cacheKey = `as-ep:${normalizeText(params.slug || params.title)}:${params.isMovie ? 'film' : `s${safeSeason}`}:e${safeEpisode}:${version}`;
  const hit = getCache<AnimeEpisodeResolution>(cacheKey);
  if (hit) return hit;

  const baseUrl = await getActiveAnimeSamaUrl();
  let slug = (params.slug || '').trim().replace(/[^a-z0-9-]/gi, '').toLowerCase();
  let matchedTitle = params.title.trim();
  let coverUrl = '';

  if (!slug) {
    const found = await searchAnimeSama(params.title, 5);
    if (found.length === 0) {
      return {
        ok: false,
        title: matchedTitle,
        slug: '',
        season: safeSeason,
        episode: safeEpisode,
        version,
        totalEpisodes: 0,
        availableVersions: [],
        stream: null,
        alternatives: [],
        error: 'Animé introuvable sur PopcornPlay Anime.',
      };
    }
    slug = found[0].slug;
    matchedTitle = found[0].title;
    coverUrl = found[0].coverUrl;
  }

  const seasonSegment = params.isMovie ? 'film' : `saison${safeSeason}`;
  const checkVersion = async (v: 'vostfr' | 'vf') => {
    const pageUrl = `${baseUrl}/catalogue/${slug}/${seasonSegment}/${v}/`;
    try {
      const resp = await fetchWithTimeout(pageUrl, { headers: { Referer: `${baseUrl}/catalogue/${slug}/` } }, 6500);
      if (!resp.ok) return null;
      const html = await resp.text();
      if (!html.includes('var eps') && !html.includes('episodes.js')) return null;
      return { pageUrl, html };
    } catch {
      return null;
    }
  };

  const [vostfrPage, vfPage] = await Promise.all([checkVersion('vostfr'), checkVersion('vf')]);
  const availableVersions: Array<'vostfr' | 'vf'> = [];
  if (vostfrPage) availableVersions.push('vostfr');
  if (vfPage) availableVersions.push('vf');

  const chosenVersion: 'vostfr' | 'vf' =
    version === 'vf' && vfPage ? 'vf' : vostfrPage ? 'vostfr' : vfPage ? 'vf' : version;
  const chosenPage = chosenVersion === 'vf' ? vfPage : vostfrPage;

  if (!chosenPage) {
    return {
      ok: false,
      title: matchedTitle,
      slug,
      season: safeSeason,
      episode: safeEpisode,
      version: chosenVersion,
      totalEpisodes: 0,
      availableVersions,
      stream: null,
      alternatives: [],
      coverUrl,
      error: `Saison ${safeSeason} (${version.toUpperCase()}) indisponible pour cet animé.`,
    };
  }

  let parsed = parseEpisodesSource(chosenPage.html);
  if (Object.keys(parsed.lists).length === 0) {
    const jsMatch = chosenPage.html.match(/src=["']([^"']*episodes\.js[^"']*)["']/i);
    if (jsMatch) {
      try {
        const jsUrl = new URL(jsMatch[1], chosenPage.pageUrl).toString();
        const jsResp = await fetchWithTimeout(jsUrl, { headers: { Referer: chosenPage.pageUrl } }, 6000);
        if (jsResp.ok) {
          parsed = parseEpisodesSource(await jsResp.text());
        }
      } catch {
        // ignore
      }
    }
  }

  const allListValues = Object.values(parsed.lists);
  const totalEpisodes = allListValues.reduce((max, arr) => Math.max(max, arr.length), 0);
  if (totalEpisodes === 0) {
    return {
      ok: false,
      title: matchedTitle,
      slug,
      season: safeSeason,
      episode: safeEpisode,
      version: chosenVersion,
      totalEpisodes: 0,
      availableVersions,
      stream: null,
      alternatives: [],
      coverUrl,
      error: 'Aucun épisode trouvé pour cette saison.',
    };
  }

  const epIdx = Math.min(Math.max(0, safeEpisode - 1), totalEpisodes - 1);
  const epCandidates: Array<{ entry: string; hint: string; prio: number }> = [];
  const seenEntries = new Set<string>();
  for (const list of allListValues) {
    const entry = list[epIdx];
    if (!entry || seenEntries.has(entry)) continue;
    seenEntries.add(entry);
    const hint = getEntryHint(entry, parsed.meta);
    epCandidates.push({ entry, hint, prio: playerPriority(hint) });
  }
  epCandidates.sort((a, b) => a.prio - b.prio);

  const alternatives: AnimeResolvedStream[] = [];
  let directPick: AnimeResolvedStream | null = null;

  for (const cand of epCandidates.slice(0, 5)) {
    const rawLink = await fetchLienUrl(baseUrl, chosenPage.pageUrl, parsed.jeton, cand.entry);
    if (!rawLink) continue;
    const resolved = await resolveVideoUrl(rawLink);
    if (!resolved) continue;
    alternatives.push(resolved);
    if (!directPick && (resolved.type === 'm3u8' || resolved.type === 'mp4')) {
      directPick = resolved;
      break; // Direct HLS/MP4 found — fast path!
    }
  }

  const finalStream = directPick ?? alternatives[0] ?? null;
  const result: AnimeEpisodeResolution = {
    ok: Boolean(finalStream),
    title: matchedTitle,
    slug,
    season: safeSeason,
    episode: epIdx + 1,
    version: chosenVersion,
    totalEpisodes,
    availableVersions,
    stream: finalStream,
    alternatives,
    coverUrl,
    error: finalStream ? undefined : 'Aucun lecteur actif trouvé pour cet épisode.',
  };

  setCache(cacheKey, result, finalStream ? 10 * 60 * 1000 : 2 * 60 * 1000);
  return result;
}
