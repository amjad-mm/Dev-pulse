import { IllustrationDefs } from './IllustrationDefs';
import { Reindeer } from './Reindeer';
import { SantaClaus, SantaReinsArm } from './SantaClaus';
import {
  SleighFarShell,
  SleighGifts,
  SleighNearShell,
  SleighUndercarriage,
} from './SleighBody';

interface StarProps {
  x: number;
  y: number;
  size: number;
  opacity?: number;
}

function Star({ x, y, size, opacity = 0.9 }: StarProps) {
  const s = size;
  const q = size * 0.16;
  return (
    <path
      d={`M ${x} ${y - s} Q ${x + q} ${y - q} ${x + s} ${y} Q ${x + q} ${y + q} ${x} ${y + s} Q ${x - q} ${y + q} ${x - s} ${y} Q ${x - q} ${y - q} ${x} ${y - s} Z`}
      fill="#ffe9b0"
      opacity={opacity}
    />
  );
}

/**
 * Complete 640 x 280 transparent sleigh scene: two-reindeer team, polished
 * brass runners, lacquered crimson shell, gifts and Santa at the reins.
 *
 * Paint order keeps depths honest: the far reindeer and its rein sit behind
 * the lead reindeer, the lead rein is in front of its shoulder, and Santa's
 * arm is drawn last, over the near side of the sleigh.
 */
export function SleighIllustration() {
  return (
    <svg
      viewBox="0 0 640 280"
      className="ci-sleigh-svg h-full w-full overflow-visible"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <IllustrationDefs />

      {/* Far companion reindeer, slightly subdued for depth */}
      <g className="ci-reindeer ci-reindeer--far" transform="translate(365 156) rotate(-3) scale(0.8)">
        <g className="ci-reindeer-bob">
          <Reindeer />
        </g>
      </g>

      {/* Far rein running behind the lead reindeer */}
      <g className="ci-reins ci-reins--far" fill="none" strokeLinecap="round">
        <path
          className="ci-rein ci-rein--far"
          d="M 247 126 C 294 138 350 142 398.4 135.8"
          stroke="#4d2a11"
          strokeWidth="3"
          opacity="0.95"
        />
        <path
          className="ci-rein ci-rein--far"
          d="M 247 125.2 C 294 137.2 350 141.2 398.4 135"
          stroke="#efc678"
          strokeWidth="1.15"
          opacity="0.88"
        />
      </g>

      {/* Lead reindeer with the glowing red nose */}
      <g className="ci-reindeer ci-reindeer--lead" transform="translate(523 139) rotate(-5) scale(0.93)">
        <g className="ci-reindeer-bob">
          <Reindeer lead />
        </g>
      </g>

      {/* Lead rein running over the neck towards the collar ring */}
      <g className="ci-reins ci-reins--lead" fill="none" strokeLinecap="round">
        <path
          className="ci-rein ci-rein--lead"
          d="M 247 126 C 332 141 470 134 561 114.2"
          stroke="#4d2a11"
          strokeWidth="3.1"
          opacity="0.95"
        />
        <path
          className="ci-rein ci-rein--lead"
          d="M 247 125.2 C 332 140.2 470 133.2 561 113.4"
          stroke="#efc678"
          strokeWidth="1.2"
          opacity="0.9"
        />
      </g>

      {/* Sleigh structure and occupants */}
      <SleighUndercarriage />
      <SleighFarShell />
      <SleighGifts />
      <SantaClaus />
      <SleighNearShell />

      <SantaReinsArm />

      {/* Tiny glints of gold dust catching the light around the sleigh */}
      <g className="ci-sleigh-sparkles" filter="url(#ci-star-glow)">
        <Star x={24} y={115} size={6.4} />
        <Star x={306} y={104} size={5.4} />
        <Star x={9} y={198} size={4.2} opacity={0.78} />
        <Star x={297} y={224} size={4.4} opacity={0.82} />
        <Star x={462} y={66} size={4.6} opacity={0.85} />
        <Star x={334} y={170} size={3.2} opacity={0.7} />
        <circle cx="43" cy="150" r="1.5" fill="#ffe6a3" opacity="0.85" />
        <circle cx="273" cy="110" r="1.3" fill="#ffe6a3" opacity="0.8" />
        <circle cx="320" cy="196" r="1.4" fill="#ffe6a3" opacity="0.75" />
        <circle cx="446" cy="85" r="1.2" fill="#ffe6a3" opacity="0.78" />
        <circle cx="18" cy="160" r="1.1" fill="#ffe6a3" opacity="0.65" />
      </g>
    </svg>
  );
}
