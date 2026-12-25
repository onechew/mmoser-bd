import { describe, expect, it } from 'vitest';
import { fireEvents, Intersections, parseIncidents } from '../adapters/emergency/fire.ts';

const XML = `<tfs_active_incidents><update_from_db_time>2026-12-24 13:35:02</update_from_db_time>`
  + `<event><prime_street>GARFELLA DR, ET</prime_street><cross_streets>STEVENSON RD / MARTIN GROVE RD</cross_streets><dispatch_time>2026-12-24T12:50:33</dispatch_time><event_num>F26205318</event_num><event_type>Fire -  Highrise Residential</event_type><alarm_lev>2</alarm_lev><beat>413</beat><units_disp>A142, P146, CMD10</units_disp></event>`
  + `<event><prime_street>M8X</prime_street><cross_streets/><dispatch_time>2026-12-24T13:02:25</dispatch_time><event_num>F26205326</event_num><event_type>MEDICAL</event_type><alarm_lev>0</alarm_lev><beat>431</beat><units_disp>P431</units_disp></event>`
  + `<event><prime_street>BULBOURNE RD, ET</prime_street><cross_streets>GARFELLA DR / NOWHERE ST</cross_streets><dispatch_time>2026-12-24T13:43:43</dispatch_time><event_num>F26205352</event_num><event_type>Fire - Grass/Rubbish</event_type><alarm_lev>0</alarm_lev><beat>413</beat><units_disp>P413</units_disp></event>`
  + `<event><prime_street>M5J</prime_street><cross_streets/><dispatch_time>2026-12-24T13:47:26</dispatch_time><event_num>F26205354</event_num><event_type>Fire - Residential</event_type><alarm_lev>1</alarm_lev><beat>335</beat><units_disp>P335</units_disp></event>`
  + `</tfs_active_incidents>`;

const CSV = `_id,INTERSECTION_ID,INTERSECTION_DESC,CLASSIFICATION,geometry
1,13451672,Martin Grove Rd / Lexington Ave / Garfella Dr,MNRSL,"{""coordinates"": [[-79.5953681888366, 43.7442867363954]], ""type"": ""MultiPoint""}"
2,13451596,Stevenson Rd / Garfella Dr,MNRSL,"{""coordinates"": [[-79.5936484693711, 43.7447301088467]], ""type"": ""MultiPoint""}"
3,13451504,Bulbourne Rd / Garfella Dr,MNRSL,"{""coordinates"": [[-79.5919440611311, 43.7453293980537]], ""type"": ""MultiPoint""}"
4,13451441,Garfella Dr / Smithfield Park Trl / Albion Creek,LSRML,"{""coordinates"": [[-79.5916502654881, 43.7457491264164]], ""type"": ""MultiPoint""}"
`;

