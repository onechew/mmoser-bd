import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { departures, dayType, run, subwayTrains, DWELL, type SubwayLine } from '../adapters/transit/_subway.ts';
import { localTime } from '../../../server/src/core/adapter.ts';

const FILE = new URL('../adapters/transit/subway.json', import.meta.url);
const LINES: SubwayLine[] = JSON.parse(readFileSync(FILE, 'utf8')).lines;
const at = (s: string) => localTime(s)!;   // Toronto local time → ms

describe('the TTC subway and light rail, simulated from their typical service', () => {
  it('is a small file of the five lines, each both ways', () => {
    expect(statSync(FILE).size).toBeLessThan(100_000);
    expect(LINES.map((l) => l.id)).toEqual(['1', '2', '4', '5', '6']);
    expect(LINES.map((l) => l.kind ?? 'subway')).toEqual(['subway', 'subway', 'subway', 'lightrail', 'lightrail']);
    expect(LINES[0].dirs.map((d) => d.stations.length)).toEqual([38, 38]);
    expect(LINES[1].dirs.map((d) => d.to).sort()).toEqual(['Kennedy Station', 'Kipling Station']);
  });

  it('spreads each hour’s trains evenly through it', () => {
    const c = Array(28).fill(0); c[8] = 4;
    expect(departures(c)).toEqual([8 * 3600 + 450, 8 * 3600 + 1350, 8 * 3600 + 2250, 8 * 3600 + 3150]);
  });

  it('runs at the line’s average speed, waiting at each station between the ends', () => {
    const d = { to: 'B', kmh: 36, line: [], stations: [['A', 0], ['M', 1000], ['B', 2000]], departures: {} } as any;
    const S = run(d);
    expect(S[0]).toEqual({ arr: 0, dep: 0, d: 0 });
    expect(S[1].dep - S[1].arr).toBe(DWELL);
    expect(S[2].arr).toBeCloseTo(200, 6);   // 2 km at 36 km/h, stop included
  });

  it('uses weekday, Saturday or Sunday service, and Sunday service on Christmas and New Year’s Day', () => {
    expect(dayType('20261216')).toBe('weekday'); expect(dayType('20261219')).toBe('saturday'); expect(dayType('20261220')).toBe('sunday');
    expect(dayType('20261225')).toBe('sunday'); expect(dayType('20270101')).toBe('sunday');
  });

  it('has trains on every line in the weekday rush, near their lines, marked simulated', () => {
    const T = subwayTrains(LINES, at('2026-12-16 08:30'));
    for (const id of ['1', '2', '4']) expect(T.filter((t) => t.props.route === id).length).toBeGreaterThan(id === '4' ? 2 : 30);
    for (const t of T) { expect(t).toMatchObject({ kind: ['5', '6'].includes(String(t.props.route)) ? 'lightrail' : 'subway', basis: 'simulated', source: 'subway-ttc' }); expect(t.lat).toBeGreaterThan(43.6); expect(t.lat).toBeLessThan(43.8); }
  });

  it('keeps each train’s id from one moment to the next, moving it on', () => {
    const a = subwayTrains(LINES, at('2026-12-16 12:00')), b = new Map(subwayTrains(LINES, at('2026-12-16 12:00') + 5000).map((t) => [t.id, t]));
    const moved = a.filter((t) => b.has(t.id) && (b.get(t.id)!.lat !== t.lat || b.get(t.id)!.lon !== t.lon));
    expect(moved.length).toBeGreaterThan(a.length * 0.5);
  });

  it('has no trains overnight, nor before 8 on a Sunday', () => {
    expect(subwayTrains(LINES, at('2026-12-16 03:30'))).toEqual([]);
    expect(subwayTrains(LINES, at('2026-12-20 07:00'))).toEqual([]);
    expect(subwayTrains(LINES, at('2026-12-20 09:00')).length).toBeGreaterThan(20);
  });

  it('runs a Saturday night’s last trains past midnight on Saturday’s service', () => {
    expect(subwayTrains(LINES, at('2026-12-20 01:00')).length).toBeGreaterThan(0);
  });

  it('runs Lines 5 and 6 as light rail, on weekdays and weekends', () => {
    for (const when of ['2026-12-16 08:30', '2026-12-20 13:00']) {
      const T = subwayTrains(LINES, at(when));
      for (const id of ['5', '6']) {
        const L = T.filter((t) => t.props.route === id);
        expect(L.length, `${id} ${when}`).toBeGreaterThan(3);
        for (const t of L) expect(t.kind).toBe('lightrail');
      }
    }
  });
});
