/**
 * Aircraft sorted into classes by ICAO type designator, falling back on the size class the transponder sends (ADS-B
 * emitter category). Each class is drawn as one model built to the dimensions of a typical member (models.ts plane()):
 * length, span, fuselage radius (and height, for a double deck), the 747's upper deck, wing sweep, chord and taper, where
 * the engines hang and how big they are, propellers, the tail and the wingtips. Metres.
 */
export interface AircraftSpec {
  /** what the model stands for, for the floating legend: "an A380" */
  name: string;
  /** ICAO type designators of the class */
  test: RegExp;
  L: number; span: number;
  /** fuselage radius; squash: its height over its width (a double deck); hump: the 747's upper deck, as a share of L */
  r: number; squash?: number; hump?: number;
  wing: 'low' | 'high'; sweep: number; chord: number; taper: number;
  engines: number; mount: 'wing' | 'rear' | 'trijet';
  /** where the wing engines hang, as shares of the half span; nacelle diameter and length */
  at: number[]; d: number; nl: number;
  props?: boolean; blades?: number; propD?: number;
  tail: 'low' | 'T'; fin: number; tailSpan: number;
  tips: 'none' | 'winglet' | 'raked';
  /** drawn by a builder of its own (light aircraft, helicopters) */
  own?: boolean;
}

const jet = { wing: 'low', mount: 'wing', tail: 'low', tips: 'winglet' } as const;

