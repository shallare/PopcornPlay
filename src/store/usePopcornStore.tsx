import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { INITIAL_CATALOG, SAMPLE_STREAMS } from '../data/mockSeed';
import { getBackgroundPreset, isVideoBackgroundUrl, type BackgroundThemeId } from '../data/backgrounds';
import { CHARACTER_PRESETS, resolveCharacterByAvatarUrl } from '../data/characters';
import { canUse3DCharacters, canUseLiveBackgrounds, getCopy, planCapacity } from '../i18n';
import { auth, db, googleProvider, handleFirestoreError, isAbortError, OperationType } from '../lib/firebase';
import { extractRoomCode, isHostGraceExpired } from '../lib/roomHelpers';
import type {
  AudioMode,
  BillingCycle,
  CatalogItem,
  ContinueWatchingItem,
  FriendItem,
  FriendRequestItem,
  JoinRequest,
  LanguageCode,
  MediaFileItem,
  MemberRole,
  PaymentConfig,
  PaymentItemType,
  PaymentMethodId,
  PaymentRequestItem,
  PlanTier,
  PlaybackState,
  Profile,
  PromoCodeItem,
  ResolvedSourceOption,
  Room,
  RoomInviteItem,
  RoomMember,
  RoomVisibility,
  SourceProvider,
  SourceType,
  StreamingPlatform,
} from '../types';

export type ActiveTab =
  | 'feed'
  | 'explore'
  | 'create'
  | 'library'
  | 'friends'
  | 'settings'
  | 'profile'
  | 'characters';
export type HomeFilter = 'home' | 'series' | 'animations';
const ADMIN_EMAIL = 'shallare19@gmail.com';

export const STREAMING_PLATFORMS: StreamingPlatform[] = [
  'Netflix',
  'Prime Video',
  'Disney+',
  'Apple TV+',
  'Max',
  'Crunchyroll',
  'Canal+',
];

export interface ResumePrefs {
  roomCode: string;
  audioMode?: AudioMode;
  videoMuted?: boolean;
  micEnabled?: boolean;
  position?: number;
}

interface CreateRoomInput {
  title: string;
  category: string;
  season: number | null;
  episode: number | null;
  visibility: RoomVisibility;
  capacity: number;
  sourceType: SourceType;
  sourceProvider?: SourceProvider;
  sourceUrl: string;
  posterUrl?: string | null;
  customCode?: string;
  tmdbId?: string | null;
  tmdbNumericId?: number | null;
  youtubeKey?: string | null;
  contentType?: 'movie' | 'tv' | null;
  initialPosition?: number;
  initialDuration?: number;
  micEnabled?: boolean;
}

interface JoinRoomResult {
  ok: boolean;
  reason?: 'not_found' | 'private' | 'full' | 'auth';
  room?: Room;
  roomId?: string;
  hostId?: string;
}

export interface RoomCodePreview {
  roomId: string;
  code: string;
  title: string;
  hostId: string;
  hostUsername?: string;
  visibility: RoomVisibility;
  status: 'live' | 'scheduled' | 'ended';
  capacity: number;
  category?: string;
  posterUrl?: string | null;
  hasInvite?: boolean;
  alreadyIn?: boolean;
  canJoinDirectly?: boolean;
  addedAt: number;
}

export interface UserSearchResult {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  status: FriendItem['status'];
  roomTitle?: string;
  roomCode?: string;
}

export interface AppNotice {
  id: string;
  title?: string;
  message: string;
  tone: 'info' | 'warning' | 'success';
  roomCode?: string;
  createdAt: number;
}

export interface HostGraceState {
  roomId: string;
  roomCode: string;
  roomTitle: string;
  deadlineAt: number;
}

interface PopcornContextValue {
  authReady: boolean;
  authAuthenticated: boolean;
  authLoading: boolean;
  authError: string | null;
  profile: Profile | null;
  lang: LanguageCode;
  t: ReturnType<typeof getCopy>;
  rooms: Room[];
  roomsLoading: boolean;
  roomsError: string | null;
  retryLoadRooms: () => void;
  catalog: CatalogItem[];
  watchlistIds: string[];
  myListItems: CatalogItem[];
  continueWatching: ContinueWatchingItem[];
  mediaFiles: MediaFileItem[];
  joinRequests: JoinRequest[];
  requestedRoomIds: string[];
  activeTab: ActiveTab;
  activeRoomCode: string | null;
  searchQuery: string;
  homeFilter: HomeFilter;
  selectedPlatform: 'ALL' | StreamingPlatform;
  defaultVisibility: RoomVisibility;
  defaultMicOn: boolean;
  preferredSource: SourceProvider;
  backgroundTheme: BackgroundThemeId;
  customBackgroundUrl: string | null;
  preferredPlatform: 'ALL' | StreamingPlatform;
  preferredAudioLang: 'fr' | 'en' | 'es';
  preferredQuality: '1080p' | '720p' | '480p';
  autoplayNext: boolean;
  isAdmin: boolean;
  effectivePlan: PlanTier;
  canUseLiveBg: boolean;
  canUse3DChars: boolean;
  livePreviewRemainingSec: number;
  isLivePreviewActive: boolean;
  paymentConfig: PaymentConfig;
  paymentRequests: PaymentRequestItem[];
  promoCodes: PromoCodeItem[];
  friends: FriendItem[];
  incomingFriendRequests: FriendRequestItem[];
  outgoingFriendRequests: FriendRequestItem[];
  roomInvites: RoomInviteItem[];
  savedCodeRooms: RoomCodePreview[];
  preselectedFriendUids: string[];
  appNotices: AppNotice[];
  activeToast: AppNotice | null;
  hostGrace: HostGraceState | null;
  pendingResumePrefs: ResumePrefs | null;
  savePaymentConfig: (cfg: Omit<PaymentConfig, 'updatedAt'>) => Promise<boolean>;
  submitPaymentRequest: (input: {
    plan: PlanTier;
    itemType: PaymentItemType;
    itemId: string;
    itemLabel: string;
    billingCycle: BillingCycle;
    amountFcfa: number;
    method: PaymentMethodId;
    referenceCode: string;
    payerPhone: string;
    txReference: string;
  }) => Promise<{ ok: boolean; message: string; emailed?: boolean; configured?: boolean }>;
  reviewPaymentRequest: (req: PaymentRequestItem, approve: boolean, adminNote?: string) => Promise<boolean>;
  createPromoCode: (input: {
    code: string;
    plan: PlanTier;
    itemType: 'subscription' | 'pass_24h';
    durationDays: number;
    maxUses: number;
    note: string;
  }) => Promise<{ ok: boolean; message: string }>;
  deletePromoCode: (code: string) => Promise<void>;
  redeemPromoCode: (code: string) => Promise<{ ok: boolean; message: string }>;
  schedulePremiere: (input: {
    title: string;
    category: string;
    scheduledAtIso: string;
    capacity?: number;
    posterUrl?: string | null;
    contentType?: 'movie' | 'tv';
  }) => Promise<Room | null>;
  startScheduledRoom: (roomId: string) => Promise<void>;
  setActiveTab: (tab: ActiveTab) => void;
  setSearchQuery: (q: string) => void;
  setHomeFilter: (f: HomeFilter) => void;
  setSelectedPlatform: (p: 'ALL' | StreamingPlatform) => void;
  setDefaultVisibility: (v: RoomVisibility) => void;
  setDefaultMicOn: (on: boolean) => void;
  setPreferredSource: (src: SourceProvider) => void;
  setBackgroundTheme: (theme: BackgroundThemeId) => void;
  setCustomBackgroundUrl: (url: string | null) => void;
  setPreferredPlatform: (p: 'ALL' | StreamingPlatform) => void;
  setPreferredAudioLang: (lang: 'fr' | 'en' | 'es') => void;
  setPreferredQuality: (q: '1080p' | '720p' | '480p') => void;
  setAutoplayNext: (next: boolean) => void;
  sendFriendRequest: (username: string) => Promise<{ ok: boolean; message: string }>;
  searchUsersByUsername: (query: string) => Promise<UserSearchResult[]>;
  respondFriendRequest: (requestId: string, accept: boolean) => Promise<void>;
  removeFriend: (friendUid: string) => Promise<void>;
  inviteFriendToRoom: (friendUid: string, roomOverride?: Room) => Promise<{ ok: boolean; message: string }>;
  respondRoomInvite: (inviteId: string, acceptAndJoin: boolean) => Promise<void>;
  setPreselectedFriendUids: React.Dispatch<React.SetStateAction<string[]>>;
  openCreateRoomWithFriends: (friendUids: string[]) => void;
  pushAppNotice: (notice: Omit<AppNotice, 'id' | 'createdAt'>) => void;
  dismissAppNotice: (id: string) => void;
  dismissActiveToast: () => void;
  startHostGrace: (room: { id: string; code: string; title: string }) => void;
  clearHostGrace: () => void;
  consumeResumePrefs: (roomCode: string) => ResumePrefs | null;
  resumeWatching: (item: ContinueWatchingItem) => Promise<void>;
  openRoom: (code: string) => void;
  exitRoom: () => void;
  setLang: (lang: LanguageCode) => void;
  signInWithGoogle: () => Promise<boolean>;
  clearAuthError: () => void;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<Pick<Profile, 'display_name' | 'username' | 'country' | 'avatar_url'>>) => void;
  setPlan: (plan: PlanTier) => void;
  createRoom: (input: CreateRoomInput) => Promise<Room | null>;
  lookupRoomByCode: (rawInput: string) => Promise<{ ok: boolean; reason?: 'not_found' | 'auth'; preview?: RoomCodePreview }>;
  saveCodeRoom: (preview: RoomCodePreview) => void;
  removeSavedCodeRoom: (roomId: string) => void;
  joinRoom: (code: string) => Promise<JoinRoomResult>;
  requestPrivateAccess: (roomId: string, hostId?: string) => Promise<void>;
  respondJoinRequest: (requestId: string, accept: boolean) => Promise<void>;
  leaveRoom: (roomId: string) => Promise<void>;
  endRoom: (roomId: string) => Promise<{ ok: boolean; error?: string }>;
  deleteRoom: (roomId: string) => Promise<void>;
  clearEndedRooms: () => Promise<void>;
  removeContinueWatchingItem: (id: string) => Promise<void>;
  clearContinueWatching: () => Promise<void>;
  setRoomCapacity: (roomId: string, capacity: number) => Promise<void>;
  updateRoomSource: (
    roomId: string,
    sourceType: SourceType,
    sourceUrl: string,
    provider?: SourceProvider,
    episodeMeta?: { season: number; episode: number; resetPosition?: boolean }
  ) => Promise<void>;
  updatePlayback: (roomId: string, patch: Partial<PlaybackState>) => Promise<void>;
  toggleMic: (roomId: string) => Promise<void>;
  hostMuteMember: (roomId: string, userId: string, muted: boolean) => Promise<void>;
  hostMuteAll: (roomId: string, muted: boolean) => Promise<void>;
  toggleCohost: (roomId: string, userId: string) => Promise<void>;
  kickMember: (roomId: string, userId: string) => Promise<void>;
  moveSeat: (roomId: string, seatIndex: number) => Promise<void>;
  toggleWatchlist: (itemOrId: CatalogItem | string) => Promise<void>;
  buildShareListUrl: () => string;
  scheduleSequel: (roomId: string, whenLabel: string, offsetMs: number) => Promise<Room | null>;
  addMediaFile: (file: File) => MediaFileItem;
  deleteMediaFile: (id: string) => void;
  updateWatchProgress: (item: Omit<ContinueWatchingItem, 'id' | 'watchedAt'>) => Promise<void>;
  submitReport: (roomId: string, reason: string) => Promise<void>;
  searchTmdbCatalog: (query: string, type?: 'all' | 'movie' | 'tv') => Promise<CatalogItem[]>;
  fetchTmdbDetails: (item: CatalogItem) => Promise<CatalogItem>;
  resolveWatchSources: (params: {
    tmdbNumericId?: number | null;
    contentType?: 'movie' | 'tv' | null;
    season?: number | null;
    episode?: number | null;
    title?: string;
    category?: string;
    youtubeKey?: string | null;
    sampleStreamUrl?: string;
  }) => Promise<ResolvedSourceOption[]>;
}

const UI_LANG_KEY = 'popcornplay_ui_lang_v1';
const USER_PREFS_KEY_PREFIX = 'popcornplay_user_prefs_v1_';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface LocalUserPrefs {
  backgroundTheme?: BackgroundThemeId;
  customBackgroundUrl?: string | null;
  preferredPlatform?: 'ALL' | StreamingPlatform;
  preferredAudioLang?: 'fr' | 'en' | 'es';
  preferredQuality?: '1080p' | '720p' | '480p';
  autoplayNext?: boolean;
}

