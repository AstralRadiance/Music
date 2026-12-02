import React, { useEffect, useState } from 'react';
import { getUserConstellationColor } from '../utils/galaxyArt';

interface UserAvatarProps {
  username: string;
  avatarUrl?: string | null;
  sizeClass?: string;
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  username,
  avatarUrl,
  sizeClass = 'h-7 w-7 text-xs',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const colors = getUserConstellationColor(username || 'stargazer');
  const initial = (username || '?').replace(/^@+/, '').slice(0, 1).toUpperCase() || '?';

  if (avatarUrl && !imgFailed) {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#120c2e] ring-1 ring-purple-300/40 shadow-inner ${sizeClass} ${className}`}
      >
        <img
          src={avatarUrl}
          alt={`@${username} profile picture`}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-inner ${sizeClass} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${colors.from}, ${colors.to})`,
      }}
    >
      {initial}
    </span>
  );
};
