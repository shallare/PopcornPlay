import {
  buildAutoFlixProxyUrl,
  discoverMovixApiBase,
  fetchWithSafeRedirects,
  resolveAutoFlixStream,
  validateAutoFlixUrl,
  type AutoFlixResolvedStream,
} from './autoflix.js';

/**
 * PopcornPlay Premium backend — inspired by FreeFlix-CLI (https://github.com/freedy237/freeflix-cli).
 * Combines:
 *  1) Movix PurStream direct 1080p MULTI HLS master playlists (multi-audio FR/EN + embedded subs, no Referer)
 *  2) Upgraded AutoFlix multi-provider fallback (Movix FStream + Wiflix + French-Stream + Coflix)
 *  3) OpenSubtitles Stremio v3 API (real UTF-8 FR/EN/ES/AR/PT/IT subtitles converted to WebVTT)
 * All outbound requests and redirect hops enforce strict SSRF public-URL validation.
 */

export interface FreeFlixSubtitleTrack {
  lang: string;
  label: string;
  src: string;
}

export interface FreeFlixStreamItem {
  url: string;
  proxiedUrl: string;
  type: 'm3u8' | 'mp4';
  playerName: string;
  provider: 'purstream' | 'movix' | 'french-stream' | 'coflix' | 'goldenanime';
  quality: string;
  lang: string;
  multiAudio?: boolean;
}

export interface FreeFlixResolveResponse {
  ok: boolean;
  provider?: FreeFlixStreamItem['provider'];
  title?: string;
  lang?: string;
  stream?: FreeFlixStreamItem | null;
  alternatives?: FreeFlixStreamItem[];
  subtitleTracks?: FreeFlixSubtitleTrack[];
  error?: string;
}

