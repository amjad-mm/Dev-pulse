import { cn } from '@/utils/cn';
import {
  getDefaultVoxelAvatar,
  getVoxelPixelRects,
  parseVoxelAvatar,
  VOXEL_GRID_SIZE,
  type VoxelAvatarDefinition,
} from '../lib/voxel-avatars';

export interface VoxelAvatarProps {
  /** Either a full `voxel:<id>` value, legacy id/path, or a definition. */
  source: string | VoxelAvatarDefinition | null | undefined;
  /** Accessible label. Falls back to the avatar name. */
  label?: string;
  className?: string;
  /** Disable the mount scale-in (used in dense strips). */
  animate?: boolean;
}

/**
 * Renders one of the twenty pixel-art developers as a crisp 16 × 16 SVG
 * matrix of integer 1 × 1 rects. Zero Béziers, zero bitmaps — every edge is
 * snapped by `shape-rendering="crispEdges"`.
 */
export function VoxelAvatar({
  source,
  label,
  className,
  animate = true,
}: VoxelAvatarProps) {
  const parsed =
    typeof source === 'string' || source == null
      ? parseVoxelAvatar(source)
      : source;
  const avatar = parsed ?? getDefaultVoxelAvatar();
  const rects = getVoxelPixelRects(avatar);

  return (
    <span
      className={cn(
        'relative block aspect-square h-full w-full overflow-hidden bg-light-surface-subtle',
        className,
      )}
    >
      <svg
        viewBox={`0 0 ${VOXEL_GRID_SIZE} ${VOXEL_GRID_SIZE}`}
        shapeRendering="crispEdges"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={label ?? avatar.name}
        data-voxel-avatar={avatar.id}
        className={cn(
          'block h-full w-full select-none',
          animate && 'dp-avatar-scale-in',
        )}
      >
        <rect
          x="0"
          y="0"
          width={VOXEL_GRID_SIZE}
          height={VOXEL_GRID_SIZE}
          fill="var(--color-light-surface-subtle)"
        />
        {rects.map((rect) => (
          <rect
            key={`${rect.x}-${rect.y}`}
            x={rect.x}
            y={rect.y}
            width="1"
            height="1"
            fill={rect.color}
          />
        ))}
      </svg>
    </span>
  );
}
