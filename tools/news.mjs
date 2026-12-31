// The market page's live feed: headlines about companies opening or moving, United States news that reaches Toronto, and the local market,
// with the exchange and policy rates. The live server collects it afresh every five minutes (/api/news); the site build also writes dist/news.json for when that server is asleep. Only title, link, source and date are kept.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
const FEEDS = [   // [source, address, its beat, pages read on the first reading, pages read every time]
  ['Connect CRE', 'https://www.connectcre.ca/feed/', 'cre', 10, 1], ['Storeys', 'https://storeys.com/feeds/commercial.rss', 'cre'], ['Storeys', 'https://storeys.com/feeds/feed.rss', 'cre'], ['REMI Network', 'https://www.reminetwork.com/feed/', 'cre'],
  ['BetaKit', 'https://betakit.com/feed/', 'tech', 7, 1], ['BetaKit', 'https://betakit.com/tag/toronto/feed/', 'tech'], ['The Logic', 'https://thelogic.co/feed/', 'tech', 4, 1], ['Retail Insider', 'https://retail-insider.com/feed/', 'retail', 6, 2],
  ['BNN Bloomberg', 'https://www.bnnbloomberg.ca/arc/outboundfeeds/rss/?outputType=xml', 'ca'], ['Global News', 'https://globalnews.ca/money/feed/', 'ca', 3, 1], ['NPR', 'https://feeds.npr.org/1006/rss.xml', 'us'],
  ['Zweig Group', 'https://zweiggroup.com/blogs/the-zweig-letter.atom', 'design'], ['Canadian Interiors', 'https://www.canadianinteriors.com/feed/', 'design'],
  ['Ontario Newsroom', 'https://news.ontario.ca/newsroom/en/rss/allnews.rss', 'on'], ['Bank of Canada', 'https://www.bankofcanada.ca/content_type/press-releases/feed/', 'ca'], ['Federal Reserve', 'https://www.federalreserve.gov/feeds/press_monetary.xml', 'fed'], ['USTR', 'https://ustr.gov/rss.xml', 'fed'],
];
const OLD = process.env.NEWS_OLD ?? 'https://wanshulu.com/mmoser-bd/news.json', KEEP = 180, MAX = 240;   // days, stories
const TORONTO = /\b(toronto|gta|ontario|mississauga|markham|vaughan|brampton|oakville|richmond hill|north york|etobicoke|scarborough|waterloo)\b/i;
const ELSEWHERE = /\bb\.?c\.?(?![a-z])|\b(vancouver|calgary|edmonton|alberta|montr[eé]al|qu[eé]bec|ottawa|halifax|winnipeg|manitoba|saskat\w+|victoria|nova scotia|new brunswick|newfoundland|airdrie|surrey|burnaby|richmond|coquitlam|abbotsford|whistler|squamish|kamloops|chilliwack|longueuil|laval|kelowna|yvr|yukon|maritimes?|atlantic canada|atlantic|prairies|western canad\w+|coal harbour|broadway plan|saskpoly|surrey|okanagan|gatineau|salmon arm|montebello|belledune|port moody)\b/i;
const PLACE = /\b(offices?|headquarters?|hq|hub|campus|lab|labs|centre|center|facility|plant|workplace|premises|space)\b/i;
const MOVE = /\b(open(s|ed|ing)?|launch(es|ed|ing)?|expand(s|ed|ing)?|expansion|relocat\w+|mov(e|es|ed|ing)|leas(e|es|ed|ing)|sign(s|ed)|set(s|ting)? up|establish\w*|new|sublet\w*|sublease\w*)\b/i;
const GROW = /\b(raises|raised|secures|closes) (us|c)?\$\s?[\d.]+|\bseries [a-e]\b|\$[\d.,]+[- ]?(m|b|million|billion)\b.*\b(funding|round|investment|raise|jobs|expansion)\b|\b(hiring|new jobs|creates? [\d,]+ jobs|acquires|acquired by|acquisition|ipo|layoffs?|lays off|cuts? [\d,]+ jobs)\b/i;
const USA = /\bU\.?S\.?(?![A-Za-z$]|-based)/, US = /\b(united states|american|washington|white house|trump|wall street|tariffs?|cusma|usmca|trade (deal|war|talks|pact|agreement|optimism)|export controls?|fomc|federal reserve|the fed)\b/i;
const USKEEP = /\b(trade|truce|china|canad\w*|ontario|tariffs?|cusma|usmca|trade (deal|war|talks|pact|optimism)|export controls?|economy|economic|inflation|recession|rate|rates|fomc|jobs|stocks?|markets?|dollar|loonie|tech|chip\w*|compan(y|ies)|business(es)?|invest\w*)\b/i;
const MARKET = /\b(offices?|commercial real estate|vacanc\w+|return[- ]to[- ]office|rto|hybrid work|interest rates?|policy rate|inflation|gdp|recession|unemployment|job market|loonie|corporate tax|business tax|tax credit|start-?ups?|incorporat\w+|small business(es)?|productivity|foreign investment|immigration|work permits?|retrofit|fit-?out|workplace|reit|office (tower|building|conversion))\b/i;
const NOISE = /\b(vie for|marketplace access|pay later|shelf space|menu|ditching|trading card|cpp payments|recall(ed|s)?|reader survey|best (books|stories)|stories that defined|stories of 20|carmichael|obituary|toys|soybeans|lng|uranium|copper|cobalt|venezuela|congo|singapore|south korea|euro zone|australian|india|charlotte|european|london tower|flight|holiday|dog|coffeeshops?|insider trading|louisiana|gift|digital go bag|preparedness|people & companies|partners? with|recipe|retirement fund|christmas dinner|santa|travel tips?|horoscope|podcast|webinar|sponsored|baby names|trapping|fatalit\w+|fined|fines|convicted|charged|affordable|rental homes?|housing|family-sized|train workers|protect and train|hunting|greetings|farmers|minutes of the board|discount rate meetings|governor's challenge|real housewives|celebrity|mansion|listing of the)\b/i;

const seedFile = new URL('./news-seed.json', import.meta.url), SEED = existsSync(seedFile) ? JSON.parse(readFileSync(seedFile, 'utf8')) : [];
const text = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[k]).replace(/\s+/g, ' ').trim();
/** RSS 1 and 2 and Atom, as far as a headline needs. */
export function parse(xml, src, home) {
  const out = [];
  for (const [, , body] of xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const tag = (n) => body.match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, 'i'))?.[1], t = text(tag('title')), u = text(tag('link')) || body.match(/<link\b[^>]*href="([^"]+)"/i)?.[1] || '', x = text(tag('description') ?? tag('summary') ?? '').slice(0, 600), d = new Date(text(tag('pubDate') ?? tag('dc:date') ?? tag('published') ?? tag('updated') ?? ''));
    if (/M&A Transactions/.test(t)) {   // a month of deals in one post: the Canadian design ones here
      const y = t.match(/20\d\d/)?.[0], body = (tag('content') ?? tag('content:encoded') ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); let i = 0;
      for (const l of body.split(/<\/(?:p|li|div)>|<br\s*\/?>/i)) {
        const m = text(l).match(/^([A-Z][a-z]+ \d{1,2})\s*[–—-]\s*(.+)$/), one = m && m[2].split(/\. (?=[A-Z])/)[0].replace(/\.$/, ''), at = m && new Date(`${m[1]}, ${y} 12:00 UTC`); if (!one || Number.isNaN(+at) || !/\bCanada\b/.test(one) || !/architect|interior|design firm/i.test(one) || !MERGE.test(one)) continue;
        out.push({ t: one.replace(/ \([^)]*\)/g, '').replace(/, an? [^,]*,/g, ''), u: u.split('#')[0] + (i++ ? '#' + i : ''), s: src, d: at.toISOString(), home, x: '' });
      }
      continue;
    }
    if (/^people (&|and) companies/i.test(t)) {   // the weekly column of appointments: only the leasing teams here
      let i = 0; for (const [, li] of (tag('content:encoded') ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)) { const w = text(li), one = w.match(/^.*?[a-z)]\.(?= |$)/)?.[0].replace(/\.$/, ''); if (one && one.length < 170 && BROKER.test(one) && /\btoronto\b/i.test(one) && /leasing|brokerage|office|tenant|principal/i.test(w) && !/\b(retail|industrial)\b/i.test(one) && !Number.isNaN(+d)) out.push({ t: one, u: u.split('#')[0] + (i++ ? '#' + i : ''), s: src, d: d.toISOString(), home, x: 'Toronto' }); }
      continue;
    }
    if (t && /^https?:\/\//.test(u) && !Number.isNaN(+d) && +d < Date.now() + 864e5) out.push({ t, u: u.split('#')[0], s: src, d: d.toISOString(), home, x });
  }
  return out;
}
const BROKER = /\b(cbre|jll|jones lang|colliers|cushman|avison young|newmark|savills|cresa|lennard|lee & associates|encor)\b/i;
const FIRM = /\b(gensler|hok|perkins ?(&|and) ?will|stantec|arcadis|ibi group|crtkl|callisonrtkl|wsp|aecom|hdr|hks|cannondesign|corgan|nelson worldwide|unispace|m moser|ia interior|dialog|kpmb|b\+h|diamond schmitt|hariri pontarini|zeidler|architects?|architecture firm|design firm|interior design|design studio)\b/i;
const MERGE = /\b(acqui\w+|merg\w+|takeover|takes over|buys|bought|joins forces|divest\w*|sells? (its|most)|bid)\b/i, SOFT = /\b(engineering|surveying|environmental|geotechnical)\b/i;
const HOMES = /\b(condos?|homes?|rental|rentals|apartments?|units?|multi-?res|residences?|seniors|self-?storage|storagevault|storage|resort|hotels?|malls?|student tower|parkade|farmland|sewer|grocer|grocery|infrastructure fund|nuclear|townhouses?|subdivision)\b/i, OFFICE = /\b(offices?|headquarters?|hq|workplace|office space)\b/i;
const TAKES = /\b(takes|leases?|leased|signs?|relocat\w+|moves?|moving|weighs move|doubles|opens?|opening|buys|picks|settles|expands?|vie for|plans?)\b/i;
const DEAL = /\b(raises|raised|secures|secured|closes|lands|leads?|invests|investment|funding|financing|grant|series [a-f]|acqui\w+|merg\w+|go private|sells?|sold|sale|ipo|unicorn|receivership|bankrupt\w+|creditor protection|layoffs?|lays off|cuts [\d,]+ jobs|hiring|new jobs|cheques)\b/i;
const GROWTH = /\b(expand(s|ed|ing)?|expansion|enters?|entry|launch(es)? in canada|first canadian|franchise|headquarters?|hub|new stores|growth|grow(s|ing)?|acqui\w+|sold|sells?|sale|bankruptc\w+|receivership|restructuring|rebrand|opens?)\b/i;
/** move: a company opens, moves or takes space; grow: money, hiring and expansion behind the next office; us: news from the United States that reaches here; market: the local market.
 *  firm: design and architecture firms bought, merged or for sale.
 *  lease: the brokers' leasing teams and the leasing figures they publish.
 *  `x` is the story's own summary, read only for where it happens. */
