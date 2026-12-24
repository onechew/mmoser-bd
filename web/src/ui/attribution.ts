import { ENGINE, type City } from '../../../shared/city.ts';
import { h } from './dom.ts';

type Part = string | [string, string];

/** The credit line kept on the map at all times: the city's own `text.attribution`, then what it is built on and part
 *  of (unless the city says "credit": false). Empty for a city that does not ask for one. */
export function attribution(c: Pick<City, 'text' | 'credit' | 'repo'>): Part[] {
  const own = c.text?.attribution ?? [];
  if (!own.length) return [];
  if (c.credit === false) return [...own];
  return [...own, ...(c.repo !== ENGINE.repo ? [['Built on ' + ENGINE.title, ENGINE.repo] as Part] : []), ['Part of ' + ENGINE.world[0], ENGINE.world[1]]];
}

/** The credit line as a footer, links opening in a new tab; null when there is none. */
export function attributionEl(c: Pick<City, 'text' | 'credit' | 'repo'>): HTMLElement | null {
  const l = attribution(c); if (!l.length) return null;
  return h('footer', { class: 'attrib' }, ...l.flatMap((x, i) => [i ? ' · ' : '', typeof x === 'string' ? x : h('a', { href: x[1], target: '_blank', rel: 'noopener noreferrer' }, x[0])]));
}
