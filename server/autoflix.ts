import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * TypeScript port of AutoFlix-CLI (https://github.com/PaulExplorer/autoflix-cli)
 * Provides multi-provider stream discovery (Coflix, French-Stream) and direct
 * HLS/MP4 extraction for PopcornPlay MP4 (Video.js), with strict public-URL
 * validation on every outbound request and redirect hop.
 */

export type AutoFlixProvider = 'coflix' | 'french-stream' | 'movix';

export interface AutoFlixSearchResult {
  provider: AutoFlixProvider;
  title: string;
  url: string;
  image: string | null;
  seasonNumber?: number;
}

export interface AutoFlixPlayerLink {
  name: string;
  url: string;
  lang?: string;
}

export interface AutoFlixResolvedStream {
  url: string;
  proxiedUrl: string;
  type: 'm3u8' | 'mp4';
  playerName: string;
  provider: AutoFlixProvider;
  referer: string | null;
  origin: string | null;
  quality: string;
  lang: string;
}

export interface AutoFlixResolveResponse {
  ok: boolean;
  provider?: AutoFlixProvider;
  title?: string;
  lang?: string;
  stream?: AutoFlixResolvedStream | null;
  alternatives?: AutoFlixResolvedStream[];
  error?: string;
}

interface PlayerRule {
  type:
    | 'default'
    | 'sendvid'
    | 'sibnet'
    | 'uqload'
    | 'vidoza'
    | 'filemoon'
    | 'vidmoly'
    | 'xupload'
    | 'voe';
  referrer?: 'full' | 'path' | string;
  noHeader?: boolean;
  ext?: 'mp4' | 'm3u8';
}

const DEFAULT_PORTALS: Record<string, string> = {
  coflix: 'https://coflix.domains',
  'french-stream': 'https://french-stream.net',
};

const REMOTE_PORTALS_URL =
  'https://raw.githubusercontent.com/PaulExplorer/AutoFlix-CLI/main/data/source_portal.jsonc';

const DEFAULT_NEW_URL_MAP: Record<string, string> = {
  lulustream: 'luluvdo',
  'vidoza.net': 'videzz.net',
  'oneupload.to': 'oneupload.net',
  'uqload.cx': 'uqload.is',
  mivalyo: 'dinisglows',
  vidhideplus: 'dinisglows',
  dingtezuni: 'dinisglows',
  'vidmoly.to': 'vidmoly.biz',
  'vidmoly.me': 'vidmoly.biz',
  'vidmoly.net': 'vidmoly.biz',
};

const PLAYER_RULES: Record<string, PlayerRule> = {
  wishonly: { type: 'default', referrer: 'full' },
  hgbazooka: { type: 'default' },
  hailindihg: { type: 'default' },
  gradehgplus: { type: 'default' },
  taylorplayer: { type: 'default' },
  vidmoly: { type: 'vidmoly' },
  ansembed: { type: 'vidmoly' },
  tipfly: { type: 'default' },
  lulustream: { type: 'default' },
  luluvdo: { type: 'default' },
  luluvdoo: { type: 'default' },
  luluvid: { type: 'default' },
  ups2up: { type: 'default' },
  ico3c: { type: 'default' },
  fsvid: { type: 'xupload' },
  waaw: { type: 'default' },
  darkibox: { type: 'default' },
  minochinos: { type: 'default' },
  movearnpre: { type: 'default', referrer: 'full' },
  smoothpre: { type: 'default', referrer: 'full' },
  vidhideplus: { type: 'default' },
  dinisglows: { type: 'default', referrer: 'full' },
  mivalyo: { type: 'default' },
  dingtezuni: { type: 'default' },
  bingezove: { type: 'default' },
  'ok.ru': { type: 'default' },
  morencius: { type: 'default' },
  videzz: { type: 'vidoza', noHeader: true, ext: 'mp4' },
  vidoza: { type: 'vidoza', noHeader: true, ext: 'mp4' },
  sendvid: { type: 'sendvid', ext: 'mp4' },
  sibnet: { type: 'sibnet', ext: 'mp4' },
  uqload: { type: 'uqload', ext: 'mp4' },
  filemoon: { type: 'filemoon', referrer: 'https://ico3c.com/', noHeader: true },
  bysebuho: { type: 'filemoon', referrer: 'https://ico3c.com/', noHeader: true },
  bysekoze: { type: 'filemoon', referrer: 'https://ico3c.com/', noHeader: true },
  bysedikamoum: { type: 'filemoon', referrer: 'https://ico3c.com/', noHeader: true },
  vidzy: { type: 'xupload', referrer: 'https://vidzy.org/' },
  voe: { type: 'voe' },
  'voe.sx': { type: 'voe' },
  jeremyparticipantanything: { type: 'voe' },
  teresapoliticallearn: { type: 'voe' },
  derricknationtop: { type: 'voe' },
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const FALLBACK_REFERERS = ['https://lecteurvideo.com/'];
const RESTRICTED_MARKER = 'Video embed restricted for this domain';
const BOTBLOCKER_MARKER = 'var bbcsJsData = ';
const MAX_REDIRECTS = 5;
const MAX_TEXT_BYTES = 4 * 1024 * 1024;
const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const memCache = new Map<string, CacheEntry<unknown>>();
let cachedPortals: { expiresAt: number; data: Record<string, string> } | null = null;
const cachedOrigins = new Map<string, { expiresAt: number; origin: string }>();

function getCache<T>(key: string): T | null {
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache<T>(key: string, data: T, ttlMs: number): void {
  if (memCache.size > 400) {
    const firstKey = memCache.keys().next().value;
    if (firstKey) memCache.delete(firstKey);
  }
  memCache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').toLowerCase();
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) return true;
    return false;
  }
  return true;
}

const DNS_SAFETY_CACHE_TTL_MS = 60_000;
const DNS_SAFETY_CACHE_MAX = 500;
const dnsSafetyCache = new Map<string, number>();

export async function validateAutoFlixUrl(rawUrl: string): Promise<URL | null> {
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
      return isPrivateIp(host) ? null : parsed;
    }
    const now = Date.now();
    const cachedUntil = dnsSafetyCache.get(host);
    if (cachedUntil && cachedUntil > now) {
      return parsed;
    }
    const records = await dns.lookup(host, { all: true }).catch(() => []);
    if (records.length === 0) return null;
    if (records.some((r) => isPrivateIp(r.address))) {
      dnsSafetyCache.delete(host);
      return null;
    }
    if (dnsSafetyCache.size >= DNS_SAFETY_CACHE_MAX) {
      for (const [k, exp] of dnsSafetyCache) {
        if (exp <= now) dnsSafetyCache.delete(k);
      }
      while (dnsSafetyCache.size >= DNS_SAFETY_CACHE_MAX) {
        const oldest = dnsSafetyCache.keys().next().value;
        if (oldest === undefined) break;
        dnsSafetyCache.delete(oldest);
      }
    }
    dnsSafetyCache.set(host, now + DNS_SAFETY_CACHE_TTL_MS);
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeHeaderUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 500);
  if (/[\r\n]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function fetchWithSafeRedirects(
  rawUrl: string,
  options: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  } = {}
): Promise<{ response: Response; finalUrl: string }> {
  const { method = 'GET', headers = {}, body, timeoutMs = 8500 } = options;
  let currentUrl = rawUrl;
  let currentMethod = method;
  let currentBody = body;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const valid = await validateAutoFlixUrl(currentUrl);
    if (!valid) {
      throw new Error('Blocked unsafe URL');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(valid.toString(), {
        method: currentMethod,
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.7,en;q=0.5',
          ...headers,
        },
        body: currentMethod === 'POST' ? currentBody : undefined,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return { response, finalUrl: valid.toString() };
        }
        const nextUrl = new URL(location, valid.toString()).toString();
        if (response.status === 301 || response.status === 302 || response.status === 303) {
          currentMethod = 'GET';
          currentBody = undefined;
        }
        currentUrl = nextUrl;
        continue;
      }

      return { response, finalUrl: valid.toString() };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Too many redirects');
}

async function readTextLimited(response: Response, maxBytes = MAX_TEXT_BYTES): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        throw new Error('Response too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return merged.toString('utf8');
}

function stripJsoncComments(raw: string): string {
  return raw
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,(\s*[}\]])/g, '$1')
    .trim();
}

