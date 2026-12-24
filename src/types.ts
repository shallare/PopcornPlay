export type PlanTier = 'free' | 'premium' | 'loge' | 'creator' | 'studio' | 'vvip';
export type RoomVisibility = 'public' | 'private';
export type RoomStatus = 'scheduled' | 'live' | 'ended';
export type SourceType = 'upload' | 'stream_url' | 'embed_url';
export type SourceProvider =
  | 'direct'
  | 'freeflix'
  | 'animesama'
  | 'popcorn_hd'
  | 'frembed'
  | 'cineflix'
  | 'vidlink'
  | 'vidfast'
  | 'cineby'
  | 'vidsrc'
  | 'vidprime'
  | 'nontongo'
  | 'vidjoy'
  | 'smashystream'
  | 'youtube'
  | 'custom_stream'
  | 'custom_embed'
  | 'upload';

export type SourceLanguageCategory = 'fr' | 'en' | 'multi' | 'other';

export interface SourceQualityOption {
  label: string;
  url: string;
}

export interface SourceAudioOption {
  code: string;
  label: string;
}

export interface SourceSubtitleTrack {
  lang: string;
  label: string;
  src: string;
}

export interface ResolvedSourceOption {
  id: SourceProvider;
  label: string;
  shortLabel: string;
  sourceType: SourceType;
  url: string;
  hostControl: 'full' | 'youtube' | 'embed';
  quality: string;
  note: string;
  languageCategory: SourceLanguageCategory;
  languageLabel: string;
  qualities?: SourceQualityOption[];
  audioLanguages?: SourceAudioOption[];
  subtitleTracks?: SourceSubtitleTrack[];
}

export interface FriendItem {
  id: string;
  uid: string;
  friendshipId?: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  characterId?: string;
  status: 'online' | 'in_room' | 'offline';
  roomTitle?: string;
  roomCode?: string;
  lastSeen?: number;
  addedAt: string;
}

export interface PublicProfile {
  uid: string;
  username: string;
  usernameLower: string;
  displayName: string;
  avatarUrl: string | null;
  plan: PlanTier;
  online: boolean;
  currentRoomCode: string | null;
  currentRoomTitle: string | null;
  lastSeen: number;
}

export interface FriendRequestItem {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  fromAvatarUrl: string | null;
  toUid: string;
  toUsername: string;
  toDisplayName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface RoomInviteItem {
  id: string;
  roomId: string;
  roomCode: string;
  roomTitle: string;
  visibility: RoomVisibility;
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  toUid: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export type MemberRole = 'host' | 'cohost' | 'viewer';
export type MemberStatus = 'seated' | 'waiting' | 'left' | 'kicked';
export type AudioMode = 'all' | 'users' | 'none';
export type LanguageCode = 'fr' | 'en';

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  plan: PlanTier;
  pass_expires_at?: number | null;
  owned_packs?: string[];
  country: string;
  created_at: string;
  is_admin?: boolean;
}

export type PaymentMethodId =
  | 'wave'
  | 'orange_money'
  | 'mtn_momo'
  | 'moov_money'
  | 'whatsapp'
  | 'promo_code';

export type PaymentItemType = 'subscription' | 'pass_24h' | 'pack' | 'promo_code';
export type BillingCycle = 'monthly' | 'annual' | 'lifetime' | 'once';

export interface PaymentConfig {
  waveNumber: string;
  waveLink: string;
  orangeMoneyNumber: string;
  mtnMomoNumber: string;
  moovMoneyNumber: string;
  whatsappNumber: string;
  instructions: string;
  updatedAt?: string;
}

export interface PaymentRequestItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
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
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface PromoCodeItem {
  code: string;
  plan: PlanTier;
  itemType: 'subscription' | 'pass_24h';
  durationDays: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  note: string;
  createdAt: string;
}

export interface RoomQueueItem {
  id: string;
  roomId: string;
  title: string;
  contentType: 'movie' | 'tv';
  season: number | null;
  episode: number | null;
  posterUrl: string | null;
  tmdbNumericId: number | null;
  addedByUid: string;
  addedByName: string;
  voterUids: string[];
  createdAt: string;
}

export interface RoomMember {
  room_id: string;
  user_id: string;
  role: MemberRole;
  status: MemberStatus;
  seat_index: number | null;
  mic_enabled: boolean;
  mic_muted_by_host: boolean;
  profile: {
    username: string;
    display_name: string;
    avatar_url: string | null;
    plan: PlanTier;
  };
}

export interface PlaybackState {
  status: 'playing' | 'paused';
  position: number;
  duration: number;
  updatedAt: number;
}

export interface Room {
  id: string;
  code: string;
  host_id: string;
  host_username: string;
  host_display_name: string;
  title: string;
  category: string;
  season: number | null;
  episode: number | null;
  visibility: RoomVisibility;
  status: RoomStatus;
  capacity: number;
  source_type: SourceType;
  source_provider?: SourceProvider;
  source_url: string;
  poster_url: string | null;
  tmdb_id?: string | null;
  tmdb_numeric_id?: number | null;
  youtube_key?: string | null;
  content_type?: 'movie' | 'tv' | null;
  playback_state: PlaybackState;
  scheduled_at?: string | null;
  started_at: string;
  created_at: string;
  members: RoomMember[];
}

export interface JoinRequest {
  id: string;
  room_id: string;
  user_id: string;
  username: string;
  display_name: string;
  message?: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
}

export type StreamingPlatform =
  | 'Netflix'
  | 'Prime Video'
  | 'Disney+'
  | 'Apple TV+'
  | 'Max'
  | 'Crunchyroll'
  | 'Canal+';

export interface CatalogItem {
  id: string;
  tmdbNumericId?: number;
  contentType: 'movie' | 'tv';
  title: string;
  overview: string;
  posterUrl: string;
  backdropUrl: string;
  releaseYear: number;
  rating: number;
  category: string;
  genres?: string[];
  genreIds?: number[];
  originalLanguage?: string;
  originCountry?: string[];
  adult?: boolean;
  platform?: StreamingPlatform;
  runtimeMinutes: number;
  seasonsCount?: number;
  director: string;
  writers?: string[];
  cast: string[];
  sampleStreamUrl: string;
  youtubeKey?: string | null;
  accentColor: string;
  similarItems?: CatalogItem[];
}

export interface ContinueWatchingItem {
  id: string;
  catalogId: string;
  tmdbNumericId?: number | null;
  youtubeKey?: string | null;
  roomCode?: string;
  title: string;
  contentType: 'movie' | 'tv';
  season: number | null;
  episode: number | null;
  posterUrl: string;
  position: number;
  duration: number;
  progressRatio: number;
  watchedAt: string;
  completed: boolean;
  category?: string;
  visibility?: RoomVisibility;
  capacity?: number;
  sourceType?: SourceType;
  sourceProvider?: SourceProvider;
  sourceUrl?: string;
  audioMode?: AudioMode;
  videoMuted?: boolean;
  micEnabled?: boolean;
}

export interface MediaFileItem {
  id: string;
  originalName: string;
  sizeBytes: number;
  objectUrl: string;
  createdAt: string;
}

export interface ReactionBurst {
  id: string;
  type: ReactionType;
  userId: string;
  userName: string;
  createdAt: number;
}

export type ReactionType =
  | 'popcorn'
  | 'heart'
  | 'laugh'
  | 'clap'
  | 'fire'
  | 'wow'
  | 'sparkles'
  | 'bee'
  | 'clapper';
