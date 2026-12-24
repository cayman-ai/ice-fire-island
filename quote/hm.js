/* 彈指神通：0050 成分股熱力圖分頁
 * - 報價跟其他分頁同一套：index.html 的 load() 每 5 秒（盤中、畫面在前景）向 GAS 要資料
 * - GAS 自選一次最多 40 檔，所以 50 檔拆成兩次請求，同時送出
 * - 換股：改下面「成分股名單」；每個產業區塊固定 4 列，cols＝欄數，格子要剛好填滿 4 列
 */
(function () {
  'use strict';
  /* ★ 成分股名單：[代號, 股名, 權重%, 橫跨欄數(可省略), 直跨列數(可省略)]
     權重日期 2026/12/23（元大投信持股；台塑化為約略值）；2026/12/21 起台塑納入、京元電子刪除 */
  const WDATE = '2026/12/23';
  const BANDS = [
    [
      { name: '半導體', cols: 2, stocks: [
        ['2330', '台積電', 60.12, 2], ['2454', '聯發科', 6.16], ['3711', '日月光投控', 1.96],
        ['2303', '聯電', 1.14], ['3443', '創意', 0.61], ['2408', '南亞科', 0.43], ['2344', '華邦電', 0.37]] },
      { name: '金融', cols: 3, stocks: [
        ['2881', '富邦金', 1.25], ['2891', '中信金', 1.16], ['2882', '國泰金', 1.07],
        ['2887', '台新新光金', 0.88], ['2885', '元大金', 0.79], ['2884', '玉山金', 0.71],
        ['2886', '兆豐金', 0.60], ['2883', '凱基金', 0.53], ['2890', '永豐金', 0.52],
        ['2892', '第一金', 0.44], ['2880', '華南金', 0.39], ['5880', '合庫金', 0.31]] },
      { name: '電子零組件', cols: 2, stocks: [
        ['2308', '台達電', 2.28, 2], ['2383', '台光電', 1.07], ['3037', '欣興', 0.87],
        ['2327', '國巨', 0.60], ['4958', '臻鼎-KY', 0.25], ['2368', '金像電', 0.25], ['8046', '南電', 0.13]] }
    ],
    [
      { name: '其他電子', cols: 3, stocks: [
        ['2317', '鴻海', 3.20, 3], ['2345', '智邦', 0.90], ['3017', '奇鋐', 0.81],
        ['2301', '光寶科', 0.47], ['3653', '健策', 0.47], ['3008', '大立光', 0.43],
        ['2360', '致茂', 0.38], ['2059', '川湖', 0.34], ['3665', '貿聯-KY', 0.25], ['7769', '鴻勁', 0.17]] },
      { name: '電腦與伺服器', cols: 2, stocks: [
        ['2382', '廣達', 0.97, 2], ['2357', '華碩', 0.63, 2],
        ['6669', '緯穎', 0.57], ['3231', '緯創', 0.56], ['2395', '研華', 0.45, 2]] },
      { name: '電信', cols: 1, stocks: [
        ['2412', '中華電', 0.77, 1, 2], ['4904', '遠傳', 0.22], ['3045', '台灣大', 0.21]] },
      { name: '傳產與其他', cols: 2, stocks: [
        ['1303', '南亞', 1.08, 2], ['6446', '藥華藥', 0.54], ['1216', '統一', 0.45],
        ['2603', '長榮', 0.33], ['6505', '台塑化', 0.11], ['1301', '台塑', 0.29, 2]] }
    ]
  ];
  /* ★ 成分股名單結束 */

  const STOCKS = [];
  BANDS.forEach((b) => b.forEach((s) => s.stocks.forEach((x) => STOCKS.push({ c: x[0], n: x[1], w: x[2] }))));

  const CSS = `
#hm .bands{height:clamp(470px,68vh,760px);display:grid;grid-template-rows:1fr 1fr;gap:5px}
#hm .band{display:flex;gap:5px;min-height:0}
#hm .sec{display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:3px}
#hm .sh{flex:none;display:flex;justify-content:space-between;align-items:baseline;gap:4px;padding:0 3px 3px;font-size:10.5px;font-weight:700;color:var(--gold);white-space:nowrap;overflow:hidden}
#hm .sh .avg{font-size:10.5px;display:none}
#hm .cells{flex:1;min-height:0;display:grid;gap:2px;grid-template-rows:repeat(4,1fr)}
#hm .cell{border-radius:6px;min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:1px;background:#2a2f37;color:#fff;text-decoration:none}
#hm .nm{font-size:clamp(10px,2.9vw,15px);font-weight:700;line-height:1.15;word-break:break-all}
#hm .nm.long{font-size:clamp(9px,2.5vw,13px)}
#hm .big .nm{font-size:clamp(14px,4.2vw,22px)}
#hm .pc{font-size:clamp(9.5px,2.6vw,14px);letter-spacing:-.02em;font-weight:800;line-height:1.2}
#hm .big .pc{font-size:clamp(13px,3.8vw,20px)}
#hm .wt{font-size:10px;opacity:.75;display:none}
#hm .mv{margin-top:6px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:6px 8px}
#hm .mr{display:flex;align-items:center;gap:6px;min-height:30px}
#hm .mr+.mr{border-top:1px dashed var(--line)}
#hm .mt{flex:none;font-size:11.5px;font-weight:800;width:44px}
#hm .chs{flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;min-width:0}
#hm .ch{font-size:11px;font-weight:700;border-radius:8px;padding:3px 4px;text-align:center;white-space:nowrap;color:#fff;overflow:hidden}
#hm .ch small{display:block;font-size:10px;opacity:.85;font-weight:600}
#hm .ch i{font-style:normal}#hm .ch .sp{display:none}#hm .ch .pt{display:block}
#hm .tools{display:flex;align-items:center;gap:8px;padding-top:4px}
#hm .tools{align-items:flex-start}
#hm .tools .nt{flex:1;font-size:10.5px;color:var(--mut);line-height:1.5;margin:0;padding-left:16px}
#hm .lk{background:none;border:0;color:var(--gold);font-size:12px;font-weight:700;padding:4px 2px;min-height:32px;white-space:nowrap;font-family:inherit;cursor:pointer}
#hm .dt{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;padding-top:6px}
#hm .dt h3{font-size:12px;margin:0 0 3px}
#hm .dt ol{list-style:none;margin:0;padding:0}
#hm .dt li{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;gap:6px;text-align:right;font-size:11px;padding:2.5px 0;border-bottom:1px solid var(--line)}
#hm .dt li .who{text-align:left}
#hm .dt .hd{color:var(--mut);font-size:10px;border-bottom:1px solid var(--line)}
#hm .dt li:last-child{border-bottom:0}
#hm .dt .who{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#hm .lk:focus:not(:focus-visible){outline:none}
#hm .u{color:#ff5a5f}#hm .d{color:#30c27a}#hm .f{color:var(--mut)}
@media(min-width:760px){
#hm .bands{height:clamp(620px,78vh,860px)}
#hm .wt{display:block}#hm .sh .avg{display:inline}#hm .cells{gap:3px}
#hm .ch .sp{display:inline}#hm .ch .pt{display:inline}
#hm .big .nm{font-size:20px}#hm .big .pc{font-size:18px}
#hm .dt{grid-template-columns:repeat(2,minmax(0,360px));gap:4px 32px}
#hm .dt li{grid-template-columns:minmax(0,1fr) 64px 64px 60px;font-size:11.5px}
}
`;

  let q = {}, built = false, open = false, prev = null;
  let TW = null, TWD = ''; // 占大盤比重（期交所，taiex-w.json，GitHub Actions 每天檢查更新）
  function loadTW() {
    const d = new Date(); const k = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    fetch('taiex-w.json?d=' + k).then((r) => r.json()).then((j) => { TW = j.w || null; TWD = j.date || ''; if (built) { const n = document.getElementById('hmTwd'); if (n) n.textContent = TWD; paint(); } }).catch(() => {});
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fp = (p) => (p > 0 ? '+' : '') + p.toFixed(2) + '%';
  const dc = (p) => p > 0.005 ? 'u' : p < -0.005 ? 'd' : 'f';
  /* 紅漲綠跌，4% 以上最深 */
  function heat(p) {
    if (p == null || Math.abs(p) < 0.05) return '#2a2f37';
    const t = Math.min(Math.abs(p) / 4, 1);
    const a = p > 0 ? [92, 38, 40] : [30, 74, 52], b = p > 0 ? [214, 40, 47] : [16, 150, 84];
    return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
  }

  function build() {
    const el = document.getElementById('hm');
    if (!document.getElementById('hmCss')) {
      const st = document.createElement('style'); st.id = 'hmCss'; st.textContent = CSS; document.head.appendChild(st);
    }
    let h = '<div class="bands">';
    BANDS.forEach((band) => {
      h += '<div class="band">';
      band.forEach((s) => {
        h += `<section class="sec" style="flex:${s.cols} 1 0"><div class="sh"><span>${esc(s.name)}</span><span class="avg" data-avg="${esc(s.name)}"></span></div>`
          + `<div class="cells" style="grid-template-columns:repeat(${s.cols},minmax(0,1fr))">`;
        s.stocks.forEach((x) => {
          let sp = '';
          if (x[3] > 1) sp += 'grid-column:span ' + x[3] + ';';
          if (x[4] > 1) sp += 'grid-row:span ' + x[4] + ';';
          h += `<a class="cell${(x[3] || 1) >= 2 ? ' big' : ''}" data-c="${x[0]}" href="../eps.html#${x[0]}" target="ltjx"${sp ? ` style="${sp}"` : ''} title="${x[0]} ${esc(x[1])} · 權重 ${x[2].toFixed(2)}%（點一下開料敵機先）">`
            + `<div class="nm${x[1].length >= 5 ? ' long' : ''}">${esc(x[1])}</div><div class="pc">—</div><div class="wt">權重 ${x[2].toFixed(2)}%</div></a>`;
        });
        h += '</div></section>';
      });
      h += '</div>';
    });
    h += `</div><section class="mv">
      <div class="mr"><span class="mt u">誰在拉</span><div class="chs" id="hmPull"></div></div>
      <div class="mr"><span class="mt d">誰在跌</span><div class="chs" id="hmDrag"></div></div>
      <div class="dt" id="hmDt" hidden><div><h3 class="u">拉抬大盤前 10 名</h3><ol id="hmPullL"></ol></div><div><h3 class="d">拖累大盤前 10 名</h3><ol id="hmDragL"></ol></div></div>
      <div class="tools"><ol class="nt">
        <li>「誰在拉／誰在跌」和前 10 名：看對大盤（加權指數）的貢獻。</li>
        <li>大盤％＝占大盤比重 × 漲跌幅；點數＝昨收指數 × 大盤％。</li>
        <li>占大盤比重：<a href="https://www.taifex.com.tw/cht/9/futuresQADetail" target="_blank" rel="noopener" style="color:var(--mut)">期交所</a>（資料日 <span id="hmTwd">${TWD || '—'}</span>，每月底更新），點數為接近值。</li>
        <li>格子大小、產業分區：0050 權重（元大投信 ${WDATE}）。</li>
        <li>紅漲綠跌，點格子開料敵機先。</li>
      </ol><button type="button" class="lk" id="hmExp">展開前 10 名</button></div>
    </section>`;
    el.innerHTML = h;
    document.getElementById('hmExp').onclick = () => {
      open = !open;
      document.getElementById('hmDt').hidden = !open;
      document.getElementById('hmExp').textContent = open ? '收起' : '展開前 10 名';
    };
    document.getElementById('hmDt').hidden = !open;
    built = true;
  }

  function paint() {
    if (!built) build();
    document.querySelectorAll('#hm .cell').forEach((cell) => {
      const x = q[cell.dataset.c], pc = cell.querySelector('.pc');
      if (x && x.pct != null) { pc.textContent = fp(x.pct); cell.style.background = heat(x.pct); }
      else { pc.textContent = '—'; cell.style.background = heat(null); }
    });
    BANDS.forEach((b) => b.forEach((s) => {
      let ws = 0, acc = 0;
      s.stocks.forEach((x) => { const v = q[x[0]]; if (v && v.pct != null) { acc += x[2] * v.pct; ws += x[2]; } });
      const el = document.querySelector(`#hm [data-avg="${s.name}"]`);
      if (el && ws) { const a = acc / ws; el.textContent = fp(a); el.className = 'avg ' + dc(a); }
    }));
    /* 對大盤的貢獻：k＝占大盤比重×漲跌幅（%），pt＝昨收指數×k（點） */
    const rows = STOCKS.map((s) => {
      const v = q[s.c], w = TW && TW[s.c];
      const k = v && v.pct != null && w != null ? w * v.pct / 100 : null;
      return { c: s.c, n: s.n, pct: v ? v.pct : null, k: k, pt: k != null && prev ? prev * k / 100 : null };
    }).filter((r) => r.k != null).sort((a, b) => b.k - a.k);
    const pull = rows.slice(0, 10).filter((r) => r.k > 0), drag = rows.slice(-10).reverse().filter((r) => r.k < 0);
    const kk = (v) => (v > 0 ? '+' : '') + (Math.abs(v) >= 0.1 ? v.toFixed(2) : v.toFixed(3)) + '%';
    const pp = (v) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : 1) + ' 點';
    const chips = (l) => l.slice(0, 3).map((r) => `<span class="ch" style="background:${heat(r.pct)}">${esc(r.n)} ${fp(r.pct)}<small>大盤 ${kk(r.k)}<i class="sp">・</i><i class="pt">${pp(r.pt)}</i></small></span>`).join('') || `<span class="nt" style="font-size:10.5px;color:var(--mut)">${TW ? '目前沒有' : '大盤比重載入中…'}</span>`;
    const head = '<li class="hd"><span class="who">股票</span><span>漲跌</span><span>大盤</span><span>點數</span></li>';
    const items = (l) => head + l.map((r) => `<li><span class="who">${esc(r.n)}</span><span class="${dc(r.pct)}">${fp(r.pct)}</span><span>${kk(r.k)}</span><span>${pp(r.pt)}</span></li>`).join('');
    document.getElementById('hmPull').innerHTML = chips(pull);
    document.getElementById('hmDrag').innerHTML = chips(drag);
    document.getElementById('hmPullL').innerHTML = items(pull);
    document.getElementById('hmDragL').innerHTML = items(drag);
  }

  window.HM = {
    /* GAS 自選一次最多 40 檔：拆兩批 */
    codes() { const c = STOCKS.map((s) => s.c); const h = Math.ceil(c.length / 2); return [c.slice(0, h).join(','), c.slice(h).join(',')]; },
    show() { if (!TW) loadTW(); if (!built) build(); },
    quotes(list) {
      const i = list[0] && list[0].idx;
      if (i && i.p != null && i.chg != null) prev = i.p - i.chg;
      list.forEach((d) => (d && d.groups || []).forEach((g) => (g.items || []).forEach((x) => {
        if (x.pct != null || !q[x.c]) q[x.c] = { pct: x.pct, p: x.p };
      })));
      paint();
    }
  };
})();
