#!/usr/bin/env node
// Refreshes src/data/payroll.json from FanGraphs RosterResource payroll pages (one per team).
// Usage: node scripts/refresh-payroll.mjs [season]

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPageData } from './lib/fangraphs.mjs';
import { seasonArg } from './lib/season.mjs';

const season = seasonArg();
const outPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'payroll.json');

// FanGraphs RosterResource slug -> MLB Stats API team id.
const TEAMS = {
  angels: 108, diamondbacks: 109, orioles: 110, 'red-sox': 111, cubs: 112, reds: 113, guardians: 114,
  rockies: 115, tigers: 116, astros: 117, royals: 118, dodgers: 119, nationals: 120, mets: 121,
  athletics: 133, pirates: 134, padres: 135, mariners: 136, giants: 137, cardinals: 138, rays: 139,
  rangers: 140, 'blue-jays': 141, twins: 142, phillies: 143, braves: 144, 'white-sox': 145,
  marlins: 146, yankees: 147, brewers: 158,
};

// League minimum. Keep in step with MIN_SALARY in src/services/payroll.ts.
const MIN_SALARY = 780_000;

const fetchTeam = async (slug) => {
  const url = `https://www.fangraphs.com/roster-resource/payroll/${slug}?season=${season}`;
  const data = (await fetchPageData(url)).find((d) => d && Array.isArray(d.dataContract));
  if (!data) throw new Error(`${slug}: payroll data not found`);

  const overall = (data.dataOverall ?? []).find((o) => o.Season === season) ?? {};
  const players = {};
  for (const c of data.dataContract) {
    const id = c.contractSummary?.MLBAMID;
    const year = (c.contractYears ?? []).find((y) => y.Season === season);
    if (!id || !year) continue;
    // Arbitration years list only a projected salary; pre-arb years list nothing (league minimum).
    const salary = year.Salary || year.ArbSalaryProjection || MIN_SALARY;
    players[id] = {
      name: c.contractSummary.playerName,
      salary,
      cbt: year.TotalCBTHit || year.AAV || salary,
      type: year.Type ?? c.contractSummary.ContractType ?? null,
      estimate: Boolean(year.isEstimate || year.ArbSalaryProjection),
    };
  }
  const payroll = overall.estPayroll ?? overall.TotalPayroll;
  if (!payroll || Object.keys(players).length === 0) throw new Error(`${slug}: no ${season} payroll published yet`);
  return {
    payroll,
    cbtPayroll: overall.estLuxuryTaxPayroll ?? null,
    players,
  };
};

const teams = {};
for (const [slug, id] of Object.entries(TEAMS)) {
  teams[id] = await fetchTeam(slug);
  console.log(
    `  ${slug.padEnd(13)} payroll $${(teams[id].payroll / 1e6).toFixed(1)}M · CBT ${teams[id].cbtPayroll ? `$${(teams[id].cbtPayroll / 1e6).toFixed(1)}M` : 'not listed'} · ${Object.keys(teams[id].players).length} contracts`,
  );
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(
  outPath,
  JSON.stringify({ season, source: 'FanGraphs RosterResource', updatedAt: new Date().toISOString(), teams }) + '\n',
);
console.log(`Wrote payroll for ${Object.keys(teams).length} teams to ${outPath}`);
