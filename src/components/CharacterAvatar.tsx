import React, { useEffect, useState } from 'react';
import { resolveCharacterByAvatarUrl } from '../data/characters';

interface CharacterAvatarProps {
  avatarUrl?: string | null;
  displayName: string;
  size?: number;
  className?: string;
}

export function CharacterAvatar({
  avatarUrl,
  displayName,
  size = 28,
  className = '',
}: CharacterAvatarProps) {
  const preset = resolveCharacterByAvatarUrl(avatarUrl);
  const resolvedSrc = preset?.avatarUrl ?? (avatarUrl && !avatarUrl.endsWith('.svg') ? avatarUrl : null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  if (resolvedSrc && !imgFailed) {
    return (
      <img
        src={resolvedSrc}
        alt={preset?.name ?? displayName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover shrink-0 bg-[#140B0D] ${className}`}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.42)) }}
      className={`rounded-full bg-gradient-to-br from-[#8B1A26] to-[#4A0B12] text-[#F5DABF] font-display font-bold flex items-center justify-center shrink-0 ${className}`}
    >
      {displayName.slice(0, 1).toUpperCase()}
    </div>
  );
}
