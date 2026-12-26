// Typed access to the bundled projection snapshot (built by scripts/build-projection-data.ts)
// and free agent list (built by scripts/refresh-free-agents.mjs).

import projectionJson from '../data/projectionData.json';
import freeAgentsJson from '../data/freeAgents.json';
import type { ProjectionData } from '../types/projection';

export interface FreeAgent {
  fangraphsId: string;
  mlbId: number | null;
  name: string;
  position: string;
  isPitcher: boolean;
  age: number | null;
  prevTeam: string | null;
  warProj: number | null;
  medianAav: number | null;
  signed: boolean;
}

export const seasonData = projectionJson as unknown as ProjectionData;

export const getFreeAgents = (opts: { unsignedOnly?: boolean } = {}): FreeAgent[] =>
  (freeAgentsJson.players as Omit<FreeAgent, 'mlbId'>[])
    .filter((fa) => !opts.unsignedOnly || !fa.signed)
    .map((fa) => ({ ...fa, mlbId: seasonData.freeAgentIds[fa.fangraphsId] ?? null }));
