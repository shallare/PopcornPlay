import type { Room, RoomVisibility } from '../types';

export interface SavedRoomLike {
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
  addedAt: number;
}

export function extractRoomCode(rawInput: string): string {
  const cleaned = rawInput.trim();
  const match = cleaned.match(/[?&]room=([A-Za-z0-9-]{4,20})|\/c\/([A-Za-z0-9-]{4,20})/);
  const extracted = match ? (match[1] || match[2]) : cleaned;
  return extracted.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function isHostGraceExpired(deadlineAt: number, now: number = Date.now()): boolean {
  return now >= deadlineAt;
}

export function isRoomVisibleInNotifications(
  room: Pick<Room, 'id' | 'status' | 'host_id' | 'members'>,
  userId: string,
  friendUids: Iterable<string>,
  savedRoomIds: Iterable<string>
): boolean {
  if (room.status !== 'scheduled') return false;
  if (room.host_id === userId) return true;
  if (room.members.some((m) => m.user_id === userId)) return true;
  const friendSet = friendUids instanceof Set ? friendUids : new Set(friendUids);
  if (friendSet.has(room.host_id)) return true;
  const savedSet = savedRoomIds instanceof Set ? savedRoomIds : new Set(savedRoomIds);
  return savedSet.has(room.id);
}

export function mergeLiveAndSavedRooms(
  rooms: Room[],
  savedCodeRooms: SavedRoomLike[]
): Room[] {
  const base = rooms.filter((r) => r.status === 'live');
  const seenIds = new Set(base.map((r) => r.id));
  const seenCodes = new Set(base.map((r) => r.code.toUpperCase()));
  const extras: Room[] = [];
  for (const s of savedCodeRooms) {
    if (s.status !== 'live') continue;
    const upperCode = s.code.toUpperCase();
    if (seenIds.has(s.roomId) || seenCodes.has(upperCode)) continue;
    const ts = s.addedAt || Date.now();
    const iso = new Date(ts).toISOString();
    extras.push({
      id: s.roomId,
      code: upperCode,
      host_id: s.hostId,
      host_username: s.hostUsername || 'hôte',
      host_display_name: s.hostUsername || 'Hôte',
      title: s.title || `Salle ${upperCode}`,
      category: s.category || 'Salle',
      season: null,
      episode: null,
      visibility: s.visibility,
      status: 'live',
      capacity: s.capacity || 2,
      source_type: 'stream_url',
      source_url: '',
      poster_url: s.posterUrl ?? null,
      playback_state: { status: 'paused', position: 0, duration: 0, updatedAt: ts },
      started_at: iso,
      created_at: iso,
      members: [],
    });
  }
  return [...extras, ...base];
}