describe('Toronto Fire active incidents', () => {
  it('reads every incident in the feed', () => {
    const l = parseIncidents(XML);
    expect(l).toHaveLength(4);
    expect(l[0]).toEqual({ num: 'F26205318', type: 'Fire -  Highrise Residential', street: 'GARFELLA DR', cross: ['STEVENSON RD', 'MARTIN GROVE RD'], dispatched: '2026-12-24T12:50:33', alarm: 2, beat: '413', units: ['A142', 'P146', 'CMD10'] });
    expect(l[1].cross).toEqual([]);
  });

  it('finds where two streets meet, whatever the letter case', () => {
    const ix = Intersections.fromCsv(CSV);
    expect(ix.size).toBe(4);
    expect(ix.at('GARFELLA DR', 'STEVENSON RD')).toEqual([[43.7447301088467, -79.5936484693711]]);
    expect(ix.at('garfella dr', 'Martin Grove Rd')).toEqual([[43.7442867363954, -79.5953681888366]]);
    expect(ix.at('GARFELLA DR', 'NOWHERE ST')).toEqual([]);
  });

  it('lets a street named without its direction match the east and west parts', () => {
    const ix = Intersections.fromCsv(CSV + `5,2,Lake Shore Blvd W / Fort York Blvd,MJRSL,"{""coordinates"": [[-79.40, 43.63]], ""type"": ""MultiPoint""}"\n`);
    expect(ix.at('LAKE SHORE BLVD', 'FORT YORK BLVD')).toEqual([[43.63, -79.4]]);
    expect(ix.at('FORT YORK BLVD', 'LAKE SHORE BLVD')).toEqual([[43.63, -79.4]]);
    expect(ix.at('LAKE SHORE BLVD E', 'FORT YORK BLVD')).toEqual([]);
  });

  it('keeps only fires, placed midway along the block between their cross streets', () => {
    const ev = fireEvents(parseIncidents(XML), Intersections.fromCsv(CSV));
    expect(ev.map((e) => e.id)).toEqual(['toronto-fire:F26205318', 'toronto-fire:F26205352']);
    const [e] = ev;
    expect(e.kind).toBe('fire'); expect(e.basis).toBe('observed'); expect(e.severity).toBe(3);
    expect(e.title).toBe('Highrise residential fire');
    expect(e.place).toBe('Garfella Dr, between Stevenson Rd and Martin Grove Rd');
    expect(e.lat).toBeCloseTo((43.7447301088467 + 43.7442867363954) / 2, 9);
    expect(e.lon).toBeCloseTo((-79.5936484693711 + -79.5953681888366) / 2, 9);
    expect(e.t).toBe(Date.UTC(2026, 11, 24, 17, 50, 33));   // 12:50:33 in Toronto, standard time
    expect(e.props).toMatchObject({ alarm: 2, units: ['A142', 'P146', 'CMD10'], unitsSent: 3, station: '413' });
    // the street runs from Stevenson Rd west-south-west to Martin Grove Rd
    expect(e.props.heading).toBeGreaterThan(240); expect(e.props.heading).toBeLessThan(260);
  });

  it('uses the one cross street it can find, and drops a fire it cannot place at all', () => {
    const ev = fireEvents(parseIncidents(XML), Intersections.fromCsv(CSV));
    const e = ev[1];
    expect(e.title).toBe('Grass/rubbish fire'); expect(e.severity).toBe(1);
    expect([e.lat, e.lon]).toEqual([43.7453293980537, -79.5919440611311]);
    expect(e.props.heading).toBeUndefined();
    // the residential fire gives only a postal area, so it has no place on the map and is left out
    expect(ev.some((x) => x.id.endsWith('F26205354'))).toBe(false);
  });

  it('places a fire with no street of its own at the corner of its two cross streets', () => {
    const xml = `<tfs_active_incidents><event><prime_street>&#x20;</prime_street><cross_streets>STEVENSON RD / GARFELLA DR</cross_streets><dispatch_time>2026-12-24T13:34:22</dispatch_time><event_num>F1</event_num><event_type>Fire - Vehicle</event_type><alarm_lev>0</alarm_lev><beat>413</beat><units_disp>P413</units_disp></event></tfs_active_incidents>`;
    const [i] = parseIncidents(xml);
    expect(i.street).toBe('');
    const [e] = fireEvents([i], Intersections.fromCsv(CSV));
    expect([e.lat, e.lon]).toEqual([43.7447301088467, -79.5936484693711]);
    expect(e.place).toBe('Stevenson Rd at Garfella Dr'); expect(e.title).toBe('Vehicle fire');
  });

  it('picks the nearest pair when a street meets a cross street twice', () => {
    const csv = CSV + `5,1,Stevenson Rd / Garfella Dr,MNRSL,"{""coordinates"": [[-79.70, 43.80]], ""type"": ""MultiPoint""}"\n`;
    const [e] = fireEvents(parseIncidents(XML), Intersections.fromCsv(csv));
    expect(e.lat).toBeCloseTo((43.7447301088467 + 43.7442867363954) / 2, 9);
  });
});
