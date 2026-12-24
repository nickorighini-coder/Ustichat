import { Plus } from 'lucide-react';
import type { AuthUser, PublicUser, StoryItem } from '../types/ustichat';
import { Avatar } from './Avatar';

interface StoryGroup {
  author: PublicUser;
  stories: StoryItem[];
  hasUnseen: boolean;
}

interface StoriesRailProps {
  me: AuthUser;
  groups: StoryGroup[];
  myStories: StoryItem[];
  onlineUserIds: Set<string>;
  onCreateStory: () => void;
  onOpenAuthorStories: (authorId: string) => void;
}

export function StoriesRail({
  me,
  groups,
  myStories,
  onlineUserIds,
  onCreateStory,
  onOpenAuthorStories,
}: StoriesRailProps) {
  const hasMyStories = myStories.length > 0;

  return (
    <section
      aria-label="Storie di 24 ore"
      className="no-scrollbar flex items-center gap-3 overflow-x-auto px-4 py-3"
    >
      {/* My story slot */}
      <div className="flex w-[64px] shrink-0 flex-col items-center gap-1.5">
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              hasMyStories ? onOpenAuthorStories(me.id) : onCreateStory()
            }
            aria-label={hasMyStories ? 'Guarda le tue storie' : 'Aggiungi una storia'}
            className="block rounded-full transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0066FF]"
          >
            <Avatar
              name={me.displayName}
              src={me.avatarUrl}
              color={me.accentColor}
              size="lg"
              storyRing={hasMyStories ? 'unseen' : null}
            />
          </button>

          <button
            type="button"
            onClick={onCreateStory}
            aria-label="Nuova storia"
            title="Pubblica nuova storia"
            className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#0066FF] text-white ring-2 ring-white transition-transform hover:scale-105 active:scale-95 dark:ring-[#0E1219]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.75} />
          </button>
        </div>
        <span className="max-w-full truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
          La tua storia
        </span>
      </div>

      {/* Friends' stories */}
      {groups.map((group) => (
        <button
          key={group.author.id}
          type="button"
          onClick={() => onOpenAuthorStories(group.author.id)}
          className="flex w-[64px] shrink-0 flex-col items-center gap-1.5 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0066FF]"
        >
          <Avatar
            name={group.author.displayName}
            src={group.author.avatarUrl}
            color={group.author.accentColor}
            size="lg"
            storyRing={group.hasUnseen ? 'unseen' : 'seen'}
            isOnline={onlineUserIds.has(group.author.id)}
          />
          <span
            className={`max-w-full truncate text-[11px] ${
              group.hasUnseen
                ? 'font-semibold text-slate-900 dark:text-white'
                : 'font-medium text-slate-500 dark:text-slate-400'
            }`}
          >
            {group.author.displayName.split(' ')[0]}
          </span>
        </button>
      ))}
    </section>
  );
}
