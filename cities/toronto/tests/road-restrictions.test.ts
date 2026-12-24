import { describe, expect, it } from 'vitest';
import { restrictionEvents } from '../adapters/roads/road-restrictions.ts';

const NOW = 1_797_667_300_000;
const base = { id: 'Tor-1', road: 'Bayview Ave', name: 'Bayview Ave 59 m North of Gerrard St E to River St', district: 'TORONTO', latitude: '43.664890', longitude: '-79.357040',
  roadClass: 'Major Arterial Road', planned: 1, startTime: String(NOW - 3600e3), endTime: String(NOW + 7200e3), expired: 0, workEventType: 'Toronto Hydro Street Lighting', contractor: 'Black & McDonald',
  description: 'Removing a damaged streetlight pole.', fromRoad: 'Gerrard St E', toRoad: 'River St', type: 'ROAD_CLOSED', scheduleSaturday: '03:00-06:00', currImpact: 'High',
  geoPolyline: '[-79.357040,43.664890],[-79.357070,43.664950],[-79.357260,43.665530]', URL: 'https://www.toronto.ca/x' };

describe('Toronto road restrictions (RODARS)', () => {
  it('draws a full closure along its stretch of road, as a closure', () => {
    const [e] = restrictionEvents([base], NOW);
    expect(e.kind).toBe('road-closure'); expect(e.basis).toBe('scheduled'); expect(e.severity).toBe(1);
    expect(e.title).toBe('Bayview Ave closed, Gerrard St E to River St');
    expect(e.props.path).toEqual([[43.66489, -79.35704], [43.66495, -79.35707], [43.66553, -79.35726]]);
    expect(e.props.cause).toBe('Toronto Hydro Street Lighting'); expect(e.props.contractor).toBe('Black & McDonald');
  });
  it('reads a lane restriction as street work, and a cause given as a table', () => {
    const [e] = restrictionEvents([{ ...base, type: 'CONSTRUCTION', currImpact: 'Medium', workEventType: '{"tabledata":[{"Option":"Toronto Water","Value":"1"}]}' }], NOW);
    expect(e.kind).toBe('construction'); expect(e.severity).toBe(0); expect(e.title).toBe('Bayview Ave: lane restrictions, Gerrard St E to River St'); expect(e.props.cause).toBe('Toronto Water');
  });
  it('keeps only what is on now or starts within twelve hours', () => {
    expect(restrictionEvents([{ ...base, startTime: String(NOW + 13 * 3600e3), endTime: String(NOW + 20 * 3600e3) }], NOW)).toEqual([]);
    expect(restrictionEvents([{ ...base, endTime: String(NOW - 1) }], NOW)).toEqual([]);
    expect(restrictionEvents([{ ...base, expired: 1 }], NOW)).toEqual([]);
  });
});

describe('keeping the feed to hundreds, not a thousand', () => {
  it('keeps every closure but only lane restrictions of some impact, with short paths', () => {
    const long = Array.from({ length: 60 }, (_, i) => `[-79.35${String(i).padStart(2, '0')},43.66${String(i).padStart(2, '0')}]`).join(',');
    expect(restrictionEvents([{ ...base, type: 'CONSTRUCTION', currImpact: 'Low' }], NOW)).toEqual([]);
    expect(restrictionEvents([{ ...base, currImpact: 'Low' }], NOW)).toHaveLength(1);
    expect((restrictionEvents([{ ...base, geoPolyline: long }], NOW)[0].props.path as unknown[]).length).toBeLessThanOrEqual(20);
  });
});
