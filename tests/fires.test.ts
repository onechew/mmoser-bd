import { describe, expect, it } from 'vitest';
import { nearestRoof } from '../web/src/engine/roofs.ts';
import { alarmIcon, FireWatch, inBuilding, parkHeading, parkTrucks, truckKind } from '../web/src/live/fire-scene.ts';

/** a tile's building boxes as the bake packs them: x0, -z1, x1, -z0, base, top, name, in quarter metres from its centre */
const tile = (cx: number, cz: number, boxes: [number, number, number, number, number][]) => ({
  cx, cz, info: Int16Array.from(boxes.flatMap(([x0, z0, x1, z1, top]) => [x0 * 4, -z1 * 4, x1 * 4, -z0 * 4, 0, top * 4, 0])),
});

describe('the roof a fire is drawn on', () => {
  const t = tile(1000, 2000, [[10, 10, 20, 20, 12], [30, 10, 40, 20, 90], [-200, -200, 200, 200, 5]]);
  it('is the nearest building, with its centre and roof height', () => {
    expect(nearestRoof([t], 1000 + 15, 2000 + 5, 40)).toEqual({ x: 1015, z: 2015, top: 12 });
  });
  it('is the tallest one near, for a highrise fire', () => {
    expect(nearestRoof([t], 1000 + 15, 2000 + 5, 40, true)).toEqual({ x: 1035, z: 2015, top: 90 });
  });
  it('passes over very wide models and anything beyond reach', () => {
    expect(nearestRoof([t], 1000 + 15, 2000 - 100, 40)).toBeNull();
  });
});

describe('a fire on the map', () => {
  it('shows its alarm level on its icon, up to five', () => {
    expect([0, 1, 2, 5, 7].map(alarmIcon)).toEqual(['fire', 'fire1', 'fire2', 'fire5', 'fire5']);
  });

  it('goes on a roof only when the fire is in a building', () => {
    expect(['Highrise residential fire', 'Residential fire', 'Commercial fire'].map(inBuilding)).toEqual([true, true, true]);
    expect(['Grass/rubbish fire', 'Vehicle fire', 'Fire'].map(inBuilding)).toEqual([false, false, true]);
  });

  it('draws each unit sent as its kind of truck, and leaves out the fireboats', () => {
    expect(['P146', 'A142', 'LA421', 'T331', 'R413', 'HZ145', 'HR332', 'S445', 'C14', 'CMD10', 'FB334', 'FB334B'].map(truckKind))
      .toEqual(['pumper', 'aerial', 'aerial', 'aerial', 'rescue', 'rescue', 'rescue', 'rescue', 'command', 'command', null, null]);
  });

  it('parks the trucks in two rows along the street, bumper to bumper, facing the way it runs', () => {
    const east = parkTrucks([9.6, 9.6, 11.5, 9.6, 5, 5], 90);
    expect(east).toHaveLength(6);
    for (const p of east) { expect(Math.abs(p.z)).toBeLessThanOrEqual(4); expect(p.heading).toBe(90); }
    const xs = [...new Set(east.map((p) => Math.round(p.x * 1000) / 1000))].sort((a, b) => a - b);
    expect(xs.length).toBe(3);
    // each row is as long as its longer truck, with 1.5 m between rows: 9.6, 11.5 and 5 m
    expect(xs[1] - xs[0]).toBeCloseTo(9.6 / 2 + 1.5 + 11.5 / 2, 2); expect(xs[2] - xs[1]).toBeCloseTo(11.5 / 2 + 1.5 + 5 / 2, 2);
    expect((xs[0] - 9.6 / 2) + (xs[2] + 5 / 2)).toBeCloseTo(0, 2);   // the line's two ends are as far from the fire
    const north = parkTrucks([9.6, 9.6], 0);
    for (const p of north) expect(Math.abs(p.x)).toBeLessThanOrEqual(4);
  });

  it('keeps the street\'s direction when the trucks fit, and turns them clear of buildings when they do not', () => {
    const L = Array(8).fill(9.6);
    expect(parkHeading(L, 30, () => false)).toBe(30);
    // a building fills everything north of 8 m south of the fire: lined up north-south most trucks would be in it
    const wall = (x: number, z: number) => z < -8;
    const h = parkHeading(L, 0, wall), clear = (d: number) => parkTrucks(L, d).every((p) => !wall(p.x, p.z));
    expect(clear(0)).toBe(false); expect(clear(h)).toBe(true);
    // and it is the smallest turn that clears them all
    for (let t = 15; t < Math.min(h, 360 - h); t += 15) { expect(clear(t)).toBe(false); expect(clear(360 - t)).toBe(false); }
    // nowhere is clear: the street's direction stands
    expect(parkHeading(L, 45, () => true)).toBe(45);
  });

  it('rings for a fire reported after the page opened, never for the ones already burning', () => {
    const w = new FireWatch();
    expect(w.update(['a', 'b'])).toEqual([]);
    expect(w.update(['a', 'b', 'c'])).toEqual(['c']);
    expect(w.update(['c'])).toEqual([]);
    expect(w.update(['c', 'a'])).toEqual([]);   // a fire seen before that drops out and comes back is not new
  });
});
