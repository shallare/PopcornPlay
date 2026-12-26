import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractRoomCode,
  formatCountdown,
  isHostGraceExpired,
  isRoomVisibleInNotifications,
  mergeLiveAndSavedRooms,
  type SavedRoomLike,
} from '../src/lib/roomHelpers.js';
import type { Room } from '../src/types.js';

function makeRoom(overrides: Partial<Room> = {}): Room {
  return {
    id: 'r1',
    code: 'ABC123',
    host_id: 'host-1',
    host_username: 'alice',
    host_display_name: 'Alice',
    title: 'Film du soir',
    category: 'Cinéma',
    season: null,
    episode: null,
    visibility: 'public',
    status: 'live',
    capacity: 4,
    source_type: 'stream_url',
    source_url: '',
    poster_url: null,
    playback_state: { status: 'paused', position: 0, duration: 0, updatedAt: 1000 },
    started_at: '2026-01-01T00:00:00.000Z',
    created_at: '2026-01-01T00:00:00.000Z',
    members: [],
    ...overrides,
  };
}

test('extractRoomCode handles raw codes, query strings, and /c/ URLs', () => {
  assert.equal(extractRoomCode('ab-12-cd'), 'AB12CD');
  assert.equal(extractRoomCode('https://www.popcornplay.fun/?room=pop-99'), 'POP99');
  assert.equal(extractRoomCode('https://www.popcornplay.fun/c/cine42'), 'CINE42');
  assert.equal(extractRoomCode('  xy 78  '), 'XY78');
});

test('formatCountdown formats minutes and zero-padded seconds and clamps negatives', () => {
  assert.equal(formatCountdown(180), '3:00');
  assert.equal(formatCountdown(65), '1:05');
  assert.equal(formatCountdown(9.9), '0:09');
  assert.equal(formatCountdown(-12), '0:00');
});

test('isHostGraceExpired triggers only at or after deadline', () => {
  assert.equal(isHostGraceExpired(5000, 4999), false);
  assert.equal(isHostGraceExpired(5000, 5000), true);
  assert.equal(isHostGraceExpired(5000, 5001), true);
});

test('isRoomVisibleInNotifications shows only relevant scheduled rooms', () => {
  const scheduled = makeRoom({ id: 's1', status: 'scheduled', host_id: 'other' });
  const live = makeRoom({ id: 'l1', status: 'live', host_id: 'me' });

  assert.equal(isRoomVisibleInNotifications(live, 'me', [], []), false);
  assert.equal(
    isRoomVisibleInNotifications(makeRoom({ status: 'scheduled', host_id: 'me' }), 'me', [], []),
    true
  );
  assert.equal(
    isRoomVisibleInNotifications(
      makeRoom({
        status: 'scheduled',
        host_id: 'other',
        members: [{ user_id: 'me' } as Room['members'][number]],
      }),
      'me',
      [],
      []
    ),
    true
  );
  assert.equal(isRoomVisibleInNotifications(scheduled, 'me', ['other'], []), true);
  assert.equal(isRoomVisibleInNotifications(scheduled, 'me', [], ['s1']), true);
  assert.equal(isRoomVisibleInNotifications(scheduled, 'me', ['stranger'], ['other-id']), false);
});

test('mergeLiveAndSavedRooms merges live saved rooms without duplicates or ended rooms', () => {
  const rooms: Room[] = [
    makeRoom({ id: 'r1', code: 'LIVE01', status: 'live' }),
    makeRoom({ id: 'r2', code: 'END01', status: 'ended' }),
  ];
  const saved: SavedRoomLike[] = [
    {
      roomId: 'r1',
      code: 'live01',
      title: 'Duplicate by id',
      hostId: 'h1',
      visibility: 'private',
      status: 'live',
      capacity: 2,
      addedAt: 1000,
    },
    {
      roomId: 'r3',
      code: 'LIVE01',
      title: 'Duplicate by code',
      hostId: 'h2',
      visibility: 'private',
      status: 'live',
      capacity: 2,
      addedAt: 1000,
    },
    {
      roomId: 'r4',
      code: 'OLD99',
      title: 'Ended saved',
      hostId: 'h2',
      visibility: 'private',
      status: 'ended',
      capacity: 2,
      addedAt: 1000,
    },
    {
      roomId: 'r5',
      code: 'priv77',
      title: 'Salle privée',
      hostId: 'h3',
      hostUsername: 'bob',
      visibility: 'private',
      status: 'live',
      capacity: 6,
      category: 'Anime',
      addedAt: 2000,
    },
  ];

  const merged = mergeLiveAndSavedRooms(rooms, saved);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'r5');
  assert.equal(merged[0].code, 'PRIV77');
  assert.equal(merged[0].host_display_name, 'bob');
  assert.deepEqual(merged[0].playback_state, {
    status: 'paused',
    position: 0,
    duration: 0,
    updatedAt: 2000,
  });
  assert.equal(merged[1].id, 'r1');
});
