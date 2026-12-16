import React, { useState } from 'react';
import { resolveCharacterByAvatarUrl } from '../data/characters';

interface CharacterAvatarProps {
  avatarUrl: string | null | undefined;
  displayName: string;
  size?: number;
  className?: string;
}

export function CharacterAvatar({
  avatarUrl,
  displayName,
  size = 40,
  className = '',
}: CharacterAvatarProps) {
  const [failed, setFailed] = useState(false);
  const char = resolveCharacterByAvatarUrl(avatarUrl);
  const resolvedSrc =
    char?.thumbUrl ??
    (avatarUrl && /^https?:\/\//i.test(avatarUrl) ? avatarUrl : null);

  if (resolvedSrc && !failed) {
    return (
      <img
        src={resolvedSrc}
        alt={char?.name ?? displayName}
        width={size}
        height={size}
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover bg-[#18131A] shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.42)) }}
      className={`rounded-full bg-[#6C151E] text-[#F5DABF] font-bold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {(displayName || '?').slice(0, 1).toUpperCase()}
    </div>
  );
}
