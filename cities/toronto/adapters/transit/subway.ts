import { readFileSync } from 'node:fs';
import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { subwayTrains, type SubwayLine } from './_subway.ts';

/** The TTC subway, simulated from its typical service (see _subway.ts): the TTC publishes no live subway positions. */
const LINES: SubwayLine[] = JSON.parse(readFileSync(new URL('./subway.json', import.meta.url), 'utf8')).lines;

export default defineAdapter({
  id: 'subway-ttc',
  intervalMs: 5000,
  staleAfterMs: 60e3,
  async poll(ctx) { ctx.setEntities(subwayTrains(LINES, Date.now())); },
});
