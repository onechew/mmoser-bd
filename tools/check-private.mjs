/** Before anything is pushed: does a file in the repository hold a company, floor or address that belongs in private.enc?
 *  Compares every changed or new file with the private data on this computer. Prints file names and counts only. Run: node tools/check-private.mjs */
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const sh = (c) => execSync(c, { encoding: 'utf8', maxBuffer: 1 << 28 });
if (!fs.existsSync('make-password.html')) { console.log('No private data on this computer to compare with.'); process.exit(2); }
const page = fs.readFileSync('make-password.html', 'utf8'), at = page.indexOf('const DATA=') + 11; let end = at, depth = 0, text = false, skip = false;
for (; end < page.length; end++) { const c = page[end]; if (skip) skip = false; else if (text) { if (c === '\\') skip = true; else if (c === '"') text = false; } else if (c === '"') text = true; else if (c === '{') depth++; else if (c === '}' && !--depth) { end++; break; } }
const { map } = JSON.parse(page.slice(at, end)), clean = (s) => s.split(' (')[0].trim();
const names = new Set(map.list.flatMap((b) => [...b.t.map(([c]) => clean(c)), ...(b.m ? [clean(b.m[1])] : [])]).filter((n) => n.length > 3)), places = new Set(map.list.map((b) => b.a));
const news = fs.existsSync('tools/news-seed.json') ? fs.readFileSync('tools/news-seed.json', 'utf8') : '', has = (t, n) => new RegExp(`(?<![\\w])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`).test(t);
const shown = [...names].filter((n) => !has(news, n) && !/^(Gensler|HOK|M Moser)$/.test(n));   // published news may name a company
let bad = 0;
for (const line of sh('git status --porcelain -uall').split('\n').filter(Boolean)) {
  const f = line.slice(3).replace(/^"|"$/g, ''); if (!fs.existsSync(f) || !/\.(m?[jt]sx?|json|html|css|md|txt|ya?ml)$/.test(f) || f === 'tools/news-seed.json') continue;
  let old = ''; try { old = sh(`git show "HEAD:${f}" 2>/dev/null`); } catch { /* a new file */ }
  const now = fs.readFileSync(f, 'utf8');
  // the public address points: skipped only while every line is a street and its numbers, with room for nothing else
  if (f.startsWith('web/static/addr/at/') && now.split('\n').every((l) => /^[^|,\d][^|]{1,60}(\|\d+,\d+,\d+[A-Z]?(,1)?)+$/.test(l) || /^\d+(st|nd|rd|th)?[^|]{0,60}(\|\d+,\d+,\d+[A-Z]?(,1)?)+$/i.test(l))) continue;
  // the public event calendar: dated events with a web page, and only the fields an event has; the venue is the organiser's own published address
  if (f === 'site/events.json') {
    const ok = new Set(['d', 'e', 'tm', 'n', 'org', 'place', 'cat', 'more', 'url', 'note', 'who', 'fee']), part = new Set(['w', 'n', 'y', 't', 'x']);
    const l = JSON.parse(now).events, wrong = l.filter((e) => !/^\d{4}-\d\d-\d\d$/.test(e.d) || !/^https:/.test(e.url) || Object.keys(e).some((k) => !ok.has(k)) || Object.keys(e.who ?? {}).some((k) => !part.has(k)) || [...places].some((a) => JSON.stringify({ ...e, place: '' }).includes(a)));
    if (wrong.length) { bad++; console.log(`STOP  ${f}: ${wrong.length} entry that is not a public event`); } continue;
  }
  const c = shown.filter((n) => has(now, n) && !has(old, n)).length, both = [...places].some((a) => now.includes(a)) && [...names].some((n) => has(now, n) && !has(old, n));
  if (c || both) { bad++; console.log(`STOP  ${f}: ${c} private name(s)${both ? ', with an address' : ''}`); }
}
console.log(bad ? 'Do not push. Move this into private.enc first.' : 'Clean: nothing private in the changed files.'); process.exit(bad ? 1 : 0);