/** What a workplace design firm would want to read: offices, not plants, shops, homes or data centres. */
const BUILD = /\b(factor(y|ies)|plants?|warehouses?|distribution|industrial|manufactur\w*|stores?|retail\w*|restaurants?|hospitals?|clinics?|schools?|housing|homes?|condos?|residential|hotels?|refinanc\w*|data cent(re|er)s?|mines?|farms?|food|receivership|bankrupt\w*)\b/i;
const WANT = { us: /\b(tariffs?|cusma|usmca|trade (deal|pact)|interest rates?|fomc|return[- ]to[- ]office)\b|\b(toronto|canadian) offices?\b/i, market: /\b(offices?|vacanc\w+|leasing|return[- ]to[- ]office|workplaces?|policy rate|interest rates?|fit-?outs?)\b/i };
const millions = (t) => Math.max(0, ...[...t.matchAll(/\$\s?([\d.,]+)[- ]?(m|b|million|billion)\b/gi)].map((m) => +m[1].replace(/,/g, '') * (/^b/i.test(m[2]) ? 1000 : 1)));
export function want({ t, c, x = '', o }) {
  if (c === 'lease' || c === 'firm') return true; if (BUILD.test(t)) return false;
  if (c === 'grow') return !!o || ((TORONTO.test(t) || TORONTO.test(x)) && (millions(t) >= 20 || /\b(hiring|new jobs|creates? [\d,]+ jobs|headquarters?)\b/i.test(t)));
  return WANT[c] ? WANT[c].test(t) && !(c === 'market' && /\b(lists|listed|sells?|sold|for sale|acquires?|buys)\b/i.test(t)) && !(c === 'market' && ELSEWHERE.test(t) && !TORONTO.test(t)) : true;
}
export function sort(n) { const c = classify(n); return c && want({ ...n, c }) ? c : null; }
function classify({ t, home, x = '' }) {
  if (FIRM.test(t) && MERGE.test(t)) return SOFT.test(t) && !/architect|interior/i.test(t) ? null : home === 'design' || home === 'cre' || !USA.test(t) ? 'firm' : null; if (home === 'design') return MERGE.test(t) && /\b(architect\w*|interiors?|design)\b/i.test(t) && /\bfirms?|studios?|practices?|architects|acqui\w+/i.test(t) ? 'firm' : null;
  if (NOISE.test(t)) return null; const about = x.slice(0, 500), here = TORONTO.test(t) || (TORONTO.test(about) && !ELSEWHERE.test(t)), away = !here && (ELSEWHERE.test(t) || ELSEWHERE.test(about));
  if (home === 'fed') return /fomc statement|canada|canadian|usmca|cusma|tariff/i.test(t) ? 'us' : null;
  if (home === 'on') return /\b(jobs|invest\w*|compan(y|ies)|business(es)?|manufactur\w*|trade|tariffs?)\b/i.test(t) ? (/\bjobs|invest/i.test(t) ? 'grow' : 'market') : null;
  const usa = USA.test(t) || US.test(t) || home === 'us';
  if (usa && home !== 'retail' && !(OFFICE.test(t) && TAKES.test(t) && here)) return USKEEP.test(t) || /\b(ai|data cent(re|er)s?|nvidia|meta|google|amazon|microsoft)\b/i.test(t) ? 'us' : null;
  if (away) return null;
  if (home === 'cre' && !/\b(industrial|warehouse|retail|malls?|hotels?|apartments?|multifamily)\b/i.test(t) && (BROKER.test(t) && /\b(leas\w*|offices?|tenants?|teams?|hire[sd]?|joins?|names?|named|appoint\w*|promot\w*|principals?|president|advisory|vacancy|availability|deal)\b/i.test(t) || /\boffice\b.*\bleasing\b|\bleasing\b.*\boffices?\b|\boffice (availability|vacancy)\b/i.test(t))) return 'lease';
  if (OFFICE.test(t) && TAKES.test(t) && !/\b(conversion|converted|proposal|towers? sells?|listed|lists|portfolio|vacancy|signs of|office market|office hub)\b/i.test(t)) return 'move'; if (/\b(weighs move|relocat\w+)\b/i.test(t) && here) return 'move';
  if (home === 'cre') { if (HOMES.test(t) && !OFFICE.test(t)) return null; if (/\b(invests|plant|megasite)\b/i.test(t)) return 'grow'; return OFFICE.test(t) || MARKET.test(t) || /\b(cre|vacanc\w+|leasing|receivership|data cent(re|er)s?|industrial|financing|development)\b/i.test(t) ? 'market' : null; }
  if (home === 'retail') return GROWTH.test(t) ? 'grow' : null;
  if (home === 'tech') return DEAL.test(t) || GROW.test(t) ? 'grow' : MARKET.test(t) || /\b(ai|data cent(re|er)s?|productivity|tech|economy|fintechs?|bill c-\d+|opened for business)\b/i.test(t) && /\bcanad\w*|toronto|ontario/i.test(t) ? 'market' : null;
  if (GROW.test(t) || (DEAL.test(t) && /canad/i.test(t))) return 'grow'; return MARKET.test(t) || /\bcanad\w*\b.*\b(econom\w+|business\w*|compan\w+|deal|jobs|trade)\b/i.test(t) ? 'market' : null;
}
const words = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 2 && !/^(the|and|for|with|from|into|its|has|will|after|over|more)$/.test(w)));
/** The same event told twice: most of the shorter headline's words, within two days. */
const twin = (a, b) => { if (Math.abs(+new Date(a.d) - +new Date(b.d)) > 1728e5) return false; const x = words(a.t), y = words(b.t); let n = 0; for (const w of x) if (y.has(w)) n++; return n >= 4 && n / Math.min(x.size, y.size) >= 0.6; };
const who = (t) => (t.match(/^[A-Z][\w&.’'-]*/)?.[0] ?? '').toLowerCase(), VAGUE = /^(the|a|an|canada|canadian|canada's|toronto|ontario|how|why|former|new|u\.s\.|trump|avison|cbre|jll|colliers|cushman|newmark|savills)$/;
/** The same event from two papers: the same headline words within two days, or the same company in the same column within weeks. */
const same = (a, b) => a.u && a.u === b.u || a.t === b.t || twin(a, b) || (a.c === b.c && who(a.t) && who(a.t) === who(b.t) && !VAGUE.test(who(a.t)) && Math.abs(+new Date(a.d) - +new Date(b.d)) < (a.c === 'move' ? 30 : 4) * 864e5);
export function merge(lists) {
  const out = [], first = (n) => /^(Bank of Canada|Federal Reserve)$/.test(n.s), say = SEED.filter((q) => !q.u), told = (n) => SEED.find((q) => (q.u && q.u === n.u) || q.t === n.t);   // the body that decided speaks for the event
  for (const n of lists.flat().filter((n) => n.u && n.d).sort((a, b) => (a.d < b.d ? 1 : -1))) {
    const q = told(n); if (q?.no || (n.h && !q) || (!q && !want(n))) continue;
    if (Date.now() - +new Date(n.d) > (q?.co || q?.y ? 365 : n.c === 'us' || n.c === 'market' ? 90 : KEEP) * 864e5) continue;
    const i = out.findIndex((o) => same(o, n)); if (i < 0) { out.push(n); continue; }
    if ((told(n) && !told(out[i])) || (first(n) && !first(out[i]))) out[i] = { ...n, h: n.h ?? out[i].h };   // the edited telling, or the source itself, is the one kept
  }
  return out.slice(0, MAX).map((n) => { const q = say.find((q) => q.t === n.t) ?? told(n); return q ? { ...(q.co ? { u: n.u, s: n.s, d: n.d } : n), ...q } : n; });
}
const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(String(r.status)); return r; };
async function rates() {
  const j = await (await get('https://www.bankofcanada.ca/valet/observations/FXUSDCAD,V39079/json?recent=380')).json(), row = (k) => j.observations.filter((o) => o[k]?.v).map((o) => [o.d, +o[k].v]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { usdcad: row('FXUSDCAD').slice(-262), policy: row('V39079').filter((o, i, l) => !i || i === l.length - 1 || o[1] !== l[i - 1][1]) };
}
/** Read every feed once and add what is new to what was known. A feed that does not answer is passed over. */
export async function collect(old, log = () => {}) {
  const deep = !old; old ??= await get(OLD).then((r) => r.json()).catch(() => ({})); const fresh = [];
  const known = (Array.isArray(old.items) ? old.items : []).filter((n) => !NOISE.test(n.t) || n.h), page = (u, n) => (n < 2 ? u : u + (u.includes('?') ? '&' : '?') + 'paged=' + n);
  const jobs = FEEDS.flatMap(([s, u, home, first = 1, always = 1]) => Array.from({ length: deep ? first : always }, (_, i) => [s, page(u, i + 1), home]));   // on the first reading, a few weeks back
  const read = async ([s, u, home]) => { try { const l = parse(await (await get(u)).text(), s, home); let n = 0; for (const { home: h, x, ...o } of l) { const c = sort({ ...o, x, home: h }); if (c) { fresh.push({ ...o, c, ...(c === 'grow' && { o: 1 }) }); n++; } } log(s, l.length, 'read', n, 'kept'); } catch (e) { log(s, 'not read:', e.message); } };
  let next = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (next < jobs.length) await read(jobs[next++]); }));
  const rate = await rates().catch((e) => (log('rates not read:', e.message), old.rates ?? null));
  return { at: new Date().toISOString(), rates: rate, items: merge([fresh, known, SEED]) };
}
async function main() { const d = await collect(null, console.log); mkdirSync('dist', { recursive: true }); writeFileSync('dist/news.json', JSON.stringify(d)); console.log('news', d.items.length); }
if (process.argv[1]?.endsWith('news.mjs')) await main().catch((e) => { console.log('news failed:', e.message); });
