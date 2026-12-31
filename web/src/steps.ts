/** If a phone closes the page for lack of room, the next start knows it, takes the lightest settings and can say how far the last one came. */
import { isPhone } from './engine/device.ts';
const get = (k: string) => { try { return localStorage.getItem('lb.' + k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem('lb.' + k); else localStorage.setItem('lb.' + k, v); } catch { /* ignore */ } };
const began = Date.now(), last = isPhone() ? get('run') : null, [then, ...what] = (last ?? '').split('|');
/** the last page was cut off within the last ten minutes */
export const cutOff = !!last && began - +then < 600e3;
if (cutOff) { put('cut', what.join('|')); put('light', String(began)); }
/** lightest settings for a day after that */
export const light = isPhone() && began - +(get('light') ?? 0) < 864e5;
export const lastCut = () => (isPhone() ? get('cut') : null);
let on = isPhone(), now = 'start';
export const step = (s: string) => { now = s; if (on) put('run', `${Date.now()}|${s} ${Math.round((Date.now() - began) / 1000)}s`); };
step('start');
document.addEventListener('visibilitychange', () => { if (document.hidden) { on = false; put('run', null); } else { on = isPhone(); step(now); } });
addEventListener('pagehide', () => { on = false; put('run', null); });
