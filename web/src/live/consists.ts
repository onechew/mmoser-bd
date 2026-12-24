/** Which train runs a route (city.json transit[].consists) and the cars it is made up of, front to back. */
export function consistOf(route: string, consists?: [string, string, number][]): { model: string; cars: number } | undefined {
  for (const [re, model, cars] of consists ?? []) if (new RegExp(re).test(route)) return { model, cars };
  return undefined;
}
/** The sources a feed's consists apply to: its live vehicles, its timetabled ones and its simulated subway. */
export const consistSources = (feed: string) => ['transit-' + feed, 'schedule-' + feed, 'subway-' + feed];
/** [model, turned round] for each car: a GO train is a locomotive, BiLevel coaches and a cab car at the far end, facing
 *  out; UP Express and the TTC's subway trains (Toronto Rocket, T1) have a cab at each end. Any other model is that many of itself. */
export function trainOf(model: string, cars: number): [string, boolean][];
export function trainOf(model: string, cars: number, known: (k: string) => boolean): [string, boolean][] | undefined;
export function trainOf(model: string, cars: number, known?: (k: string) => boolean): [string, boolean][] | undefined {
  const all = trainOfAll(model, cars); return known && !all.every(([k]) => known(k)) ? undefined : all;
}
function trainOfAll(model: string, cars: number): [string, boolean][] {
  const mid = (k: string): [string, boolean][] => Array.from({ length: Math.max(0, cars - 2) }, () => [k, false]);
  if (model === 'gotrain') return [['mp40', false], ...mid('bilevel'), ['bilevelcab', true]];
  if (model === 'updmu') return [['updmucab', false], ...mid('updmu'), ['updmucab', true]];
  if (model === 'rocket' || model === 't1') return [[model + 'cab', false], ...mid(model), [model + 'cab', true]];
  return Array.from({ length: cars }, () => [model, false]);
}
