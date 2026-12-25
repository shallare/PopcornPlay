import crypto from 'node:crypto';

export const R2_MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

const ALLOWED_VIDEO_MIME_TO_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/mkv': 'mkv',
  'video/ogg': 'ogv',
};

const ALLOWED_EXT_TO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  ogv: 'video/ogg',
};

const R2_OBJECT_KEY_RE =
  /^uploads\/[A-Za-z0-9_-]{4,128}\/[0-9]{13}-[a-f0-9]{12}\.(mp4|webm|mov|mkv|ogv)$/;

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string | null;
}

function extractR2AccountId(raw: string): string | null {
  const cleaned = (raw || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
  if (!cleaned) return null;
  if (/^[a-f0-9]{32}$/i.test(cleaned)) {
    return cleaned.toLowerCase();
  }
  const match = cleaned.match(/([a-f0-9]{32})(?=\.r2\.cloudflarestorage\.com|\/|$)/i);
  if (match && /^https?:\/\//i.test(cleaned)) {
    return match[1].toLowerCase();
  }
  return null;
}

export function getR2Config(): R2Config | null {
  const rawAccountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accountId = extractR2AccountId(rawAccountId) || '74fb510f6ca78e73c1af1ce14cf92f70';
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const rawBucketName = (process.env.R2_BUCKET_NAME || '').trim();
  const bucketName = rawBucketName.toLowerCase();
  const rawPublicUrl = (process.env.R2_PUBLIC_URL || '').trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return null;
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucketName)) {
    return null;
  }

  let publicUrl: string | null = null;
  if (rawPublicUrl) {
    try {
      const parsed = new URL(rawPublicUrl);
      if (parsed.protocol === 'https:') {
        publicUrl = parsed.toString().replace(/\/+$/, '');
      }
    } catch {
      publicUrl = null;
    }
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
  };
}

export function getR2Diagnostics(): {
  missing: string[];
  invalid: string[];
  publicUrlValid: boolean | null;
} {
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || '').trim().toLowerCase();
  const rawPublicUrl = (process.env.R2_PUBLIC_URL || '').trim();

  const missing: string[] = [];
  const invalid: string[] = [];

  if (!accessKeyId) missing.push('R2_ACCESS_KEY_ID');
  if (!secretAccessKey) missing.push('R2_SECRET_ACCESS_KEY');

  if (!bucketName) missing.push('R2_BUCKET_NAME');
  else if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucketName)) invalid.push('R2_BUCKET_NAME');

  let publicUrlValid: boolean | null = null;
  if (rawPublicUrl) {
    try {
      const parsed = new URL(rawPublicUrl);
      publicUrlValid = parsed.protocol === 'https:';
    } catch {
      publicUrlValid = false;
    }
  }

  return {
    missing,
    invalid,
    publicUrlValid,
  };
}

export function isValidR2VideoKey(key: string): boolean {
  return R2_OBJECT_KEY_RE.test(key);
}

export function resolveAllowedVideoFormat(
  fileName: string,
  contentType: string
): { ext: string; mimeType: string } | null {
  const normMime = (contentType || '').split(';')[0].trim().toLowerCase();
  if (normMime && ALLOWED_VIDEO_MIME_TO_EXT[normMime]) {
    return {
      ext: ALLOWED_VIDEO_MIME_TO_EXT[normMime],
      mimeType: normMime === 'video/mkv' ? 'video/x-matroska' : normMime,
    };
  }
  const match = (fileName || '').trim().toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const ext = match?.[1] || '';
  if (ext && ALLOWED_EXT_TO_MIME[ext]) {
    return { ext, mimeType: ALLOWED_EXT_TO_MIME[ext] };
  }
  return null;
}

export function buildR2VideoKey(uid: string, ext: string): string {
  const safeUid = uid.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'user';
  const safeExt = ext.toLowerCase().replace(/[^a-z0-9]/g, '');
  const rand = crypto.randomBytes(6).toString('hex');
  return `uploads/${safeUid}/${Date.now()}-${rand}.${safeExt}`;
}

export function buildR2PlaybackUrl(cfg: R2Config, key: string): string {
  if (cfg.publicUrl) {
    return `${cfg.publicUrl}/${key}`;
  }
  return `/api/r2/media/${key}`;
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

/**
 * Generates an AWS Signature V4 presigned URL compatible with Cloudflare R2 S3 API.
 * Uses only Node's built-in crypto module (zero external SDK dependency).
 */
export function presignR2Url(
  cfg: R2Config,
  opts: {
    method: 'PUT' | 'GET' | 'HEAD' | 'DELETE';
    key: string;
    expiresInSeconds: number;
    now?: Date;
  }
): string {
  const now = opts.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const expires = Math.max(60, Math.min(604800, Math.floor(opts.expiresInSeconds)));

  const canonicalUri = `/${encodeRfc3986(cfg.bucketName)}/${opts.key
    .split('/')
    .map((seg) => encodeRfc3986(seg))
    .join('/')}`;

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', 'host'],
  ];
  queryParams.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const canonicalQueryString = queryParams
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    opts.method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  return `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}