async function getPortals(): Promise<Record<string, string>> {
  if (cachedPortals && Date.now() < cachedPortals.expiresAt) {
    return cachedPortals.data;
  }
  try {
    const { response } = await fetchWithSafeRedirects(REMOTE_PORTALS_URL, { timeoutMs: 4500 });
    if (response.ok) {
      const text = await readTextLimited(response, 128 * 1024);
      const parsed = JSON.parse(stripJsoncComments(text)) as Record<string, string>;
      if (parsed && typeof parsed === 'object') {
        const merged = { ...DEFAULT_PORTALS, ...parsed };
        cachedPortals = { expiresAt: Date.now() + 30 * 60 * 1000, data: merged };
        return merged;
      }
    }
  } catch {
    // Fallback to baked-in portals
  }
  cachedPortals = { expiresAt: Date.now() + 5 * 60 * 1000, data: { ...DEFAULT_PORTALS } };
  return cachedPortals.data;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTitleMatch(query: string, candidate: string): number {
  const q = normalizeText(query);
  const c = normalizeText(candidate);
  if (!q || !c) return 0;
  if (q === c) return 1;
  if (c.startsWith(q)) return 0.92;
  if (c.includes(q)) return 0.82;
  const qTokens = new Set(q.split(' ').filter(Boolean));
  const cTokens = new Set(c.split(' ').filter(Boolean));
  if (qTokens.size === 0 || cTokens.size === 0) return 0;
  let overlap = 0;
  for (const tok of qTokens) {
    if (cTokens.has(tok)) overlap += 1;
  }
  return overlap / Math.max(qTokens.size, Math.min(cTokens.size, qTokens.size + 2));
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number.parseInt(n, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function applyDomainReplacements(url: string): string {
  let out = url;
  for (const [oldPart, newPart] of Object.entries(DEFAULT_NEW_URL_MAP)) {
    if (out.toLowerCase().includes(oldPart)) {
      out = out.replace(new RegExp(oldPart.replace(/\./g, '\\.'), 'i'), newPart);
    }
  }
  return out;
}

// =====================================================================
// BotBlocker helper (ported from autoflix_cli/scraping/botblocker.py)
// =====================================================================

async function fetchWithBotBlocker(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 8000
): Promise<{ html: string; finalUrl: string; cookieHeader: string }> {
  let cookieHeader = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const reqHeaders: Record<string, string> = { ...headers };
    if (cookieHeader) reqHeaders.Cookie = cookieHeader;
    const { response, finalUrl } = await fetchWithSafeRedirects(url, {
      headers: reqHeaders,
      timeoutMs,
    });
    const setCookies =
      typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [];
    if (setCookies.length > 0) {
      const pairs = setCookies.map((c) => c.split(';')[0]).filter(Boolean);
      if (pairs.length > 0) cookieHeader = pairs.join('; ');
    }
    const html = await readTextLimited(response);
    if (!html.includes(BOTBLOCKER_MARKER)) {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${finalUrl}`);
      }
      return { html, finalUrl, cookieHeader };
    }
    // Parse bbcsJsData JSON object via bracket balancing (no eval)
    const idx = html.indexOf(BOTBLOCKER_MARKER);
    const jsonStart = html.indexOf('{', idx + BOTBLOCKER_MARKER.length);
    if (jsonStart === -1) break;
    let depth = 0;
    let jsonEnd = -1;
    let inStr = false;
    let escaped = false;
    for (let i = jsonStart; i < html.length; i++) {
      const ch = html[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          jsonEnd = i + 1;
          break;
        }
      }
    }
    if (jsonEnd === -1) break;
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(html.slice(jsonStart, jsonEnd)) as Record<string, unknown>;
    } catch {
      break;
    }
    const origin = new URL(finalUrl).origin;
    const fp = crypto.randomBytes(5).toString('hex');
    const modeKey = String(data.selectRequestMode ?? 'bbcs_mode');
    const params = new URLSearchParams({
      action: 'bbcs_botblocker_check',
      nonce: String(data.nonce ?? ''),
      [modeKey]: 'botblocker-security',
      test: String(data.testHash ?? ''),
      h1: String(data.h1Hash ?? ''),
      date: String(data.time ?? ''),
      hdc: String(data.hosting ?? ''),
      a: '0',
      country: String(data.country ?? 'FR'),
      ip: String(data.ip ?? ''),
      version: String(data.version ?? ''),
      cid: String(data.cid ?? ''),
      ptr: String(data.ptr ?? ''),
      w: '1920',
      h: '1080',
      cw: '1920',
      ch: '969',
      co: '24',
      pi: '24',
      ref: '',
      accept: String(data.httpAccept ?? '*/*'),
      tz: 'Europe/Paris',
      ipdbc: '-',
      ipv4: '',
      rct: '',
      cookieoff: '0',
      xxx: '',
      rowid: '0',
      from_suspect: String(data.suspectStatus ?? '0'),
      suspect_reason: 'null',
      check_result: String(data.resultOfAction ?? 'No cookies users(Human?)'),
      browserFingerprint: fp,
      navigatorMismatch: 'false',
      unsupportedFeatures: 'false',
      fakePlugins: 'false',
      fontRenderMismatch: 'false',
      chromiumProperties: 'false',
      jitter: 'false',
      webGLMismatch: 'false',
      touchEventMismatch: 'false',
      languageMismatch: 'false',
      crossbrowserIncognito: 'false',
    });

    const endpoints = [data.ajaxUrl, data.verifyUrl].filter(
      (e): e is string => typeof e === 'string' && e.length > 0
    );
    let solved = false;
    for (const ep of endpoints) {
      try {
        const target = new URL(ep, origin).toString();
        const postRes = await fetchWithSafeRedirects(target, {
          method: 'POST',
          headers: {
            Accept: '*/*',
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'X-Requested-With': 'XMLHttpRequest',
            Origin: origin,
            Referer: `${origin}/`,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
          body: params.toString(),
          timeoutMs: 6500,
        });
        const postCookies =
          typeof postRes.response.headers.getSetCookie === 'function'
            ? postRes.response.headers.getSetCookie()
            : [];
        if (postCookies.length > 0) {
          cookieHeader = [cookieHeader, ...postCookies.map((c) => c.split(';')[0])]
            .filter(Boolean)
            .join('; ');
        }
        if (postRes.response.ok) {
          solved = true;
          break;
        }
      } catch {
        continue;
      }
    }
    if (!solved) break;
  }
  throw new Error(`BotBlocker challenge unresolved for ${url}`);
}

// =====================================================================
// Pure-JS Dean Edwards Packer Unpacker (no eval / no Function)
// =====================================================================

function decodeBaseN(token: string, radix: number): number {
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (radix <= 36) {
    const parsed = Number.parseInt(token, radix);
    return Number.isNaN(parsed) ? -1 : parsed;
  }
  let result = 0;
  for (let i = 0; i < token.length; i++) {
    const idx = alphabet.indexOf(token[i]);
    if (idx === -1 || idx >= radix) return -1;
    result = result * radix + idx;
  }
  return result;
}

function unpackSinglePacker(source: string): string | null {
  const regex =
    /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\('((?:\\.|[^'\\])*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'((?:\\.|[^'\\])*)'\.split\('\|'\)/i;
  const match = regex.exec(source);
  if (!match) return null;
  let payload = match[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
  const radix = Number.parseInt(match[2], 10);
  const dict = match[4].split('|');
  if (!Number.isFinite(radix) || radix < 2 || radix > 62) return null;

  payload = payload.replace(/\b[0-9a-zA-Z]+\b/g, (word) => {
    const index = decodeBaseN(word, radix);
    if (index >= 0 && index < dict.length && dict[index]) {
      return dict[index];
    }
    return word;
  });
  return payload;
}

function unpackAllPackers(html: string): string {
  const parts: string[] = [html];
  const blockRe = /eval\(function\(p,a,c,k,e,[dr][\s\S]*?<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(html)) !== null) {
    const unpacked = unpackSinglePacker(m[0]);
    if (unpacked) parts.push(unpacked);
  }
  if (parts.length === 1) {
    const single = unpackSinglePacker(html);
    if (single) parts.push(single);
  }
  return parts.join('\n');
}

// =====================================================================
// Stream URL extraction helpers (ported from extractors/common & default)
// =====================================================================

function cleanExtractedUrl(raw: string): string {
  return raw
    .replace(/\\u002F/gi, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .trim();
}

function extractHlsUrl(text: string): string | null {
  const patterns = [
    /(https?:\/\/[^\s"'<>\\]+?\.m3u8(?:\?[^\s"'<>\\]*)?)/i,
    /(https?:\/\/[^\s"'<>\\]+?\/master\.(?:txt|m3u8|json)(?:\?[^\s"'<>\\]*)?)/i,
    /(https?:\\\/\\\/[^\s"'<>]+?\.m3u8(?:\?[^\s"'<>]*)?)/i,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m?.[1]) {
      const cleaned = cleanExtractedUrl(m[1]);
      if (/^https?:\/\//i.test(cleaned)) return cleaned;
    }
  }
  return null;
}

function extractVideoUrl(text: string): string | null {
  const patterns = [
    /(https?:\/\/[^\s"'<>\\]+?\.(?:mp4|webm|m4v|mov)(?:\?[^\s"'<>\\]*)?)/i,
    /(https?:\\\/\\\/[^\s"'<>]+?\.(?:mp4|webm|m4v|mov)(?:\?[^\s"'<>]*)?)/i,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m?.[1]) {
      const cleaned = cleanExtractedUrl(m[1]);
      if (/^https?:\/\//i.test(cleaned) && !/trailer|preview|sample|teaser/i.test(cleaned)) {
        return cleaned;
      }
    }
  }
  return null;
}

function extractStreamHideCandidates(text: string, baseUrl: string): string[] {
  const match = /links\s*=\s*(\{[^;]*\})/i.exec(text);
  if (!match) return [];
  try {
    const jsonStr = match[1].replace(/\\\//g, '/').replace(/,\s*}/g, '}');
    const obj = JSON.parse(jsonStr) as Record<string, unknown>;
    const out: string[] = [];
    for (const key of ['hls4', 'hls3', 'hls2']) {
      const val = obj[key];
      if (typeof val === 'string' && val.trim()) {
        out.push(new URL(val.trim(), baseUrl).toString());
      }
    }
    return out;
  } catch {
    return [];
  }
}

function extractJwplayerSource(text: string, baseUrl: string): string | null {
  const match = /sources\s*:\s*\[\s*\{[^}]*["']?file["']?\s*:\s*["']([^"']+)["']/i.exec(text);
  if (!match?.[1]) return null;
  const cleaned = cleanExtractedUrl(match[1]);
  try {
    const resolved = new URL(cleaned, baseUrl).toString();
    return /^https?:\/\//i.test(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

async function fetchEmbedPageWithReferers(
  url: string,
  headers: Record<string, string>
): Promise<{ html: string; finalUrl: string; usedReferer: string | null }> {
  let hostRoot = '';
  try {
    const u = new URL(url);
    hostRoot = `${u.protocol}//${u.hostname}/`;
  } catch {
    hostRoot = '';
  }

  const refererCandidates: string[] = [];
  if (headers.Referer) refererCandidates.push(headers.Referer);
  if (hostRoot && !refererCandidates.includes(hostRoot)) refererCandidates.push(hostRoot);
  for (const fb of FALLBACK_REFERERS) {
    if (!refererCandidates.includes(fb)) refererCandidates.push(fb);
  }

  let lastHtml = '';
  let lastUrl = url;
  let lastRef: string | null = null;

  for (const ref of refererCandidates.slice(0, 2)) {
    const reqHeaders = { ...headers };
    if (ref) reqHeaders.Referer = ref;
    try {
      const { response, finalUrl } = await fetchWithSafeRedirects(url, {
        headers: reqHeaders,
        timeoutMs: 4000,
      });
      if (response.status === 403) continue;
      const html = await readTextLimited(response);
      lastHtml = html;
      lastUrl = finalUrl;
      lastRef = ref || null;
      if (response.ok && !html.includes(RESTRICTED_MARKER)) {
        return { html, finalUrl, usedReferer: lastRef };
      }
    } catch {
      continue;
    }
  }
  return { html: lastHtml, finalUrl: lastUrl, usedReferer: lastRef };
}

function matchPlayerRule(url: string): { rule: PlayerRule; key: string } {
  const lower = url.toLowerCase();
  for (const [key, rule] of Object.entries(PLAYER_RULES)) {
    if (lower.includes(key)) {
      return { rule, key };
    }
  }
  return { rule: { type: 'default' }, key: 'generic' };
}

async function isStreamAlive(url: string, referer?: string | null): Promise<boolean> {
  try {
    const headers: Record<string, string> = {};
    if (referer) headers.Referer = referer;
    headers.Range = 'bytes=0-1024';
    const { response } = await fetchWithSafeRedirects(url, { headers, timeoutMs: 3500 });
    return response.status === 200 || response.status === 206;
  } catch {
    return false;
  }
}

function appendInheritedQuery(absUrl: string, baseUrl: string): string {
  try {
    const target = new URL(absUrl);
    const base = new URL(baseUrl);
    if (!target.search && base.search) {
      target.search = base.search;
    }
    return target.toString();
  } catch {
    return absUrl;
  }
}

async function verifyStreamPlayable(stream: {
  url: string;
  type: 'm3u8' | 'mp4';
  referer: string | null;
  origin: string | null;
}): Promise<boolean> {
  const headers: Record<string, string> = { Accept: '*/*' };
  if (stream.referer) headers.Referer = stream.referer;
  if (stream.origin) headers.Origin = stream.origin;

  try {
    if (stream.type === 'mp4') {
      const { response } = await fetchWithSafeRedirects(stream.url, {
        headers: { ...headers, Range: 'bytes=0-1024' },
        timeoutMs: 3500,
      });
      return response.status === 200 || response.status === 206;
    }

    const { response, finalUrl } = await fetchWithSafeRedirects(stream.url, {
      headers,
      timeoutMs: 3500,
    });
    if (!response.ok) return false;
    const master = await readTextLimited(response, 512 * 1024);
    if (!master.trimStart().startsWith('#EXTM3U')) return false;

    // If this is a master playlist pointing to a child playlist, verify the first child responds 200 #EXTM3U too
    const nextLine = master
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#'));
    if (!nextLine) return false;
    const childUrl = appendInheritedQuery(new URL(nextLine, finalUrl).toString(), finalUrl);
    if (/\.m3u8(\?|$)/i.test(childUrl)) {
      const { response: cRes } = await fetchWithSafeRedirects(childUrl, {
        headers,
        timeoutMs: 3500,
      });
      if (!cRes.ok) return false;
      const cText = await readTextLimited(cRes, 512 * 1024);
      return cText.trimStart().startsWith('#EXTM3U');
    }
    return true;
  } catch {
    return false;
  }
}

// =====================================================================
// Extractors (ported from autoflix_cli/scraping/extractors/*.py)
// =====================================================================

async function extractSibnet(url: string): Promise<string | null> {
  const { response } = await fetchWithSafeRedirects(url, { timeoutMs: 6500 });
  if (!response.ok) return null;
  const html = await readTextLimited(response);
  const m = /player\.src\(\[\{src:\s*"([^"]+)"/i.exec(html);
  if (!m?.[1]) return null;
  return m[1].startsWith('http') ? m[1] : `https://video.sibnet.ru${m[1]}`;
}

async function extractSendvid(url: string): Promise<string | null> {
  const { response } = await fetchWithSafeRedirects(url, { timeoutMs: 6500 });
  if (!response.ok) return null;
  const html = await readTextLimited(response);
  const m =
    /<meta[^>]+property=["']og:video["'][^>]+content=["']([^"']+)["']/i.exec(html) ??
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video["']/i.exec(html);
  return m?.[1] ? decodeHtmlEntities(m[1]) : null;
}

async function extractVidoza(url: string): Promise<string | null> {
  const { response } = await fetchWithSafeRedirects(url, { timeoutMs: 6500 });
  if (!response.ok) return null;
  const html = await readTextLimited(response);
  const m = /<source[^>]+src=["']([^"']+\.(?:mp4|m3u8)[^"']*)["']/i.exec(html);
  return m?.[1] ? decodeHtmlEntities(m[1]) : extractVideoUrl(html);
}

async function extractVidmoly(url: string): Promise<string | null> {
  const { response } = await fetchWithSafeRedirects(url, {
    headers: {
      'Sec-Fetch-Dest': 'iframe',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'cross-site',
      'Upgrade-Insecure-Requests': '1',
    },
    timeoutMs: 6500,
  });
  if (!response.ok) return null;
  const html = await readTextLimited(response);
  return extractHlsUrl(html) ?? extractHlsUrl(unpackAllPackers(html));
}

async function extractXupload(
  url: string,
  headers: Record<string, string>
): Promise<string | null> {
  const { html, finalUrl } = await fetchEmbedPageWithReferers(url, headers);
  if (!html) return null;
  const unpacked = unpackAllPackers(html);
  const hostname = new URL(finalUrl).hostname || '';

  const blobs: string[] = [];
  for (const text of [html, unpacked]) {
    const re = /\}\)\(\s*["']([^"']{50,})["']\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (!blobs.includes(m[1])) blobs.push(m[1]);
    }
  }
  if (blobs.length === 0) {
    return extractHlsUrl(unpacked) ?? extractVideoUrl(unpacked);
  }

  let seed = 0;
  for (const b of Buffer.from(hostname, 'utf8')) {
    seed = (seed + b) & 255;
  }

  const bcCandidates: number[] = [];
  const widthMatch = /1in \+ (\d+)px/.exec(unpacked);
  if (widthMatch?.[1]) {
    bcCandidates.push(Math.floor((96 + Number.parseInt(widthMatch[1], 10)) / 2));
  }
  for (let i = 0; i < 256; i++) {
    if (!bcCandidates.includes(i)) bcCandidates.push(i);
  }
  const hasBrowserCheck = unpacked.includes('offsetWidth') || unpacked.includes('+BC');

  for (const blob of blobs) {
    let raw: Buffer;
    try {
      raw = Buffer.from(blob, 'base64');
      if (raw.length === 0) continue;
    } catch {
      continue;
    }
    const rev = Buffer.from(raw).reverse();
    for (const bc of bcCandidates) {
      const out = Buffer.allocUnsafe(rev.length);
      for (let i = 0; i < rev.length; i++) {
        out[i] = rev[i] ^ ((0x3d + i * 89 + seed + bc) & 255);
      }
      const candidate = out.toString('utf8');
      if (/^https?:\/\/[^\s"'\\]+$/.test(candidate)) {
        return candidate;
      }
      if (!hasBrowserCheck) break;
    }
  }
  return null;
}

function voeB64Decode(data: string): string {
  const padded = data.trim() + '='.repeat((4 - (data.trim().length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function voeDecode(ct: string, luts: string): Record<string, unknown> {
  const parts = luts
    .slice(2, -2)
    .split("','")
    .map((item) => item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  let txt = '';
  for (let i = 0; i < ct.length; i++) {
    const code = ct.charCodeAt(i);
    if (code > 64 && code < 91) txt += String.fromCharCode(((code - 52) % 26) + 65);
    else if (code > 96 && code < 123) txt += String.fromCharCode(((code - 84) % 26) + 97);
    else txt += ct[i];
  }
  for (const token of parts) {
    txt = txt.replace(new RegExp(token, 'g'), '');
  }
  const b1 = voeB64Decode(txt);
  let shifted = '';
  for (let i = 0; i < b1.length; i++) {
    shifted += String.fromCharCode(b1.charCodeAt(i) - 3);
  }
  const reversed = shifted.split('').reverse().join('');
  return JSON.parse(voeB64Decode(reversed)) as Record<string, unknown>;
}

async function extractVoe(url: string, headers: Record<string, string>): Promise<string | null> {
  let webUrl = url;
  let html = '';

  for (let i = 0; i < 4; i++) {
    const { response, finalUrl } = await fetchWithSafeRedirects(webUrl, {
      headers,
      timeoutMs: 6500,
    });
    if (!response.ok) return null;
    html = await readTextLimited(response);
    webUrl = finalUrl;
    if (html.includes('const currentUrl') || html.includes('window.location.href')) {
      const m = /window\.location\.href\s*=\s*'([^']+)'/.exec(html);
      if (m?.[1]) {
        webUrl = m[1];
        continue;
      }
    }
    break;
  }

  const m = /json">\["([^"]+)"\]<\/script>\s*<script\s+src="([^"]+)"/.exec(html);
  if (!m?.[1] || !m?.[2]) {
    return extractHlsUrl(html) ?? extractVideoUrl(html);
  }
  const jsUrl = new URL(m[2], webUrl).toString();
  const { response: jsRes } = await fetchWithSafeRedirects(jsUrl, { headers, timeoutMs: 6500 });
  if (!jsRes.ok) return null;
  const jsHtml = await readTextLimited(jsRes);
  const lutMatch = /(\[(?:'\W{2}'[,\]])){1,9}/.exec(jsHtml);
  if (!lutMatch?.[1]) return null;
  try {
    const decoded = voeDecode(m[1], lutMatch[1]);
    if (typeof decoded.source === 'string' && decoded.source.startsWith('http')) {
      return decoded.source;
    }
    if (typeof decoded.direct_access_url === 'string' && decoded.direct_access_url.startsWith('http')) {
      return decoded.direct_access_url;
    }
  } catch {
    return null;
  }
  return null;
}

function b64UrlToBuffer(input: string): Buffer {
  let padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  if (mod !== 0) padded += '='.repeat(4 - mod);
  return Buffer.from(padded, 'base64');
}

function selectFilemoonKeyParts(playback: Record<string, unknown>, keyParts: string[]): string[] {
  const index = Number.parseInt(String(playback.version ?? ''), 10);
  if (!Number.isFinite(index) || index < 1 || index > 20) return keyParts;
  const wanted = [index, 31 - index];
  if (wanted.some((idx) => idx < 1 || idx > keyParts.length)) return keyParts;
  const selected = wanted.map((idx) => keyParts[idx - 1]);
  return selected.every((p) => typeof p === 'string' && p.length > 0) ? selected : keyParts;
}

async function extractFilemoon(
  url: string,
  headers: Record<string, string>
): Promise<string | null> {
  try {
    const parsed = new URL(url);
    const code = parsed.pathname.replace(/\/+$/, '').split('/').pop() || '';
    if (code && !['e', 'd', 'embed'].includes(code)) {
      const apiUrl = `${parsed.protocol}//${parsed.host}/api/videos/${encodeURIComponent(code)}`;
      const { response } = await fetchWithSafeRedirects(apiUrl, {
        headers: { ...headers, Referer: url },
        timeoutMs: 6500,
      });
      if (response.ok) {
        const data = (await response.json()) as Record<string, unknown>;
        const playback = (data.playback ?? {}) as Record<string, unknown>;
        const keyParts = Array.isArray(playback.key_parts)
          ? (playback.key_parts as string[]).filter((k) => typeof k === 'string')
          : [];
        const payloadB64 = typeof playback.payload === 'string' ? playback.payload : '';
        const ivB64 = typeof playback.iv === 'string' ? playback.iv : '';
        if (keyParts.length > 0 && payloadB64 && ivB64) {
          const parts = selectFilemoonKeyParts(playback, keyParts);
          const key = Buffer.concat(parts.map(b64UrlToBuffer));
          const iv = b64UrlToBuffer(ivB64);
          const payload = b64UrlToBuffer(payloadB64);
          if ((key.length === 16 || key.length === 24 || key.length === 32) && payload.length > 16) {
            const ciphertext = payload.subarray(0, payload.length - 16);
            const tag = payload.subarray(payload.length - 16);
            const algo = key.length === 32 ? 'aes-256-gcm' : key.length === 24 ? 'aes-192-gcm' : 'aes-128-gcm';
            const decipher = crypto.createDecipheriv(algo, key, iv);
            decipher.setAuthTag(tag);
            const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
            const decrypted = JSON.parse(plain) as { sources?: Array<{ url?: string; mime_type?: string }> };
            const sources = Array.isArray(decrypted.sources) ? decrypted.sources : [];
            const hls = sources.find((s) => s.mime_type === 'application/vnd.apple.mpegurl' && s.url);
            if (hls?.url) return hls.url;
            const anySrc = sources.find((s) => typeof s.url === 'string' && s.url.startsWith('http'));
            if (anySrc?.url) return anySrc.url;
          }
        }
      }
    }
  } catch {
    // Fallback to default extractor
  }
  return extractDefault(url, headers, 0);
}

async function extractDefault(
  url: string,
  headers: Record<string, string>,
  depth = 0
): Promise<string | null> {
  const { html, finalUrl, usedReferer } = await fetchEmbedPageWithReferers(url, headers);
  if (!html) return null;
  const unpacked = unpackAllPackers(html);

  // 1. StreamHide / EarnVids links blob
  const hideCandidates: string[] = [];
  for (const text of [unpacked, html]) {
    for (const c of extractStreamHideCandidates(text, finalUrl)) {
      if (!hideCandidates.includes(c)) hideCandidates.push(c);
    }
  }
  if (hideCandidates.length > 0) {
    for (const c of hideCandidates) {
      if (await isStreamAlive(c, usedReferer)) return c;
    }
    return hideCandidates[0];
  }

  // 2. jwplayer sources
  for (const text of [unpacked, html]) {
    const jw = extractJwplayerSource(text, finalUrl);
    if (jw) return jw;
  }

  // 3. HLS playlist URL
  const hls = extractHlsUrl(html) ?? extractHlsUrl(unpacked);
  if (hls) return hls;

  // 4. Direct MP4/WebM URL
  const mp4 = extractVideoUrl(html) ?? extractVideoUrl(unpacked);
  if (mp4) return mp4;

  // 5. Nested iframe (depth <= 2)
  if (depth < 2) {
    const iframeMatch = /<iframe[^>]+src=["']([^"']+)["']/i.exec(html);
    if (iframeMatch?.[1]) {
      let nested = iframeMatch[1].trim();
      try {
        nested = new URL(nested, finalUrl).toString();
      } catch {
        return null;
      }
      if (nested !== url && /^https?:\/\//i.test(nested)) {
        const inner = await extractPlayableStream(nested, usedReferer ?? finalUrl, depth + 1);
        if (inner) return inner.url;
      }
    }
  }

  return null;
}

export async function extractPlayableStream(
  embedUrl: string,
  callerReferer?: string | null,
  depth = 0
): Promise<{
  url: string;
  type: 'm3u8' | 'mp4';
  referer: string | null;
  origin: string | null;
} | null> {
  if (depth > 2) return null;
  const normalizedUrl = applyDomainReplacements(embedUrl.trim());
  if (!/^https?:\/\//i.test(normalizedUrl)) return null;

  // Already a direct stream link?
  if (/\.(m3u8|mp4|webm|m4v|mov)(\?|$)/i.test(normalizedUrl)) {
    const isHls = /\.m3u8(\?|$)/i.test(normalizedUrl);
    const ref = callerReferer ? sanitizeHeaderUrl(callerReferer) : null;
    return {
      url: normalizedUrl,
      type: isHls ? 'm3u8' : 'mp4',
      referer: ref,
      origin: ref ? new URL(ref).origin : null,
    };
  }

  const { rule } = matchPlayerRule(normalizedUrl);
  const headers: Record<string, string> = {};
  if (!rule.noHeader && callerReferer) {
    headers.Referer = callerReferer;
  }

  let extracted: string | null = null;
  try {
    switch (rule.type) {
      case 'sibnet':
        extracted = await extractSibnet(normalizedUrl);
        break;
      case 'sendvid':
        extracted = await extractSendvid(normalizedUrl);
        break;
      case 'vidoza':
        extracted = await extractVidoza(normalizedUrl);
        break;
      case 'vidmoly':
        extracted = await extractVidmoly(normalizedUrl);
        break;
      case 'xupload':
        extracted = await extractXupload(normalizedUrl, headers);
        break;
      case 'voe':
        extracted = await extractVoe(normalizedUrl, headers);
        break;
      case 'filemoon':
        extracted = await extractFilemoon(normalizedUrl, headers);
        break;
      case 'uqload':
      case 'default':
      default:
        extracted = await extractDefault(normalizedUrl, headers, depth);
        break;
    }
  } catch {
    return null;
  }

  if (!extracted || !/^https?:\/\//i.test(extracted)) return null;

  const isMp4 = rule.ext === 'mp4' || /\.(mp4|webm|m4v|mov)(\?|$)/i.test(extracted);
  let refHeader: string | null = null;
  if (!rule.noHeader) {
    try {
      const embedParsed = new URL(normalizedUrl);
      if (rule.referrer === 'full') refHeader = normalizedUrl;
      else if (rule.referrer === 'path') refHeader = `${embedParsed.origin}/`;
      else if (typeof rule.referrer === 'string' && rule.referrer.startsWith('http')) {
        refHeader = rule.referrer;
      } else {
        refHeader = `${embedParsed.origin}/`;
      }
    } catch {
      refHeader = callerReferer ?? null;
    }
  }
  const safeRef = sanitizeHeaderUrl(refHeader);
  const safeOrigin = safeRef ? new URL(safeRef).origin : null;

  return {
    url: extracted,
    type: isMp4 && !/\.m3u8(\?|$)/i.test(extracted) ? 'mp4' : 'm3u8',
    referer: safeRef,
    origin: safeOrigin,
  };
}

// =====================================================================
// Proxy URL & HLS Playlist Rewriting + PNG-wrapped TS stripper
// =====================================================================

export function buildAutoFlixProxyUrl(
  upstreamUrl: string,
  referer?: string | null,
  origin?: string | null,
  isSegment = false
): string {
  const qs = new URLSearchParams({ url: upstreamUrl });
  const safeRef = sanitizeHeaderUrl(referer);
  const safeOrigin = sanitizeHeaderUrl(origin);
  if (safeRef) qs.set('referer', safeRef);
  if (safeOrigin) qs.set('origin', safeOrigin);
  if (isSegment) qs.set('seg', '1');
  return `/api/autoflix/proxy?${qs.toString()}`;
}

export function rewriteHlsPlaylist(
  playlist: string,
  baseUrl: string,
  referer?: string | null,
  origin?: string | null
): string {
  const lines = playlist.split(/\r?\n/);
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_match, rawUri: string) => {
          try {
            const abs = appendInheritedQuery(new URL(rawUri, baseUrl).toString(), baseUrl);
            const isSegUri = /\.(key|mp4|m4s|ts|aac|cmf[av])(\?|$)/i.test(abs);
            return `URI="${buildAutoFlixProxyUrl(abs, referer, origin, isSegUri)}"`;
          } catch {
            return `URI="${rawUri}"`;
          }
        });
      }
      try {
        const abs = appendInheritedQuery(new URL(trimmed, baseUrl).toString(), baseUrl);
        const isPlaylist = /\.m3u8(\?|$)/i.test(abs);
        return buildAutoFlixProxyUrl(abs, referer, origin, !isPlaylist);
      } catch {
        return line;
      }
    })
    .join('\n');
}

/**
 * Some CDNs (e.g. callistanise/minochinos) prepend a tiny 1x1 PNG container
 * before the real MPEG-TS segment payload. Stripping up to IEND+CRC lets
 * Video.js / HLS demux it cleanly.
 */
export function stripTinyPngPrefix(data: Buffer): Buffer {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (data.length < 128 || !data.subarray(0, 8).equals(pngMagic)) {
    return data;
  }
  const iend = Buffer.from('IEND');
  const idx = data.indexOf(iend, 8);
  if (idx !== -1 && idx < 512) {
    const start = idx + 8; // IEND (4) + CRC32 (4)
    if (start < data.length && (data[start] === 0x47 || data[start] === 0x00)) {
      return data.subarray(start);
    }
  }
  return data;
}

// =====================================================================
// Coflix Scraper (ported from autoflix_cli/scraping/coflix.py)
// =====================================================================

async function getCoflixOrigin(): Promise<string> {
  const cached = cachedOrigins.get('coflix');
  if (cached && Date.now() < cached.expiresAt) return cached.origin;

  const portals = await getPortals();
  const portalUrl = portals.coflix || DEFAULT_PORTALS.coflix;
  const { html, finalUrl } = await fetchWithBotBlocker(portalUrl, {}, 3800);
  let origin = new URL(finalUrl).origin;
  const redirectMatch = /"redirect_url":"([^"]+)"/.exec(html);
  if (redirectMatch?.[1]) {
    let target = redirectMatch[1].replace(/\\\//g, '/');
    if (target.startsWith('http://')) target = 'https://' + target.slice(7);
    origin = new URL(target).origin;
  }
  origin = origin.replace(/\/+$/, '');
  cachedOrigins.set('coflix', { expiresAt: Date.now() + 25 * 60 * 1000, origin });
  return origin;
}

function parseCfServers(html: string): AutoFlixPlayerLink[] {
  const start = html.indexOf('var cfServers = ');
  if (start === -1) return [];
  const bracketStart = html.indexOf('[', start);
  if (bracketStart === -1) return [];
  let depth = 0;
  let bracketEnd = -1;
  for (let i = bracketStart; i < html.length; i++) {
    if (html[i] === '[') depth++;
    else if (html[i] === ']') {
      depth--;
      if (depth === 0) {
        bracketEnd = i + 1;
        break;
      }
    }
  }
  if (bracketEnd === -1) return [];
  try {
    const parsed = JSON.parse(html.slice(bracketStart, bracketEnd)) as Array<{
      nombre?: string;
      embed_url?: string;
    }>;
    return parsed
      .filter((s) => typeof s.embed_url === 'string' && s.embed_url.startsWith('http'))
      .map((s) => ({
        name: String(s.nombre ?? 'Serveur'),
        url: String(s.embed_url),
      }));
  } catch {
    return [];
  }
}

async function fetchLecteurVideoPlayers(
  playersUrl: string,
  origin: string
): Promise<AutoFlixPlayerLink[]> {
  const { response } = await fetchWithSafeRedirects(playersUrl, {
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      Referer: `${origin}/`,
    },
    timeoutMs: 6500,
  });
  if (!response.ok) return [];
  const html = await readTextLimited(response);
  const out: AutoFlixPlayerLink[] = [];
  const liRe = /<li[^>]*onclick=["']showVideo\('([^']+)'[^"']*\)["'][^>]*>([\s\S]*?)<\/li>/gi;
  let m: RegExpExecArray | null;
  while ((m = liRe.exec(html)) !== null) {
    try {
      const decodedUrl = Buffer.from(m[1], 'base64').toString('utf8').trim();
      if (!/^https?:\/\//i.test(decodedUrl)) continue;
      const labelMatch = /<span[^>]*>([\s\S]*?)<\/span>/i.exec(m[2]);
      const rawName = labelMatch ? stripTags(labelMatch[1]) : 'Serveur';
      const playerName = rawName.split(' /')[0].trim() || 'Serveur';
      out.push({ name: playerName, url: decodedUrl });
    } catch {
      continue;
    }
  }
  return out;
}

export async function searchCoflix(query: string): Promise<AutoFlixSearchResult[]> {
  const origin = await getCoflixOrigin();
  const { html } = await fetchWithBotBlocker(`${origin}/?s=${encodeURIComponent(query)}`, {}, 4000);
  const results: AutoFlixSearchResult[] = [];
  const cardRe = /<div[^>]*class=["'][^"']*md-manga-card[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = cardRe.exec(html)) !== null) {
    const chunk = m[1];
    const hrefMatch = /<a[^>]+href=["']([^"']+)["']/i.exec(chunk);
    const nameMatch = /<p[^>]*class=["'][^"']*md-manga-card-name[^"']*["'][^>]*>([\s\S]*?)<\/p>/i.exec(chunk);
    const imgMatch = /<img[^>]+src=["']([^"']+)["']/i.exec(chunk);
    if (!hrefMatch?.[1] || !nameMatch?.[1]) continue;
    let image = imgMatch?.[1] ? imgMatch[1].trim() : null;
    if (image && image.startsWith('//')) image = `https:${image}`;
    results.push({
      provider: 'coflix',
      title: stripTags(nameMatch[1]),
      url: new URL(hrefMatch[1], origin).toString(),
      image,
    });
  }
  // Alternate card markup fallback
  if (results.length === 0) {
    const altRe = /<a[^>]+href=["'](https?:\/\/[^"']*(?:\/film\/|\/serie\/)[^"']+)["'][^>]*>([\s\S]{0,600}?)<\/a>/gi;
    let am: RegExpExecArray | null;
    const seen = new Set<string>();
    while ((am = altRe.exec(html)) !== null) {
      const url = am[1];
      if (seen.has(url)) continue;
      const titleText = stripTags(am[2]).slice(0, 120);
      if (titleText.length < 2) continue;
      seen.add(url);
      results.push({ provider: 'coflix', title: titleText, url, image: null });
      if (results.length >= 12) break;
    }
  }
  return results;
}

async function getCoflixPlayersForTarget(
  entry: AutoFlixSearchResult,
  type: 'movie' | 'tv',
  season: number,
  episode: number
): Promise<AutoFlixPlayerLink[]> {
  const origin = await getCoflixOrigin();
  let targetUrl = entry.url;

  if (type === 'tv' && !/\/episode\//i.test(targetUrl)) {
    const { html: seriesHtml } = await fetchWithBotBlocker(targetUrl, {}, 7500);
    const epPattern = new RegExp(`https?://[^\\s'"<>]+${season}x${episode}(?:/|["'\\s<>])`, 'i');
    const epMatch = epPattern.exec(seriesHtml);
    if (epMatch?.[0]) {
      targetUrl = epMatch[0].replace(/["'\s<>]+$/, '');
    } else {
      return [];
    }
  }

  const { html } = await fetchWithBotBlocker(targetUrl, {}, 7500);
  let players = parseCfServers(html);
  if (players.length > 0 && players[0].url.includes('lecteurvideo.com')) {
    const expanded = await fetchLecteurVideoPlayers(players[0].url, origin);
    if (expanded.length > 0) players = expanded;
  }
  return players;
}

// =====================================================================
// French-Stream Scraper (ported from autoflix_cli/scraping/french_stream.py)
// =====================================================================

async function getFrenchStreamOrigin(): Promise<string> {
  const portals = await getPortals();
  return (portals['french-stream'] || DEFAULT_PORTALS['french-stream']).replace(/\/+$/, '');
}

export async function searchFrenchStream(query: string): Promise<AutoFlixSearchResult[]> {
  const origin = await getFrenchStreamOrigin();
  const body = new URLSearchParams({ query, page: '1' }).toString();
  const { response } = await fetchWithSafeRedirects(`${origin}/engine/ajax/search.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      Referer: `${origin}/`,
    },
    body,
    timeoutMs: 7500,
  });
  if (!response.ok) return [];
  const html = await readTextLimited(response);
  const results: AutoFlixSearchResult[] = [];
  const itemRe = /<div[^>]*class=["'][^"']*search-item[^"']*["'][^>]*>([\s\S]*?)(?=<div[^>]*class=["'][^"']*search-item|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = itemRe.exec(html)) !== null) {
    const openTagMatch = /<div[^>]*class=["'][^"']*search-item[^"']*["'][^>]*>/i.exec(m[0]);
    const openTag = openTagMatch?.[0] ?? '';
    const titleMatch = /<div[^>]*class=["'][^"']*search-title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(m[1]);
    if (!titleMatch?.[1]) continue;
    const title = stripTags(titleMatch[1]);
    const imgMatch = /<img[^>]+src=["']([^"']+)["']/i.exec(m[1]);
    const rawImg = imgMatch?.[1] ? new URL(imgMatch[1], origin).toString() : null;

    if (openTag.includes('showSeasons(this)')) {
      const dsMatch = /data-seasons=["']([^"']+)["']/i.exec(openTag);
      if (dsMatch?.[1]) {
        try {
          const seasons = JSON.parse(decodeHtmlEntities(dsMatch[1])) as Array<{
            n?: number | string;
            l?: string;
            p?: string;
          }>;
          for (const s of seasons) {
            if (!s.l) continue;
            const sNum = Number.parseInt(String(s.n ?? '1'), 10);
            results.push({
              provider: 'french-stream',
              title: `${title} Saison ${s.n ?? 1}`,
              url: new URL(s.l, origin).toString(),
              image: s.p ? new URL(s.p, origin).toString() : rawImg,
              seasonNumber: Number.isFinite(sNum) ? sNum : 1,
            });
          }
        } catch {
          continue;
        }
      }
    } else {
      const hrefMatch = /location\.href='([^']+)'/i.exec(openTag);
      if (!hrefMatch?.[1]) continue;
      results.push({
        provider: 'french-stream',
        title,
        url: new URL(hrefMatch[1], origin).toString(),
        image: rawImg,
      });
    }
  }
  return results;
}

async function getFrenchStreamPlayersForTarget(
  entry: AutoFlixSearchResult,
  type: 'movie' | 'tv',
  episode: number,
  preferredLang: 'vf' | 'vostfr' | 'vo'
): Promise<AutoFlixPlayerLink[]> {
  const origin = await getFrenchStreamOrigin();
  const idMatch = /\/(\d+)-/.exec(entry.url);
  if (!idMatch?.[1]) return [];
  const itemId = idMatch[1];

  const langOrder: string[] =
    preferredLang === 'vf'
      ? ['vff', 'vf', 'truefrench', 'default', 'vfq', 'vostfr', 'vo']
      : preferredLang === 'vostfr'
        ? ['vostfr', 'vo', 'vff', 'vf', 'default']
        : ['vo', 'vostfr', 'default', 'vff', 'vf'];

  const formatLangLabel = (raw: string): string => {
    const low = raw.trim().toLowerCase();
    if (low === 'vff' || low === 'vf' || low === 'truefrench' || low === 'default') return 'VF';
    if (low === 'vfq') return 'VFQ';
    if (low === 'vostfr') return 'VOSTFR';
    if (low === 'vo' || low === 'en') return 'VO';
    return raw.toUpperCase();
  };

  if (type === 'tv') {
    const { response } = await fetchWithSafeRedirects(
      `${origin}/ep-data.php?id=${encodeURIComponent(itemId)}`,
      { headers: { Referer: entry.url }, timeoutMs: 6500 }
    );
    if (!response.ok) return [];
    const data = (await response.json()) as Record<string, Record<string, Record<string, string>>>;
    const out: AutoFlixPlayerLink[] = [];
    for (const lang of langOrder) {
      const epMap = data[lang];
      const epPlayers = epMap?.[String(episode)];
      if (!epPlayers || typeof epPlayers !== 'object') continue;
      for (const [playerName, link] of Object.entries(epPlayers)) {
        if (typeof link === 'string' && /^https?:\/\//i.test(link)) {
          out.push({ name: playerName, url: link, lang: formatLangLabel(lang) });
        }
      }
    }
    return out;
  }

  const { response } = await fetchWithSafeRedirects(
    `${origin}/engine/ajax/film_api.php?id=${encodeURIComponent(itemId)}`,
    { headers: { Referer: entry.url }, timeoutMs: 6500 }
  );
  if (!response.ok) return [];
  const data = (await response.json()) as {
    players?: Record<string, Record<string, string>>;
  };
  const playersObj = data.players ?? {};
  const playerPriority = ['uqload', 'vidzy', 'voe', 'vidoza', 'sibnet', 'sendvid', 'vidmoly', 'filemoon', 'premium'];
  const sortedEntries = Object.entries(playersObj).sort(([a], [b]) => {
    const ai = playerPriority.indexOf(a.toLowerCase());
    const bi = playerPriority.indexOf(b.toLowerCase());
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  const out: AutoFlixPlayerLink[] = [];
  // Iterate by preferred language first so batch #1 covers diverse hosts (uqload, vidzy, fsvid)
  for (const lang of langOrder) {
    for (const [playerName, langLinks] of sortedEntries) {
      if (!langLinks || typeof langLinks !== 'object') continue;
      const link = langLinks[lang] ?? langLinks[lang.toUpperCase()];
      if (typeof link === 'string' && /^https?:\/\//i.test(link)) {
        if (!out.some((o) => o.url === link)) {
          out.push({ name: playerName, url: link, lang: formatLangLabel(lang) });
        }
      }
    }
  }
  for (const [playerName, langLinks] of sortedEntries) {
    if (!langLinks || typeof langLinks !== 'object') continue;
    for (const [langKey, link] of Object.entries(langLinks)) {
      if (typeof link === 'string' && /^https?:\/\//i.test(link)) {
        if (!out.some((o) => o.url === link)) {
          out.push({ name: playerName, url: link, lang: formatLangLabel(langKey) });
        }
      }
    }
  }
  return out;
}

// =====================================================================
// Public API
// =====================================================================

export async function searchAutoFlix(
  query: string,
  provider: 'all' | 'coflix' | 'french-stream' = 'all'
): Promise<AutoFlixSearchResult[]> {
  const cleanQ = query.trim().slice(0, 120);
  if (!cleanQ) return [];
  const cacheKey = `search:${provider}:${normalizeText(cleanQ)}`;
  const cached = getCache<AutoFlixSearchResult[]>(cacheKey);
  if (cached) return cached;

  const tasks: Promise<AutoFlixSearchResult[]>[] = [];
  if (provider === 'all' || provider === 'coflix') {
    tasks.push(searchCoflix(cleanQ).catch(() => []));
  }
  if (provider === 'all' || provider === 'french-stream') {
    tasks.push(searchFrenchStream(cleanQ).catch(() => []));
  }

  const batches = await Promise.all(tasks);
  const merged = batches
    .flat()
    .sort((a, b) => scoreTitleMatch(cleanQ, b.title) - scoreTitleMatch(cleanQ, a.title))
    .slice(0, 16);

  setCache(cacheKey, merged, 3 * 60 * 1000);
  return merged;
}

let movixApiCache: { base: string; expiresAt: number } | null = null;
let movixDiscoveryPromise: Promise<string | null> | null = null;

/**
 * Discovers the live Movix JSON API origin (e.g. https://api.movix.ninja) from the
 * official portal JS bundles, strictly enforcing SSRF validation on every hop.
 */
export async function discoverMovixApiBase(): Promise<string | null> {
  if (movixApiCache && movixApiCache.expiresAt > Date.now()) {
    return movixApiCache.base;
  }
  if (movixDiscoveryPromise) return movixDiscoveryPromise;

  movixDiscoveryPromise = (async () => {
    try {
      const portals = await getPortals();
      const portal = (portals.movix || 'https://movix.ninja').replace(/\/+$/, '');
      const validPortal = await validateAutoFlixUrl(portal);
      if (!validPortal) return null;

      const { response } = await fetchWithSafeRedirects(validPortal.toString(), {
        headers: { Accept: 'text/html' },
        timeoutMs: 5500,
      });
      if (!response.ok) return null;
      const html = await response.text();
      const assets = [...html.matchAll(/(?:src|href)=["']([^"']*\/assets\/[^"']+\.js)["']/gi)]
        .map((m) => m[1])
        .slice(0, 10);

      for (const a of assets) {
        try {
          const assetUrl = new URL(a, validPortal.toString()).toString();
          const validAsset = await validateAutoFlixUrl(assetUrl);
          if (!validAsset) continue;
          const res = await fetchWithSafeRedirects(validAsset.toString(), {
            headers: { Accept: 'application/javascript,*/*' },
            timeoutMs: 4500,
          });
          if (!res.response.ok) continue;
          const js = await res.response.text();
          const match = js.match(/https:\/\/api\.[a-z0-9.-]*movix[a-z0-9.-]+/i);
          if (match) {
            const candidate = match[0].replace(/\/+$/, '');
            const validApi = await validateAutoFlixUrl(candidate);
            if (validApi) {
              movixApiCache = { base: validApi.origin, expiresAt: Date.now() + 30 * 60 * 1000 };
              return validApi.origin;
            }
          }
        } catch {
          // Continue scanning next bundle
        }
      }

      // Safe fallback to the known primary Movix API host if bundle layout shifts
      const fallback = await validateAutoFlixUrl('https://api.movix.ninja');
      if (fallback) {
        movixApiCache = { base: fallback.origin, expiresAt: Date.now() + 10 * 60 * 1000 };
        return fallback.origin;
      }
      return null;
    } catch {
      return null;
    } finally {
      movixDiscoveryPromise = null;
    }
  })();

  return movixDiscoveryPromise;
}

function collectMovixLangPlayers(
  bucket: unknown,
  langLabel: string,
  out: AutoFlixPlayerLink[]
) {
  if (!Array.isArray(bucket)) return;
  for (const item of bucket) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!/^https?:\/\//i.test(rawUrl)) continue;
    const rawName =
      typeof obj.player === 'string' && obj.player.trim()
        ? obj.player.trim()
        : typeof obj.name === 'string' && obj.name.trim()
          ? obj.name.trim()
          : 'Player';
    if (!out.some((p) => p.url === rawUrl)) {
      out.push({ name: rawName, url: rawUrl, lang: langLabel });
    }
  }
}

/**
 * Fetches exact TMDB-keyed player links from Movix public JSON catalogs (FStream + Wiflix).
 */
export async function getMovixPlayersForTarget(
  tmdbId: number,
  type: 'movie' | 'tv',
  season: number,
  episode: number,
  preferredLang: 'vf' | 'vostfr' | 'vo'
): Promise<AutoFlixPlayerLink[]> {
  const apiBase = await discoverMovixApiBase();
  if (!apiBase || !Number.isFinite(tmdbId) || tmdbId <= 0) return [];
  const safeId = Math.round(tmdbId);
  const hdrs = {
    Accept: 'application/json',
    Origin: 'https://movix.ninja',
    Referer: 'https://movix.ninja/',
  };

  const fsUrl =
    type === 'tv'
      ? `${apiBase}/api/fstream/tv/${safeId}/season/${season}`
      : `${apiBase}/api/fstream/movie/${safeId}`;
  const wxUrl =
    type === 'tv'
      ? `${apiBase}/api/wiflix/tv/${safeId}/${season}`
      : `${apiBase}/api/wiflix/movie/${safeId}`;

  const fetchJson = async (url: string): Promise<Record<string, unknown> | null> => {
    try {
      const valid = await validateAutoFlixUrl(url);
      if (!valid) return null;
      const { response } = await fetchWithSafeRedirects(valid.toString(), {
        headers: hdrs,
        timeoutMs: 5500,
      });
      if (!response.ok) return null;
      return (await response.json()) as Record<string, unknown>;
    } catch {
      return null;
    }
  };

  const [fsJson, wxJson] = await Promise.all([fetchJson(fsUrl), fetchJson(wxUrl)]);
  const out: AutoFlixPlayerLink[] = [];

  const langOrder =
    preferredLang === 'vostfr' || preferredLang === 'vo'
      ? [
          ['VOSTFR', 'VOSTFR'],
          ['vostfr', 'VOSTFR'],
          ['VO', 'VO'],
          ['VFF', 'VF'],
          ['VFQ', 'VF'],
          ['VF', 'VF'],
          ['vf', 'VF'],
          ['Default', preferredLang.toUpperCase()],
        ]
      : [
          ['VFF', 'VF'],
          ['VFQ', 'VF'],
          ['VF', 'VF'],
          ['vf', 'VF'],
          ['Default', 'VF'],
          ['VOSTFR', 'VOSTFR'],
          ['vostfr', 'VOSTFR'],
        ];

  if (fsJson) {
    let langMap: Record<string, unknown> | null = null;
    if (type === 'tv') {
      const eps = fsJson.episodes;
      if (eps && typeof eps === 'object') {
        const epObj = Array.isArray(eps)
          ? (eps.find((e) => Number((e as Record<string, unknown>)?.number) === episode) as Record<string, unknown> | undefined)
          : ((eps as Record<string, unknown>)[String(episode)] as Record<string, unknown> | undefined);
        if (epObj?.languages && typeof epObj.languages === 'object') {
          langMap = epObj.languages as Record<string, unknown>;
        }
      }
    } else if (fsJson.players && typeof fsJson.players === 'object') {
      langMap = fsJson.players as Record<string, unknown>;
    }
    if (langMap) {
      for (const [k, label] of langOrder) {
        collectMovixLangPlayers(langMap[k], label, out);
      }
    }
  }

  if (wxJson) {
    let langMap: Record<string, unknown> | null = null;
    if (type === 'tv') {
      const eps = wxJson.episodes;
      if (eps && typeof eps === 'object' && !Array.isArray(eps)) {
        const epObj = (eps as Record<string, unknown>)[String(episode)];
        if (epObj && typeof epObj === 'object') {
          langMap = epObj as Record<string, unknown>;
        }
      }
    } else if (wxJson.players && typeof wxJson.players === 'object') {
      langMap = wxJson.players as Record<string, unknown>;
    }
    if (langMap) {
      for (const [k, label] of langOrder) {
        collectMovixLangPlayers(langMap[k], label, out);
      }
    }
  }

  return out;
}

export async function resolveAutoFlixStream(params: {
  tmdbId?: number;
  title: string;
  type: 'movie' | 'tv';
  season?: number;
  episode?: number;
  lang?: 'vf' | 'vostfr' | 'vo';
}): Promise<AutoFlixResolveResponse> {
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
    return { ok: false, error: 'Titre manquant.' };
  }

  const cacheKey = `resolve:${type}:${tmdbId ?? 0}:${normalizeText(title)}:s${season}e${episode}:${lang}`;
  const cached = getCache<AutoFlixResolveResponse>(cacheKey);
  if (cached) return cached;

  const extractFromPlayerLinks = async (
    provider: AutoFlixProvider,
    playerLinks: AutoFlixPlayerLink[]
  ): Promise<AutoFlixResolvedStream[]> => {
    const playerPriority = ['uqload', 'vidzy', 'voe', 'vidoza', 'sibnet', 'sendvid', 'vidmoly', 'filemoon', 'premium'];
    const ordered = playerLinks
      .slice()
      .sort((a, b) => {
        const aKnown = matchPlayerRule(a.url).key !== 'generic' ? 0 : 1;
        const bKnown = matchPlayerRule(b.url).key !== 'generic' ? 0 : 1;
        if (aKnown !== bKnown) return aKnown - bKnown;
        const ai = playerPriority.indexOf(a.name.toLowerCase());
        const bi = playerPriority.indexOf(b.name.toLowerCase());
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      })
      .slice(0, 8);

    const found: AutoFlixResolvedStream[] = [];
    for (let i = 0; i < ordered.length; i += 4) {
      const batch = ordered.slice(i, i + 4);
      const settled = await Promise.all(
        batch.map(async (pl) => {
          const extracted = await extractPlayableStream(pl.url);
          if (!extracted) return null;
          const validStream = await validateAutoFlixUrl(extracted.url);
          if (!validStream) return null;
          const alive = await verifyStreamPlayable(extracted);
          if (!alive) return null;
          return {
            url: extracted.url,
            proxiedUrl: buildAutoFlixProxyUrl(
              extracted.url,
              extracted.referer,
              extracted.origin,
              false
            ),
            type: extracted.type,
            playerName: pl.name,
            provider,
            referer: extracted.referer,
            origin: extracted.origin,
            quality: extracted.type === 'm3u8' ? '1080p HLS' : '1080p MP4',
            lang: (pl.lang || lang).toUpperCase(),
          } satisfies AutoFlixResolvedStream;
        })
      );
      for (const item of settled) {
        if (item && !found.some((r) => r.url === item.url)) {
          found.push(item);
        }
      }
      if (found.length >= 2) break;
    }
    return found;
  };

  const resolveProvider = async (
    provider: 'french-stream' | 'coflix'
  ): Promise<{ title: string; streams: AutoFlixResolvedStream[] }> => {
    if (!title) return { title, streams: [] };
    const hits =
      provider === 'french-stream'
        ? await searchFrenchStream(title).catch(() => [])
        : await searchCoflix(title).catch(() => []);
    const matched = hits
      .filter((c) => (provider === 'french-stream' && type === 'tv' ? !c.seasonNumber || c.seasonNumber === season : true))
      .sort((a, b) => scoreTitleMatch(title, b.title) - scoreTitleMatch(title, a.title))
      .find((c) => scoreTitleMatch(title, c.title) >= (provider === 'french-stream' ? 0.35 : 0.4));
    if (!matched) return { title, streams: [] };

    const playerLinks =
      provider === 'french-stream'
        ? await getFrenchStreamPlayersForTarget(matched, type, episode, lang).catch(() => [])
        : await getCoflixPlayersForTarget(matched, type, season, episode).catch(() => []);

    return {
      title: matched.title,
      streams: await extractFromPlayerLinks(provider, playerLinks),
    };
  };

  const resolveMovix = async (): Promise<{ title: string; streams: AutoFlixResolvedStream[] }> => {
    if (!tmdbId) return { title, streams: [] };
    const links = await getMovixPlayersForTarget(tmdbId, type, season, episode, lang).catch(() => []);
    if (links.length === 0) return { title, streams: [] };
    return {
      title,
      streams: await extractFromPlayerLinks('movix', links),
    };
  };

  // Race Movix (exact TMDB id!), French-Stream, and Coflix concurrently
  const movixPromise = resolveMovix();
  const fsPromise = resolveProvider('french-stream');
  const cfPromise = resolveProvider('coflix');

  const resolvedList: AutoFlixResolvedStream[] = [];
  let matchedTitle = title;

  const movixResult = await movixPromise;
  if (movixResult.streams.length > 0) {
    matchedTitle = movixResult.title || title;
    resolvedList.push(...movixResult.streams);
  }

  if (resolvedList.length < 2) {
    const fsResult = await fsPromise;
    if (fsResult.streams.length > 0) {
      if (resolvedList.length === 0) matchedTitle = fsResult.title;
      for (const s of fsResult.streams) {
        if (!resolvedList.some((r) => r.url === s.url)) resolvedList.push(s);
      }
    }
  }

  if (resolvedList.length === 0) {
    const cfResult = await cfPromise;
    if (cfResult.streams.length > 0) {
      matchedTitle = cfResult.title;
      resolvedList.push(...cfResult.streams);
    }
  }

  if (resolvedList.length === 0) {
    const miss: AutoFlixResolveResponse = {
      ok: false,
      error: 'Sources trouvées mais aucun flux MP4/HLS exploitable pour le moment.',
    };
    setCache(cacheKey, miss, 60 * 1000);
    return miss;
  }

  const response: AutoFlixResolveResponse = {
    ok: true,
    provider: resolvedList[0].provider,
    title: matchedTitle,
    lang: resolvedList[0].lang,
    stream: resolvedList[0],
    alternatives: resolvedList.slice(1),
  };
  setCache(cacheKey, response, 10 * 60 * 1000);
  return response;
}
