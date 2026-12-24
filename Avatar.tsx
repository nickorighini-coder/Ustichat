import { useState } from 'react';
import { getInitials } from '../lib/ui';

interface AvatarProps {
  name: string;
  src: string | null;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  isOnline?: boolean;
  storyRing?: 'unseen' | 'seen' | null;
}

const SIZE_MAP: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-16 w-16 text-lg',
  '2xl': 'h-24 w-24 text-2xl',
};

const DOT_MAP: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-2 w-2 border-[1.5px]',
  sm: 'h-2.5 w-2.5 border-2',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-[2.5px]',
  '2xl': 'h-5 w-5 border-[3px]',
};

export function Avatar({
  name,
  src,
  color,
  size = 'md',
  isOnline,
  storyRing = null,
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const showImg = Boolean(src) && !failed;

  const core = showImg ? (
    <img
      src={src!}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full rounded-full object-cover"
    />
  ) : (
    <div
      style={{ backgroundColor: color }}
      className="flex h-full w-full items-center justify-center rounded-full font-display font-bold text-white select-none"
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );

  return (
    <div className={`relative shrink-0 ${SIZE_MAP[size]}`}>
      {storyRing ? (
        <div
          className={`h-full w-full rounded-full p-[2.5px] ${
            storyRing === 'unseen'
              ? 'story-ring-unseen'
              : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <div className="h-full w-full overflow-hidden rounded-full bg-white p-[2px] dark:bg-[#090C12]">
            {core}
          </div>
        </div>
      ) : (
        <div className="h-full w-full overflow-hidden rounded-full ring-1 ring-slate-200/80 dark:ring-slate-700/80">
          {core}
        </div>
      )}

      {isOnline ? (
        <span
          title="Online"
          className={`absolute right-0 bottom-0 rounded-full bg-emerald-500 border-white dark:border-[#090C12] ${DOT_MAP[size]}`}
        />
      ) : null}
    </div>
  );
}