/** In order: the first class whose designators match is the one. */
export const AIRCRAFT: Record<string, AircraftSpec> = {
  a380: { ...jet, name: 'an Airbus A380', test: /^A38/, L: 72.7, span: 79.8, r: 3.57, squash: 1.25, sweep: 33.5, chord: 17.7, taper: 0.24, engines: 4, at: [0.36, 0.64], d: 3.0, nl: 7.2, fin: 13.7, tailSpan: 30.4 },
  b747: { ...jet, name: 'a Boeing 747', test: /^B74/, L: 70.7, span: 64.4, r: 3.25, hump: 0.33, sweep: 37.5, chord: 15, taper: 0.27, engines: 4, at: [0.38, 0.67], d: 2.7, nl: 6.5, fin: 10.9, tailSpan: 22.2 },
  quadjet: { ...jet, name: 'an Airbus A340', test: /^(A34|IL96|IL86|B703|DC8|A124|C17$)/, L: 63.7, span: 60.3, r: 2.82, sweep: 30, chord: 11, taper: 0.25, engines: 4, at: [0.36, 0.63], d: 2.4, nl: 5.5, fin: 9.6, tailSpan: 19.4 },
  heavytwin: { ...jet, name: 'a Boeing 777', test: /^B77/, L: 73.9, span: 64.8, r: 3.1, sweep: 31.6, chord: 14, taper: 0.2, engines: 2, at: [0.33], d: 3.9, nl: 7.3, fin: 11, tailSpan: 21.5, tips: 'raked' },
  twinwide: { ...jet, name: 'a Boeing 787', test: /^(B76|B78|A35|A33|A30[0-9B]|A310)/, L: 62.8, span: 60.1, r: 2.89, sweep: 32, chord: 12, taper: 0.2, engines: 2, at: [0.33], d: 3.3, nl: 6.5, fin: 10, tailSpan: 19.5, tips: 'raked' },
  trijet: { ...jet, name: 'an MD-11', test: /^(MD11|DC10|L101|B72|T154)/, L: 61.6, span: 51.7, r: 3.0, sweep: 35, chord: 11, taper: 0.25, engines: 3, mount: 'trijet', at: [0.34], d: 2.7, nl: 6, fin: 8.5, tailSpan: 18 },
  narrowlong: { ...jet, name: 'an Airbus A321', test: /^(B75|A321|A21N|B39M|B3XM|B739)/, L: 44.5, span: 35.8, r: 1.98, sweep: 25, chord: 6.1, taper: 0.25, engines: 2, at: [0.34], d: 2.2, nl: 4.5, fin: 7, tailSpan: 12.5 },
  narrow: { ...jet, name: 'a Boeing 737', test: /^(A31[89]|A32|A20N|A19N|B73|B3[78]M|BCS3|C919|MS21)/, L: 39.5, span: 35.9, r: 1.88, sweep: 25, chord: 7.3, taper: 0.25, engines: 2, at: [0.32], d: 2.1, nl: 4.3, fin: 6.8, tailSpan: 14.4 },
  regionaljet: { ...jet, name: 'an Embraer 175', test: /^(E17|E75|E19|E29|BCS1|SU95|AJ27|ARJ)/, L: 31.7, span: 26, r: 1.5, sweep: 23.5, chord: 5, taper: 0.28, engines: 2, at: [0.32], d: 1.6, nl: 3.6, fin: 5.7, tailSpan: 10 },
  rearjet: { ...jet, name: 'a Bombardier CRJ900', test: /^(CRJ|E13|E14|E45|MD8|MD9|DC9|F70|F100|F28|B712)/, L: 36.2, span: 24.9, r: 1.35, sweep: 26, chord: 4.5, taper: 0.28, engines: 2, mount: 'rear', at: [], d: 1.45, nl: 4, tail: 'T', fin: 4.6, tailSpan: 8.5 },
  turboprop: { name: 'a De Havilland Dash 8-400', test: /^(DH8|AT[4-7]|ATP|SF34|SB20|E120|F50|D328|J41|AN2[46])/, L: 32.8, span: 28.4, r: 1.35, wing: 'high', sweep: 0, chord: 3.2, taper: 0.6, engines: 2, mount: 'wing', at: [0.26], d: 1.3, nl: 5.5, props: true, blades: 6, propD: 4.1, tail: 'T', fin: 5, tailSpan: 8.2, tips: 'none' },
  smallprop: { name: 'a Beechcraft King Air', test: /^(BE[1-4]0|BE9|B190|B350|PC12|C208|DHC6|PC6|C4[0-4]\d|TBM|P180|SW[34]|JS[34]|L410|E110|BE5[58]|PA3[14]|PA42|C3[14]0)/, L: 14.2, span: 17.6, r: 0.78, wing: 'low', sweep: 0, chord: 2.2, taper: 0.5, engines: 2, mount: 'wing', at: [0.28], d: 0.75, nl: 3, props: true, blades: 4, propD: 2.7, tail: 'T', fin: 2.6, tailSpan: 5.6, tips: 'winglet' },
  bizjet: { ...jet, name: 'a business jet', test: /^(GL|GA[2-9]|G[1-9]\d|GLF|GLEX|CL[36]|C25|C5[0-9]|C6[0-9]|C7[0-9]|LJ|F2T|F9|FA\d|E5\d|H25|PC24|SF50|EA50|HDJT|PRM|ASTR|BE40|G280|GALX)/, L: 25, span: 21.5, r: 1.2, sweep: 30, chord: 4, taper: 0.3, engines: 2, mount: 'rear', at: [], d: 1.3, nl: 3.5, tail: 'T', fin: 3.8, tailSpan: 7.5 },
  heli: { name: 'a helicopter', test: /^(B0[56]|B4\d\d|B2\d\d|EC\d|AS\d|H60|H47|S76|S92|A1[0-6]9|A139|R22|R44|R66|MD[56]\d\d|EXPL|BK17|UH|CH47|EN28|EN48|AW\d|H500)/, L: 15.4, span: 13.5, r: 1, wing: 'low', sweep: 0, chord: 0, taper: 1, engines: 1, mount: 'wing', at: [], d: 0, nl: 0, tail: 'low', fin: 0, tailSpan: 0, tips: 'none', own: true },
  ga: { name: 'a light aircraft', test: /^(C1[5-9]\d|C2[01]\d|P28|PA2|PA3[02]|PA46|SR2|DA[24]\d|M20|TB[12]\d|BE3[3-6]|C82|C77|AA5|RV\d|GLAS)/, L: 8.6, span: 10.8, r: 0.7, wing: 'high', sweep: 0, chord: 0, taper: 1, engines: 1, mount: 'wing', at: [], d: 0, nl: 0, tail: 'low', fin: 0, tailSpan: 0, tips: 'none', own: true },
};

/** The size classes ADS-B transponders send, for aircraft whose type is not known */
const BY_CATEGORY: Record<string, string> = { A1: 'ga', A2: 'bizjet', A3: 'narrow', A4: 'narrowlong', A5: 'twinwide', A6: 'bizjet', A7: 'heli' };

export function aircraftClass(type = '', cat = ''): string {
  const t = type.toUpperCase();
  if (t) for (const [k, a] of Object.entries(AIRCRAFT)) if (a.test.test(t)) return k;
  return BY_CATEGORY[cat] ?? 'narrow';
}
