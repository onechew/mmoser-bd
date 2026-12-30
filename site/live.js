/* The market page, kept up to date: exchange and policy rates, and headlines sorted by what they mean for office work. The live server reads the feeds afresh every five minutes; news.json is the copy saved at the last site build. */
(function () {
  var G = [['', '全部', 'All'], ['move', '辦公室異動', 'Office moves'], ['grow', '募資與徵才', 'Funding and hiring'], ['us', '美國影響', 'United States'], ['market', '本地市場', 'Local market']], pick = '', D = null, stamp = '';
  var z = function (a, b) { return lang === 'zh' ? a : b; };
  function ago(d) {
    if (isNaN(new Date(d))) return d.replace('T16:00:00Z', '');
    var m = Math.max(1, Math.round((Date.now() - new Date(d)) / 6e4)); if (m < 60) return z(m + ' 分鐘前', m + ' min ago'); if (m < 1440) { var h = Math.round(m / 60); return z(h + ' 小時前', h + (h > 1 ? ' hours ago' : ' hour ago')); }
    return new Date(d).toLocaleDateString(lang === 'zh' ? 'zh-TW' : 'en-US', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', year: 'numeric' });
  }
  function line(r, step) {
    var v = r.map(function (x) { return x[1]; }), a = Math.min.apply(0, v), b = Math.max.apply(0, v), s = b - a || 1;
    return '<svg class="lvs" viewBox="0 0 200 44" preserveAspectRatio="none" aria-hidden="true"><path d="' + v.map(function (y, i) { var x = ((i / (v.length - 1)) * 200).toFixed(1), q = (40 - ((y - a) / s) * 36).toFixed(1); return i ? (step ? 'H' + x + 'V' + q : 'L' + x + ' ' + q) : 'M' + x + ' ' + q; }).join('') + '" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }
  function day(d) { return new Date(d + 'T12:00:00').toLocaleDateString(lang === 'zh' ? 'zh-TW' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  function rate(lab, big, small, src, extra) { return '<div class="card lvr"><div class="k">' + lab + '</div><div class="big">' + big + '</div>' + (extra || '') + '<p class="why">' + small + '</p><div class="src"><b>' + src + '</b><span>' + z('加拿大央行', 'Bank of Canada') + '</span></div></div>'; }
  function rates() {
    var r = D && D.rates; if (!r || !r.usdcad || r.usdcad.length < 2) return ''; var u = r.usdcad, n = u[u.length - 1], p = u[u.length - 2], c = n[1] - p[1], o = r.policy || [], q = o[o.length - 1], prev = null;
    for (var i = o.length - 1; i >= 0 && prev === null; i--) if (o[i][1] !== q[1]) prev = o[i];
    var way = Math.abs(c) < 5e-5 ? z('與前一日相同', 'Unchanged from the day before') : c > 0 ? z('比前一日高 ' + c.toFixed(4) + '，加幣變弱', 'Up ' + c.toFixed(4) + ' from the day before: a weaker Canadian dollar') : z('比前一日低 ' + (-c).toFixed(4) + '，加幣變強', 'Down ' + (-c).toFixed(4) + ' from the day before: a stronger Canadian dollar');
    var h = rate(z('1 美元兌加幣', '1 US dollar in Canadian dollars'), n[1].toFixed(4), way + '<br>' + z('1 加幣等於 ' + (1 / n[1]).toFixed(4) + ' 美元', '1 Canadian dollar is ' + (1 / n[1]).toFixed(4) + ' US dollars'), day(n[0]), line(u));
    if (q) h += rate(z('央行政策利率', 'Policy interest rate'), q[1].toFixed(2) + '<small>%</small>', prev ? z('先前為 ' + prev[1].toFixed(2) + '%', 'Before this it was ' + prev[1].toFixed(2) + '%') + '<br>' + z('借款成本的基準', 'The base for borrowing costs') : z('借款成本的基準', 'The base for borrowing costs'), day(q[0]), o.length > 1 && prev ? line(o, 1) : '');
    return '<div class="lvg">' + h + '</div>';
  }
  function list() {
    var own = NEWS.map(function (n) { return { t: B(n.h), u: n.url, s: n.src, d: n.date + 'T16:00:00Z', c: /vacancy|econom|grew|sublease|sells/i.test((n.h && n.h.en) || n.h) ? 'market' : 'move' }; }), all = ((D && D.items) || []).concat(own).filter(function (n) { return !pick || n.c === pick; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    return all.map(function (n) { var g = G.filter(function (x) { return x[0] === n.c; })[0]; return '<a class="lvn" href="' + esc(n.u) + '" target="_blank" rel="noopener noreferrer"><b>' + esc(n.t) + '</b><small>' + esc([ago(n.d), n.s].concat(pick || !g ? [] : [z(g[1], g[2])]).join(' · ')) + '</small></a>'; }).join('') || '<div class="empty">' + z('目前沒有', 'None right now') + '</div>';
  }
  function page() {
    return rates() + '<div class="card"><div class="lvh"><h2>' + z('最新新聞', 'Latest news') + '</h2><div class="lvc">' + G.map(function (g) { return '<button data-g="' + g[0] + '" class="' + (g[0] === pick ? 'on' : '') + '">' + z(g[1], g[2]) + '</button>'; }).join('') + '</div></div><div class="lvl">' + list() + '</div></div><div style="margin-top:12px">' + market() + '</div>';
  }
  var LIVE = 'https://mmoser-bd-live.onrender.com/api/news', best = 0;
  function take(d) {
    if (!d || !d.items || !d.items.length) return; var t = +new Date(d.at) || 0; if (t < best) return; best = t; var k = JSON.stringify([d.items.length, d.items[0], d.rates && d.rates.usdcad]); D = d; if (tab !== 'news') { stamp = k; return; }
    if (k !== stamp) { stamp = k; draw(); } else { var l = document.querySelector('.lvl'); if (l) l.innerHTML = list(); }
  }
  /* the saved copy shows at once; the live server's fresher one replaces it when it answers */
  function load(first) { if (first) get('news.json'); get(LIVE); }
  function get(u) { fetch(u, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(take).catch(function () {}); }
  function start() {
    if (typeof PAGES === 'undefined') return; PAGES.news = page;
    var s = document.createElement('style'); s.textContent = '.lvg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:12px}.lvr .big{font-size:34px}.lvs{display:block;width:100%;height:44px;margin:8px 0;color:#2f7f86}.lvh{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;margin-bottom:12px}.lvh h2{margin:0}.lvc{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;max-width:100%}.lvc::-webkit-scrollbar{display:none}.lvc button{border:0;border-radius:6px;padding:6px 12px;background:var(--tint);color:#4a4a47;font:inherit;font-size:13px;white-space:nowrap;cursor:pointer}.lvc button.on{background:var(--ink);color:#fff;font-weight:600}.lvl{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px}.lvn{display:block;background:var(--tint);border-radius:6px;padding:12px 14px;color:var(--ink);text-decoration:none;min-width:0}.lvn b{display:block;text-wrap:pretty}.lvn:hover b{text-decoration:underline}.lvn small{color:#5d5d59}@media(max-width:760px){.lvg{grid-template-columns:minmax(0,1fr)}.lvs{height:36px}.lvl{grid-template-columns:minmax(0,1fr)}}'; document.head.appendChild(s);
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.lvc button'); if (!b) return; pick = b.dataset.g; document.querySelectorAll('.lvc button').forEach(function (x) { x.classList.toggle('on', x === b); }); document.querySelector('.lvl').innerHTML = list(); });
    if (tab === 'news') draw(); load(true); setInterval(function () { if (!document.hidden) load(); }, 3e5); document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
