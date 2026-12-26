import { COLORS } from '../constants';

/** How sure a prediction is, where confidence runs from 0 (coin flip) to 1. */
export const confidenceLevel = (confidence: number): { label: 'High' | 'Moderate' | 'Toss-Up'; color: string } => {
  if (confidence >= 0.4) return { label: 'High', color: COLORS.success };
  if (confidence >= 0.2) return { label: 'Moderate', color: COLORS.warning };
  return { label: 'Toss-Up', color: COLORS.textMuted };
};
