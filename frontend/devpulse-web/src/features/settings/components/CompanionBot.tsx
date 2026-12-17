import { cn } from '@/utils/cn';
import { getBotAvatar, type BotAvatar } from '../lib/bot-avatars';

export type CompanionBotSize = 'sm' | 'md' | 'card' | 'lg' | 'xl';

export interface CompanionBotProps {
  botId?: string | null;
  size?: CompanionBotSize;
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<CompanionBotSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  card: 'h-20 w-20',
  lg: 'h-16 w-16',
  xl: 'h-28 w-28',
};

/**
 * Living companion bot. Renders the real transparent PNG from the 10-bot
 * evolution vault inside a GPU-animated wrapper (breathing float + periodic
 * glance, hover lift, theme-aware drop shadow). Motion pauses immediately when
 * Settings → Appearance → Motion Effects is off.
 */
export function CompanionBot({
  botId,
  size = 'md',
  className,
  alt,
}: CompanionBotProps) {
  const bot: BotAvatar = getBotAvatar(botId);
  const label = alt ?? bot.name;

  return (
    <span
      className={cn(
        'companion-bot inline-flex shrink-0 items-center justify-center',
        SIZE_CLASSES[size],
        className,
      )}
    >
      <span className="companion-bot-float inline-flex h-full w-full items-center justify-center">
        <img
          src={bot.src}
          alt={label}
          width={512}
          height={512}
          draggable={false}
          loading="lazy"
          className="companion-bot-image h-full w-full select-none object-contain"
        />
      </span>
    </span>
  );
}