const cache = new Map<string, { expiresAt: number; data: unknown }>();
function getCache<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit || hit.expiresAt <= Date.now()) {
    if (hit) cache.delete(key);
    return null;
  }
  return hit.data as T;
}
function setCache<T>(key: string, data: T, ttlMs: number) {
  if (cache.size > 400) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

const SUB_LANG_MAP: Record<string, { code: string; label: string }> = {
  fra: { code: 'fr', label: 'Français' },
  fre: { code: 'fr', label: 'Français' },
  eng: { code: 'en', label: 'English' },
  spa: { code: 'es', label: 'Español' },
  ara: { code: 'ar', label: 'العربية' },
  por: { code: 'pt', label: 'Português' },
  ita: { code: 'it', label: 'Italiano' },
  deu: { code: 'de', label: 'Deutsch' },
  ger: { code: 'de', label: 'Deutsch' },
};

const PREFERRED_SUB_ORDER = ['fr', 'en', 'es', 'ar', 'pt', 'it', 'de'];

const ALLOWED_SUB_HOST_SUFFIXES = [
  'strem.io',
  'opensubtitles.org',
  'opensubtitles.com',
];

export function isAllowedSubtitleHost(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_SUB_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

interface ParsedTimestamp {
  hours: number;
  minutes: number;
  seconds: number;
  ms: number;
  hadHours: boolean;
  totalMs: number;
}

function parseLooseTimestamp(token: string): ParsedTimestamp | null {
  const trimmed = token.trim().replace(/^[^\d]+/, '').replace(/[^\d:,.]+$/, '');
  // HH:MM:SS(.mmm|,mmm)?
  const full = trimmed.match(/^(\d{1,3}):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (full) {
    const hours = Number.parseInt(full[1], 10);
    const minutes = Number.parseInt(full[2], 10);
    const seconds = Number.parseInt(full[3], 10);
    const ms = Number.parseInt((full[4] ?? '0').padEnd(3, '0').slice(0, 3), 10);
    if (minutes > 59 || seconds > 59 || ms > 999) return null;
    return {
      hours,
      minutes,
      seconds,
      ms,
      hadHours: true,
      totalMs: ((hours * 60 + minutes) * 60 + seconds) * 1000 + ms,
    };
  }
  // MM:SS(.mmm|,mmm)? (missing hours, e.g. "00:27,978")
  const short = trimmed.match(/^(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (short) {
    const minutes = Number.parseInt(short[1], 10);
    const seconds = Number.parseInt(short[2], 10);
    const ms = Number.parseInt((short[3] ?? '0').padEnd(3, '0').slice(0, 3), 10);
    if (minutes > 59 || seconds > 59 || ms > 999) return null;
    return {
      hours: 0,
      minutes,
      seconds,
      ms,
      hadHours: false,
      totalMs: (minutes * 60 + seconds) * 1000 + ms,
    };
  }
  return null;
}

function formatVttTimestamp(totalMs: number): string {
  const safe = Math.max(0, Math.round(totalMs));
  const hours = Math.floor(safe / 3_600_000);
  const remH = safe % 3_600_000;
  const minutes = Math.floor(remH / 60_000);
  const remM = remH % 60_000;
  const seconds = Math.floor(remM / 1000);
  const ms = remM % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function srtToWebVtt(raw: string): string {
  const cleaned = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  if (!cleaned) return 'WEBVTT\n\n';

  // Strip optional WEBVTT header line so we sanitize all cues uniformly
  const withoutHeader = cleaned.replace(/^WEBVTT[^\n]*(?:\n|$)/i, '');
  const blocks = withoutHeader.split(/\n{2,}/);
  const outCues: string[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) continue;

    // Skip WebVTT NOTE / STYLE / REGION blocks cleanly
    const head = lines[0].trim();
    if (/^(NOTE|STYLE|REGION)\b/i.test(head)) continue;

    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx === -1) continue;

    const timingLine = lines[timingIdx].trim();
    const arrowParts = timingLine.split(/\s*-->\s*/);
    if (arrowParts.length !== 2) continue;

    const startRaw = arrowParts[0].trim();
    const endTokens = arrowParts[1].trim().split(/\s+/);
    const endRaw = endTokens[0] ?? '';
    const settings = endTokens.slice(1).join(' ');

    const startTs = parseLooseTimestamp(startRaw);
    const endTs = parseLooseTimestamp(endRaw);
    if (!startTs || !endTs) continue;

    let startMs = startTs.totalMs;
    let endMs = endTs.totalMs;

    // Repair truncated start timestamps missing the hour (e.g. "00:27,978 --> 01:00:29,938")
    if (!startTs.hadHours && endTs.hadHours && endTs.hours > 0) {
      const candidateMs = startMs + endTs.hours * 3_600_000;
      const diff = endMs - candidateMs;
      if (diff > 0 && diff <= 30_000) {
        startMs = candidateMs;
      }
    } else if (!endTs.hadHours && startTs.hadHours && startTs.hours > 0) {
      const candidateMs = endMs + startTs.hours * 3_600_000;
      const diff = candidateMs - startMs;
      if (diff > 0 && diff <= 30_000) {
        endMs = candidateMs;
      }
    }

    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      continue;
    }

    const payload = lines
      .slice(timingIdx + 1)
      .filter((l) => !l.includes('-->'))
      .join('\n')
      .trim();
    if (!payload) continue;

    const vttTiming = `${formatVttTimestamp(startMs)} --> ${formatVttTimestamp(endMs)}${settings ? ` ${settings}` : ''}`;
    outCues.push(`${vttTiming}\n${payload}`);
  }

  return `WEBVTT\n\n${outCues.join('\n\n')}\n`;
}

export async function fetchOpenSubtitlesTracks(params: {
  imdbId?: string | null;
  type: 'movie' | 'tv';
  season?: number;
  episode?: number;
}): Promise<FreeFlixSubtitleTrack[]> {
  const imdbRaw = (params.imdbId || '').trim();
  if (!/^tt\d{5,12}$/i.test(imdbRaw)) return [];
  const type = params.type === 'tv' ? 'tv' : 'movie';
  const season = Math.max(1, Math.round(params.season ?? 1));
  const episode = Math.max(1, Math.round(params.episode ?? 1));

  const cacheKey = `osv3:${type}:${imdbRaw.toLowerCase()}:s${season}e${episode}`;
  const cached = getCache<FreeFlixSubtitleTrack[]>(cacheKey);
  if (cached) return cached;

  const targetUrl =
    type === 'tv'
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(imdbRaw)}:${season}:${episode}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${encodeURIComponent(imdbRaw)}.json`;

  try {
    const valid = await validateAutoFlixUrl(targetUrl);
    if (!valid) return [];
    const { response } = await fetchWithSafeRedirects(valid.toString(), {
      headers: { Accept: 'application/json' },
      timeoutMs: 4500,
    });
    if (!response.ok) return [];
    const json = (await response.json()) as {
      subtitles?: Array<{ url?: string; lang?: string; subtitleFileName?: string }>;
    };
    const byLang = new Map<string, FreeFlixSubtitleTrack>();
    for (const item of json.subtitles ?? []) {
      const rawLang = String(item.lang || '').toLowerCase();
      const mapped = SUB_LANG_MAP[rawLang];
      if (!mapped || byLang.has(mapped.code)) continue;
      if (!item.url || !isAllowedSubtitleHost(item.url)) continue;
      byLang.set(mapped.code, {
        lang: mapped.code,
        label: mapped.label,
        src: `/api/freeflix/sub?url=${encodeURIComponent(item.url)}`,
      });
    }
    const tracks = PREFERRED_SUB_ORDER.map((code) => byLang.get(code)).filter(
      (t): t is FreeFlixSubtitleTrack => Boolean(t)
    );
    setCache(cacheKey, tracks, 30 * 60 * 1000);
    return tracks;
  } catch {
    return [];
  }
}

async function resolvePurStreamSources(params: {
  tmdbId: number;
  type: 'movie' | 'tv';
  season: number;
  episode: number;
  lang: 'vf' | 'vostfr' | 'vo';
}): Promise<FreeFlixStreamItem[]> {
  const apiBase = await discoverMovixApiBase();
  if (!apiBase) return [];

  const endpoint =
    params.type === 'tv'
      ? `${apiBase}/api/purstream/tv/${params.tmdbId}/stream?season=${params.season}&episode=${params.episode}`
      : `${apiBase}/api/purstream/movie/${params.tmdbId}/stream`;

  try {
    const validEndpoint = await validateAutoFlixUrl(endpoint);
    if (!validEndpoint) return [];
    const { response } = await fetchWithSafeRedirects(validEndpoint.toString(), {
      headers: {
        Accept: 'application/json',
        Origin: 'https://movix.ninja',
        Referer: 'https://movix.ninja/',
      },
      timeoutMs: 6500,
    });
    if (!response.ok) return [];
    const json = (await response.json()) as {
      sources?: Array<{ url?: string; name?: string; format?: string }>;
    };
    const candidates = (json.sources ?? []).filter(
      (s) => typeof s.url === 'string' && /^https?:\/\//i.test(s.url)
    );
    if (candidates.length === 0) return [];

    const out: FreeFlixStreamItem[] = [];
    for (const s of candidates.slice(0, 4)) {
      const rawUrl = s.url!;
      const validStream = await validateAutoFlixUrl(rawUrl);
      if (!validStream) continue;

      // IMPORTANT: PurStream's CDN rejects requests carrying Origin/Referer movix.ninja (Cloudflare 403),
      // so verify and proxy with NO Referer/Origin header!
      try {
        const probe = await fetchWithSafeRedirects(validStream.toString(), {
          headers: { Accept: '*/*' },
          timeoutMs: 5500,
        });
        if (!probe.response.ok) continue;
        const head = (await probe.response.text()).slice(0, 512);
        const isM3u8 = head.includes('#EXTM3U') || /\.m3u8(\?|$)/i.test(probe.finalUrl);
        if (!isM3u8 && (s.format || '').toLowerCase() !== 'mp4') continue;
        const label = String(s.name || 'PurStream 1080p');
        const qMatch = label.match(/(\d{3,4}p)/i);
        const quality = qMatch ? `${qMatch[1]} HLS` : '1080p HLS';
        const isMulti = /multi/i.test(label) || head.includes('LANGUAGE="fr"');
        out.push({
          url: probe.finalUrl,
          proxiedUrl: buildAutoFlixProxyUrl(probe.finalUrl, null, null, false),
          type: isM3u8 ? 'm3u8' : 'mp4',
          playerName: label.split('|')[0]?.trim() || 'PurStream',
          provider: 'purstream',
          quality,
          lang: isMulti ? 'MULTI' : params.lang.toUpperCase(),
          multiAudio: isMulti,
        });
      } catch {
        // Try next candidate
      }
    }
    return out;
  } catch {
    return [];
  }
}

function mapAutoFlixToFreeFlix(stream: AutoFlixResolvedStream): FreeFlixStreamItem {
  return {
    url: stream.url,
    proxiedUrl: stream.proxiedUrl,
    type: stream.type,
    playerName: stream.playerName,
    provider: stream.provider,
    quality: stream.quality,
    lang: stream.lang,
    multiAudio: false,
  };
}

export async function resolveFreeFlixStream(params: {
  tmdbId?: number;
  imdbId?: string | null;
  title: string;
  type: 'movie' | 'tv';
  season?: number;
  episode?: number;
  lang?: 'vf' | 'vostfr' | 'vo';
}): Promise<FreeFlixResolveResponse> {
  const title = params.title.trim().slice(0, 120);
  const type = params.type === 'tv' ? 'tv' : 'movie';
  const season = Math.max(1, Math.round(params.season ?? 1));
  const episode = Math.max(1, Math.round(params.episode ?? 1));
  const lang = params.lang ?? 'vf';
  const tmdbId =
    typeof params.tmdbId === 'number' && Number.isFinite(params.tmdbId) && params.tmdbId > 0
      ? Math.round(params.tmdbId)
      : undefined;

  if (!title && !tmdbId) {
    return { ok: false, error: 'Titre ou identifiant TMDB manquant.' };
  }

  const cacheKey = `ff:resolve:${type}:${tmdbId ?? 0}:${title.toLowerCase()}:s${season}e${episode}:${lang}`;
  const cached = getCache<FreeFlixResolveResponse>(cacheKey);
  if (cached) return cached;

  const subsPromise = fetchOpenSubtitlesTracks({
    imdbId: params.imdbId,
    type,
    season,
    episode,
  }).catch(() => []);

  // Tier 1: Movix PurStream (instant 1080p MULTI HLS with FR/EN audio tracks + embedded subtitles)
  const purStreams = tmdbId
    ? await resolvePurStreamSources({ tmdbId, type, season, episode, lang }).catch(() => [])
    : [];

  if (purStreams.length > 0) {
    const subtitleTracks = await subsPromise;
    const response: FreeFlixResolveResponse = {
      ok: true,
      provider: 'purstream',
      title,
      lang: purStreams[0].lang,
      stream: purStreams[0],
      alternatives: purStreams.slice(1),
      subtitleTracks,
    };
    setCache(cacheKey, response, 12 * 60 * 1000);
    return response;
  }

  // Tier 2: Upgraded AutoFlix (Movix FStream + Wiflix + French-Stream + Coflix) with TMDB ID
  const af = await resolveAutoFlixStream({
    tmdbId,
    title: title || `TMDB ${tmdbId}`,
    type,
    season,
    episode,
    lang,
  }).catch(() => null);

  const subtitleTracks = await subsPromise;

  if (af?.ok && af.stream) {
    const response: FreeFlixResolveResponse = {
      ok: true,
      provider: af.stream.provider,
      title: af.title || title,
      lang: af.stream.lang,
      stream: mapAutoFlixToFreeFlix(af.stream),
      alternatives: (af.alternatives ?? []).map(mapAutoFlixToFreeFlix),
      subtitleTracks,
    };
    setCache(cacheKey, response, 10 * 60 * 1000);
    return response;
  }

  const miss: FreeFlixResolveResponse = {
    ok: false,
    subtitleTracks,
    error: 'Aucun flux PopcornPlay Premium disponible pour ce titre pour le moment.',
  };
  setCache(cacheKey, miss, 60 * 1000);
  return miss;
}
