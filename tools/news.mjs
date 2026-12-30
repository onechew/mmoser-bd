// The market page's live feed: headlines about companies opening or moving, United States news that reaches Toronto, and the local market,
// with the exchange and policy rates. The live server collects it afresh every five minutes (/api/news); the site build also writes dist/news.json for when that server is asleep. Only title, link, source and date are kept.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
const FEEDS = [   // [source, address, where its stories are about when the title does not say]
  ['BetaKit', 'https://betakit.com/feed/', 'ca'], ['Storeys', 'https://storeys.com/feeds/feed.rss', 'ca'], ['REMI Network', 'https://www.reminetwork.com/feed/', 'ca'],
  ['Global News', 'https://globalnews.ca/money/feed/', 'ca'], ['Ontario Newsroom', 'https://news.ontario.ca/newsroom/en/rss/allnews.rss', 'on'],
  ['Bank of Canada', 'https://www.bankofcanada.ca/content_type/press-releases/feed/', 'ca'], ['Federal Reserve', 'https://www.federalreserve.gov/feeds/press_monetary.xml', 'us'], ['USTR', 'https://ustr.gov/rss.xml', 'us'],
];
const OLD = process.env.NEWS_OLD ?? 'https://wanshulu.com/mmoser-bd/news.json', KEEP = 60, MAX = 160;   // days, stories
const TORONTO = /\b(toronto|gta|ontario|mississauga|markham|vaughan|brampton|oakville|richmond hill|north york|etobicoke|scarborough|waterloo)\b/i;
const ELSEWHERE = /\bb\.?c\.?(?![a-z])|\b(vancouver|calgary|edmonton|alberta|montr[eé]al|qu[eé]bec|ottawa|halifax|winnipeg|manitoba|saskat\w+|victoria|nova scotia|new brunswick|newfoundland)\b/i;
const PLACE = /\b(offices?|headquarters?|hq|hub|campus|lab|labs|centre|center|facility|plant|workplace|premises|space)\b/i;
const MOVE = /\b(open(s|ed|ing)?|launch(es|ed|ing)?|expand(s|ed|ing)?|expansion|relocat\w+|mov(e|es|ed|ing)|leas(e|es|ed|ing)|sign(s|ed)|set(s|ting)? up|establish\w*|new|sublet\w*|sublease\w*)\b/i;
const GROW = /\b(raises|raised|secures|closes) (us|c)?\$\s?[\d.]+|\bseries [a-e]\b|\$[\d.,]+[- ]?(m|b|million|billion)\b.*\b(funding|round|investment|raise|jobs|expansion)\b|\b(hiring|new jobs|creates? [\d,]+ jobs|acquires|acquired by|acquisition|ipo|layoffs?|lays off|cuts? [\d,]+ jobs)\b/i;
const USA = /\bU\.?S\.?(?![A-Za-z$]|-based)/, US = /\b(united states|american|washington|white house|trump|wall street|tariffs?|cusma|usmca|trade (deal|war|talks|pact|agreement|optimism)|export controls?|fomc|federal reserve|the fed)\b/i;
const USKEEP = /\b(canad\w*|ontario|tariffs?|cusma|usmca|trade (deal|war|talks|pact|optimism)|export controls?|economy|economic|inflation|recession|rate|rates|fomc|jobs|stocks?|markets?|dollar|loonie|tech|chip\w*|compan(y|ies)|business(es)?|invest\w*)\b/i;
const MARKET = /\b(offices?|commercial real estate|vacanc\w+|return[- ]to[- ]office|rto|hybrid work|interest rates?|policy rate|inflation|gdp|recession|unemployment|job market|loonie|corporate tax|business tax|tax credit|start-?ups?|incorporat\w+|small business(es)?|productivity|foreign investment|immigration|work permits?|retrofit|fit-?out|workplace|reit|office (tower|building|conversion))\b/i;
const NOISE = /\b(recipe|retirement fund|christmas dinner|santa|travel tips?|horoscope|podcast|webinar|sponsored|baby names|trapping|hunting|greetings|farmers|strikes on|minutes of the board|discount rate meetings|governor's challenge|real housewives|celebrity|mansion|listing of the)\b/i;

const seedFile = new URL('./news-seed.json', import.meta.url), SEED = existsSync(seedFile) ? JSON.parse(readFileSync(seedFile, 'utf8')) : [];
const text = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[k]).replace(/\s+/g, ' ').trim();
/** RSS 1 and 2 and Atom, as far as a headline needs. */
export function parse(xml, src, home) {
  const out = [];
  for (const [, , body] of xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const tag = (n) => body.match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, 'i'))?.[1], t = text(tag('title')), u = text(tag('link')) || body.match(/<link\b[^>]*href="([^"]+)"/i)?.[1] || '', d = new Date(text(tag('pubDate') ?? tag('dc:date') ?? tag('published') ?? tag('updated') ?? ''));
    if (t && /^https?:\/\//.test(u) && !Number.isNaN(+d) && +d < Date.now() + 864e5) out.push({ t, u: u.split('#')[0], s: src, d: d.toISOString(), home });
  }
  return out;
}
/** move: a company opens, moves or takes space; grow: money and hiring behind the next office; us: news from the United States that reaches here; market: the local market. */
export function sort({ t, home }) {
  if (NOISE.test(t)) return null; const here = TORONTO.test(t), away = !here && ELSEWHERE.test(t);
  if (USA.test(t) || US.test(t) || home === 'us') { if (home === 'us') return /fomc statement|canada|canadian|usmca|cusma|tariff/i.test(t) ? 'us' : null; if (!(PLACE.test(t) && MOVE.test(t) && here)) return USKEEP.test(t) ? 'us' : null; }
  if (away) return null;
  if (PLACE.test(t) && MOVE.test(t) && (here || /\b(offices?|headquarters?|hq)\b/i.test(t))) return 'move';
  if (home === 'on') return /\b(jobs|invest\w*|compan(y|ies)|business(es)?|manufactur\w*|trade|tariffs?)\b/i.test(t) ? (/\bjobs|invest/i.test(t) ? 'grow' : 'market') : null;
  if (GROW.test(t)) return 'grow'; return MARKET.test(t) ? 'market' : null;
}
export function merge(lists) {
  const seen = new Set(), out = [];
  for (const n of lists.flat().sort((a, b) => (a.d < b.d ? 1 : -1))) { const k = n.t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (seen.has(k) || seen.has(n.u) || Date.now() - +new Date(n.d) > KEEP * 864e5) continue; seen.add(k); seen.add(n.u); out.push(n); if (out.length >= MAX) break; }
  return out;
}
const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(String(r.status)); return r; };
async function rates() {
  const j = await (await get('https://www.bankofcanada.ca/valet/observations/FXUSDCAD,V39079/json?recent=45')).json(), row = (k) => j.observations.filter((o) => o[k]?.v).map((o) => [o.d, +o[k].v]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { usdcad: row('FXUSDCAD').slice(-30), policy: row('V39079').slice(-30) };
}
/** Read every feed once and add what is new to what was known. A feed that does not answer is passed over. */
export async function collect(old, log = () => {}) {
  old ??= await get(OLD).then((r) => r.json()).catch(() => ({})); const fresh = [];
  await Promise.all(FEEDS.map(async ([s, u, home]) => { try { const l = parse(await (await get(u)).text(), s, home); let n = 0; for (const { home: h, ...x } of l) { const c = sort({ ...x, home: h }); if (c) { fresh.push({ ...x, c }); n++; } } log(s, l.length, 'read', n, 'kept'); } catch (e) { log(s, 'not read:', e.message); } }));
  const rate = await rates().catch((e) => (log('rates not read:', e.message), old.rates ?? null));
  return { at: new Date().toISOString(), rates: rate, items: merge([fresh, Array.isArray(old.items) ? old.items : [], SEED]) };
}
async function main() { const d = await collect(null, console.log); mkdirSync('dist', { recursive: true }); writeFileSync('dist/news.json', JSON.stringify(d)); console.log('news', d.items.length); }
if (process.argv[1]?.endsWith('news.mjs')) await main().catch((e) => { console.log('news failed:', e.message); });