function loadLocalPrefs(uid: string): LocalUserPrefs {
  try {
    const raw = localStorage.getItem(`${USER_PREFS_KEY_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as LocalUserPrefs) : {};
  } catch {
    return {};
  }
}

function saveLocalPrefs(uid: string, patch: LocalUserPrefs) {
  try {
    const current = loadLocalPrefs(uid);
    localStorage.setItem(`${USER_PREFS_KEY_PREFIX}${uid}`, JSON.stringify({ ...current, ...patch }));
  } catch {
    // ignore storage quota errors
  }
}

function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || 'id').slice(0, 128);
}

function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned.length >= 2) return cleaned.slice(0, 64);
  return 'membre_popcorn';
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

function mapMemberDoc(d: DocumentData): RoomMember {
  return {
    room_id: String(d.roomId ?? ''),
    user_id: String(d.userId ?? ''),
    role: (d.role === 'host' || d.role === 'cohost' ? d.role : 'viewer') as MemberRole,
    status: d.status === 'waiting' || d.status === 'left' || d.status === 'kicked' ? d.status : 'seated',
    seat_index: typeof d.seatIndex === 'number' ? d.seatIndex : 0,
    mic_enabled: Boolean(d.micEnabled),
    mic_muted_by_host: Boolean(d.micMutedByHost),
    profile: {
      username: String(d.username ?? 'membre'),
      display_name: String(d.displayName ?? 'Membre'),
      avatar_url: typeof d.avatarUrl === 'string' ? d.avatarUrl : null,
      plan: (['free', 'premium', 'loge', 'creator', 'studio', 'vvip'].includes(String(d.plan))
        ? d.plan
        : 'free') as PlanTier,
    },
  };
}

function mapRoomDoc(d: DocumentData, members: RoomMember[]): Room {
  return {
    id: String(d.id ?? ''),
    code: String(d.code ?? '').toUpperCase(),
    host_id: String(d.hostId ?? ''),
    host_username: String(d.hostUsername ?? ''),
    host_display_name: String(d.hostDisplayName ?? ''),
    title: String(d.title ?? 'Séance PopcornPlay'),
    category: String(d.category ?? 'Drame'),
    season: typeof d.season === 'number' ? d.season : null,
    episode: typeof d.episode === 'number' ? d.episode : null,
    visibility: d.visibility === 'private' ? 'private' : 'public',
    status: d.status === 'ended' ? 'ended' : d.status === 'scheduled' ? 'scheduled' : 'live',
    capacity: typeof d.capacity === 'number' ? d.capacity : 10,
    source_type:
      d.sourceType === 'embed_url' || d.sourceType === 'upload' ? d.sourceType : 'stream_url',
    source_provider: (
      typeof d.sourceProvider === 'string'
        ? d.sourceProvider === 'popcorn_hd'
          ? 'direct'
          : d.sourceProvider
        : 'direct'
    ) as SourceProvider,
    source_url: String(d.sourceUrl ?? ''),
    poster_url: typeof d.posterUrl === 'string' ? d.posterUrl : null,
    tmdb_id: typeof d.tmdbId === 'string' ? d.tmdbId : null,
    tmdb_numeric_id: typeof d.tmdbNumericId === 'number' ? d.tmdbNumericId : null,
    youtube_key: typeof d.youtubeKey === 'string' ? d.youtubeKey : null,
    content_type: d.contentType === 'movie' || d.contentType === 'tv' ? d.contentType : null,
    playback_state: {
      status: d.playbackStatus === 'paused' ? 'paused' : 'playing',
      position: typeof d.playbackPosition === 'number' ? d.playbackPosition : 0,
      duration: typeof d.playbackDuration === 'number' ? d.playbackDuration : 600,
      updatedAt: typeof d.playbackUpdatedAt === 'number' ? d.playbackUpdatedAt : Date.now(),
    },
    scheduled_at: typeof d.scheduledAt === 'string' ? d.scheduledAt : null,
    started_at: toIsoString(d.startedAt),
    created_at: toIsoString(d.createdAt),
    members,
  };
}

function mapContinueDoc(d: DocumentData): ContinueWatchingItem {
  return {
    id: String(d.id ?? ''),
    catalogId: String(d.catalogId ?? ''),
    tmdbNumericId: typeof d.tmdbNumericId === 'number' ? d.tmdbNumericId : null,
    youtubeKey: typeof d.youtubeKey === 'string' ? d.youtubeKey : null,
    roomCode: typeof d.roomCode === 'string' ? d.roomCode : undefined,
    title: String(d.title ?? ''),
    contentType: d.contentType === 'tv' ? 'tv' : 'movie',
    season: typeof d.season === 'number' ? d.season : null,
    episode: typeof d.episode === 'number' ? d.episode : null,
    posterUrl: String(d.posterUrl ?? ''),
    position: typeof d.position === 'number' ? d.position : 0,
    duration: typeof d.duration === 'number' ? d.duration : 600,
    progressRatio: typeof d.progressRatio === 'number' ? d.progressRatio : 0,
    watchedAt: toIsoString(d.watchedAt),
    completed: Boolean(d.completed),
    category: typeof d.category === 'string' ? d.category : undefined,
    visibility: d.visibility === 'private' ? 'private' : 'public',
    capacity: typeof d.capacity === 'number' ? d.capacity : undefined,
    sourceType:
      d.sourceType === 'embed_url' || d.sourceType === 'upload' || d.sourceType === 'stream_url'
        ? d.sourceType
        : undefined,
    sourceProvider: typeof d.sourceProvider === 'string' ? (d.sourceProvider as SourceProvider) : undefined,
    sourceUrl: typeof d.sourceUrl === 'string' ? d.sourceUrl : undefined,
    audioMode: d.audioMode === 'users' || d.audioMode === 'none' ? d.audioMode : 'all',
    videoMuted: typeof d.videoMuted === 'boolean' ? d.videoMuted : false,
    micEnabled: typeof d.micEnabled === 'boolean' ? d.micEnabled : true,
  };
}

const PopcornContext = createContext<PopcornContextValue | null>(null);

export function PopcornProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [lang, setLangState] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem(UI_LANG_KEY);
      return saved === 'en' ? 'en' : 'fr';
    } catch {
      return 'fr';
    }
  });
  const [publicRoomsMap, setPublicRoomsMap] = useState<Record<string, DocumentData>>({});
  const [hostedRoomsMap, setHostedRoomsMap] = useState<Record<string, DocumentData>>({});
  const [admittedRoomsMap, setAdmittedRoomsMap] = useState<Record<string, DocumentData>>({});
  const [roomsLoading, setRoomsLoading] = useState<boolean>(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [roomsRetryNonce, setRoomsRetryNonce] = useState<number>(0);
  const [membersByRoom, setMembersByRoom] = useState<Record<string, RoomMember[]>>({});
  const [catalog, setCatalog] = useState<CatalogItem[]>(INITIAL_CATALOG);
  const [watchlistIds, setWatchlistIds] = useState<string[]>([]);
  const [watchlistCache, setWatchlistCache] = useState<Record<string, CatalogItem>>(() => {
    try {
      const raw = localStorage.getItem('popcornplay_watchlist_cache_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, CatalogItem>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const hydratingWatchlistRef = useRef<Set<string>>(new Set());
  const [continueWatching, setContinueWatching] = useState<ContinueWatchingItem[]>([]);
  const [mediaFiles, setMediaFiles] = useState<MediaFileItem[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [requestedRoomIds, setRequestedRoomIds] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('feed');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('home');
  const [selectedPlatform, setSelectedPlatform] = useState<'ALL' | StreamingPlatform>('ALL');
  const [defaultVisibility, setDefaultVisibilityState] = useState<RoomVisibility>('public');
  const [defaultMicOn, setDefaultMicOnState] = useState<boolean>(true);
  const [preferredSource, setPreferredSourceState] = useState<SourceProvider>('direct');
  const [backgroundTheme, setBackgroundThemeState] = useState<BackgroundThemeId>('lounge');
  const [customBackgroundUrl, setCustomBackgroundUrlState] = useState<string | null>(null);
  const [preferredPlatform, setPreferredPlatformState] = useState<'ALL' | StreamingPlatform>('ALL');
  const [preferredAudioLang, setPreferredAudioLangState] = useState<'fr' | 'en' | 'es'>('fr');
  const [preferredQuality, setPreferredQualityState] = useState<'1080p' | '720p' | '480p'>('1080p');
  const [autoplayNext, setAutoplayNextState] = useState<boolean>(true);
  const [friendshipsList, setFriendshipsList] = useState<
    { id: string; friendUid: string; addedAt: string }[]
  >([]);
  const [friendProfilesMap, setFriendProfilesMap] = useState<Record<string, DocumentData>>({});
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequestItem[]>([]);
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<FriendRequestItem[]>([]);
  const [roomInvites, setRoomInvites] = useState<RoomInviteItem[]>([]);
  const [savedCodeRooms, setSavedCodeRooms] = useState<RoomCodePreview[]>([]);
  const [preselectedFriendUids, setPreselectedFriendUids] = useState<string[]>([]);
  const [appNotices, setAppNotices] = useState<AppNotice[]>([]);
  const [activeToast, setActiveToast] = useState<AppNotice | null>(null);
  const [hostGrace, setHostGrace] = useState<HostGraceState | null>(null);
  const seenInviteIdsRef = useRef<Set<string> | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const hostGraceRef = useRef<HostGraceState | null>(null);
  const [presenceTick, setPresenceTick] = useState(0);
  const [pendingResumePrefs, setPendingResumePrefs] = useState<ResumePrefs | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>({
    waveNumber: '',
    waveLink: '',
    orangeMoneyNumber: '',
    mtnMomoNumber: '',
    moovMoneyNumber: '',
    whatsappNumber: '',
    instructions:
      'Envoyez le montant exact via Mobile Money, puis renseignez votre numéro et la référence de transaction. Validation manuelle rapide par l’administrateur.',
  });
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestItem[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCodeItem[]>([]);

  const fetchedMemberRoomsRef = useRef<Set<string>>(new Set());
  const isAdmin = Boolean(
    authUser?.email && authUser.email.toLowerCase() === ADMIN_EMAIL
  );
  const effectivePlan = useMemo<PlanTier>(() => {
    if (isAdmin) return 'studio';
    if (!profile) return 'free';
    if (profile.pass_expires_at && profile.pass_expires_at > Date.now() && profile.plan === 'free') {
      return 'premium';
    }
    return profile.plan;
  }, [isAdmin, profile]);

  const canUseLiveBg = useMemo(
    () => canUseLiveBackgrounds(effectivePlan, profile?.owned_packs, isAdmin),
    [effectivePlan, profile?.owned_packs, isAdmin]
  );

  const canUse3DChars = useMemo(
    () => canUse3DCharacters(effectivePlan, profile?.owned_packs, isAdmin),
    [effectivePlan, profile?.owned_packs, isAdmin]
  );

  const [livePreviewExpiresAt, setLivePreviewExpiresAt] = useState<number | null>(null);
  const [livePreviewRemainingSec, setLivePreviewRemainingSec] = useState(0);
  const isLivePreviewActive = !canUseLiveBg && livePreviewExpiresAt !== null && livePreviewRemainingSec > 0;

  useEffect(() => {
    if (canUseLiveBg && livePreviewExpiresAt !== null) {
      setLivePreviewExpiresAt(null);
      setLivePreviewRemainingSec(0);
    }
  }, [canUseLiveBg, livePreviewExpiresAt]);

  useEffect(() => {
    if (livePreviewExpiresAt === null) return;
    const tick = () => {
      const remainingMs = livePreviewExpiresAt - Date.now();
      if (remainingMs <= 0) {
        setLivePreviewExpiresAt(null);
        setLivePreviewRemainingSec(0);
        setCustomBackgroundUrlState((prev) => (prev && isVideoBackgroundUrl(prev) ? null : prev));
        setBackgroundThemeState((prev) =>
          getBackgroundPreset(prev).mediaType === 'video' ? 'lounge' : prev
        );
      } else {
        setLivePreviewRemainingSec(Math.ceil(remainingMs / 1000));
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [livePreviewExpiresAt]);

  // Unified spatial glassmorphism theme
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const refreshCatalog = useCallback(async (targetLang: LanguageCode) => {
    try {
      const res = await fetch(`/api/tmdb/catalog?lang=${targetLang}&type=all`);
      if (!res.ok) return false;
      const data = (await res.json()) as { items?: CatalogItem[] } | null;
      if (data?.items && data.items.length > 0) {
        const seenTitles = new Set(data.items.map((x) => x.title.toLowerCase()));
        const extras = INITIAL_CATALOG.filter((c) => !seenTitles.has(c.title.toLowerCase()));
        setCatalog([...data.items, ...extras]);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  // Fetch live TMDB catalog on startup & language change (shared across the entire platform)
  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | undefined;
    void refreshCatalog(lang).then((ok) => {
      if (!cancelled && !ok) {
        retryTimer = window.setTimeout(() => {
          if (!cancelled) void refreshCatalog(lang);
        }, 2000);
      }
    });
    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [lang, refreshCatalog]);

  const hydrateUserState = useCallback((uidVal: string, d: DocumentData, emailStr?: string | null) => {
    const adminUser = Boolean(emailStr && emailStr.toLowerCase() === ADMIN_EMAIL);
    const mappedPlan = adminUser
      ? 'studio'
      : ((['free', 'premium', 'loge', 'creator', 'studio', 'vvip'].includes(String(d.plan))
          ? d.plan
          : 'free') as PlanTier);
    setProfile({
      id: String(d.uid ?? uidVal),
      username: String(d.username ?? 'membre'),
      display_name: String(d.displayName ?? 'Membre PopcornPlay'),
      avatar_url: typeof d.avatarUrl === 'string' ? d.avatarUrl : CHARACTER_PRESETS[0].avatarUrl,
      plan: mappedPlan,
      pass_expires_at: typeof d.passExpiresAt === 'number' ? d.passExpiresAt : null,
      owned_packs: Array.isArray(d.ownedPacks)
        ? d.ownedPacks.filter((x): x is string => typeof x === 'string')
        : [],
      country: String(d.country ?? 'CI'),
      created_at: toIsoString(d.createdAt),
      is_admin: adminUser,
    });
    if (d.lang === 'en' || d.lang === 'fr') {
      setLangState(d.lang);
      try {
        localStorage.setItem(UI_LANG_KEY, d.lang);
      } catch {
        // ignore
      }
    }
    if (d.defaultVisibility === 'public' || d.defaultVisibility === 'private') {
      setDefaultVisibilityState(d.defaultVisibility);
    }
    if (typeof d.defaultMicOn === 'boolean') {
      setDefaultMicOnState(d.defaultMicOn);
    }
    if (typeof d.preferredSource === 'string') {
      setPreferredSourceState((d.preferredSource === 'popcorn_hd' ? 'direct' : d.preferredSource) as SourceProvider);
    }
    if (Array.isArray(d.watchlistIds)) {
      setWatchlistIds(d.watchlistIds.filter((x): x is string => typeof x === 'string'));
    }
  }, []);

  // 1. Auth readiness gate + ensure Firestore user profile exists synchronously before revealing UI
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      if (!user) {
        setProfile(null);
        setPublicRoomsMap({});
        setHostedRoomsMap({});
        setAdmittedRoomsMap({});
        setRoomsError(null);
        setRoomsLoading(false);
        setMembersByRoom({});
        setContinueWatching([]);
        setJoinRequests([]);
        setWatchlistIds([]);
        setRequestedRoomIds([]);
        setActiveRoomCode(null);
        setActiveTab('feed');
        setHomeFilter('home');
        setSearchQuery('');
        setSelectedPlatform('ALL');
        setPreferredPlatformState('ALL');
        setBackgroundThemeState('lounge');
        setCustomBackgroundUrlState(null);
        setLivePreviewExpiresAt(null);
        setLivePreviewRemainingSec(0);
        setPreferredAudioLangState('fr');
        setPreferredQualityState('1080p');
        setAutoplayNextState(true);
        setFriendshipsList([]);
        setFriendProfilesMap({});
        setIncomingFriendRequests([]);
        setOutgoingFriendRequests([]);
        setRoomInvites([]);
        fetchedMemberRoomsRef.current.clear();
        setAuthReady(true);
        return;
      }

      const userPath = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);
      const userIsAdmin = Boolean(user.email && user.email.toLowerCase() === ADMIN_EMAIL);
      try {
        const snap = await getDoc(userRef);
        if (!active) return;
        if (!snap.exists()) {
          const displayName = (
            user.displayName?.trim() ||
            user.email?.split('@')[0] ||
            'Membre PopcornPlay'
          ).slice(0, 80);
          const username = sanitizeUsername(user.displayName || user.email?.split('@')[0] || 'membre');
          const initialUserData = {
            uid: user.uid,
            email: (user.email || `${user.uid}@users.popcornplay`).slice(0, 254),
            username,
            displayName,
            avatarUrl: user.photoURL ? user.photoURL.slice(0, 1000) : CHARACTER_PRESETS[0].avatarUrl,
            plan: userIsAdmin ? 'studio' : 'free',
            country: 'CI',
            lang,
            defaultVisibility: 'public',
            defaultMicOn: true,
            preferredSource: 'direct',
            watchlistIds: [],
          };
          await setDoc(userRef, {
            ...initialUserData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!active) return;
          hydrateUserState(user.uid, initialUserData, user.email);
        } else {
          const existingData = snap.data();
          if (userIsAdmin && existingData.plan !== 'studio') {
            void updateDoc(userRef, { plan: 'studio', updatedAt: serverTimestamp() }).catch(() => {});
          }
          hydrateUserState(user.uid, existingData, user.email);
        }
      } catch (error) {
        if (!active || isAbortError(error)) return;
        try {
          handleFirestoreError(error, OperationType.WRITE, userPath);
        } catch (wrapped) {
          setAuthError(wrapped instanceof Error ? wrapped.message : 'Erreur Firestore');
        }
      } finally {
        if (active) setAuthReady(true);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [hydrateUserState]); // eslint-disable-line react-hooks/exhaustive-deps

  const uid = authUser?.uid ?? null;

  // 2. Live User Profile & ContinueWatching listeners
  useEffect(() => {
    if (!authReady || !uid) return;
    const userPath = `users/${uid}`;
    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        hydrateUserState(uid, snap.data(), authUser?.email);
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[users snapshot]', userPath, error);
      }
    );

    const cwPath = `users/${uid}/continueWatching`;
    const unsubCw = onSnapshot(
      query(collection(db, 'users', uid, 'continueWatching'), limit(20)),
      (snap) => {
        const items = snap.docs
          .map((docSnap) => mapContinueDoc(docSnap.data()))
          .sort((a, b) => new Date(b.watchedAt).getTime() - new Date(a.watchedAt).getTime());
        setContinueWatching(items);
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[continueWatching snapshot]', cwPath, error);
      }
    );

    const local = loadLocalPrefs(uid);
    setBackgroundThemeState(local.backgroundTheme ?? 'lounge');
    if (typeof local.customBackgroundUrl === 'string' && local.customBackgroundUrl.trim()) {
      setCustomBackgroundUrlState(local.customBackgroundUrl.trim());
    } else {
      setCustomBackgroundUrlState(null);
    }
    const nextPlatform = local.preferredPlatform ?? 'ALL';
    setPreferredPlatformState(nextPlatform);
    setSelectedPlatform(nextPlatform);
    setPreferredAudioLangState(local.preferredAudioLang ?? 'fr');
    setPreferredQualityState(local.preferredQuality ?? '1080p');
    setAutoplayNextState(typeof local.autoplayNext === 'boolean' ? local.autoplayNext : true);

    if (catalog.length <= INITIAL_CATALOG.length) {
      void refreshCatalog(lang);
    }

    return () => {
      unsubUser();
      unsubCw();
    };
  }, [authReady, uid, authUser?.email, hydrateUserState, refreshCatalog]); // eslint-disable-line react-hooks/exhaustive-deps

  // 3. Live Rooms listeners (equality-filtered so old ended rooms never hide new live public rooms)
  const retryLoadRooms = useCallback(() => {
    setRoomsError(null);
    setRoomsLoading(true);
    setRoomsRetryNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!authReady || !uid) return;
    let cancelled = false;
    setRoomsLoading(true);
    setRoomsError(null);

    const publicLiveMap: Record<string, DocumentData> = {};
    const publicSchedMap: Record<string, DocumentData> = {};
    const hostedLiveMap: Record<string, DocumentData> = {};
    const hostedSchedMap: Record<string, DocumentData> = {};
    const hostedEndedMap: Record<string, DocumentData> = {};
    let unsubFallbackPublic: (() => void) | null = null;
    let unsubFallbackHosted: (() => void) | null = null;
    let fallbackPublicActive = false;
    let fallbackHostedActive = false;

    const flushPublic = () => {
      if (cancelled) return;
      setPublicRoomsMap({ ...publicSchedMap, ...publicLiveMap });
      setRoomsLoading(false);
    };

    const flushHosted = () => {
      if (cancelled) return;
      setHostedRoomsMap({ ...hostedEndedMap, ...hostedSchedMap, ...hostedLiveMap });
    };

    const startPublicFallback = () => {
      if (cancelled || fallbackPublicActive) return;
      fallbackPublicActive = true;
      const fbQuery = isAdmin
        ? query(collection(db, 'rooms'), limit(250))
        : query(collection(db, 'rooms'), where('visibility', '==', 'public'), limit(250));
      unsubFallbackPublic = onSnapshot(
        fbQuery,
        (snap) => {
          const next: Record<string, DocumentData> = {};
          for (const docSnap of snap.docs) {
            const data = docSnap.data();
            if (isAdmin || data.status === 'live' || data.status === 'scheduled') {
              next[docSnap.id] = data;
            }
          }
          if (!cancelled) {
            setPublicRoomsMap(next);
            setRoomsLoading(false);
            setRoomsError(null);
          }
        },
        (error) => {
          if (cancelled || isAbortError(error)) return;
          console.warn('[rooms fallback]', error);
          setRoomsLoading(false);
          setRoomsError(
            lang === 'en'
              ? 'Unable to load public rooms right now.'
              : 'Impossible de charger les salles publiques pour le moment.'
          );
        }
      );
    };

    const startHostedFallback = () => {
      if (cancelled || fallbackHostedActive) return;
      fallbackHostedActive = true;
      unsubFallbackHosted = onSnapshot(
        query(collection(db, 'rooms'), where('hostId', '==', uid), limit(100)),
        (snap) => {
          const next: Record<string, DocumentData> = {};
          for (const docSnap of snap.docs) {
            next[docSnap.id] = docSnap.data();
          }
          if (!cancelled) setHostedRoomsMap(next);
        },
        (error) => {
          if (!cancelled && !isAbortError(error)) console.warn('[hosted rooms fallback]', error);
        }
      );
    };

    const publicLiveQuery = isAdmin
      ? query(collection(db, 'rooms'), where('status', '==', 'live'), limit(100))
      : query(
          collection(db, 'rooms'),
          where('visibility', '==', 'public'),
          where('status', '==', 'live'),
          limit(100)
        );
    const publicSchedQuery = isAdmin
      ? query(collection(db, 'rooms'), where('status', '==', 'scheduled'), limit(50))
      : query(
          collection(db, 'rooms'),
          where('visibility', '==', 'public'),
          where('status', '==', 'scheduled'),
          limit(50)
        );

    const unsubPublicLive = onSnapshot(
      publicLiveQuery,
      (snap) => {
        for (const key of Object.keys(publicLiveMap)) delete publicLiveMap[key];
        for (const docSnap of snap.docs) {
          publicLiveMap[docSnap.id] = docSnap.data();
        }
        setRoomsError(null);
        flushPublic();
      },
      (error) => {
        if (cancelled || isAbortError(error)) return;
        console.warn('[rooms public live]', error);
        startPublicFallback();
      }
    );

    const unsubPublicSched = onSnapshot(
      publicSchedQuery,
      (snap) => {
        for (const key of Object.keys(publicSchedMap)) delete publicSchedMap[key];
        for (const docSnap of snap.docs) {
          publicSchedMap[docSnap.id] = docSnap.data();
        }
        flushPublic();
      },
      (error) => {
        if (!cancelled && !isAbortError(error)) {
          console.warn('[rooms public scheduled]', error);
        }
      }
    );

    const unsubHostedLive = onSnapshot(
      query(
        collection(db, 'rooms'),
        where('hostId', '==', uid),
        where('status', '==', 'live'),
        limit(50)
      ),
      (snap) => {
        for (const key of Object.keys(hostedLiveMap)) delete hostedLiveMap[key];
        for (const docSnap of snap.docs) {
          hostedLiveMap[docSnap.id] = docSnap.data();
        }
        flushHosted();
      },
      (error) => {
        if (cancelled || isAbortError(error)) return;
        console.warn('[rooms hosted live]', error);
        startHostedFallback();
      }
    );

    const unsubHostedSched = onSnapshot(
      query(
        collection(db, 'rooms'),
        where('hostId', '==', uid),
        where('status', '==', 'scheduled'),
        limit(30)
      ),
      (snap) => {
        for (const key of Object.keys(hostedSchedMap)) delete hostedSchedMap[key];
        for (const docSnap of snap.docs) {
          hostedSchedMap[docSnap.id] = docSnap.data();
        }
        flushHosted();
      },
      (error) => {
        if (!cancelled && !isAbortError(error)) {
          console.warn('[rooms hosted scheduled]', error);
        }
      }
    );

    const unsubHostedEnded = onSnapshot(
      query(
        collection(db, 'rooms'),
        where('hostId', '==', uid),
        where('status', '==', 'ended'),
        limit(30)
      ),
      (snap) => {
        for (const key of Object.keys(hostedEndedMap)) delete hostedEndedMap[key];
        for (const docSnap of snap.docs) {
          hostedEndedMap[docSnap.id] = docSnap.data();
        }
        flushHosted();
      },
      (error) => {
        if (!cancelled && !isAbortError(error)) {
          console.warn('[rooms hosted ended]', error);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubPublicLive();
      unsubPublicSched();
      unsubHostedLive();
      unsubHostedSched();
      unsubHostedEnded();
      unsubFallbackPublic?.();
      unsubFallbackHosted?.();
    };
  }, [authReady, uid, isAdmin, lang, roomsRetryNonce]);

  // 3b. Manual no-KYC Payment Config, Payment Requests & Admin Promo Codes listeners
  useEffect(() => {
    if (!authReady || !uid) {
      setPaymentRequests([]);
      setPromoCodes([]);
      return;
    }

    const unsubCfg = onSnapshot(
      doc(db, 'paymentConfig', 'public'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        setPaymentConfig({
          waveNumber: String(d.waveNumber ?? ''),
          waveLink: String(d.waveLink ?? ''),
          orangeMoneyNumber: String(d.orangeMoneyNumber ?? ''),
          mtnMomoNumber: String(d.mtnMomoNumber ?? ''),
          moovMoneyNumber: String(d.moovMoneyNumber ?? ''),
          whatsappNumber: String(d.whatsappNumber ?? ''),
          instructions: String(d.instructions ?? ''),
          updatedAt: toIsoString(d.updatedAt),
        });
      },
      () => {
        // Payment config may not be created yet by admin
      }
    );

    const reqQuery = isAdmin
      ? query(collection(db, 'paymentRequests'), limit(100))
      : query(collection(db, 'paymentRequests'), where('userId', '==', uid), limit(30));

    const unsubReqs = onSnapshot(
      reqQuery,
      (snap) => {
        const list: PaymentRequestItem[] = snap.docs
          .map((ds) => {
            const d = ds.data();
            return {
              id: String(d.id ?? ds.id),
              userId: String(d.userId ?? ''),
              username: String(d.username ?? ''),
              displayName: String(d.displayName ?? ''),
              plan: (['free', 'premium', 'loge', 'creator', 'studio', 'vvip'].includes(String(d.plan))
                ? d.plan
                : 'premium') as PlanTier,
              itemType: (['subscription', 'pass_24h', 'pack', 'promo_code'].includes(String(d.itemType))
                ? d.itemType
                : 'subscription') as PaymentItemType,
              itemId: String(d.itemId ?? ''),
              itemLabel: String(d.itemLabel ?? ''),
              billingCycle: (['monthly', 'annual', 'lifetime', 'once'].includes(String(d.billingCycle))
                ? d.billingCycle
                : 'monthly') as BillingCycle,
              amountFcfa: Number(d.amountFcfa ?? 0),
              method: (['wave', 'orange_money', 'mtn_momo', 'moov_money', 'whatsapp', 'promo_code'].includes(
                String(d.method)
              )
                ? d.method
                : 'wave') as PaymentMethodId,
              referenceCode: String(d.referenceCode ?? ''),
              payerPhone: String(d.payerPhone ?? ''),
              txReference: String(d.txReference ?? ''),
              status: (['pending', 'approved', 'rejected'].includes(String(d.status))
                ? d.status
                : 'pending') as PaymentRequestItem['status'],
              adminNote: String(d.adminNote ?? ''),
              createdAt: toIsoString(d.createdAt),
              updatedAt: toIsoString(d.updatedAt),
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setPaymentRequests(list);
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[paymentRequests]', error);
      }
    );

    const unsubPromos = isAdmin
      ? onSnapshot(
          query(collection(db, 'promoCodes'), limit(100)),
          (snap) => {
            const list: PromoCodeItem[] = snap.docs
              .map((ds) => {
                const d = ds.data();
                return {
                  code: String(d.code ?? ds.id),
                  plan: (['premium', 'loge', 'creator', 'studio', 'vvip'].includes(String(d.plan))
                    ? d.plan
                    : 'premium') as PlanTier,
                  itemType: (d.itemType === 'pass_24h' ? 'pass_24h' : 'subscription') as
                    | 'subscription'
                    | 'pass_24h',
                  durationDays: Number(d.durationDays ?? 30),
                  maxUses: Number(d.maxUses ?? 1),
                  usedCount: Number(d.usedCount ?? 0),
                  active: Boolean(d.active),
                  note: String(d.note ?? ''),
                  createdAt: toIsoString(d.createdAt),
                };
              })
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            setPromoCodes(list);
          },
          () => {
            // ignore
          }
        )
      : () => {};

    return () => {
      unsubCfg();
      unsubReqs();
      unsubPromos();
    };
  }, [authReady, uid, isAdmin]);

  // Merge room maps and attach members
  const rawRoomDocs = useMemo(() => {
    const merged: Record<string, DocumentData> = {
      ...publicRoomsMap,
      ...admittedRoomsMap,
      ...hostedRoomsMap,
    };
    return Object.values(merged).sort(
      (a, b) => new Date(toIsoString(b.createdAt)).getTime() - new Date(toIsoString(a.createdAt)).getTime()
    );
  }, [publicRoomsMap, admittedRoomsMap, hostedRoomsMap]);

  const rooms = useMemo<Room[]>(() => {
    return rawRoomDocs.map((d) => {
      const id = String(d.id ?? '');
      return mapRoomDoc(d, membersByRoom[id] ?? []);
    });
  }, [rawRoomDocs, membersByRoom]);

  const rawRoomDocsRef = useRef(rawRoomDocs);
  rawRoomDocsRef.current = rawRoomDocs;
  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;

  // Fetch member snapshots for live rooms & refresh seat counts periodically while visible
  useEffect(() => {
    if (!authReady || !uid) return;
    const liveIds = rawRoomDocs
      .filter((d) => d.status === 'live')
      .map((d) => String(d.id ?? ''))
      .filter(Boolean);

    if (liveIds.length === 0) return;

    const targetIds = isAdmin ? liveIds : liveIds.slice(0, 12);
    const fetchMembersBatch = (ids: string[]) => {
      ids.forEach((roomId) => {
        void getDocs(query(collection(db, 'rooms', roomId, 'members'), limit(isAdmin ? 100 : 25)))
          .then((snap) => {
            fetchedMemberRoomsRef.current.add(roomId);
            const list = snap.docs.map((ds) => mapMemberDoc(ds.data()));
            setMembersByRoom((prev) => ({ ...prev, [roomId]: list }));
          })
          .catch(() => {
            // Leave room uncached so a transient failure retries later
          });
      });
    };

    const uncached = targetIds.filter((id) => !fetchedMemberRoomsRef.current.has(id));
    if (uncached.length > 0) {
      fetchMembersBatch(uncached);
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchMembersBatch(targetIds);
      }
    }, 30_000);

    return () => {
      window.clearInterval(timer);
    };
  }, [authReady, uid, isAdmin, rawRoomDocs]);

  // Live onSnapshot for currently active CinemaRoom document & members subcollection
  const activeRoomId = useMemo(() => {
    if (!activeRoomCode) return null;
    const match = rawRoomDocs.find(
      (d) => String(d.code ?? '').toUpperCase() === activeRoomCode.toUpperCase()
    );
    return match ? String(match.id) : null;
  }, [activeRoomCode, rawRoomDocs]);

  useEffect(() => {
    if (!authReady || !uid || !activeRoomId) return;
    const membersPath = `rooms/${activeRoomId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'members'), limit(100)),
      (snap) => {
        const list = snap.docs.map((ds) => mapMemberDoc(ds.data()));
        setMembersByRoom((prev) => ({ ...prev, [activeRoomId]: list }));
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[room members snapshot]', membersPath, error);
      }
    );

    const roomPath = `rooms/${activeRoomId}`;
    const unsubRoom = onSnapshot(
      doc(db, 'rooms', activeRoomId),
      (snap) => {
        if (!snap.exists()) {
          setPublicRoomsMap((prev) => {
            if (!prev[activeRoomId]) return prev;
            const copy = { ...prev };
            delete copy[activeRoomId];
            return copy;
          });
          setHostedRoomsMap((prev) => {
            if (!prev[activeRoomId]) return prev;
            const copy = { ...prev };
            delete copy[activeRoomId];
            return copy;
          });
          setAdmittedRoomsMap((prev) => {
            if (!prev[activeRoomId]) return prev;
            const copy = { ...prev };
            delete copy[activeRoomId];
            return copy;
          });
          setActiveRoomCode(null);
          return;
        }
        const d = snap.data();
        if (d.status === 'ended') {
          removeSavedCodeRoom(activeRoomId);
          setPublicRoomsMap((prev) => {
            if (!prev[activeRoomId]) return prev;
            const copy = { ...prev };
            delete copy[activeRoomId];
            return copy;
          });
        }
        if (d.hostId !== uid) {
          setAdmittedRoomsMap((prev) => ({ ...prev, [activeRoomId]: d }));
        } else {
          setHostedRoomsMap((prev) => ({ ...prev, [activeRoomId]: d }));
        }
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[active room snapshot]', roomPath, error);
      }
    );

    return () => {
      unsubMembers();
      unsubRoom();
    };
  }, [authReady, uid, activeRoomId]);

  // Host Join Requests live listener for user's live private rooms (or all live private rooms for Admin)
  const hostedLivePrivateIds = useMemo(() => {
    const sourceDocs = isAdmin ? rawRoomDocs.slice(0, 25) : Object.values(hostedRoomsMap);
    return sourceDocs
      .filter((d) => d.status === 'live' && d.visibility === 'private')
      .map((d) => String(d.id ?? ''))
      .filter(Boolean);
  }, [isAdmin, rawRoomDocs, hostedRoomsMap]);

  const hostedPrivateKey = hostedLivePrivateIds.join(',');

  useEffect(() => {
    if (!authReady || !uid || !hostedPrivateKey) {
      setJoinRequests([]);
      return;
    }
    const ids = hostedPrivateKey.split(',').filter(Boolean);
    const perRoom: Record<string, JoinRequest[]> = {};

    const syncCombined = () => {
      setJoinRequests(Object.values(perRoom).flat());
    };

    const unsubs = ids.map((roomId) => {
      const jrPath = `rooms/${roomId}/joinRequests`;
      return onSnapshot(
        query(collection(db, 'rooms', roomId, 'joinRequests'), where('status', '==', 'pending'), limit(25)),
        (snap) => {
          perRoom[roomId] = snap.docs.map((ds) => {
            const d = ds.data();
            return {
              id: `${roomId}__${String(d.userId ?? ds.id)}`,
              room_id: roomId,
              user_id: String(d.userId ?? ds.id),
              username: String(d.username ?? ''),
              display_name: String(d.displayName ?? ''),
              message: typeof d.message === 'string' ? d.message : undefined,
              status: 'pending',
              created_at: toIsoString(d.createdAt),
            };
          });
          syncCombined();
        },
        (error) => {
          if (!isAbortError(error)) console.warn('[joinRequests snapshot]', jrPath, error);
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, hostedPrivateKey]);

  // 4. Real Public Profile Directory & Online/In-Room Presence Sync
  const syncPublicProfile = useCallback(
    async (onlineState: boolean) => {
      if (!authReady || !uid || !profile) return;
      const activeRoom = activeRoomCode
        ? roomsRef.current.find(
            (r) => r.code.toUpperCase() === activeRoomCode.toUpperCase() && r.status !== 'ended'
          )
        : null;
      try {
        await setDoc(doc(db, 'publicProfiles', uid), {
          uid,
          username: profile.username.slice(0, 64),
          usernameLower: profile.username.toLowerCase().slice(0, 64),
          displayName: profile.display_name.slice(0, 80),
          avatarUrl: profile.avatar_url ? profile.avatar_url.slice(0, 1000) : null,
          plan: isAdmin ? 'studio' : profile.plan,
          online: onlineState,
          currentRoomCode: onlineState && activeRoom ? activeRoom.code.slice(0, 16) : null,
          currentRoomTitle: onlineState && activeRoom ? activeRoom.title.slice(0, 180) : null,
          lastSeen: Date.now(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore transient offline network errors during presence ping
      }
    },
    [authReady, uid, profile, activeRoomCode, isAdmin]
  );

  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    void syncPublicProfile(true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncPublicProfile(true);
      }
    }, 45_000);
    const onVisibility = () => {
      void syncPublicProfile(document.visibilityState === 'visible');
    };
    const onPageHide = () => {
      void syncPublicProfile(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
    };
  }, [authReady, uid, profile, syncPublicProfile]);

  // 5. Real Friends, Friend Requests, Live Friend Presence & Room Invites
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubIncomingReq = onSnapshot(
      query(
        collection(db, 'friendRequests'),
        where('toUid', '==', uid),
        where('status', '==', 'pending'),
        limit(30)
      ),
      (snap) => {
        setIncomingFriendRequests(
          snap.docs.map((ds) => {
            const d = ds.data();
            return {
              id: String(d.id ?? ds.id),
              fromUid: String(d.fromUid ?? ''),
              fromUsername: String(d.fromUsername ?? ''),
              fromDisplayName: String(d.fromDisplayName ?? ''),
              fromAvatarUrl: typeof d.fromAvatarUrl === 'string' ? d.fromAvatarUrl : null,
              toUid: String(d.toUid ?? ''),
              toUsername: String(d.toUsername ?? ''),
              toDisplayName: String(d.toDisplayName ?? ''),
              status: 'pending',
              createdAt: toIsoString(d.createdAt),
            };
          })
        );
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[friendRequests incoming]', error);
      }
    );

    const unsubOutgoingReq = onSnapshot(
      query(
        collection(db, 'friendRequests'),
        where('fromUid', '==', uid),
        where('status', '==', 'pending'),
        limit(30)
      ),
      (snap) => {
        setOutgoingFriendRequests(
          snap.docs.map((ds) => {
            const d = ds.data();
            return {
              id: String(d.id ?? ds.id),
              fromUid: String(d.fromUid ?? ''),
              fromUsername: String(d.fromUsername ?? ''),
              fromDisplayName: String(d.fromDisplayName ?? ''),
              fromAvatarUrl: typeof d.fromAvatarUrl === 'string' ? d.fromAvatarUrl : null,
              toUid: String(d.toUid ?? ''),
              toUsername: String(d.toUsername ?? ''),
              toDisplayName: String(d.toDisplayName ?? ''),
              status: 'pending',
              createdAt: toIsoString(d.createdAt),
            };
          })
        );
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[friendRequests outgoing]', error);
      }
    );

    const unsubFriendships = onSnapshot(
      query(collection(db, 'friendships'), where('users', 'array-contains', uid), limit(60)),
      (snap) => {
        const list = snap.docs.map((ds) => {
          const d = ds.data();
          const usersArr = Array.isArray(d.users) ? (d.users as string[]) : [];
          const friendUid = usersArr.find((u) => u !== uid) ?? String(d.uidA === uid ? d.uidB : d.uidA);
          return {
            id: String(d.id ?? ds.id),
            friendUid,
            addedAt: toIsoString(d.createdAt),
          };
        });
        setFriendshipsList(list.filter((f) => Boolean(f.friendUid)));
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[friendships snapshot]', error);
      }
    );

    const unsubInvites = onSnapshot(
      query(
        collection(db, 'roomInvites'),
        where('toUid', '==', uid),
        where('status', '==', 'pending'),
        limit(20)
      ),
      (snap) => {
        const mapped: RoomInviteItem[] = snap.docs.map((ds) => {
          const d = ds.data();
          return {
            id: String(d.id ?? ds.id),
            roomId: String(d.roomId ?? ''),
            roomCode: String(d.roomCode ?? ''),
            roomTitle: String(d.roomTitle ?? 'Séance PopcornPlay'),
            visibility: d.visibility === 'private' ? 'private' : 'public',
            fromUid: String(d.fromUid ?? ''),
            fromUsername: String(d.fromUsername ?? ''),
            fromDisplayName: String(d.fromDisplayName ?? ''),
            toUid: String(d.toUid ?? ''),
            status: 'pending',
            createdAt: toIsoString(d.createdAt),
          };
        });
        if (seenInviteIdsRef.current !== null) {
          for (const inv of mapped) {
            if (!seenInviteIdsRef.current.has(inv.id)) {
              const notice: AppNotice = {
                id: `inv-${inv.id}-${Date.now()}`,
                title: inv.visibility === 'private' ? 'Accès autorisé / Invitation privée' : 'Invitation en salle',
                message: `${inv.fromDisplayName} t’invite dans « ${inv.roomTitle} » (${inv.roomCode}).`,
                tone: 'success',
                roomCode: inv.roomCode,
                createdAt: Date.now(),
              };
              setActiveToast(notice);
              if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
              toastTimerRef.current = window.setTimeout(() => setActiveToast(null), 5500);
            }
          }
        }
        seenInviteIdsRef.current = new Set(mapped.map((m) => m.id));
        setRoomInvites(mapped);
      },
      (error) => {
        if (!isAbortError(error)) console.warn('[roomInvites snapshot]', error);
      }
    );

    return () => {
      unsubIncomingReq();
      unsubOutgoingReq();
      unsubFriendships();
      unsubInvites();
    };
  }, [authReady, uid]);

  // Live friend presence subscriptions on /publicProfiles/{friendUid}
  const friendUidsKey = useMemo(
    () => friendshipsList.map((f) => f.friendUid).sort().join(','),
    [friendshipsList]
  );

  useEffect(() => {
    if (!authReady || !uid || !friendUidsKey) {
      setFriendProfilesMap({});
      return;
    }
    const uids = friendUidsKey.split(',').filter(Boolean);
    const unsubs = uids.map((fUid) =>
      onSnapshot(
        doc(db, 'publicProfiles', fUid),
        (snap) => {
          if (!snap.exists()) return;
          setFriendProfilesMap((prev) => ({ ...prev, [fUid]: snap.data() }));
        },
        () => {
          // Ignore individual friend profile read error
        }
      )
    );
    const ticker = window.setInterval(() => setPresenceTick((x) => x + 1), 30_000);
    return () => {
      unsubs.forEach((u) => u());
      window.clearInterval(ticker);
    };
  }, [authReady, uid, friendUidsKey]);

  const friends = useMemo<FriendItem[]>(() => {
    void presenceTick;
    const now = Date.now();
    return friendshipsList.map((fs) => {
      const p = friendProfilesMap[fs.friendUid];
      const lastSeen = typeof p?.lastSeen === 'number' ? p.lastSeen : 0;
      const isFresh = Boolean(p?.online) && now - lastSeen < 120_000;
      const roomTitle = typeof p?.currentRoomTitle === 'string' ? p.currentRoomTitle : undefined;
      const roomCode = typeof p?.currentRoomCode === 'string' ? p.currentRoomCode : undefined;
      const status: FriendItem['status'] = !isFresh
        ? 'offline'
        : roomCode
          ? 'in_room'
          : 'online';
      return {
        id: fs.id,
        uid: fs.friendUid,
        friendshipId: fs.id,
        username: typeof p?.username === 'string' ? p.username : 'utilisateur',
        displayName: typeof p?.displayName === 'string' ? p.displayName : 'Ami PopcornPlay',
        avatarUrl:
          typeof p?.avatarUrl === 'string' ? p.avatarUrl : CHARACTER_PRESETS[0].avatarUrl,
        status,
        roomTitle,
        roomCode,
        lastSeen,
        addedAt: fs.addedAt,
      };
    });
  }, [friendshipsList, friendProfilesMap, presenceTick]);

  // Load & refresh saved room-code entries per user (keeps rooms entered by code visible in "Salles en cours")
  useEffect(() => {
    if (!authReady || !uid) {
      setSavedCodeRooms([]);
      return;
    }
    const storageKey = `popcornplay_saved_rooms_${uid}`;
    let parsed: RoomCodePreview[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const arr = JSON.parse(raw) as RoomCodePreview[];
        if (Array.isArray(arr)) {
          parsed = arr
            .filter((r) => r && r.roomId && r.code && r.status !== 'ended')
            .slice(0, 20);
        }
      }
    } catch {
      parsed = [];
    }
    setSavedCodeRooms(parsed);
    if (parsed.length === 0) return;

    let cancelled = false;
    void Promise.all(
      parsed.map(async (item) => {
        try {
          const snap = await getDoc(doc(db, 'roomCodes', item.code.toUpperCase()));
          if (!snap.exists()) return null;
          const d = snap.data();
          if (d.status === 'ended') return null;
          return {
            ...item,
            title: String(d.title ?? item.title),
            visibility: d.visibility === 'private' ? ('private' as const) : ('public' as const),
            status: d.status === 'scheduled' ? ('scheduled' as const) : ('live' as const),
            capacity: typeof d.capacity === 'number' ? d.capacity : item.capacity,
          };
        } catch {
          return item;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const alive = results.filter((x): x is RoomCodePreview => Boolean(x));
      setSavedCodeRooms(alive);
      try {
        localStorage.setItem(storageKey, JSON.stringify(alive));
      } catch {
        // ignore storage quota errors
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid]);

  const saveCodeRoom = useCallback(
    (preview: RoomCodePreview) => {
      if (!preview.roomId || !preview.code || preview.status === 'ended') return;
      setSavedCodeRooms((prev) => {
        const next = [
          preview,
          ...prev.filter(
            (r) => r.roomId !== preview.roomId && r.code.toUpperCase() !== preview.code.toUpperCase()
          ),
        ].slice(0, 20);
        if (uid) {
          try {
            localStorage.setItem(`popcornplay_saved_rooms_${uid}`, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
        return next;
      });
    },
    [uid]
  );

  const removeSavedCodeRoom = useCallback(
    (roomId: string) => {
      setSavedCodeRooms((prev) => {
        const next = prev.filter((r) => r.roomId !== roomId);
        if (uid) {
          try {
            localStorage.setItem(`popcornplay_saved_rooms_${uid}`, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
        return next;
      });
    },
    [uid]
  );

  const openCreateRoomWithFriends = useCallback((friendUids: string[]) => {
    setPreselectedFriendUids(Array.from(new Set(friendUids.filter(Boolean))));
    setActiveTab('create');
  }, []);

  const pushAppNotice = useCallback((input: Omit<AppNotice, 'id' | 'createdAt'>) => {
    const notice: AppNotice = {
      ...input,
      id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    };
    setAppNotices((prev) => [notice, ...prev].slice(0, 12));
    setActiveToast(notice);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setActiveToast(null), 5500);
  }, []);

  const dismissAppNotice = useCallback((id: string) => {
    setAppNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const dismissActiveToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setActiveToast(null);
  }, []);

  const persistHostGrace = useCallback(
    (next: HostGraceState | null) => {
      hostGraceRef.current = next;
      setHostGrace(next);
      if (!uid) return;
      try {
        const key = `popcornplay_host_grace_${uid}`;
        if (next) {
          window.localStorage.setItem(key, JSON.stringify(next));
        } else {
          window.localStorage.removeItem(key);
        }
      } catch {
        // Ignore storage errors
      }
    },
    [uid]
  );

  const startHostGrace = useCallback(
    (room: { id: string; code: string; title: string }) => {
      const next: HostGraceState = {
        roomId: room.id,
        roomCode: room.code.toUpperCase(),
        roomTitle: room.title,
        deadlineAt: Date.now() + 3 * 60 * 1000,
      };
      persistHostGrace(next);
      pushAppNotice({
        title: 'Salle toujours ouverte',
        message: `Vous avez 3 minutes pour rejoindre « ${room.title} » sinon elle sera fermée automatiquement.`,
        tone: 'warning',
        roomCode: next.roomCode,
      });
    },
    [persistHostGrace, pushAppNotice]
  );

  const clearHostGrace = useCallback(() => {
    persistHostGrace(null);
  }, [persistHostGrace]);

  // Restore persisted host grace timer on login/refresh
  useEffect(() => {
    if (!uid) {
      hostGraceRef.current = null;
      setHostGrace(null);
      seenInviteIdsRef.current = null;
      return;
    }
    try {
      const raw = window.localStorage.getItem(`popcornplay_host_grace_${uid}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<HostGraceState>;
      if (
        typeof parsed.roomId === 'string' &&
        typeof parsed.roomCode === 'string' &&
        typeof parsed.roomTitle === 'string' &&
        typeof parsed.deadlineAt === 'number'
      ) {
        const state: HostGraceState = {
          roomId: parsed.roomId,
          roomCode: parsed.roomCode.toUpperCase(),
          roomTitle: parsed.roomTitle,
          deadlineAt: parsed.deadlineAt,
        };
        hostGraceRef.current = state;
        setHostGrace(state);
      }
    } catch {
      // Ignore corrupt localStorage
    }
  }, [uid]);

  // Cancel grace timer automatically if the host rejoins the room
  useEffect(() => {
    if (hostGrace && activeRoomCode && activeRoomCode.toUpperCase() === hostGrace.roomCode.toUpperCase()) {
      clearHostGrace();
    }
  }, [activeRoomCode, hostGrace, clearHostGrace]);

  const openRoom = useCallback((code: string) => {
    const upper = code.toUpperCase();
    setActiveRoomCode(upper);
    try {
      if (window.history.state?.popcornRoom !== upper) {
        window.history.pushState({ ...(window.history.state ?? {}), popcornRoom: upper }, '');
      }
    } catch {
      // Ignore history API issues in restricted iframes
    }
  }, []);
  const exitRoom = useCallback(() => setActiveRoomCode(null), []);

  const signInWithGoogle = async (): Promise<boolean> => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(
          lang === 'en' ? 'Sign-in popup was closed before completing.' : 'La fenêtre de connexion a été fermée.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          lang === 'en'
            ? 'Please allow popups for this site to sign in with Google.'
            : 'Autorisez les pop-ups pour vous connecter avec Google.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Erreur lors de la connexion Google.');
      }
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const clearAuthError = () => setAuthError(null);

  const signOut = async () => {
    await syncPublicProfile(false);
    setActiveRoomCode(null);
    await firebaseSignOut(auth);
  };

  const setLang = (nextLang: LanguageCode) => {
    setLangState(nextLang);
    try {
      localStorage.setItem(UI_LANG_KEY, nextLang);
    } catch {
      // ignore
    }
    if (uid) {
      void updateDoc(doc(db, 'users', uid), {
        lang: nextLang,
        updatedAt: serverTimestamp(),
      }).catch((e) => {
        if (!isAbortError(e)) handleFirestoreError(e, OperationType.UPDATE, `users/${uid}`);
      });
    }
  };

  const setDefaultVisibility = (v: RoomVisibility) => {
    setDefaultVisibilityState(v);
    if (uid) {
      void updateDoc(doc(db, 'users', uid), {
        defaultVisibility: v,
        updatedAt: serverTimestamp(),
      }).catch((e) => {
        if (!isAbortError(e)) handleFirestoreError(e, OperationType.UPDATE, `users/${uid}`);
      });
    }
  };

  const setDefaultMicOn = (on: boolean) => {
    setDefaultMicOnState(on);
    if (uid) {
      void updateDoc(doc(db, 'users', uid), {
        defaultMicOn: on,
        updatedAt: serverTimestamp(),
      }).catch((e) => {
        if (!isAbortError(e)) handleFirestoreError(e, OperationType.UPDATE, `users/${uid}`);
      });
    }
  };

  const setPreferredSource = (src: SourceProvider) => {
    setPreferredSourceState(src);
    if (uid) {
      void updateDoc(doc(db, 'users', uid), {
        preferredSource: src.slice(0, 32),
        updatedAt: serverTimestamp(),
      }).catch((e) => {
        if (!isAbortError(e)) handleFirestoreError(e, OperationType.UPDATE, `users/${uid}`);
      });
    }
  };

  const setBackgroundTheme = (theme: BackgroundThemeId) => {
    const preset = getBackgroundPreset(theme);
    const isVideo = preset.mediaType === 'video' && Boolean(preset.videoUrl);
    if (isVideo && !canUseLiveBg) {
      const expiresAt = Date.now() + 30_000;
      setLivePreviewExpiresAt(expiresAt);
      setLivePreviewRemainingSec(30);
      setBackgroundThemeState(theme);
      setCustomBackgroundUrlState(null);
      return;
    }
    setLivePreviewExpiresAt(null);
    setLivePreviewRemainingSec(0);
    setBackgroundThemeState(theme);
    setCustomBackgroundUrlState(null);
    if (uid) saveLocalPrefs(uid, { backgroundTheme: theme, customBackgroundUrl: null });
  };

  const setCustomBackgroundUrl = (url: string | null) => {
    const cleaned = url ? url.trim().slice(0, 1200) : null;
    const isVideo = Boolean(cleaned && isVideoBackgroundUrl(cleaned));
    if (isVideo && !canUseLiveBg) {
      const expiresAt = Date.now() + 30_000;
      setLivePreviewExpiresAt(expiresAt);
      setLivePreviewRemainingSec(30);
      setCustomBackgroundUrlState(cleaned);
      return;
    }
    setLivePreviewExpiresAt(null);
    setLivePreviewRemainingSec(0);
    setCustomBackgroundUrlState(cleaned || null);
    if (uid) saveLocalPrefs(uid, { customBackgroundUrl: cleaned || null });
  };

  const setPreferredPlatform = (p: 'ALL' | StreamingPlatform) => {
    setPreferredPlatformState(p);
    setSelectedPlatform(p);
    if (uid) saveLocalPrefs(uid, { preferredPlatform: p });
  };

  const setPreferredAudioLang = (audioLang: 'fr' | 'en' | 'es') => {
    setPreferredAudioLangState(audioLang);
    if (uid) saveLocalPrefs(uid, { preferredAudioLang: audioLang });
  };

  const setPreferredQuality = (q: '1080p' | '720p' | '480p') => {
    setPreferredQualityState(q);
    if (uid) saveLocalPrefs(uid, { preferredQuality: q });
  };

  const setAutoplayNext = (next: boolean) => {
    setAutoplayNextState(next);
    if (uid) saveLocalPrefs(uid, { autoplayNext: next });
  };

  const sendFriendRequest = async (
    rawUsername: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!uid || !profile) {
      return { ok: false, message: 'Connectez-vous pour ajouter un ami.' };
    }
    const cleanInput = rawUsername.trim().replace(/^@+/, '').toLowerCase();
    if (cleanInput.length < 2) {
      return { ok: false, message: 'Entrez un pseudo valide (ex: @pseudo).' };
    }
    if (cleanInput === profile.username.toLowerCase()) {
      return { ok: false, message: 'Vous ne pouvez pas vous ajouter vous-même.' };
    }

    try {
      const snap = await getDocs(
        query(collection(db, 'publicProfiles'), where('usernameLower', '==', cleanInput), limit(1))
      );
      if (snap.empty) {
        return {
          ok: false,
          message: `Aucun utilisateur trouvé avec le pseudo @${cleanInput}.`,
        };
      }
      const target = snap.docs[0].data();
      const targetUid = String(target.uid ?? snap.docs[0].id);
      if (targetUid === uid) {
        return { ok: false, message: 'Vous ne pouvez pas vous ajouter vous-même.' };
      }

      if (friends.some((f) => f.uid === targetUid)) {
        return { ok: false, message: `@${String(target.username)} est déjà dans vos amis.` };
      }

      // If the other user already sent us a pending request, accept it immediately
      const reversePending = incomingFriendRequests.find((r) => r.fromUid === targetUid);
      if (reversePending) {
        await respondFriendRequest(reversePending.id, true);
        return {
          ok: true,
          message: `@${String(target.username)} vous avait déjà envoyé une demande — vous êtes maintenant amis !`,
        };
      }

      const reqId = `${uid}__${targetUid}`;
      const existingReq = await getDoc(doc(db, 'friendRequests', reqId));
      if (existingReq.exists()) {
        if (existingReq.data().status === 'pending') {
          return { ok: false, message: `Demande déjà envoyée à @${String(target.username)}.` };
        }
        await deleteDoc(doc(db, 'friendRequests', reqId));
      }

      await setDoc(doc(db, 'friendRequests', reqId), {
        id: reqId,
        fromUid: uid,
        fromUsername: profile.username.slice(0, 64),
        fromDisplayName: profile.display_name.slice(0, 80),
        fromAvatarUrl: profile.avatar_url ? profile.avatar_url.slice(0, 1000) : null,
        toUid: targetUid,
        toUsername: String(target.username ?? cleanInput).slice(0, 64),
        toDisplayName: String(target.displayName ?? cleanInput).slice(0, 80),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        ok: true,
        message: `Demande d’ami envoyée à ${String(target.displayName)} (@${String(target.username)}).`,
      };
    } catch (error) {
      if (!isAbortError(error)) {
        handleFirestoreError(error, OperationType.WRITE, 'friendRequests');
      }
      return { ok: false, message: 'Impossible d’envoyer la demande pour le moment.' };
    }
  };

  const searchUsersByUsername = useCallback(
    async (rawQuery: string): Promise<UserSearchResult[]> => {
      if (!uid) return [];
      const clean = rawQuery.trim().replace(/^@+/, '').toLowerCase();
      if (clean.length < 2) return [];
      try {
        const snap = await getDocs(
          query(
            collection(db, 'publicProfiles'),
            where('usernameLower', '>=', clean),
            where('usernameLower', '<=', `${clean}\uf8ff`),
            limit(10)
          )
        );
        const now = Date.now();
        return snap.docs
          .map((ds) => ds.data())
          .filter((d) => String(d.uid ?? '') && String(d.uid ?? '') !== uid)
          .slice(0, 8)
          .map((d) => {
            const lastSeen = typeof d.lastSeen === 'number' ? d.lastSeen : 0;
            const isFresh = Boolean(d.online) && now - lastSeen < 120_000;
            const roomCode = typeof d.currentRoomCode === 'string' ? d.currentRoomCode : undefined;
            const roomTitle = typeof d.currentRoomTitle === 'string' ? d.currentRoomTitle : undefined;
            const status: FriendItem['status'] = !isFresh
              ? 'offline'
              : roomCode
                ? 'in_room'
                : 'online';
            return {
              uid: String(d.uid),
              username: String(d.username ?? ''),
              displayName: String(d.displayName ?? d.username ?? 'Utilisateur'),
              avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : null,
              status,
              roomCode,
              roomTitle,
            };
          });
      } catch (error) {
        if (!isAbortError(error)) console.warn('[searchUsersByUsername]', error);
        return [];
      }
    },
    [uid]
  );

  const respondFriendRequest = async (requestId: string, accept: boolean) => {
    if (!uid) return;
    const req = incomingFriendRequests.find((r) => r.id === requestId);
    if (!req) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'friendRequests', requestId), {
        status: accept ? 'accepted' : 'declined',
        updatedAt: serverTimestamp(),
      });
      if (accept) {
        const [uidA, uidB] =
          req.fromUid < req.toUid ? [req.fromUid, req.toUid] : [req.toUid, req.fromUid];
        const shipId = `${uidA}__${uidB}`;
        batch.set(doc(db, 'friendships', shipId), {
          id: shipId,
          users: [uidA, uidB],
          uidA,
          uidB,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      if (!isAbortError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `friendRequests/${requestId}`);
      }
    }
  };

  const removeFriend = async (friendUidOrShipId: string) => {
    if (!uid) return;
    const match = friendshipsList.find(
      (f) => f.id === friendUidOrShipId || f.friendUid === friendUidOrShipId
    );
    const shipId = match?.id ?? friendUidOrShipId;
    try {
      await deleteDoc(doc(db, 'friendships', shipId));
    } catch (error) {
      if (!isAbortError(error)) {
        handleFirestoreError(error, OperationType.DELETE, `friendships/${shipId}`);
      }
    }
  };

  const inviteFriendToRoom = async (
    friendUid: string,
    roomOverride?: Room
  ): Promise<{ ok: boolean; message: string }> => {
    if (!uid || !profile) return { ok: false, message: 'Connexion requise.' };
    const targetRoom =
      roomOverride ??
      (activeRoomCode
        ? roomsRef.current.find(
            (r) => r.code.toUpperCase() === activeRoomCode.toUpperCase() && r.status !== 'ended'
          )
        : roomsRef.current.find(
            (r) => r.status === 'live' && (r.host_id === uid || r.members.some((m) => m.user_id === uid))
          ));
    if (!targetRoom) {
      return { ok: false, message: 'Ouvrez ou rejoignez d’abord une salle pour inviter un ami.' };
    }
    const inviteId = `${targetRoom.id}__${friendUid}`;
    try {
      const existingInv = await getDoc(doc(db, 'roomInvites', inviteId));
      if (existingInv.exists()) {
        await updateDoc(doc(db, 'roomInvites', inviteId), {
          status: 'pending',
          roomCode: targetRoom.code.slice(0, 16),
          roomTitle: targetRoom.title.slice(0, 180),
          visibility: targetRoom.visibility,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'roomInvites', inviteId), {
          id: inviteId,
          roomId: targetRoom.id,
          roomCode: targetRoom.code.slice(0, 16),
          roomTitle: targetRoom.title.slice(0, 180),
          visibility: targetRoom.visibility,
          fromUid: uid,
          fromUsername: profile.username.slice(0, 64),
          fromDisplayName: profile.display_name.slice(0, 80),
          toUid: friendUid,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return { ok: true, message: `Invitation envoyée pour « ${targetRoom.title} » !` };
    } catch (error) {
      if (!isAbortError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `roomInvites/${inviteId}`);
      }
      return { ok: false, message: 'Impossible d’envoyer l’invitation.' };
    }
  };

  const respondRoomInvite = async (inviteId: string, acceptAndJoin: boolean) => {
    if (!uid) return;
    const inv = roomInvites.find((i) => i.id === inviteId);
    if (!inv) return;

    if (!acceptAndJoin) {
      try {
        await updateDoc(doc(db, 'roomInvites', inviteId), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isAbortError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, `roomInvites/${inviteId}`);
        }
      }
      return;
    }

    // Check if the room is still open before attempting to join
    const cleanCode = extractRoomCode(inv.roomCode);
    let roomClosed = false;
    try {
      if (cleanCode.length >= 4 && cleanCode.length <= 16) {
        const codeSnap = await getDoc(doc(db, 'roomCodes', cleanCode));
        if (!codeSnap.exists() || String(codeSnap.data()?.status ?? '') === 'ended') {
          roomClosed = true;
        }
      } else {
        roomClosed = true;
      }
    } catch {
      // Fall back to joinRoom check below
    }

    if (roomClosed) {
      try {
        await updateDoc(doc(db, 'roomInvites', inviteId), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore dismiss failure
      }
      removeSavedCodeRoom(inv.roomId);
      pushAppNotice({
        title: inv.roomTitle,
        message: "T'arrive trop tard, salle fermée",
        tone: 'warning',
      });
      return;
    }

    try {
      await updateDoc(doc(db, 'roomInvites', inviteId), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      const res = await joinRoom(inv.roomCode);
      if (!res.ok) {
        if (res.reason === 'not_found') {
          removeSavedCodeRoom(inv.roomId);
          pushAppNotice({
            title: inv.roomTitle,
            message: "T'arrive trop tard, salle fermée",
            tone: 'warning',
          });
        } else if (res.reason === 'full') {
          pushAppNotice({
            title: inv.roomTitle,
            message: 'Cette salle affiche complet.',
            tone: 'warning',
          });
        }
      }
    } catch (error) {
      if (!isAbortError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `roomInvites/${inviteId}`);
      }
    }
  };

  const updateProfile = (patch: Partial<Pick<Profile, 'display_name' | 'username' | 'country' | 'avatar_url'>>) => {
    if (!uid || !profile) return;
    const nextDisplay = (patch.display_name ?? profile.display_name).trim().slice(0, 80) || profile.display_name;
    const nextUser = sanitizeUsername(patch.username ?? profile.username);
    const nextCountry = (patch.country ?? profile.country).trim().slice(0, 16) || 'CI';
    const rawAvatar =
      patch.avatar_url !== undefined
        ? patch.avatar_url
          ? patch.avatar_url.slice(0, 1000)
          : null
        : profile.avatar_url;
    // Block free users (without Loge/VVIP or Pack Personnages 3D) from equipping 3D characters
    if (
      patch.avatar_url !== undefined &&
      rawAvatar &&
      resolveCharacterByAvatarUrl(rawAvatar) &&
      !canUse3DChars
    ) {
      return;
    }
    const nextAvatar = rawAvatar;

    setProfile((prev) =>
      prev
        ? {
            ...prev,
            display_name: nextDisplay,
            username: nextUser,
            country: nextCountry,
            avatar_url: nextAvatar,
          }
        : prev
    );

    void updateDoc(doc(db, 'users', uid), {
      displayName: nextDisplay,
      username: nextUser,
      country: nextCountry,
      avatarUrl: nextAvatar,
      updatedAt: serverTimestamp(),
    }).catch((e) => {
      if (!isAbortError(e)) handleFirestoreError(e, OperationType.UPDATE, `users/${uid}`);
    });

    if (patch.avatar_url !== undefined) {
      const liveRoomsWithMe = rooms.filter(
        (r) => r.status !== 'ended' && r.members.some((m) => m.user_id === uid)
      );
      for (const r of liveRoomsWithMe) {
        void updateDoc(doc(db, 'rooms', r.id, 'members', uid), {
          avatarUrl: nextAvatar,
          updatedAt: serverTimestamp(),
        }).catch(() => {
          // Ignore if room ended concurrently
        });
      }
    }
  };

  const setPlan = (plan: PlanTier) => {
    if (!uid || !isAdmin) return;
    void updateDoc(doc(db, 'users', uid), {
      plan,
      updatedAt: serverTimestamp(),
    }).catch((e) => {
      if (!isAbortError(e)) handleFirestoreError(e, OperationType.UPDATE, `users/${uid}`);
    });
  };

  const savePaymentConfig = async (cfg: Omit<PaymentConfig, 'updatedAt'>): Promise<boolean> => {
    if (!uid || !isAdmin) return false;
    try {
      await setDoc(doc(db, 'paymentConfig', 'public'), {
        waveNumber: cfg.waveNumber.trim().slice(0, 64),
        waveLink: cfg.waveLink.trim().slice(0, 300),
        orangeMoneyNumber: cfg.orangeMoneyNumber.trim().slice(0, 64),
        mtnMomoNumber: cfg.mtnMomoNumber.trim().slice(0, 64),
        moovMoneyNumber: cfg.moovMoneyNumber.trim().slice(0, 64),
        whatsappNumber: cfg.whatsappNumber.trim().slice(0, 64),
        instructions: cfg.instructions.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, 'paymentConfig/public');
      return false;
    }
  };

  const submitPaymentRequest = async (input: {
    plan: PlanTier;
    itemType: PaymentItemType;
    itemId: string;
    itemLabel: string;
    billingCycle: BillingCycle;
    amountFcfa: number;
    method: PaymentMethodId;
    referenceCode: string;
    payerPhone: string;
    txReference: string;
  }): Promise<{ ok: boolean; message: string; emailed?: boolean; configured?: boolean }> => {
    if (!uid || !profile) return { ok: false, message: 'Connexion requise.' };
    const id = sanitizeId(`pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    try {
      await setDoc(doc(db, 'paymentRequests', id), {
        id,
        userId: uid,
        username: profile.username.slice(0, 64),
        displayName: profile.display_name.slice(0, 80),
        plan: input.plan,
        itemType: input.itemType,
        itemId: input.itemId.slice(0, 64),
        itemLabel: input.itemLabel.slice(0, 120),
        billingCycle: input.billingCycle,
        amountFcfa: Math.max(0, Math.round(input.amountFcfa)),
        method: input.method,
        referenceCode: input.referenceCode.trim().slice(0, 24),
        payerPhone: input.payerPhone.trim().slice(0, 40),
        txReference: input.txReference.trim().slice(0, 120),
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      let emailed = false;
      let configured = false;
      try {
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        const resp = await fetch('/api/payments/notify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            referenceCode: input.referenceCode.trim(),
            itemLabel: input.itemLabel,
            username: profile.username,
            displayName: profile.display_name,
            amountFcfa: input.amountFcfa,
            method: input.method,
            payerPhone: input.payerPhone.trim(),
            txReference: input.txReference.trim(),
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { emailed?: boolean; configured?: boolean };
          emailed = Boolean(data.emailed);
          configured = Boolean(data.configured);
        }
      } catch {
        // email alert is best-effort; Firestore request is already saved
      }
      return {
        ok: true,
        emailed,
        configured,
        message: emailed
          ? 'Demande envoyée et l’administrateur a été alerté par e-mail !'
          : 'Demande enregistrée ! Vous pouvez aussi prévenir l’admin par e-mail ou WhatsApp.',
      };
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.CREATE, `paymentRequests/${id}`);
      return { ok: false, message: 'Impossible d’envoyer la demande pour le moment.' };
    }
  };

  const reviewPaymentRequest = async (
    req: PaymentRequestItem,
    approve: boolean,
    adminNote = ''
  ): Promise<boolean> => {
    if (!uid || !isAdmin) return false;
    try {
      const batch = writeBatch(db);
      const reqRef = doc(db, 'paymentRequests', req.id);
      batch.update(reqRef, {
        status: approve ? 'approved' : 'rejected',
        adminNote: adminNote.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });

      if (approve) {
        const userRef = doc(db, 'users', req.userId);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const userData = userSnap.data();
          const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (req.itemType === 'pack') {
            const existingPacks = Array.isArray(userData.ownedPacks)
              ? userData.ownedPacks.filter((x: unknown): x is string => typeof x === 'string')
              : [];
            if (!existingPacks.includes(req.itemId)) {
              patch.ownedPacks = [...existingPacks, req.itemId].slice(0, 50);
            }
          } else if (req.itemType === 'pass_24h') {
            const baseMs =
              typeof userData.passExpiresAt === 'number' && userData.passExpiresAt > Date.now()
                ? userData.passExpiresAt
                : Date.now();
            patch.passExpiresAt = baseMs + 24 * 60 * 60 * 1000;
          } else {
            const nextPlan = req.plan === 'free' ? 'premium' : req.plan;
            patch.plan = nextPlan;
            if (nextPlan === 'vvip') {
              const existingPacks = Array.isArray(userData.ownedPacks)
                ? userData.ownedPacks.filter((x: unknown): x is string => typeof x === 'string')
                : [];
              const merged = Array.from(
                new Set([...existingPacks, 'pack_cinema_vip', 'pack_reactions_3d', 'pack_anime_night'])
              ).slice(0, 50);
              patch.ownedPacks = merged;
            }
          }
          batch.update(userRef, patch);
        }
        if (req.method === 'promo_code' && req.txReference) {
          const codeKey = req.txReference.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (codeKey.length >= 4 && codeKey.length <= 16) {
            const pSnap = await getDoc(doc(db, 'promoCodes', codeKey));
            if (pSnap.exists()) {
              const curUsed = Number(pSnap.data().usedCount ?? 0);
              batch.update(doc(db, 'promoCodes', codeKey), {
                usedCount: Math.min(10000, curUsed + 1),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      }

      await batch.commit();
      return true;
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `paymentRequests/${req.id}`);
      return false;
    }
  };

  const createPromoCode = async (input: {
    code: string;
    plan: PlanTier;
    itemType: 'subscription' | 'pass_24h';
    durationDays: number;
    maxUses: number;
    note: string;
  }): Promise<{ ok: boolean; message: string }> => {
    if (!uid || !isAdmin) return { ok: false, message: 'Action réservée à l’admin.' };
    const cleanCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (cleanCode.length < 4) return { ok: false, message: 'Code trop court (minimum 4 caractères).' };
    try {
      await setDoc(doc(db, 'promoCodes', cleanCode), {
        code: cleanCode,
        plan: input.plan === 'free' ? 'premium' : input.plan,
        itemType: input.itemType,
        durationDays: Math.max(1, Math.min(365, Math.round(input.durationDays))),
        maxUses: Math.max(1, Math.min(10000, Math.round(input.maxUses))),
        usedCount: 0,
        active: true,
        note: input.note.trim().slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ok: true, message: `Code ${cleanCode} créé.` };
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.CREATE, `promoCodes/${cleanCode}`);
      return { ok: false, message: 'Impossible de créer ce code.' };
    }
  };

  const deletePromoCode = async (code: string) => {
    if (!uid || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'promoCodes', code));
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.DELETE, `promoCodes/${code}`);
    }
  };

  const redeemPromoCode = async (rawCode: string): Promise<{ ok: boolean; message: string }> => {
    if (!uid || !profile) return { ok: false, message: 'Connexion requise.' };
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4 || cleanCode.length > 16) {
      return { ok: false, message: 'Format de code invalide.' };
    }
    try {
      const snap = await getDoc(doc(db, 'promoCodes', cleanCode));
      if (!snap.exists()) return { ok: false, message: 'Code introuvable ou expiré.' };
      const d = snap.data();
      if (!d.active || Number(d.usedCount ?? 0) >= Number(d.maxUses ?? 1)) {
        return { ok: false, message: 'Ce code a déjà été entièrement utilisé.' };
      }
      const plan = (['premium', 'loge', 'creator', 'studio', 'vvip'].includes(String(d.plan))
        ? d.plan
        : 'premium') as PlanTier;
      const itemType = d.itemType === 'pass_24h' ? 'pass_24h' : 'subscription';
      const id = sanitizeId(`promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      await setDoc(doc(db, 'paymentRequests', id), {
        id,
        userId: uid,
        username: profile.username.slice(0, 64),
        displayName: profile.display_name.slice(0, 80),
        plan,
        itemType,
        itemId: cleanCode,
        itemLabel: `Code cadeau ${cleanCode} (${itemType === 'pass_24h' ? 'Pass 24h' : plan.toUpperCase()})`,
        billingCycle: 'once',
        amountFcfa: 0,
        method: 'promo_code',
        referenceCode: cleanCode,
        payerPhone: '',
        txReference: cleanCode,
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void (async () => {
        try {
          const idToken = await auth.currentUser?.getIdToken().catch(() => null);
          if (!idToken) return;
          await fetch('/api/payments/notify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              referenceCode: cleanCode,
              itemLabel: `Code cadeau ${cleanCode} (${itemType === 'pass_24h' ? 'Pass 24h' : plan.toUpperCase()})`,
              username: profile.username,
              displayName: profile.display_name,
              amountFcfa: 0,
              method: 'promo_code',
              payerPhone: '',
              txReference: cleanCode,
            }),
          });
        } catch {
          // best-effort notification
        }
      })();
      return { ok: true, message: `Code ${cleanCode} vérifié ! Activation en attente par l’admin.` };
    } catch {
      return { ok: false, message: 'Impossible de vérifier ce code.' };
    }
  };

  const schedulePremiere = async (input: {
    title: string;
    category: string;
    scheduledAtIso: string;
    capacity?: number;
    posterUrl?: string | null;
    contentType?: 'movie' | 'tv';
  }): Promise<Room | null> => {
    if (!uid || !profile) return null;
    const id = sanitizeId(`room-prem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`);
    const code = generateRoomCode();
    const maxCap = isAdmin ? 50 : planCapacity(effectivePlan);
    const capacity = Math.round(Math.min(maxCap, Math.max(2, input.capacity ?? maxCap)));
    const safeTitle = (input.title.trim() || 'Séance Programmée').slice(0, 180);
    const payload = {
      id,
      code,
      hostId: uid,
      hostUsername: profile.username.slice(0, 64),
      hostDisplayName: profile.display_name.slice(0, 80),
      title: safeTitle,
      category: (input.category || 'Drame').slice(0, 48),
      season: input.contentType === 'tv' ? 1 : null,
      episode: input.contentType === 'tv' ? 1 : null,
      visibility: 'public' as const,
      status: 'scheduled' as const,
      capacity,
      sourceType: 'stream_url' as const,
      sourceProvider: 'direct',
      sourceUrl: SAMPLE_STREAMS.sintelHd,
      posterUrl: input.posterUrl ? input.posterUrl.slice(0, 1000) : null,
      tmdbId: null,
      tmdbNumericId: null,
      youtubeKey: null,
      contentType: input.contentType ?? 'movie',
      playbackStatus: 'paused' as const,
      playbackPosition: 0,
      playbackDuration: 600,
      playbackUpdatedAt: Date.now(),
      scheduledAt: input.scheduledAtIso,
      startedAt: input.scheduledAtIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'rooms', id), payload);
      batch.set(doc(db, 'roomCodes', code), {
        code,
        roomId: id,
        hostId: uid,
        visibility: 'public',
        status: 'scheduled',
        capacity,
        title: safeTitle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return mapRoomDoc({ ...payload, createdAt: new Date().toISOString() }, []);
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.CREATE, `rooms/${id}`);
      return null;
    }
  };

  const startScheduledRoom = async (roomId: string) => {
    if (!uid) return;
    const room = roomsRef.current.find((r) => r.id === roomId);
    if (!room || (room.host_id !== uid && !isAdmin)) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'rooms', roomId), {
        status: 'live',
        updatedAt: serverTimestamp(),
      });
      if (room.code) {
        batch.update(doc(db, 'roomCodes', room.code), {
          status: 'live',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setHostedRoomsMap((prev) =>
        prev[roomId] ? { ...prev, [roomId]: { ...prev[roomId], status: 'live' } } : prev
      );
      setPublicRoomsMap((prev) =>
        prev[roomId] ? { ...prev, [roomId]: { ...prev[roomId], status: 'live' } } : prev
      );
      openRoom(room.code);
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
    }
  };

  const createRoom = async (input: CreateRoomInput): Promise<Room | null> => {
    if (!uid || !profile) return null;
    if (!isAdmin && effectivePlan === 'free') {
      const hasActiveHostedRoom = roomsRef.current.some(
        (r) => r.host_id === uid && r.status !== 'ended'
      );
      if (hasActiveHostedRoom) return null;
    }
    const code = (
      input.customCode?.trim().replace(/[^A-Za-z0-9]/g, '').toUpperCase() || generateRoomCode()
    ).slice(0, 12);
    const id = sanitizeId(`room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    const maxCap = isAdmin ? 50 : planCapacity(effectivePlan);
    const capacity = Math.round(Math.min(maxCap, Math.max(2, input.capacity)));
    const sourceProvider =
      input.sourceProvider ??
      (input.sourceType === 'embed_url' ? 'youtube' : input.sourceType === 'upload' ? 'upload' : 'direct');
    const isTmdbDirect = sourceProvider === 'direct' && Boolean(input.tmdbNumericId);
    const isTmdbFreeflix = sourceProvider === 'freeflix' && Boolean(input.tmdbNumericId);
    const cleanSourceUrl = isTmdbFreeflix
      ? input.sourceUrl.trim().slice(0, 1000) || 'freeflix://pending'
      : isTmdbDirect
        ? input.sourceUrl.trim().slice(0, 1000) || 'autoflix://pending'
        : input.sourceUrl.trim().slice(0, 1000) || SAMPLE_STREAMS.sintelHd;
    const startedAt = new Date().toISOString();
    const initialPos = Math.max(0, Math.min(86400, Number(input.initialPosition ?? 0)));
    const initialDur = Math.max(0, Math.min(86400, Number(input.initialDuration ?? 600)));
    const playbackUpdatedAt = Date.now();
    const safeTitle = (input.title.trim() || 'Séance PopcornPlay').slice(0, 180);

    const roomDocPayload = {
      id,
      code,
      hostId: uid,
      hostUsername: profile.username.slice(0, 64),
      hostDisplayName: profile.display_name.slice(0, 80),
      title: safeTitle,
      category: input.category.slice(0, 48),
      season: input.season != null && Number.isFinite(input.season) ? Math.max(1, Math.round(input.season)) : null,
      episode: input.episode != null && Number.isFinite(input.episode) ? Math.max(1, Math.round(input.episode)) : null,
      visibility: input.visibility,
      status: 'live' as const,
      capacity,
      sourceType: input.sourceType,
      sourceProvider: sourceProvider.slice(0, 32),
      sourceUrl: cleanSourceUrl,
      posterUrl: input.posterUrl ? input.posterUrl.slice(0, 1000) : null,
      tmdbId: input.tmdbId ? input.tmdbId.slice(0, 64) : null,
      tmdbNumericId:
        input.tmdbNumericId != null && Number.isFinite(input.tmdbNumericId)
          ? Math.round(input.tmdbNumericId)
          : null,
      youtubeKey: input.youtubeKey ? input.youtubeKey.slice(0, 64) : null,
      contentType: input.contentType ?? null,
      playbackStatus: 'playing' as const,
      playbackPosition: initialPos,
      playbackDuration: initialDur,
      playbackUpdatedAt,
      scheduledAt: null,
      startedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      // Atomic batch: Room + Code Lookup Index (existsAfter passes)
      const batch = writeBatch(db);
      batch.set(doc(db, 'rooms', id), roomDocPayload);
      batch.set(doc(db, 'roomCodes', code), {
        code,
        roomId: id,
        hostId: uid,
        visibility: input.visibility,
        status: 'live',
        capacity,
        title: safeTitle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      // Seat host in subcollection (parent /rooms/{id} now exists in DB)
      const hostMemberDoc = {
        roomId: id,
        userId: uid,
        role: 'host' as const,
        status: 'seated' as const,
        seatIndex: 0,
        micEnabled: input.micEnabled ?? defaultMicOn,
        micMutedByHost: false,
        username: profile.username.slice(0, 64),
        displayName: profile.display_name.slice(0, 80),
        avatarUrl: profile.avatar_url ? profile.avatar_url.slice(0, 1000) : null,
        plan: profile.plan,
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'rooms', id, 'members', uid), hostMemberDoc);

      const hostMember: RoomMember = {
        room_id: id,
        user_id: uid,
        role: 'host',
        status: 'seated',
        seat_index: 0,
        mic_enabled: input.micEnabled ?? defaultMicOn,
        mic_muted_by_host: false,
        profile: {
          username: profile.username,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          plan: profile.plan,
        },
      };

      setHostedRoomsMap((prev) => ({
        ...prev,
        [id]: { ...roomDocPayload, createdAt: startedAt, updatedAt: startedAt },
      }));
      setMembersByRoom((prev) => ({ ...prev, [id]: [hostMember] }));

      return mapRoomDoc({ ...roomDocPayload, createdAt: startedAt }, [hostMember]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `rooms/${id}`);
    }
  };

  const lookupRoomByCode = async (
    rawInput: string
  ): Promise<{ ok: boolean; reason?: 'not_found' | 'auth'; preview?: RoomCodePreview }> => {
    if (!uid || !profile) return { ok: false, reason: 'auth' };
    const code = extractRoomCode(rawInput);
    if (code.length < 4 || code.length > 16) {
      return { ok: false, reason: 'not_found' };
    }

    let roomId: string | null = null;
    let codeMeta: DocumentData | null = null;
    try {
      const codeSnap = await getDoc(doc(db, 'roomCodes', code));
      if (codeSnap.exists()) {
        codeMeta = codeSnap.data();
        if (codeMeta.status === 'ended') {
          return { ok: false, reason: 'not_found' };
        }
        roomId = String(codeMeta.roomId);
      }
    } catch (error) {
      if (isAbortError(error)) return { ok: false, reason: 'not_found' };
      console.warn('[lookupRoomByCode roomCodes]', error);
    }

    const localFound = roomsRef.current.find(
      (r) => r.code.toUpperCase() === code && r.status !== 'ended'
    );
    if (!roomId) {
      if (!localFound) return { ok: false, reason: 'not_found' };
      roomId = localFound.id;
    }

    let visibility: RoomVisibility =
      codeMeta?.visibility === 'private' || localFound?.visibility === 'private'
        ? 'private'
        : 'public';
    let title = String(codeMeta?.title ?? localFound?.title ?? `Salle ${code}`);
    let hostId = String(codeMeta?.hostId ?? localFound?.host_id ?? '');
    let hostUsername = localFound?.host_username;
    let capacity =
      typeof codeMeta?.capacity === 'number'
        ? codeMeta.capacity
        : localFound?.capacity ?? 10;
    let status: RoomCodePreview['status'] =
      codeMeta?.status === 'scheduled' || localFound?.status === 'scheduled'
        ? 'scheduled'
        : 'live';
    let category = localFound?.category ?? 'Séance';
    let posterUrl: string | null = localFound?.poster_url ?? null;
    let hasInvite = false;
    let alreadyIn = false;
    let roomReadable = false;

    try {
      const roomSnap = await getDoc(doc(db, 'rooms', roomId));
      if (roomSnap.exists()) {
        const rd = roomSnap.data();
        if (rd.status === 'ended') return { ok: false, reason: 'not_found' };
        roomReadable = true;
        title = String(rd.title ?? title);
        hostId = String(rd.hostId ?? hostId);
        hostUsername = typeof rd.hostUsername === 'string' ? rd.hostUsername : hostUsername;
        visibility = rd.visibility === 'private' ? 'private' : 'public';
        capacity = typeof rd.capacity === 'number' ? rd.capacity : capacity;
        status = rd.status === 'scheduled' ? 'scheduled' : 'live';
        category = typeof rd.category === 'string' ? rd.category : category;
        posterUrl = typeof rd.posterUrl === 'string' ? rd.posterUrl : posterUrl;
        setAdmittedRoomsMap((prev) => ({ ...prev, [roomId!]: rd }));
      } else if (!localFound) {
        return { ok: false, reason: 'not_found' };
      }
    } catch {
      // Private room without prior admission/invite — still valid code lookup!
    }

    if (visibility === 'private' && hostId !== uid && !isAdmin) {
      try {
        const invSnap = await getDoc(doc(db, 'roomInvites', `${roomId}__${uid}`));
        hasInvite = invSnap.exists();
      } catch {
        hasInvite = false;
      }
    }

    if (localFound?.members?.some((m) => m.user_id === uid && m.status === 'seated')) {
      alreadyIn = true;
    }

    const canJoinDirectly =
      visibility === 'public' || hostId === uid || isAdmin || hasInvite || alreadyIn || roomReadable;

    const preview: RoomCodePreview = {
      roomId,
      code,
      title,
      hostId,
      hostUsername,
      visibility,
      status,
      capacity,
      category,
      posterUrl,
      hasInvite,
      alreadyIn,
      canJoinDirectly,
      addedAt: Date.now(),
    };
    return { ok: true, preview };
  };

  const joinRoom = async (rawInput: string): Promise<JoinRoomResult> => {
    if (!uid || !profile) return { ok: false, reason: 'auth' };
    const code = extractRoomCode(rawInput);
    if (code.length < 4 || code.length > 16) {
      return { ok: false, reason: 'not_found' };
    }

    // 1. Resolve code -> roomId via /roomCodes/{code} (works for both public and private rooms)
    let roomId: string | null = null;
    let codeMeta: DocumentData | null = null;
    try {
      const codeSnap = await getDoc(doc(db, 'roomCodes', code));
      if (codeSnap.exists()) {
        codeMeta = codeSnap.data();
        if (codeMeta.status === 'ended') {
          return { ok: false, reason: 'not_found' };
        }
        roomId = String(codeMeta.roomId);
      }
    } catch (error) {
      if (isAbortError(error)) return { ok: false, reason: 'not_found' };
      handleFirestoreError(error, OperationType.GET, `roomCodes/${code}`);
    }

    if (!roomId) {
      const localFound = roomsRef.current.find((r) => r.code.toUpperCase() === code && r.status !== 'ended');
      if (!localFound) return { ok: false, reason: 'not_found' };
      roomId = localFound.id;
    }

    const buildFallbackPreview = (visibility: RoomVisibility): RoomCodePreview => ({
      roomId: roomId!,
      code,
      title: String(codeMeta?.title ?? `Salle ${code}`),
      hostId: String(codeMeta?.hostId ?? ''),
      visibility,
      status: codeMeta?.status === 'scheduled' ? 'scheduled' : 'live',
      capacity: typeof codeMeta?.capacity === 'number' ? codeMeta.capacity : 10,
      addedAt: Date.now(),
    });

    // 2. Attempt to read /rooms/{roomId}
    let roomData: DocumentData;
    try {
      const roomSnap = await getDoc(doc(db, 'rooms', roomId));
      if (!roomSnap.exists() || roomSnap.data().status === 'ended') {
        removeSavedCodeRoom(roomId);
        return { ok: false, reason: 'not_found' };
      }
      roomData = roomSnap.data();
    } catch {
      // Permission denied on private room when user is not yet admitted
      saveCodeRoom(buildFallbackPreview('private'));
      return {
        ok: false,
        reason: 'private',
        roomId,
        hostId: codeMeta ? String(codeMeta.hostId ?? '') : undefined,
      };
    }

    // 3. Load members & seat user if not already seated
    let existingMembers: RoomMember[] = [];
    try {
      const membersSnap = await getDocs(query(collection(db, 'rooms', roomId, 'members'), limit(100)));
      existingMembers = membersSnap.docs.map((ds) => mapMemberDoc(ds.data()));
    } catch (error) {
      if (isAbortError(error)) return { ok: false, reason: 'not_found' };
      handleFirestoreError(error, OperationType.LIST, `rooms/${roomId}/members`);
    }
    const alreadyIn = existingMembers.some((m) => m.user_id === uid && m.status === 'seated');

    const capacity = typeof roomData.capacity === 'number' ? roomData.capacity : 10;

    if (!alreadyIn) {
      let hasInvite = false;
      if (roomData.visibility === 'private' && roomData.hostId !== uid && !isAdmin) {
        try {
          const invSnap = await getDoc(doc(db, 'roomInvites', `${roomId}__${uid}`));
          hasInvite = invSnap.exists();
        } catch {
          hasInvite = false;
        }
        if (!hasInvite) {
          saveCodeRoom({
            roomId,
            code,
            title: String(roomData.title ?? `Salle ${code}`),
            hostId: String(roomData.hostId ?? ''),
            hostUsername: typeof roomData.hostUsername === 'string' ? roomData.hostUsername : undefined,
            visibility: 'private',
            status: roomData.status === 'scheduled' ? 'scheduled' : 'live',
            capacity,
            category: typeof roomData.category === 'string' ? roomData.category : undefined,
            posterUrl: typeof roomData.posterUrl === 'string' ? roomData.posterUrl : null,
            addedAt: Date.now(),
          });
          return { ok: false, reason: 'private', roomId, hostId: String(roomData.hostId) };
        }
      }
      const takenSeats = new Set(
        existingMembers.filter((m) => m.status === 'seated').map((m) => m.seat_index)
      );
      let nextSeat = -1;
      for (let i = 0; i < capacity; i++) {
        if (!takenSeats.has(i)) {
          nextSeat = i;
          break;
        }
      }
      if (nextSeat === -1 && isAdmin) {
        for (let i = capacity; i < 100; i++) {
          if (!takenSeats.has(i)) {
            nextSeat = i;
            break;
          }
        }
      }
      if (nextSeat === -1) {
        return { ok: false, reason: 'full' };
      }

      const role: MemberRole = roomData.hostId === uid ? 'host' : isAdmin ? 'cohost' : 'viewer';
      const memberPayload = {
        roomId,
        userId: uid,
        role,
        status: 'seated' as const,
        seatIndex: nextSeat,
        micEnabled: false,
        micMutedByHost: false,
        username: profile.username.slice(0, 64),
        displayName: profile.display_name.slice(0, 80),
        avatarUrl: profile.avatar_url ? profile.avatar_url.slice(0, 1000) : null,
        plan: isAdmin ? 'studio' : profile.plan,
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'rooms', roomId, 'members', uid), memberPayload);
      } catch (error) {
        if (isAbortError(error)) return { ok: false, reason: 'not_found' };
        handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/members/${uid}`);
      }
      existingMembers.push(mapMemberDoc(memberPayload));
    }

    setAdmittedRoomsMap((prev) => ({ ...prev, [roomId!]: roomData }));
    setMembersByRoom((prev) => ({ ...prev, [roomId!]: existingMembers }));
    const mappedRoom = mapRoomDoc(roomData, existingMembers);
    saveCodeRoom({
      roomId: mappedRoom.id,
      code: mappedRoom.code,
      title: mappedRoom.title,
      hostId: mappedRoom.host_id,
      hostUsername: mappedRoom.host_username,
      visibility: mappedRoom.visibility,
      status: mappedRoom.status,
      capacity: mappedRoom.capacity,
      category: mappedRoom.category,
      posterUrl: mappedRoom.poster_url,
      alreadyIn: true,
      canJoinDirectly: true,
      addedAt: Date.now(),
    });
    openRoom(mappedRoom.code);
    return { ok: true, room: mappedRoom };
  };

  const requestPrivateAccess = async (roomId: string, providedHostId?: string) => {
    if (!uid || !profile) return;
    const found = rooms.find((r) => r.id === roomId);
    const hostId = providedHostId || found?.host_id;
    if (!hostId) return;

    setRequestedRoomIds((prev) => (prev.includes(roomId) ? prev : [...prev, roomId]));
    const jrPath = `rooms/${roomId}/joinRequests/${uid}`;
    try {
      await setDoc(doc(db, 'rooms', roomId, 'joinRequests', uid), {
        id: uid,
        roomId,
        hostId,
        userId: uid,
        username: profile.username.slice(0, 64),
        displayName: profile.display_name.slice(0, 80),
        message: null,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.CREATE, jrPath);
    }
  };

  const respondJoinRequest = async (requestId: string, accept: boolean) => {
    if (!uid) return;
    const req = joinRequests.find((r) => r.id === requestId);
    if (!req) return;

    try {
      const batch = writeBatch(db);
      const jrRef = doc(db, 'rooms', req.room_id, 'joinRequests', req.user_id);
      batch.update(jrRef, {
        status: accept ? 'accepted' : 'declined',
        updatedAt: serverTimestamp(),
      });

      if (accept) {
        const room = rooms.find((r) => r.id === req.room_id);
        const cap = isAdmin ? Math.max(room?.capacity ?? 10, 100) : (room?.capacity ?? 10);
        const taken = new Set((room?.members ?? []).map((m) => m.seat_index));
        let seat = 0;
        while (taken.has(seat) && seat < cap) seat++;
        if (seat < cap) {
          batch.set(doc(db, 'rooms', req.room_id, 'members', req.user_id), {
            roomId: req.room_id,
            userId: req.user_id,
            role: 'viewer',
            status: 'seated',
            seatIndex: seat,
            micEnabled: false,
            micMutedByHost: false,
            username: req.username.slice(0, 64),
            displayName: req.display_name.slice(0, 80),
            avatarUrl: null,
            plan: 'free',
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();

      // Send an instant persistent Firestore notification (roomInvite) to the approved requester
      // so they receive it even hours later and can choose Oui / Non to enter.
      if (accept && profile) {
        let roomCode = '';
        let roomTitle = 'Salle privée';
        let roomVis: RoomVisibility = 'private';
        const localRoom = roomsRef.current.find((r) => r.id === req.room_id);
        if (localRoom) {
          roomCode = localRoom.code;
          roomTitle = localRoom.title;
          roomVis = localRoom.visibility;
        } else {
          try {
            const snap = await getDoc(doc(db, 'rooms', req.room_id));
            if (snap.exists()) {
              const d = snap.data();
              roomCode = String(d.code ?? '');
              roomTitle = String(d.title ?? 'Salle privée');
              roomVis = d.visibility === 'private' ? 'private' : 'public';
            }
          } catch {
            // Non-fatal
          }
        }
        if (roomCode && req.user_id !== uid) {
          const inviteId = `${req.room_id}__${req.user_id}`;
          try {
            const existingInv = await getDoc(doc(db, 'roomInvites', inviteId));
            if (existingInv.exists()) {
              await updateDoc(doc(db, 'roomInvites', inviteId), {
                status: 'pending',
                roomCode: roomCode.slice(0, 16),
                roomTitle: roomTitle.slice(0, 180),
                visibility: roomVis,
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(doc(db, 'roomInvites', inviteId), {
                id: inviteId,
                roomId: req.room_id,
                roomCode: roomCode.slice(0, 16),
                roomTitle: roomTitle.slice(0, 180),
                visibility: roomVis,
                fromUid: uid,
                fromUsername: profile.username.slice(0, 64),
                fromDisplayName: profile.display_name.slice(0, 80),
                toUid: req.user_id,
                status: 'pending',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch (invErr) {
            if (!isAbortError(invErr)) {
              console.warn('[respondJoinRequest invite notify]', invErr);
            }
          }
        }
      }
    } catch (error) {
      if (!isAbortError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `rooms/${req.room_id}/joinRequests/${req.user_id}`);
      }
    }
  };

  const leaveRoom = async (roomId: string) => {
    if (uid && roomId) {
      const room = rooms.find((r) => r.id === roomId);
      if (room && room.host_id !== uid) {
        try {
          await deleteDoc(doc(db, 'rooms', roomId, 'members', uid));
        } catch {
          // Ignore if already removed or room deleted
        }
      }
    }
    exitRoom();
  };

  const endRoom = async (roomId: string): Promise<{ ok: boolean; error?: string }> => {
    if (!uid) {
      exitRoom();
      return { ok: false, error: 'Vous devez être connecté pour fermer une salle.' };
    }
    const localRoom = roomsRef.current.find((r) => r.id === roomId);
    let roomHostId = localRoom?.host_id ?? '';
    let roomCode = (localRoom?.code ?? '').trim().toUpperCase();
    let roomStatus = localRoom?.status ?? '';

    if (!localRoom) {
      try {
        const snap = await getDoc(doc(db, 'rooms', roomId));
        if (!snap.exists()) {
          removeSavedCodeRoom(roomId);
          setPublicRoomsMap((prev) => {
            if (!prev[roomId]) return prev;
            const copy = { ...prev };
            delete copy[roomId];
            return copy;
          });
          setHostedRoomsMap((prev) => {
            if (!prev[roomId]) return prev;
            const copy = { ...prev };
            delete copy[roomId];
            return copy;
          });
          setAdmittedRoomsMap((prev) => {
            if (!prev[roomId]) return prev;
            const copy = { ...prev };
            delete copy[roomId];
            return copy;
          });
          if (hostGraceRef.current?.roomId === roomId) {
            clearHostGrace();
          }
          exitRoom();
          return { ok: true };
        }
        const d = snap.data();
        roomHostId = String(d.hostId ?? '');
        roomCode = String(d.code ?? '').trim().toUpperCase();
        roomStatus = String(d.status ?? '');
      } catch (error) {
        if (isAbortError(error)) return { ok: false, error: 'Opération annulée.' };
        console.warn('[endRoom getDoc]', roomId, error);
        return { ok: false, error: 'Impossible de vérifier la salle. Réessayez.' };
      }
    }

    const canEnd = roomHostId === uid || isAdmin;
    if (!canEnd) {
      return { ok: false, error: 'Seul l’hôte ou un administrateur peut fermer cette salle.' };
    }

    if (roomStatus !== 'ended') {
      try {
        await updateDoc(doc(db, 'rooms', roomId), {
          status: 'ended',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (isAbortError(error)) return { ok: false, error: 'Opération annulée.' };
        const errCode = String((error as { code?: string })?.code ?? '');
        if (errCode !== 'not-found') {
          console.error('[endRoom updateDoc]', roomId, error);
          const msg =
            errCode === 'permission-denied' || (error instanceof Error && /permission/i.test(error.message))
              ? 'Autorisation refusée par la base de données. Reconnectez-vous et réessayez.'
              : 'Impossible de fermer la salle pour le moment. Vérifiez votre connexion.';
          return { ok: false, error: msg };
        }
      }
    }

    if (roomCode && /^[A-Z0-9]{4,16}$/.test(roomCode)) {
      try {
        await updateDoc(doc(db, 'roomCodes', roomCode), {
          status: 'ended',
          updatedAt: serverTimestamp(),
        });
      } catch (codeErr) {
        if (!isAbortError(codeErr)) {
          console.warn('[endRoom roomCodes updateDoc]', roomCode, codeErr);
        }
      }
    }

    // Mark ended across all local maps & remove from savedCodeRooms so it cannot reappear as live.
    // Keep the ended room in local state if the user is currently viewing it so the Ended/Sequel screen stays visible.
    const isViewingThisRoom = Boolean(roomCode && activeRoomCode?.toUpperCase() === roomCode);
    const existingRawDoc = rawRoomDocsRef.current.find((d) => String(d.id ?? '') === roomId);
    const endedSnapshot: DocumentData | null = existingRawDoc ? { ...existingRawDoc, status: 'ended' } : null;
    removeSavedCodeRoom(roomId);
    setHostedRoomsMap((prev) =>
      prev[roomId]
        ? { ...prev, [roomId]: { ...prev[roomId], status: 'ended' } }
        : isViewingThisRoom && endedSnapshot && String(endedSnapshot.hostId ?? '') === uid
          ? { ...prev, [roomId]: endedSnapshot }
          : prev
    );
    setPublicRoomsMap((prev) => {
      if (!prev[roomId]) return prev;
      const copy = { ...prev };
      delete copy[roomId];
      return copy;
    });
    setAdmittedRoomsMap((prev) => {
      if (prev[roomId]) {
        return { ...prev, [roomId]: { ...prev[roomId], status: 'ended' } };
      }
      if (isViewingThisRoom && endedSnapshot && String(endedSnapshot.hostId ?? '') !== uid) {
        return { ...prev, [roomId]: endedSnapshot };
      }
      return prev;
    });

    if (hostGraceRef.current?.roomId === roomId) {
      clearHostGrace();
    }
    return { ok: true };
  };

  const endRoomRef = useRef(endRoom);
  endRoomRef.current = endRoom;

  useEffect(() => {
    if (!hostGrace || !uid) return;
    let closing = false;
    const check = () => {
      if (closing) return;
      // Clear immediately if the room is already ended locally
      const found = roomsRef.current.find((r) => r.id === hostGrace.roomId);
      if (found && found.status === 'ended') {
        clearHostGrace();
        return;
      }
      if (isHostGraceExpired(hostGrace.deadlineAt)) {
        closing = true;
        const { roomId, roomTitle } = hostGrace;
        void endRoomRef.current(roomId).then((res) => {
          clearHostGrace();
          if (res.ok) {
            pushAppNotice({
              title: roomTitle,
              message: `La salle « ${roomTitle} » a été fermée automatiquement après 3 minutes d’absence.`,
              tone: 'warning',
            });
          } else {
            closing = false;
          }
        });
      }
    };
    check();
    const id = window.setInterval(check, 1000);
    return () => window.clearInterval(id);
  }, [hostGrace, uid, clearHostGrace, pushAppNotice]);

  const deleteRoom = async (roomId: string) => {
    if (!uid) return;
    const room = rooms.find((r) => r.id === roomId);
    if (!room || (room.host_id !== uid && !isAdmin)) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'rooms', roomId));
      if (room.code) {
        batch.delete(doc(db, 'roomCodes', room.code));
      }
      await batch.commit();
      removeSavedCodeRoom(roomId);
      setHostedRoomsMap((prev) => {
        if (!prev[roomId]) return prev;
        const copy = { ...prev };
        delete copy[roomId];
        return copy;
      });
      setPublicRoomsMap((prev) => {
        if (!prev[roomId]) return prev;
        const copy = { ...prev };
        delete copy[roomId];
        return copy;
      });
      setAdmittedRoomsMap((prev) => {
        if (!prev[roomId]) return prev;
        const copy = { ...prev };
        delete copy[roomId];
        return copy;
      });
      if (hostGraceRef.current?.roomId === roomId) {
        clearHostGrace();
      }
      if (room.code && activeRoomCode?.toUpperCase() === room.code.toUpperCase()) {
        exitRoom();
      }
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}`);
    }
  };

  const clearEndedRooms = async () => {
    if (!uid) return;
    const ended = rooms.filter((r) => r.status === 'ended' && (isAdmin || r.host_id === uid));
    if (ended.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const r of ended) {
        batch.delete(doc(db, 'rooms', r.id));
        if (r.code) batch.delete(doc(db, 'roomCodes', r.code));
      }
      await batch.commit();
      const ids = new Set(ended.map((r) => r.id));
      const prune = (prev: Record<string, DocumentData>) => {
        let changed = false;
        const copy = { ...prev };
        ids.forEach((rid) => {
          if (copy[rid]) {
            delete copy[rid];
            changed = true;
          }
        });
        return changed ? copy : prev;
      };
      ids.forEach((rid) => removeSavedCodeRoom(rid));
      setHostedRoomsMap(prune);
      setPublicRoomsMap(prune);
      setAdmittedRoomsMap(prune);
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.DELETE, 'rooms');
    }
  };

  const removeContinueWatchingItem = async (id: string) => {
    setContinueWatching((prev) => prev.filter((item) => item.id !== id));
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'users', uid, 'continueWatching', id));
    } catch (error) {
      if (!isAbortError(error)) {
        handleFirestoreError(error, OperationType.DELETE, `users/${uid}/continueWatching/${id}`);
      }
    }
  };

  const clearContinueWatching = async () => {
    if (!uid || continueWatching.length === 0) {
      setContinueWatching([]);
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const item of continueWatching) {
        batch.delete(doc(db, 'users', uid, 'continueWatching', item.id));
      }
      await batch.commit();
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.DELETE, `users/${uid}/continueWatching`);
    }
  };

  const setRoomCapacity = async (roomId: string, capacity: number) => {
    if (!uid) return;
    const room = rooms.find((r) => r.id === roomId);
    if (!room || room.status === 'ended') return;
    const nextCap = Math.round(Math.max(2, Math.min(50, capacity)));
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'rooms', roomId), {
        capacity: nextCap,
        updatedAt: serverTimestamp(),
      });
      if (room.code) {
        batch.update(doc(db, 'roomCodes', room.code), {
          capacity: nextCap,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
    }
  };

  const updateRoomSource = useCallback(
    async (
      roomId: string,
      sourceType: SourceType,
      sourceUrl: string,
      provider?: SourceProvider,
      episodeMeta?: { season: number; episode: number; resetPosition?: boolean }
    ) => {
      if (!uid) return;
      const room = roomsRef.current.find((r) => r.id === roomId);
      if (!room || room.status === 'ended') return;
      const normalizedProvider = provider === 'popcorn_hd' ? 'direct' : provider;
      const payload: Record<string, unknown> = {
        sourceType,
        sourceProvider: (normalizedProvider ?? room.source_provider ?? 'direct').slice(0, 32),
        sourceUrl: sourceUrl.trim().slice(0, 1000),
        playbackStatus: 'playing',
        playbackUpdatedAt: Date.now(),
        updatedAt: serverTimestamp(),
      };
      if (episodeMeta) {
        payload.season = Math.max(1, Math.round(episodeMeta.season));
        payload.episode = Math.max(1, Math.round(episodeMeta.episode));
        if (episodeMeta.resetPosition) {
          payload.playbackPosition = 0;
          payload.playbackDuration = 600;
        }
      }
      try {
        await updateDoc(doc(db, 'rooms', roomId), payload);
      } catch (error) {
        if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
      }
    },
    [uid]
  );

  const updatePlayback = useCallback(
    async (roomId: string, patch: Partial<PlaybackState>) => {
      if (!uid) return;
      const room = roomsRef.current.find((r) => r.id === roomId);
      if (!room || room.status === 'ended') return;
      const nextStatus = patch.status ?? room.playback_state.status;
      const nextPosition = Math.max(0, Math.min(86400, Number(patch.position ?? room.playback_state.position)));
      const nextDuration = Math.max(0, Math.min(86400, Number(patch.duration ?? room.playback_state.duration)));
      try {
        await updateDoc(doc(db, 'rooms', roomId), {
          playbackStatus: nextStatus,
          playbackPosition: nextPosition,
          playbackDuration: nextDuration,
          playbackUpdatedAt: Date.now(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
      }
    },
    [uid]
  );

  const toggleMic = async (roomId: string) => {
    if (!uid) return;
    const room = rooms.find((r) => r.id === roomId);
    const me = room?.members.find((m) => m.user_id === uid);
    if (!room || !me || me.mic_muted_by_host || room.status === 'ended') return;
    try {
      await updateDoc(doc(db, 'rooms', roomId, 'members', uid), {
        micEnabled: !me.mic_enabled,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/members/${uid}`);
    }
  };

  const hostMuteMember = async (roomId: string, userId: string, muted: boolean) => {
    if (!uid) return;
    const room = rooms.find((r) => r.id === roomId);
    const target = room?.members.find((m) => m.user_id === userId);
    if (!room || !target || room.status === 'ended') return;
    try {
      await updateDoc(doc(db, 'rooms', roomId, 'members', userId), {
        micMutedByHost: muted,
        micEnabled: muted ? false : target.mic_enabled,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/members/${userId}`);
    }
  };

  const hostMuteAll = async (roomId: string, muted: boolean) => {
    if (!uid) return;
    const room = rooms.find((r) => r.id === roomId);
    if (!room || room.status === 'ended') return;
    const targets = room.members.filter((m) => m.user_id !== uid);
    if (targets.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const m of targets) {
        batch.update(doc(db, 'rooms', roomId, 'members', m.user_id), {
          micMutedByHost: muted,
          micEnabled: muted ? false : m.mic_enabled,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/members`);
    }
  };

  const toggleCohost = async (roomId: string, userId: string) => {
    if (!uid || userId === uid) return;
    const room = rooms.find((r) => r.id === roomId);
    const target = room?.members.find((m) => m.user_id === userId);
    if (!room || !target || target.role === 'host' || room.status === 'ended') return;
    try {
      await updateDoc(doc(db, 'rooms', roomId, 'members', userId), {
        role: target.role === 'cohost' ? 'viewer' : 'cohost',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/members/${userId}`);
    }
  };

  const kickMember = async (roomId: string, userId: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'rooms', roomId, 'members', userId));
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}/members/${userId}`);
    }
  };

  const moveSeat = useCallback(
    async (roomId: string, seatIndex: number) => {
      if (!uid) return;
      const room = roomsRef.current.find((r) => r.id === roomId);
      if (!room || room.status === 'ended') return;
      const cleanSeat = Math.round(seatIndex);
      const maxAllowedSeat = isAdmin ? Math.max(room.capacity, 100) : room.capacity;
      if (cleanSeat < 0 || cleanSeat >= maxAllowedSeat) return;
      if (room.members.some((m) => m.seat_index === cleanSeat)) return;

      const prevSeat = room.members.find((m) => m.user_id === uid)?.seat_index;
      setMembersByRoom((prev) => {
        const list = prev[roomId];
        if (!list) return prev;
        return {
          ...prev,
          [roomId]: list.map((m) =>
            m.user_id === uid ? { ...m, seat_index: cleanSeat } : m
          ),
        };
      });

      try {
        await updateDoc(doc(db, 'rooms', roomId, 'members', uid), {
          seatIndex: cleanSeat,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (prevSeat != null) {
          setMembersByRoom((prev) => {
            const list = prev[roomId];
            if (!list) return prev;
            return {
              ...prev,
              [roomId]: list.map((m) =>
                m.user_id === uid ? { ...m, seat_index: prevSeat } : m
              ),
            };
          });
        }
        if (!isAbortError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/members/${uid}`);
        }
      }
    },
    [uid, isAdmin]
  );

  const saveWatchlistCache = (nextMap: Record<string, CatalogItem>) => {
    setWatchlistCache(nextMap);
    try {
      localStorage.setItem('popcornplay_watchlist_cache_v1', JSON.stringify(nextMap));
    } catch {
      // ignore storage quota errors
    }
  };

  // Auto-hydrate any legacy watchlist IDs missing from catalog & local cache (e.g. saved from search before)
  useEffect(() => {
    if (watchlistIds.length === 0) return;
    const missing = watchlistIds.filter(
      (id) =>
        !hydratingWatchlistRef.current.has(id) &&
        !watchlistCache[id] &&
        !catalog.some((c) => c.id === id)
    );
    if (missing.length === 0) return;

    const parseTmdb = (id: string): { type: 'movie' | 'tv'; numId: number } | null => {
      const m = /^tmdb-(movie|tv)-(\d+)$/.exec(id);
      if (!m) return null;
      const numId = Number.parseInt(m[2], 10);
      return Number.isFinite(numId) && numId > 0 ? { type: m[1] === 'tv' ? 'tv' : 'movie', numId } : null;
    };

    let cancelled = false;
    (async () => {
      const fetched: Record<string, CatalogItem> = {};
      for (const id of missing.slice(0, 24)) {
        const parsed = parseTmdb(id);
        if (!parsed) continue;
        hydratingWatchlistRef.current.add(id);
        try {
          const r = await fetch(`/api/tmdb/details/${parsed.type}/${parsed.numId}?lang=${lang}`);
          if (!r.ok) continue;
          const d = (await r.json()) as Partial<CatalogItem>;
          if (!d.title || !d.posterUrl) continue;
          fetched[id] = {
            id,
            tmdbNumericId: parsed.numId,
            contentType: parsed.type,
            title: d.title,
            overview: d.overview || '',
            posterUrl: d.posterUrl,
            backdropUrl: d.backdropUrl || d.posterUrl,
            releaseYear: d.releaseYear || new Date().getFullYear(),
            rating: d.rating || 7.5,
            category: d.category || (parsed.type === 'tv' ? 'Série' : 'Film'),
            genres: d.genres || [],
            genreIds: d.genreIds || [],
            originalLanguage: d.originalLanguage,
            runtimeMinutes: d.runtimeMinutes || (parsed.type === 'tv' ? 45 : 110),
            seasonsCount: d.seasonsCount,
            director: d.director || '',
            writers: d.writers || [],
            cast: d.cast || [],
            sampleStreamUrl: '',
            youtubeKey: d.youtubeKey || null,
            accentColor: '#6C151E',
          };
        } catch {
          // ignore transient network errors
        }
      }
      if (!cancelled && Object.keys(fetched).length > 0) {
        setWatchlistCache((prev) => {
          const next = { ...prev, ...fetched };
          try {
            localStorage.setItem('popcornplay_watchlist_cache_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [watchlistIds, catalog, watchlistCache, lang]);

  const myListItems = useMemo<CatalogItem[]>(() => {
    const out: CatalogItem[] = [];
    for (const id of watchlistIds) {
      const fromCatalog = catalog.find((c) => c.id === id);
      const fromCache = watchlistCache[id];
      const item = fromCatalog ?? fromCache;
      if (item && !out.some((x) => x.id === item.id)) {
        out.push(item);
      }
    }
    return out;
  }, [watchlistIds, catalog, watchlistCache]);

  const toggleWatchlist = async (itemOrId: CatalogItem | string) => {
    if (!uid) return;
    const catalogId = typeof itemOrId === 'string' ? itemOrId : itemOrId.id;
    const itemObj =
      typeof itemOrId === 'string'
        ? catalog.find((c) => c.id === catalogId) ?? watchlistCache[catalogId] ?? null
        : itemOrId;

    const alreadySaved = watchlistIds.includes(catalogId);
    const next = alreadySaved
      ? watchlistIds.filter((id) => id !== catalogId)
      : [catalogId, ...watchlistIds].slice(0, 200);
    setWatchlistIds(next);

    if (!alreadySaved && itemObj) {
      saveWatchlistCache({ ...watchlistCache, [catalogId]: itemObj });
    }

    try {
      await updateDoc(doc(db, 'users', uid), {
        watchlistIds: next,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const buildShareListUrl = useCallback(() => {
    const compactTokens = watchlistIds
      .map((id) => {
        const m = /^tmdb-(movie|tv)-(\d+)$/.exec(id);
        if (!m) return null;
        return `${m[1] === 'tv' ? 't' : 'm'}:${m[2]}`;
      })
      .filter((tok): tok is string => Boolean(tok))
      .slice(0, 40);

    const qs = new URLSearchParams();
    if (compactTokens.length > 0) qs.set('list', compactTokens.join(','));
    if (profile?.display_name) qs.set('by', profile.display_name.slice(0, 40));
    return `${window.location.origin}/?${qs.toString()}`;
  }, [watchlistIds, profile?.display_name]);

  const scheduleSequel = async (
    roomId: string,
    _whenLabel: string,
    offsetMs: number
  ): Promise<Room | null> => {
    if (!uid || !profile) return null;
    const source = rooms.find((r) => r.id === roomId);
    if (!source) return null;
    const nextEp = source.episode != null ? source.episode + 1 : null;
    const id = sanitizeId(`room-seq-${Date.now()}`);
    const code = generateRoomCode();
    const scheduledIso = new Date(Date.now() + offsetMs).toISOString();
    const nextTitle = (nextEp ? source.title : `${source.title} (Suite)`).slice(0, 180);

    const payload = {
      id,
      code,
      hostId: uid,
      hostUsername: profile.username.slice(0, 64),
      hostDisplayName: profile.display_name.slice(0, 80),
      title: nextTitle,
      category: source.category.slice(0, 48),
      season: source.season ?? null,
      episode: nextEp,
      visibility: source.visibility,
      status: 'scheduled' as const,
      capacity: source.capacity,
      sourceType: source.source_type,
      sourceProvider: (source.source_provider ?? 'direct').slice(0, 32),
      sourceUrl: source.source_url.slice(0, 1000),
      posterUrl: source.poster_url ? source.poster_url.slice(0, 1000) : null,
      tmdbId: source.tmdb_id ? source.tmdb_id.slice(0, 64) : null,
      tmdbNumericId: source.tmdb_numeric_id ?? null,
      youtubeKey: source.youtube_key ?? null,
      contentType: source.content_type ?? null,
      playbackStatus: 'paused' as const,
      playbackPosition: 0,
      playbackDuration: Math.max(0, Math.min(86400, source.playback_state.duration)),
      playbackUpdatedAt: Date.now(),
      scheduledAt: scheduledIso,
      startedAt: scheduledIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'rooms', id), payload);
      batch.set(doc(db, 'roomCodes', code), {
        code,
        roomId: id,
        hostId: uid,
        visibility: source.visibility,
        status: 'scheduled',
        capacity: source.capacity,
        title: nextTitle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return mapRoomDoc({ ...payload, createdAt: new Date().toISOString() }, []);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `rooms/${id}`);
    }
  };

  const addMediaFile = (file: File): MediaFileItem => {
    const item: MediaFileItem = {
      id: `media-${Date.now()}`,
      originalName: file.name,
      sizeBytes: file.size,
      objectUrl: URL.createObjectURL(file),
      createdAt: new Date().toISOString(),
    };
    setMediaFiles((prev) => [item, ...prev]);
    return item;
  };

  const deleteMediaFile = (id: string) => {
    setMediaFiles((prev) => prev.filter((m) => m.id !== id));
  };

  const consumeResumePrefs = useCallback(
    (roomCode: string): ResumePrefs | null => {
      if (!pendingResumePrefs) return null;
      if (pendingResumePrefs.roomCode.toUpperCase() !== roomCode.toUpperCase()) return null;
      const snap = pendingResumePrefs;
      setPendingResumePrefs(null);
      return snap;
    },
    [pendingResumePrefs]
  );

  const resumeWatching = async (item: ContinueWatchingItem) => {
    if (!uid || !profile) return;
    if (item.roomCode) {
      setPendingResumePrefs({
        roomCode: item.roomCode,
        audioMode: item.audioMode,
        videoMuted: item.videoMuted,
        micEnabled: item.micEnabled,
        position: item.position,
      });
      const res = await joinRoom(item.roomCode);
      if (res.ok) return;
    }

    const catMatch = catalog.find((c) => c.id === item.catalogId);
    const created = await createRoom({
      title: item.title,
      category: item.category ?? catMatch?.category ?? 'Drame',
      season: item.season,
      episode: item.episode,
      visibility: item.visibility ?? defaultVisibility,
      capacity: item.capacity ?? Math.min(10, planCapacity(profile.plan)),
      sourceType: item.sourceType ?? 'stream_url',
      sourceProvider: item.sourceProvider ?? 'direct',
      sourceUrl: item.sourceUrl ?? catMatch?.sampleStreamUrl ?? catalog[0]?.sampleStreamUrl ?? '',
      posterUrl: item.posterUrl || catMatch?.posterUrl || null,
      tmdbId: item.catalogId,
      tmdbNumericId: item.tmdbNumericId ?? catMatch?.tmdbNumericId ?? null,
      youtubeKey: item.youtubeKey ?? catMatch?.youtubeKey ?? null,
      contentType: item.contentType,
      initialPosition: item.position,
      initialDuration: item.duration > 0 ? item.duration : 600,
      micEnabled: item.micEnabled ?? defaultMicOn,
    });
    if (created) {
      setPendingResumePrefs({
        roomCode: created.code,
        audioMode: item.audioMode,
        videoMuted: item.videoMuted,
        micEnabled: item.micEnabled,
        position: item.position,
      });
      openRoom(created.code);
    }
  };

  const updateWatchProgress = useCallback(
    async (item: Omit<ContinueWatchingItem, 'id' | 'watchedAt'>) => {
      if (!uid) return;
      const docId = sanitizeId(`${item.catalogId}_${item.episode ?? 0}`);
      const watchedAt = new Date().toISOString();
      try {
        await setDoc(doc(db, 'users', uid, 'continueWatching', docId), {
          id: docId,
          userId: uid,
          catalogId: item.catalogId.slice(0, 128),
          roomCode: item.roomCode ? item.roomCode.slice(0, 16) : null,
          title: item.title.slice(0, 180),
          contentType: item.contentType,
          season: item.season != null ? Math.max(1, Math.round(item.season)) : null,
          episode: item.episode != null ? Math.max(1, Math.round(item.episode)) : null,
          posterUrl: (item.posterUrl || '').slice(0, 1000),
          position: Math.max(0, Math.min(86400, Number(item.position))),
          duration: Math.max(0, Math.min(86400, Number(item.duration))),
          progressRatio: Math.max(0, Math.min(1, Number(item.progressRatio))),
          completed: Boolean(item.completed),
          category: item.category ? item.category.slice(0, 48) : null,
          visibility: item.visibility ?? null,
          capacity: item.capacity != null ? Math.max(2, Math.min(50, Math.round(item.capacity))) : null,
          sourceType: item.sourceType ?? null,
          sourceProvider: item.sourceProvider ? item.sourceProvider.slice(0, 32) : null,
          sourceUrl: item.sourceUrl ? item.sourceUrl.slice(0, 1000) : null,
          audioMode: item.audioMode ?? null,
          videoMuted: typeof item.videoMuted === 'boolean' ? item.videoMuted : null,
          micEnabled: typeof item.micEnabled === 'boolean' ? item.micEnabled : null,
          tmdbNumericId:
            item.tmdbNumericId != null && Number.isFinite(item.tmdbNumericId)
              ? Math.round(item.tmdbNumericId)
              : null,
          youtubeKey: item.youtubeKey ? item.youtubeKey.slice(0, 64) : null,
          watchedAt,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isAbortError(error)) {
          handleFirestoreError(error, OperationType.WRITE, `users/${uid}/continueWatching/${docId}`);
        }
      }
    },
    [uid]
  );

  const submitReport = async (roomId: string, reason: string) => {
    if (!uid) return;
    const reportId = sanitizeId(`rep-${Date.now()}-${uid.slice(0, 8)}`);
    try {
      await setDoc(doc(db, 'reports', reportId), {
        id: reportId,
        roomId: sanitizeId(roomId),
        reporterId: uid,
        reason: reason.trim().slice(0, 240) || 'Autre',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      if (!isAbortError(error)) handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
    }
  };

  const searchTmdbCatalog = useCallback(
    async (queryStr: string, type: 'all' | 'movie' | 'tv' = 'all'): Promise<CatalogItem[]> => {
      try {
        const res = await fetch(
          `/api/tmdb/catalog?lang=${lang}&type=${type}&q=${encodeURIComponent(queryStr.trim())}`
        );
        if (!res.ok) return [];
        const data = (await res.json()) as { items?: CatalogItem[] };
        return data.items ?? [];
      } catch {
        return [];
      }
    },
    [lang]
  );

  const fetchTmdbDetails = useCallback(
    async (item: CatalogItem): Promise<CatalogItem> => {
      if (!item.tmdbNumericId) return item;
      try {
        const res = await fetch(`/api/tmdb/details/${item.contentType}/${item.tmdbNumericId}?lang=${lang}`);
        if (!res.ok) return item;
        const patch = (await res.json()) as Partial<CatalogItem>;
        const mergedGenres = Array.from(
          new Set([...(item.genres ?? []), ...(patch.genres ?? [])])
        );
        return {
          ...item,
          runtimeMinutes: patch.runtimeMinutes ?? item.runtimeMinutes,
          seasonsCount: patch.seasonsCount ?? item.seasonsCount,
          director: patch.director ?? item.director,
          writers: patch.writers && patch.writers.length > 0 ? patch.writers : item.writers,
          cast: patch.cast && patch.cast.length > 0 ? patch.cast : item.cast,
          youtubeKey: patch.youtubeKey ?? item.youtubeKey ?? null,
          category: item.category || patch.category || 'Action',
          genres: mergedGenres.length > 0 ? mergedGenres : undefined,
          genreIds: patch.genreIds && patch.genreIds.length > 0 ? patch.genreIds : item.genreIds,
          originalLanguage: patch.originalLanguage ?? item.originalLanguage,
          adult: patch.adult ?? item.adult,
          similarItems:
            patch.similarItems && patch.similarItems.length > 0
              ? patch.similarItems
              : item.similarItems,
        };
      } catch {
        return item;
      }
    },
    [lang]
  );

  const resolveWatchSources = useCallback(
    async (params: {
      tmdbNumericId?: number | null;
      contentType?: 'movie' | 'tv' | null;
      season?: number | null;
      episode?: number | null;
      title?: string;
      category?: string;
      youtubeKey?: string | null;
      sampleStreamUrl?: string;
    }): Promise<ResolvedSourceOption[]> => {
      try {
        const qs = new URLSearchParams();
        if (params.tmdbNumericId) qs.set('tmdbId', String(params.tmdbNumericId));
        if (params.contentType) qs.set('type', params.contentType);
        if (params.season) qs.set('season', String(params.season));
        if (params.episode) qs.set('episode', String(params.episode));
        if (params.title) qs.set('title', params.title);
        if (params.category) qs.set('category', params.category);
        if (params.youtubeKey) qs.set('youtubeKey', params.youtubeKey);
        if (params.sampleStreamUrl) qs.set('sampleStreamUrl', params.sampleStreamUrl);
        qs.set('lang', lang);

        const res = await fetch(`/api/sources/resolve?${qs.toString()}`);
        if (res.ok) {
          const json = (await res.json()) as { sources?: ResolvedSourceOption[] };
          if (Array.isArray(json.sources) && json.sources.length > 0) {
            return json.sources;
          }
        }
      } catch {
        // Fallback below guarantees sources are always selectable even if /api/sources/resolve fails
      }

      const tmdbId = params.tmdbNumericId && params.tmdbNumericId > 0 ? params.tmdbNumericId : null;
      const mediaType = params.contentType === 'tv' ? 'tv' : 'movie';
      const season = params.season && params.season > 0 ? params.season : 1;
      const episode = params.episode && params.episode > 0 ? params.episode : 1;
      const sampleUrl = params.sampleStreamUrl || SAMPLE_STREAMS.sintelHd;

      if (!tmdbId) {
        const fallback: ResolvedSourceOption[] = [
          {
            id: 'direct',
            label: 'PopcornPlay MP4 (Lecteur Natif · Contrôle Hôte)',
            shortLabel: 'PopcornPlay MP4',
            sourceType: 'stream_url',
            url: sampleUrl,
            hostControl: 'full',
            quality: '1080p MP4',
            note: 'Lecteur HTML5 PopcornPlay · Contrôle Hôte complet',
            languageCategory: 'multi',
            languageLabel: 'Multilingue (FR / EN / ES)',
          },
        ];
        if (params.youtubeKey) {
          fallback.push({
            id: 'youtube',
            label: 'YouTube Sync (Contrôle Hôte API)',
            shortLabel: 'YouTube Sync',
            sourceType: 'embed_url',
            url: `https://www.youtube.com/embed/${encodeURIComponent(params.youtubeKey)}?autoplay=1&enablejsapi=1&rel=0&playsinline=1`,
            hostControl: 'youtube',
            quality: '1080p',
            note: 'Play/Pause/Timeline pilotés par l’hôte',
            languageCategory: 'multi',
            languageLabel: 'Multilingue · Bande-annonce',
          });
        }
        return fallback;
      }

      const cineflixUrl =
        mediaType === 'tv'
          ? `https://cineflix.click/embed/tv/${tmdbId}/${season}/${episode}?lang=fr&audio=fr&sub=fr&logo=0&title=0&color=6C151E&episodes=1&autoskip=1`
          : `https://cineflix.click/embed/movie/${tmdbId}?lang=fr&audio=fr&sub=fr&logo=0&title=0&color=6C151E&autoskip=1`;

      const fallbackList: ResolvedSourceOption[] = [
        {
          id: 'direct',
          label: 'PopcornPlay MP4 (Video.js · AutoFlix)',
          shortLabel: 'PopcornPlay MP4',
          sourceType: 'stream_url',
          url: 'autoflix://pending',
          hostControl: 'full',
          quality: '1080p HD',
          note: 'Lecteur Video.js HTML5 · Movix / French-Stream / Coflix & contrôle Hôte',
          languageCategory: 'multi',
          languageLabel: 'Français & VO · Video.js / AutoFlix',
        },
        {
          id: 'freeflix',
          label: 'PopcornPlay Premium (FreeFlix · Multi + OpenSubtitles)',
          shortLabel: 'PopcornPlay Premium',
          sourceType: 'stream_url',
          url: 'freeflix://pending',
          hostControl: 'full',
          quality: '1080p MULTI',
          note: 'FreeFlix · 1080p multi-audio + sous-titres OpenSubtitles & contrôle Hôte',
          languageCategory: 'multi',
          languageLabel: 'MULTI (FR / EN) · FreeFlix',
        },
        {
          id: 'frembed',
          label: 'Frembed VF / VOSTFR (Catalogue Français)',
          shortLabel: 'Frembed VF',
          sourceType: 'embed_url',
          url:
            mediaType === 'tv'
              ? `https://frembed.cv/embed/serie/${tmdbId}?sa=${season}&epi=${episode}`
              : `https://frembed.cv/embed/movie/${tmdbId}`,
          hostControl: 'embed',
          quality: '1080p VF',
          note: 'Domaine direct frembed.cv · Serveurs VF & VOSTFR',
          languageCategory: 'fr',
          languageLabel: 'Français (VF / VOSTFR)',
        },
        {
          id: 'cineflix',
          label: 'CineFlix FR (25 Serveurs · Sous-titres FR)',
          shortLabel: 'CineFlix FR',
          sourceType: 'embed_url',
          url: cineflixUrl,
          hostControl: 'full',
          quality: '1080p / 4K',
          note: '25 serveurs auto · Menus FR, sous-titres FR & synchro Hôte',
          languageCategory: 'fr',
          languageLabel: 'Français (Interface & Sous-titres FR)',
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
          note: 'Serveurs internationaux haute disponibilité',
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
          note: 'Lecteur direct VidSrc · English HD',
          languageCategory: 'en',
          languageLabel: 'English HD',
        },
      ];

      if (params.youtubeKey) {
        fallbackList.push({
          id: 'youtube',
          label: 'YouTube Sync (Contrôle Hôte API)',
          shortLabel: 'YouTube Sync',
          sourceType: 'embed_url',
          url: `https://www.youtube.com/embed/${encodeURIComponent(params.youtubeKey)}?autoplay=1&enablejsapi=1&rel=0&playsinline=1`,
          hostControl: 'youtube',
          quality: '1080p',
          note: 'Play/Pause/Timeline pilotés par l’hôte',
          languageCategory: 'multi',
          languageLabel: 'Multilingue · Bande-annonce',
        });
      }

      return fallbackList;
    },
    [lang]
  );

  return (
    <PopcornContext.Provider
      value={{
        authReady,
        authAuthenticated: Boolean(authUser),
        authLoading,
        authError,
        profile,
        lang,
        t: getCopy(lang),
        rooms,
        roomsLoading,
        roomsError,
        retryLoadRooms,
        catalog,
        watchlistIds,
        myListItems,
        continueWatching,
        mediaFiles,
        joinRequests,
        requestedRoomIds,
        activeTab,
        activeRoomCode,
        searchQuery,
        homeFilter,
        selectedPlatform,
        defaultVisibility,
        defaultMicOn,
        preferredSource,
        backgroundTheme,
        customBackgroundUrl,
        preferredPlatform,
        preferredAudioLang,
        preferredQuality,
        autoplayNext,
        isAdmin,
        effectivePlan,
        canUseLiveBg,
        canUse3DChars,
        livePreviewRemainingSec,
        isLivePreviewActive,
        paymentConfig,
        paymentRequests,
        promoCodes,
        friends,
        incomingFriendRequests,
        outgoingFriendRequests,
        roomInvites,
        savedCodeRooms,
        preselectedFriendUids,
        appNotices,
        activeToast,
        hostGrace,
        pendingResumePrefs,
        savePaymentConfig,
        submitPaymentRequest,
        reviewPaymentRequest,
        createPromoCode,
        deletePromoCode,
        redeemPromoCode,
        schedulePremiere,
        startScheduledRoom,
        setActiveTab,
        setSearchQuery,
        setHomeFilter,
        setSelectedPlatform,
        setDefaultVisibility,
        setDefaultMicOn,
        setPreferredSource,
        setBackgroundTheme,
        setCustomBackgroundUrl,
        setPreferredPlatform,
        setPreferredAudioLang,
        setPreferredQuality,
        setAutoplayNext,
        sendFriendRequest,
        searchUsersByUsername,
        respondFriendRequest,
        removeFriend,
        inviteFriendToRoom,
        respondRoomInvite,
        setPreselectedFriendUids,
        openCreateRoomWithFriends,
        pushAppNotice,
        dismissAppNotice,
        dismissActiveToast,
        startHostGrace,
        clearHostGrace,
        consumeResumePrefs,
        resumeWatching,
        openRoom,
        exitRoom,
        setLang,
        signInWithGoogle,
        clearAuthError,
        signOut,
        updateProfile,
        setPlan,
        createRoom,
        lookupRoomByCode,
        saveCodeRoom,
        removeSavedCodeRoom,
        joinRoom,
        requestPrivateAccess,
        respondJoinRequest,
        leaveRoom,
        endRoom,
        deleteRoom,
        clearEndedRooms,
        removeContinueWatchingItem,
        clearContinueWatching,
        setRoomCapacity,
        updateRoomSource,
        updatePlayback,
        toggleMic,
        hostMuteMember,
        hostMuteAll,
        toggleCohost,
        kickMember,
        moveSeat,
        toggleWatchlist,
        buildShareListUrl,
        scheduleSequel,
        addMediaFile,
        deleteMediaFile,
        updateWatchProgress,
        submitReport,
        searchTmdbCatalog,
        fetchTmdbDetails,
        resolveWatchSources,
      }}
    >
      {children}
    </PopcornContext.Provider>
  );
}

export function usePopcorn() {
  const ctx = useContext(PopcornContext);
  if (!ctx) throw new Error('usePopcorn must be used within PopcornProvider');
  return ctx;
}

export type { AudioMode };
