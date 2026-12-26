import type { BatterPredictionItem } from '../types';

/** Whether a batter's last 15 days run well above or below his season OPS. */
export const formTag = ({ recentOPS, seasonOPS }: BatterPredictionItem): 'hot' | 'cold' | null => {
  if (recentOPS === undefined) return null; // too few recent games
  if (recentOPS > seasonOPS + 0.05) return 'hot';
  return recentOPS < seasonOPS - 0.05 ? 'cold' : null;
};
