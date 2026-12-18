import React from 'react';
import { TypingIllustration } from './illustrations/TypingIllustration';
import { CodingIllustration } from './illustrations/CodingIllustration';
import { LogicIllustration } from './illustrations/LogicIllustration';
import { LiveBattleIllustration } from './illustrations/LiveBattleIllustration';

export type ArenaIllustrationMode = 'typing' | 'coding' | 'logic' | 'live';

const ILLUSTRATION_BY_MODE: Record<ArenaIllustrationMode, React.FC> = {
  typing: TypingIllustration,
  coding: CodingIllustration,
  logic: LogicIllustration,
  live: LiveBattleIllustration,
};

/**
 * Decorative 3D-style hero illustration for each Arena mode card. Every SVG is
 * purely presentational, uses mode-prefixed gradient/filter ids to avoid
 * collisions, and inherits its float/pulse motion from `arena-ui.css`.
 */
export const ArenaModeIllustration: React.FC<{ mode: ArenaIllustrationMode }> = ({ mode }) => {
  const Illustration = ILLUSTRATION_BY_MODE[mode];
  return <Illustration />;
};
