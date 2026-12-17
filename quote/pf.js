/* 彈指神通・庫存損益 v1
 * 資料：持股／快照／設定 → GAS POST（要密碼）；即時報價 → 主程式的 ?tab=自選&codes=（同一份 5 秒快取）
 *      收盤參考價、除權息、料敵機先今年預估 EPS → pf-ref.json（GitHub Actions 每天更新的公開資料）
 * 外部ROE = 料敵機先今年預估 EPS ÷ 自己的均價（ETF、沒有預估 EPS 的留空）
 * 損益：總損益 = 市值 − 預扣賣出手續費與證交稅 − 總成本；今日損益 = Σ 股數 ×（現價 − 昨收）＋ 今天除息的現金股利
 * β：pf-beta.json（GitHub Actions 每天算的個股 β）；投組 β = 市值加權；連動度用單一指數模型估 R²；期貨避險口數 = 市值 × β ÷（加權指數 × 每點金額）
 */
(function () {
  const VIEWS = ['即時損益', '資產變化', '報酬日曆'];
  const PERIODS = [[5, '一週'], [21, '一月'], [63, '一季'], ['ytd', '年初至今'], [250, '一年'], ['all', '全部']];
  const PERF = [['r1', '近1日'], ['r5', '近一週'], ['r20', '近一月'], ['r63', '近一季'], ['ytd', '年初至今'], ['r250', '近一年']];
  const COLS = [['eroe', '外部ROE'], ['p', '現價'], ['today', '持股單日損益'], ['pl', '持股總損益'], ['sh', '股數'], ['avg', '均價'], ['mv', '市值'], ['beta', 'β'], ['r5', '近5日'], ['r20', '近20日'], ['ytd', '今年以來'], ['div', '今年現金股利']];
  const EPS_URL = '../eps.html#';
  const MAX_CODES = 40;

  const st = {
    gas: '', tk: null, data: null, ref: null, q: {}, qd: null, open: false,
    view: 0, acct: '全部', sortK: 'mv', sortD: -1, period: 21, perfK: 'r20', calM: null,
    busy: false, err: '', shown: false, gate: 'login', beta: null, idx: null, hedge: false
  };
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } } };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n, d = 0) => n == null || !isFinite(n) ? '—' : (n < 0 ? '-' : '') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sgn = (n, d = 0) => n == null || !isFinite(n) ? '—' : (n > 0 ? '+' : '') + fmt(n, d);
  const cls = (n) => n > 0 ? 'up' : n < 0 ? 'dn' : 'mut';
  const short = (n) => Math.abs(n) >= 10000 ? sgn(n / 10000, 2) + '萬' : sgn(n);
  const fmtP = (p) => p == null ? '—' : fmt(p, p >= 1000 ? 0 : p >= 100 ? 1 : 2);
  const md = (s) => { s = String(s || ''); return s.length === 8 ? Number(s.slice(4, 6)) + '/' + Number(s.slice(6)) : s; };
  const ymdNow = () => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); return p.replace(/-/g, ''); };
  const isEtf = (c) => /^00/.test(c);
  const isBond = (c) => /^00\d+B$/.test(c);

  /* ---------- 對外 ---------- */
  const PF = {
    init(o) { st.gas = o.gas; st.tk = validTk(); },
    show() { st.shown = true; if (!$('pf').dataset.ready) { $('pf').dataset.ready = '1'; bind(); } if (st.tk && !st.data) loadAll(); paint(); },
    hide() { st.shown = false; },
    codes() { return allCodes().slice(0, MAX_CODES).join(','); },
    quotes(d) { // 主程式每次取到報價時呼叫
      if (d.idx && d.idx.p > 0) st.idx = d.idx.p;
      (d.groups || []).forEach((g) => g.items.forEach((x) => {
        if (x.p == null) return;
        st.q[x.c] = { p: x.p, y: x.nt ? x.p : Math.round((x.p - (x.chg || 0)) * 100) / 100, n: x.n, nt: !!x.nt };
      }));
      st.qd = d.date; st.open = !!d.open; st.stale = !!d.stale;
      if (st.shown && st.data && !$('pfModal')) paint();
    }
  };
  window.PF = PF;

  function validTk() {
    const t = store.get('pf.tk');
    const m = t && t.match(/^[^.]+\.(\d{13})\./); // 帳號.到期.簽章
    return m && Number(m[1]) > Date.now() + 6e4 ? t : null;
  }

  async function post(body) {
    const r = await fetch(st.gas, { method: 'POST', body: JSON.stringify(body) });
    const j = await r.json();
    if (j.error === 'LOGIN') { st.tk = null; st.data = null; store.set('pf.tk', null); paint(); throw new Error('請重新登入'); }
    if (j.error) throw new Error(j.error);
    return j;
  }

  async function loadAll() {
    st.busy = true; st.err = ''; paint();
    try {
      const [d] = await Promise.all([post({ a: 'get', tk: st.tk }), loadRef()]);
      st.data = d;
      if (window.pfReload) window.pfReload(); // 讓主程式用新的代號清單抓報價
    } catch (e) { st.err = e.message; }
    st.busy = false; paint();
  }

  async function loadRef() {
    if (st.ref) return;
    try {
      const r = await fetch('pf-ref.json?d=' + ymdNow() + (new Date().getHours() >= 15 ? 'b' : 'a'));
      if (r.ok) st.ref = await r.json();
    } catch (e) { /* 沒有參考資料也能用，只是少了期間報酬與股利 */ }
    if (!st.ref) st.ref = { px: {}, nm: {}, ex: {}, k: {} };
    try {
      const r = await fetch('pf-beta.json?d=' + ymdNow() + (new Date().getHours() >= 17 ? 'b' : 'a'));
      if (r.ok) { const b = await r.json(); b.ovs = new Set(b.ov || []); st.beta = b; }
    } catch (e) { /* 還沒有 β 資料就不顯示 */ }
  }

  function allCodes() {
    if (!st.data) return [];
    const s = [];
    Object.values(st.data.accts).forEach((l) => l.forEach((r) => { if (s.indexOf(r[0]) < 0) s.push(r[0]); }));
    return s;
  }
  const acctNames = () => st.data ? st.data.order.filter((a) => st.data.accts[a]) : [];
  const nameOf = (c, fb) => (st.q[c] && st.q[c].n) || (st.ref && st.ref.nm[c]) || fb || c;

  /* ---------- 計算 ---------- */
  function sellCost(c, mv) {
    if (!(mv > 0)) return 0;
    const s = st.data.set;
    const fee = Math.max(s.minFee, Math.floor(mv * 0.001425 * s.disc));
    const rate = isBond(c) ? s.taxBond : isEtf(c) ? s.taxEtf : s.taxStk;
    return fee + Math.floor(mv * rate / 100);
  }
  function priceOf(c) {
    const q = st.q[c];
    if (q) return { p: q.p, y: q.y, live: true };
    const px = st.ref && st.ref.px[c];
    if (px && px['0']) return { p: px['0'], y: px['1'] || px['0'], live: false };
    return { p: null, y: null, live: false };
  }
  const curDay = () => st.qd || (st.ref && st.ref.ds) || ymdNow();

  // 除權息：今年、除息日 ≤ 今天（含）算已領；之後的列為「將除息」
  function divInfo(c, shares, acct) {
    const ev = (st.ref && st.ref.ex[c]) || [];
    const today = ymdNow(), y = today.slice(0, 4);
    let got = 0, todayCash = 0, next = null;
    ev.forEach((e) => {
      const [d, cash] = e;
      if (d.slice(0, 4) !== y || !(cash > 0)) return;
      if (d <= today) {
        const sh = sharesOn(acct, c, d);
        const amt = cash * (sh == null ? shares : sh);
        got += amt; if (d === curDay()) todayCash += cash * shares;
      } else if (!next) next = { d: d, cash: cash };
    });
    return { got: Math.round(got), todayCash: Math.round(todayCash), next: next };
  }
  // 除息日前一個交易日的持股（有快照才知道；沒有就用目前股數）
  function sharesOn(acct, c, d) {
    let bd = '';
    st.data.snaps.forEach((r) => { if (r[2] === c && r[0] < d && r[0] > bd && (acct === '全部' || r[1] === acct)) bd = r[0]; });
    if (!bd) return null;
    let n = 0;
    st.data.snaps.forEach((r) => { if (r[0] === bd && r[2] === c && (acct === '全部' || r[1] === acct)) n += r[3]; });
    return n;
  }

  function positions(acct) {
    const list = acct === '全部' ? acctNames().flatMap((a) => st.data.accts[a].map((r) => [a].concat(r))) : (st.data.accts[acct] || []).map((r) => [acct].concat(r));
    const m = {};
    list.forEach(([a, c, n, sh, cost]) => {
      const pr = priceOf(c);
      const mv = pr.p == null ? 0 : pr.p * sh;
      const x = m[c] || (m[c] = { c: c, n: nameOf(c, n), sh: 0, cost: 0, mv: 0, net: 0, today: 0, p: pr.p, y: pr.y, live: pr.live });
      x.sh += sh; x.cost += cost; x.mv += mv; x.net += mv - sellCost(c, mv);
      if (pr.p != null) x.today += (pr.p - pr.y) * sh;
    });
    const R = Object.values(m);
    let tot = 0;
    R.forEach((x) => {
      const dv = divInfo(x.c, x.sh, acct);
      x.div = dv.got; x.next = dv.next; x.today += dv.todayCash;
      x.pl = x.p == null ? null : x.net - x.cost;
      x.plp = x.pl != null && x.cost > 0 ? x.pl / x.cost * 100 : null;
      x.avg = x.sh ? x.cost / x.sh : null;
      const ep = st.ref && st.ref.eps && st.ref.eps[x.c];
      x.eps = typeof ep === 'number' && !isEtf(x.c) ? ep : null;
      x.eroe = x.eps != null && x.avg > 0 ? x.eps / x.avg * 100 : null;
      x.chgp = x.p != null && x.y ? (x.p / x.y - 1) * 100 : null;
      Object.assign(x, perfOf(x.c, x.p, x.y));
      const bb = st.beta && st.beta.b[x.c];
      x.beta = bb ? bb[0] : null; x.r2 = bb ? bb[1] : null; x.ve = bb ? bb[2] / 1e6 : null; x.ov = !!(bb && st.beta.ovs.has(x.c));
      tot += x.mv;
    });
    R.forEach((x) => { x.w = tot ? x.mv / tot * 100 : 0; });
    return R;
  }

  // 個股期間報酬（價格報酬，未含息）：用 pf-ref 的收盤參考點
  function perfOf(c, p, y) {
    const px = st.ref && st.ref.px[c];
    const o = { r1: p != null && y ? (p / y - 1) * 100 : null };
    if (!px || p == null) return Object.assign(o, { r5: null, r20: null, r63: null, ytd: null, r250: null });
    const after = st.qd && st.ref.ds && st.qd > st.ref.ds; // 報價比參考資料新一天（盤中）
    const r = (k) => { const b = px[String(after ? k - 1 : k)]; return b ? (p / b - 1) * 100 : null; };
    o.r5 = r(5); o.r20 = r(20); o.r63 = r(63); o.r250 = r(250);
    o.ytd = px.ye ? (p / px.ye - 1) * 100 : null;
    return o;
  }

  // 每日損益序列（快照＋今天即時）：[{d, pl, base, mv}]
  function series(acct) {
    const by = {};
    st.data.snaps.forEach(([d, a, c, sh, cl, pv]) => {
      if (acct !== '全部' && a !== acct) return;
      const x = by[d] || (by[d] = { d: d, pl: 0, base: 0, mv: 0, ex: [] });
      x.pl += sh * (cl - pv); x.base += sh * pv; x.mv += sh * cl;
      x.ex.push([c, sh]);
    });
    // 快照日的除息現金股利
    Object.values(by).forEach((x) => {
      x.ex.forEach(([c, sh]) => ((st.ref && st.ref.ex[c]) || []).forEach((e) => { if (e[0] === x.d && e[1] > 0) x.pl += e[1] * sh; }));
      delete x.ex;
    });
    const today = curDay();
    const R = positions(acct);
    if (R.some((x) => x.live) && (st.open || !by[today])) {
      const pl = R.reduce((s, x) => s + x.today, 0), mv = R.reduce((s, x) => s + x.mv, 0);
      by[today] = { d: today, pl: pl, base: R.reduce((s, x) => s + (x.y || 0) * x.sh, 0), mv: mv, live: true };
    }
    return Object.values(by).filter((x) => x.base > 0 || x.mv > 0).sort((a, b) => a.d < b.d ? -1 : 1);
  }

  /* ---------- 畫面 ---------- */
  function bind() {
    $('pf').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pf]'); if (!b) return;
      const [k, v] = b.dataset.pf.split(':');
      if (k === 'view') { st.view = +v; paint(); }
      else if (k === 'acct') { st.acct = b.dataset.a; paint(); }
      else if (k === 'sort') { if (st.sortK === v) st.sortD *= -1; else { st.sortK = v; st.sortD = -1; } paint(); }
      else if (k === 'per') { st.period = /^\d+$/.test(v) ? +v : v; paint(); }
      else if (k === 'perf') { st.perfK = v; paint(); }
      else if (k === 'cal') { const m = st.calM; st.calM = new Date(m.getFullYear(), m.getMonth() + Number(v), 1); paint(); }
      else if (k === 'edit') openEdit();
      else if (k === 'imp') openImport();
      else if (k === 'newacct') openImport(true);
      else if (k === 'login') login();
      else if (k === 'gate') { st.gate = v; st.err = ''; paint(); }
      else if (k === 'reg') register();
      else if (k === 'reset') resetPw();
      else if (k === 'pw') openPw();
      else if (k === 'retry') loadAll();
      else if (k === 'hedge') { st.hedge = !st.hedge; paint(); }
    });
    $('pf').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.gate')) { const b = $('pf').querySelector('.gate .pb.gold'); if (b) b.click(); } });
  }

  async function login() {
    const id = $('pfId').value.trim(), pw = $('pfPw').value;
    if (!id || !pw) { st.err = '請輸入帳號和密碼'; paint(); return; }
    store.set('pf.id', id);
    st.busy = true; st.err = ''; paint();
    try {
      const j = await post({ a: 'login', id: id, pw: pw });
      st.tk = j.tk; store.set('pf.tk', j.tk);
      st.busy = false;
      await loadAll();
    } catch (e) { st.err = e.message; st.busy = false; paint(); }
  }

  const val = (id) => { const x = $(id); return x ? x.value : ''; };
  async function gateCall(body, after) {
    st.busy = true; st.err = ''; paint();
    try {
      const j = await post(body);
      st.tk = j.tk; store.set('pf.tk', j.tk); store.set('pf.id', body.id);
      st.busy = false; st.gate = 'login';
      if (j.rc) showRc(j.rc, after);
      await loadAll();
    } catch (e) { st.err = e.message; st.busy = false; paint(); }
  }
  function register() {
    const id = val('pfId').trim(), pw = val('pfPw'), pw2 = val('pfPw2');
    if (pw !== pw2) { st.err = '兩次密碼不一樣'; paint(); return; }
    gateCall({ a: 'reg', id: id, name: val('pfName'), pw: pw, code: val('pfCode') }, '註冊完成');
  }
  function resetPw() {
    const pw = val('pfPw'), pw2 = val('pfPw2');
    if (pw !== pw2) { st.err = '兩次密碼不一樣'; paint(); return; }
    gateCall({ a: 'reset', id: val('pfId').trim(), rc: val('pfRc'), pw: pw }, '密碼已重設');
  }
  // 復原碼只出現這一次
  function showRc(rc, title) {
    modal(`<div class="bar"><b>${esc(title || '你的復原碼')}</b><button class="pb gold" data-r="x">我記下來了</button></div>
      <div style="font-size:24px;text-align:center;letter-spacing:2px;padding:14px 0" class="num">${esc(rc)}</div>
      <div class="note"><b>請截圖或抄下來，只會顯示這一次。</b><br>忘記密碼時，用「帳號＋這組復原碼」就能自己重設密碼。重設後會換一組新的復原碼。</div>`);
    $('pfSheet').onclick = (e) => { if (e.target.closest('[data-r]')) closeModal(); };
  }

  function paint() {
    if (!st.shown) return;
    const el = $('pf');
    if (!st.tk) {
      // 重畫前記住已填的內容（填錯一欄不用全部重打）；切換登入／註冊時清掉密碼
      const keep = {};
      el.querySelectorAll('.gate input').forEach((x) => { keep[x.id] = x.value; });
      if (st.gateWas !== st.gate) Object.keys(keep).forEach((k) => { if (/Pw|Code|Rc|Cf/.test(k)) delete keep[k]; });
      st.gateWas = st.gate;
      const g = st.gate, idv = esc(store.get('pf.id') || '');
      const tabs = `<div class="seg">${[['login', '登入'], ['reg', '註冊'], ['reset', '忘記密碼']].map(([k, l]) => `<button class="pc2 ${g === k ? 'on' : ''}" data-pf="gate:${k}">${l}</button>`).join('')}</div>`;
      const body = g === 'reg' ? `
        <input id="pfId" autocomplete="username" autocapitalize="none" placeholder="帳號（英文字母、數字，3～20 字）">
        <input id="pfName" maxlength="12" placeholder="顯示名稱（例：小明，可不填）">
        <input id="pfPw" type="password" autocomplete="new-password" placeholder="密碼（至少 6 個字）">
        <input id="pfPw2" type="password" autocomplete="new-password" placeholder="再輸入一次密碼">
        <input id="pfCode" autocapitalize="none" placeholder="邀請碼（向站長索取）">
        <button class="pb gold" data-pf="reg" ${st.busy ? 'disabled' : ''}>${st.busy ? '註冊中…' : '註冊'}</button>`
        : g === 'reset' ? `
        <input id="pfId" autocomplete="username" autocapitalize="none" placeholder="帳號" value="${idv}">
        <input id="pfRc" autocapitalize="characters" placeholder="復原碼（註冊時給的 12 碼）">
        <input id="pfPw" type="password" autocomplete="new-password" placeholder="新密碼（至少 6 個字）">
        <input id="pfPw2" type="password" autocomplete="new-password" placeholder="再輸入一次新密碼">
        <button class="pb gold" data-pf="reset" ${st.busy ? 'disabled' : ''}>${st.busy ? '處理中…' : '重設密碼'}</button>`
        : `
        <input id="pfId" autocomplete="username" autocapitalize="none" placeholder="帳號" value="${idv}">
        <input id="pfPw" type="password" autocomplete="current-password" placeholder="密碼">
        <button class="pb gold" data-pf="login" ${st.busy ? 'disabled' : ''}>${st.busy ? '登入中…' : '進入'}</button>`;
      el.innerHTML = `<div class="gate">
        <div style="font-size:14px;color:var(--sub)">庫存是私人資料，請登入</div>${tabs}${body}
        ${st.err ? `<div class="perr">${esc(st.err)}</div>` : ''}
        <div class="mut" style="font-size:11px;text-align:center;line-height:1.6" id="pfGateTip">${g === 'reset' ? '沒有復原碼的話，請找站長在試算表幫你處理' : '註冊要邀請碼，請向站長索取'}<br>登入後這台裝置記住 30 天・每個人只看得到自己的庫存</div></div>`;
      Object.keys(keep).forEach((k) => { const x = $(k); if (x && keep[k]) x.value = keep[k]; });
      return;
    }
    if (!st.data) {
      el.innerHTML = st.err ? `<div class="perr">${esc(st.err)}</div><button class="pb" data-pf="retry">重試</button>` : '<div class="skel"></div>';
      return;
    }
    const names = acctNames();
    if (st.acct !== '全部' && names.indexOf(st.acct) < 0) st.acct = '全部';
    const head = `<div class="bar"><div class="seg">${VIEWS.map((v, i) => `<button class="pc2 ${i === st.view ? 'on' : ''}" data-pf="view:${i}">${v}</button>`).join('')}</div>
      <div class="seg"><button class="pb" data-pf="imp">⇩ 匯入</button><button class="pb" data-pf="edit">✎ 持股</button></div></div>
      ${names.length ? `<div class="row">${(names.length > 1 ? ['全部'].concat(names) : names).map((a) => `<button class="pc2 ${a === st.acct || (names.length === 1 && st.acct === '全部') ? 'on' : ''}" data-pf="acct" data-a="${esc(a)}">${esc(a)}</button>`).join('')}<button class="pc2" data-pf="newacct">＋ 帳戶</button></div>` : ''}
      ${st.err ? `<div class="perr">${esc(st.err)}</div>` : ''}
      ${st.data.needPw ? `<div class="note" style="border-color:var(--gold);color:var(--sub)">你還在用站長給的初始密碼，<a href="#" data-pf="pw" onclick="return false" style="color:var(--gold)">點這裡改成自己的密碼</a>（改完站長也看不到）。</div>` : ''}`;
    if (!allCodes().length) {
      el.innerHTML = head + `<div class="card empty">還沒有持股。<br>點「⇩ 匯入」從券商網頁複製庫存表貼上，或點「✎ 持股」一筆一筆輸入。</div>`;
      return;
    }
    el.innerHTML = head + [viewLive, viewAsset, viewCal][st.view]();
  }

  function sinceNote() {
    const s = st.data.set.since;
    return s ? `每日資料自 ${md(s)} 起累積` : '每日資料從上線後第一個交易日收盤開始累積';
  }

  function viewLive() {
    const R = positions(st.acct);
    const sum = (k) => R.reduce((s, x) => s + (x[k] || 0), 0);
    const mv = sum('mv'), cost = sum('cost'), today = sum('today'), pl = sum('pl'), div = sum('div');
    const base = R.reduce((s, x) => s + (x.y || 0) * x.sh, 0);
    const S = series(st.acct).slice(-40);
    const mx = Math.max(1, ...S.map((x) => Math.abs(x.pl)));
    const w = 400 / Math.max(S.length, 20);
    R.sort((a, b) => { const va = st.sortK === 'c' ? a.c : a[st.sortK], vb = st.sortK === 'c' ? b.c : b[st.sortK]; return ((va == null ? -1e15 : va) > (vb == null ? -1e15 : vb) ? 1 : -1) * st.sortD; });
    const cell = (x, k) => {
      switch (k) {
        case 'eroe': return x.eroe == null ? '' : `<span class="num">${fmt(x.eroe, 2)}%</span>`;
        case 'p': return x.p == null ? '—' : `<span class="num ${cls(x.chgp)}">${fmtP(x.p)}</span><span class="sm num ${cls(x.chgp)}">${sgn(x.chgp, 2)}%</span>`;
        case 'today': return `<span class="num ${cls(x.today)}">${sgn(Math.round(x.today))}</span>`;
        case 'pl': return x.pl == null ? '—' : `<span class="num ${cls(x.pl)}">${sgn(Math.round(x.pl))}</span><span class="sm num ${cls(x.pl)}">${sgn(x.plp, 2)}%</span>`;
        case 'sh': return `<span class="num">${fmt(x.sh)}</span>`;
        case 'avg': return `<span class="num">${fmt(x.avg, 2)}</span><span class="sm mut">成本 ${fmt(x.cost)}</span>`;
        case 'mv': return `<span class="num">${fmt(x.mv)}</span><span class="sm mut">${x.w.toFixed(1)}%</span>`;
        case 'beta': return x.beta == null ? '<span class="mut">—</span>' : `<span class="num">${x.beta.toFixed(2)}</span><span class="sm mut">${x.ov ? '海外・偏低' : '連動' + linkLv(x.r2)}</span>`;
        case 'div': return `<span class="num">${x.div ? fmt(x.div) : '—'}</span>${x.next ? `<span class="sm" style="color:var(--gold)">${md(x.next.d)} 將除息 ${fmt(x.next.cash, 2)}</span>` : ''}`;
        default: return x[k] == null ? '<span class="mut">—</span>' : `<span class="num ${cls(x[k])}">${sgn(x[k], 2)}%</span>`;
      }
    };
    const nameCell = (x) => {
      const inner = `<div class="nm">${esc(x.n)}</div><div class="cd">${esc(x.c)}${x.live ? '' : ' · 收盤價'}</div>`;
      return /^[1-9]\d{3}$/.test(x.c) ? `<a href="${EPS_URL}${esc(x.c)}" target="ltjx" style="color:inherit">${inner}</a>` : inner;
    };
    const lbl = st.open ? '今日損益' : `${md(curDay())} 損益`;
    const over = allCodes().length > MAX_CODES ? `<div class="note">持股超過 ${MAX_CODES} 檔，超出的用最近收盤價計算。</div>` : '';
    return `<div class="sum">
      <div class="box"><div class="l">${lbl}</div><div class="v num ${cls(today)}">${sgn(Math.round(today))}</div><div class="bs num ${cls(today)}">${base ? sgn(today / base * 100, 2) + '%' : ''}</div></div>
      <div class="box"><div class="l">總損益＋今年股利</div><div class="v num ${cls(pl + div)}">${sgn(Math.round(pl + div))}</div><div class="bs num ${cls(pl + div)}">${cost ? sgn((pl + div) / cost * 100, 2) + '%' : ''}</div></div>
      <div class="box"><div class="l">股票市值</div><div class="v num">${fmt(mv)}</div><div class="bs mut">成本 ${fmt(cost)}</div></div>
      <div class="box"><div class="l">今年現金股利</div><div class="v num">${fmt(div)}</div><div class="bs mut">依除息日持股估算</div></div>
    </div>
    ${riskCard(R)}
    <div class="card"><div class="ct"><span>每日損益（近 ${S.length} 日）</span><span class="mut num" style="font-weight:400;font-size:10.5px">${S.length ? '最大 ' + fmt(mx) : ''}</span></div>
      ${S.length >= 1 ? `<svg viewBox="0 0 400 80" width="100%" height="80" preserveAspectRatio="none"><line x1="0" y1="40" x2="400" y2="40" stroke="#16304f"/>${S.map((d, i) => { const h = Math.abs(d.pl) / mx * 38; return `<rect x="${(i * w + w * 0.15).toFixed(1)}" y="${(d.pl > 0 ? 40 - h : 40).toFixed(1)}" width="${(w * 0.7).toFixed(1)}" height="${Math.max(h, 0.8).toFixed(1)}" fill="${d.pl > 0 ? '#ff7a45' : '#3dd9b8'}"${d.live ? ' opacity=".6"' : ''}><title>${md(d.d)} ${sgn(Math.round(d.pl))}</title></rect>`; }).join('')}</svg>` : ''}
      <div class="hint">${sinceNote()}${S.length && S[S.length - 1].live ? '・最右淡色＝今天即時' : ''}</div>
    </div>
    ${over}
    <div class="card" style="padding:4px 0">
      <div class="tw"><table><thead><tr><th data-pf="sort:c">持股${st.sortK === 'c' ? (st.sortD > 0 ? '▲' : '▼') : ''}</th>${COLS.map(([k, l]) => `<th data-pf="sort:${k}" class="${st.sortK === k ? 'on' : ''}">${l}${st.sortK === k ? (st.sortD > 0 ? '▲' : '▼') : ''}</th>`).join('')}</tr></thead>
      <tbody>${R.map((x) => `<tr><td>${nameCell(x)}</td>${COLS.map(([k]) => `<td>${cell(x, k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="hint">← 左右滑看更多欄位・點欄名排序・點股名開料敵機先</div>
    </div>
    <div class="note">${esc(st.data.name || '')} 已登入・<a href="#" data-pf="pw" onclick="return false">改密碼</a><br>外部ROE＝料敵機先${st.ref && st.ref.epsy ? ' ' + st.ref.epsy + ' 年' : '今年'}預估 EPS ÷ 你的均價（ETF、沒有預估的留空）。<br>總損益＝市值 − 預扣賣出手續費（${discTxt()}，最低 ${st.data.set.minFee} 元）與證交稅（股票 ${st.data.set.taxStk}%、ETF ${st.data.set.taxEtf}%、債券 ETF ${st.data.set.taxBond}%）− 總成本。現金股利依證交所／櫃買除權息資料 × 除息日持股估算（上線前用目前股數）。${st.stale ? '<br><span style="color:var(--gold)">報價暫時連不上，顯示上一筆。</span>' : ''}</div>`;
  }
  /* ---------- β 與期貨避險 ---------- */
  const linkLv = (r2) => r2 == null ? '—' : r2 >= 0.7 ? '高' : r2 >= 0.4 ? '中' : '低';
  function riskOf(R) {
    if (!st.beta) return null;
    const mv = R.reduce((s, x) => s + x.mv, 0);
    const B = R.filter((x) => x.beta != null && x.mv > 0);
    const mvB = B.reduce((s, x) => s + x.mv, 0);
    if (!(mv > 0) || !(mvB > 0)) return null;
    const bp = B.reduce((s, x) => s + x.mv * x.beta, 0) / mvB;
    const sys = bp * bp * st.beta.vm;
    const res = B.reduce((s, x) => s + Math.pow(x.mv / mvB, 2) * x.ve, 0);
    const r2 = sys + res > 0 ? sys / (sys + res) : null;
    const idx = st.idx || (st.beta.ix && Object.values(st.beta.ix)[0]) || null;
    const expo = mv * bp; // 沒有 β 的部位當作跟其他持股一樣
    return { mv: mv, cov: mvB / mv * 100, bp: bp, r2: r2, idx: idx, expo: expo, ov: B.some((x) => x.ov), live: !!st.idx };
  }
  function riskCard(R) {
    const k = riskOf(R);
    if (!k) return '';
    const drop = -k.bp * 10;
    const head = `<div class="risk" data-pf="hedge"><span>投組 β <b class="num">${k.bp.toFixed(2)}</b></span><span>連動度 <b>${linkLv(k.r2)}</b></span><span>大盤跌 10% → 約 <b class="num ${cls(drop)}">${sgn(drop, 1)}%</b>（${short(Math.round(k.expo * -0.1))}）</span><span class="mut">${st.hedge ? '▾' : '▸'} 期貨避險</span></div>`;
    let body = '';
    if (st.hedge) {
      if (!(k.bp > 0.05) || !k.idx) body = `<div class="hb">${!k.idx ? '暫時拿不到加權指數，無法換算口數。' : '你的持股跟大盤幾乎不同向，用放空期貨避險沒有意義。'}</div>`;
      else {
        const mtx = k.idx * 50, tmf = k.idx * 10;
        const nM = k.expo / mtx, nT = k.expo / tmf;
        body = `<div class="hb">
          <div>持股約等於 <b class="num">${fmt(Math.round(k.expo))}</b> 元的大盤（市值 ${fmt(Math.round(k.mv))} × β ${k.bp.toFixed(2)}）</div>
          <div>${nT < 0.5 ? '部位比 1 口微台還小，用期貨避險會變成過度避險。' : `完全避險要放空：${nM >= 0.5 ? `<b>小台 ${Math.round(nM)} 口</b>（${nM.toFixed(1)}）或 ` : ''}<b>微台 ${Math.round(nT)} 口</b>（${nT.toFixed(1)}）`}</div>
          <div class="mut">白話：大盤跌了，期貨賺的錢幫你補股票的虧損；大盤漲了，股票賺的也要從期貨吐回去。</div>
          ${k.r2 != null && k.r2 < 0.4 ? '<div style="color:var(--gold)">⚠ 你的持股跟大盤連動度低：大盤沒跌、你的股票自己跌時，期貨補不到。</div>' : ''}
          ${k.cov < 95 ? `<div style="color:var(--gold)">⚠ 只有 ${k.cov.toFixed(0)}% 的市值算得出 β（新上市不到 60 天的沒有），其餘當作一樣處理。</div>` : ''}
          ${k.ov ? '<div class="mut">含追蹤海外的 ETF：有時差，它們的 β 會偏低。</div>' : ''}
          <div class="mut">換算：加權指數 ${fmt(Math.round(k.idx))}${k.live ? '（即時）' : '（最近收盤）'}，小台每點 50 元、微台每點 10 元；口數四捨五入。未計正逆價差、除息季、保證金與追繳。β 用最近 1 年日報酬（除權息還原）計算，只是試算，不是買賣建議。</div>
        </div>`;
      }
    }
    return `<div class="card" style="padding:6px 10px">${head}${body}</div>`;
  }
  const discTxt = () => { const d = st.data.set.disc; return d >= 1 ? '無折扣' : (Math.round(d * 100) / 10) + ' 折'; };

  function viewAsset() {
    const S = series(st.acct);
    const lab = PERIODS.find((p) => p[0] === st.period)[1];
    let seg;
    if (st.period === 'all') seg = S;
    else if (st.period === 'ytd') seg = S.filter((x) => x.d.slice(0, 4) === curDay().slice(0, 4));
    else seg = S.slice(-st.period);
    let cum = 1, amt = 0;
    const pts = seg.map((x) => { cum *= 1 + (x.base ? x.pl / x.base : 0); amt += x.pl; return cum - 1; });
    const ret = (cum - 1) * 100;
    const full = st.period === 'all' || st.period === 'ytd' ? true : seg.length >= st.period;
    let chart = '';
    if (pts.length >= 2) {
      const all = [0].concat(pts), mn = Math.min(...all), mx = Math.max(...all);
      const xy = all.map((v, i) => `${(i / (all.length - 1) * 400).toFixed(1)},${(70 - (v - mn) / (mx - mn || 1) * 64).toFixed(1)}`).join(' ');
      chart = `<svg viewBox="0 0 400 74" width="100%" height="74" preserveAspectRatio="none"><polyline points="${xy}" fill="none" stroke="${ret >= 0 ? '#ff7a45' : '#3dd9b8'}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
        <div class="mut" style="font-size:10.5px;display:flex;justify-content:space-between"><span>${md(seg[0].d)}</span><span>${md(seg[seg.length - 1].d)}</span></div>`;
    }
    const R = positions(st.acct).sort((a, b) => (b[st.perfK] == null ? -1e9 : b[st.perfK]) - (a[st.perfK] == null ? -1e9 : a[st.perfK]));
    return `<div class="row">${PERIODS.map(([p, l]) => `<button class="pc2 ${p === st.period ? 'on' : ''}" data-pf="per:${p}">${l}</button>`).join('')}</div>
    <div class="card">
      <div class="mut" style="font-size:11px">${esc(st.acct)}・${lab}報酬率${seg.length ? `（${seg.length} 個交易日）` : ''}</div>
      ${seg.length ? `<div style="display:flex;align-items:baseline;gap:10px"><span class="big num ${cls(ret)}">${sgn(ret, 2)}%</span><span class="num ${cls(amt)}">${sgn(Math.round(amt))} 元</span></div>${chart}` : '<div class="empty">還沒有每日資料</div>'}
      <div class="hint">${!full && seg.length ? `資料不足 ${lab}，目前只有 ${seg.length} 天・` : ''}${sinceNote()}</div>
    </div>
    <div class="card" style="padding:4px 0"><div class="ct" style="padding:4px 8px 0">個股表現<span class="mut" style="font-weight:400;font-size:10.5px">股價漲跌（不含息）</span></div>
      <div class="tw"><table><thead><tr><th>名稱</th>${PERF.map(([k, l]) => `<th data-pf="perf:${k}" class="${st.perfK === k ? 'on' : ''}">${l}${st.perfK === k ? '▼' : ''}</th>`).join('')}</tr></thead>
      <tbody>${R.map((x) => `<tr><td><div class="nm">${esc(x.n)}</div><div class="cd">${esc(x.c)}</div></td>${PERF.map(([k]) => `<td><span class="num ${cls(x[k])}">${x[k] == null ? '—' : sgn(x[k], 2) + '%'}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="hint">點欄名換排序${st.ref && st.ref.ds ? `・參考收盤資料 ${md(st.ref.ds)}` : ''}</div></div>
    <div class="note">帳戶報酬率＝每天（當天損益 ÷ 當天開盤前市值）連乘，中途加減碼不會被算成賺賠；當天損益含除息的現金股利。</div>`;
  }

  function viewCal() {
    const S = series(st.acct);
    const map = {};
    S.forEach((x) => { map[x.d] = x; });
    const now = curDay();
    const maxM = new Date(+now.slice(0, 4), +now.slice(4, 6) - 1, 1);
    const minM = S.length ? new Date(+S[0].d.slice(0, 4), +S[0].d.slice(4, 6) - 1, 1) : maxM;
    if (!st.calM || st.calM > maxM) st.calM = maxM;
    if (st.calM < minM) st.calM = minM;
    const y = st.calM.getFullYear(), m = st.calM.getMonth();
    const key = (d) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const start = new Date(y, m, 1); start.setDate(1 - ((start.getDay() + 6) % 7));
    let html = '<div class="h">一</div><div class="h">二</div><div class="h">三</div><div class="h">四</div><div class="h">五</div><div class="h">週損益</div>';
    let tot = 0, cum = 1, n = 0;
    for (let w = new Date(start); w <= new Date(y, m + 1, 0); w.setDate(w.getDate() + 7)) {
      let wk = 0, has = false;
      for (let k = 0; k < 5; k++) {
        const d = new Date(w); d.setDate(w.getDate() + k);
        const r = map[key(d)], inM = d.getMonth() === m;
        if (r) { has = true; wk += r.pl; if (inM) { tot += r.pl; cum *= 1 + (r.base ? r.pl / r.base : 0); n++; } }
        const p = r && r.base ? r.pl / r.base * 100 : null;
        html += r ? `<div class="c ${r.pl > 0 ? 'u' : r.pl < 0 ? 'w' : ''}" style="${inM ? '' : 'opacity:.4'}"><span class="d">${d.getDate()}${r.live ? '・即時' : ''}</span><span class="a num ${cls(r.pl)}">${short(Math.round(r.pl))}</span><span class="p num ${cls(r.pl)}">${p == null ? '' : sgn(p, 2) + '%'}</span></div>`
          : `<div class="c x"><span class="d">${d.getDate()}</span></div>`;
      }
      html += `<div class="c wk"><span class="d">&nbsp;</span>${has ? `<span class="a num ${cls(wk)}">${short(Math.round(wk))}</span>` : ''}</div>`;
    }
    const pct = (cum - 1) * 100;
    return `<div class="card">
      <div class="mh"><button data-pf="cal:-1" ${st.calM <= minM ? 'disabled' : ''}>‹</button><span style="font-weight:700">${y}/${m + 1} 報酬</span><button data-pf="cal:1" ${st.calM >= maxM ? 'disabled' : ''}>›</button></div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin:6px 2px"><span class="big num ${cls(tot)}">${sgn(Math.round(tot))}</span><span class="num ${cls(tot)}" style="font-size:18px">${n ? sgn(pct, 2) + '%' : ''}</span></div>
      <div class="cal">${html}</div>
      <div class="hint">紅賺綠賠・金額 1 萬以上用「萬」・${sinceNote()}</div>
    </div>`;
  }

  /* ---------- 編輯持股 ---------- */
  let ed = null; // 編輯中的副本
  function modal(html) {
    let m = $('pfModal');
    if (!m) {
      m = document.createElement('div'); m.id = 'pfModal'; m.className = 'pfm';
      m.innerHTML = '<div class="sheet" id="pfSheet"></div>';
      m.addEventListener('click', (e) => { if (e.target === m) closeModal(); });
      document.body.appendChild(m);
    }
    $('pfSheet').innerHTML = html;
  }
  function closeModal() { const m = $('pfModal'); if (m) m.remove(); ed = null; paint(); }

  function openEdit() {
    const d = st.data;
    ed = { order: d.order.slice(), accts: JSON.parse(JSON.stringify(d.accts)), set: { disc: d.set.disc, minFee: d.set.minFee }, a: null, err: '', saving: false };
    if (!ed.order.length) { ed.order.push('我的庫存'); ed.accts['我的庫存'] = []; }
    ed.a = st.acct !== '全部' && ed.accts[st.acct] ? st.acct : ed.order[0];
    drawEdit();
  }
  function drawEdit() {
    const L = ed.accts[ed.a];
    const nm = (c) => c ? (st.ref && st.ref.nm[c]) || (st.q[c] && st.q[c].n) || '' : '';
    modal(`<div class="bar"><b>編輯持股</b><span class="row"><button class="pb" data-e="x">取消</button><button class="pb gold" data-e="save" ${ed.saving ? 'disabled' : ''}>${ed.saving ? '儲存中…' : '儲存'}</button></span></div>
      <div class="row">${ed.order.map((a) => `<button class="pc2 ${a === ed.a ? 'on' : ''}" data-e="acct" data-a="${esc(a)}">${esc(a)}</button>`).join('')}<button class="pc2" data-e="addA">＋ 帳戶</button></div>
      <div class="row"><span class="lab">帳戶名稱</span><input id="pfAName" value="${esc(ed.a)}" maxlength="20" style="width:140px"><button class="pb" data-e="delA">刪除此帳戶</button></div>
      <div class="er lab"><span>代號</span><span>股數</span><span>總成本（含買進手續費）</span><span></span></div>
      ${L.map((r, i) => `<div class="er"><input data-i="${i}" data-f="0" value="${esc(r[0])}" inputmode="text" autocapitalize="characters"><input data-i="${i}" data-f="2" value="${r[2]}" inputmode="numeric"><input data-i="${i}" data-f="3" value="${r[3]}" inputmode="decimal"><button class="del" data-e="del" data-i="${i}" aria-label="刪除">✕</button><span class="nmh ${r[0] && !nm(r[0]) ? 'bad' : ''}">${r[0] ? (nm(r[0]) || '查無此代號，請確認') : ''}${r[2] > 0 && r[3] > 0 ? '・均價 ' + fmt(r[3] / r[2], 2) : ''}</span></div>`).join('')}
      <button class="pb" data-e="addR">＋ 新增一筆</button>
      <div class="grid2"><label class="lab">手續費折扣<select id="pfDisc">${[1, 0.8, 0.65, 0.6, 0.5, 0.4, 0.38, 0.3, 0.28, 0.2].map((v) => `<option value="${v}" ${Math.abs(v - ed.set.disc) < 1e-9 ? 'selected' : ''}>${v === 1 ? '無折扣' : (Math.round(v * 100) / 10) + ' 折'}</option>`).join('')}${[1, 0.8, 0.65, 0.6, 0.5, 0.4, 0.38, 0.3, 0.28, 0.2].some((v) => Math.abs(v - ed.set.disc) < 1e-9) ? '' : `<option selected value="${ed.set.disc}">${ed.set.disc}</option>`}</select></label>
      <label class="lab">最低手續費（元）<input id="pfMin" value="${ed.set.minFee}" inputmode="numeric"></label></div>
      ${ed.err ? `<div class="perr">${esc(ed.err)}</div>` : ''}
      <div class="note">同一檔分批買的，股數和總成本加總成一筆。${st.data.sheetUrl ? `站長也可以直接改 <a href="${esc(st.data.sheetUrl)}" target="_blank" rel="noopener">Google 試算表</a>（改完回來點右上重新整理）。` : ''}<br>${esc(st.data.name || '')} 已登入・<a href="#" data-e="pw">改密碼</a>・<a href="#" data-e="rc">${st.data.hasRc ? '換一組復原碼' : '產生復原碼'}</a>・<a href="#" data-e="logout">登出這台裝置</a>${st.data.admin ? '' : '・<a href="#" data-e="delme" style="color:#ff9aa8">刪除我的帳號</a>'}</div>`);
    const sh = $('pfSheet');
    sh.onclick = (e) => {
      const b = e.target.closest('[data-e]'); if (!b) return;
      const k = b.dataset.e;
      if (k === 'x') closeModal();
      else if (k === 'acct') { ed.a = b.dataset.a; drawEdit(); }
      else if (k === 'addA') { let n = 1; while (ed.accts['帳戶' + n]) n++; ed.order.push('帳戶' + n); ed.accts['帳戶' + n] = []; ed.a = '帳戶' + n; drawEdit(); }
      else if (k === 'delA') {
        if (L.length && !confirm(`刪除「${ed.a}」和裡面 ${L.length} 筆持股？（按儲存才會生效）`)) return;
        delete ed.accts[ed.a]; ed.order = ed.order.filter((a) => a !== ed.a);
        if (!ed.order.length) { ed.order.push('我的庫存'); ed.accts['我的庫存'] = []; }
        ed.a = ed.order[0]; drawEdit();
      }
      else if (k === 'del') { L.splice(+b.dataset.i, 1); drawEdit(); }
      else if (k === 'addR') { L.push(['', '', 0, 0]); drawEdit(); const ins = sh.querySelectorAll('.er input[data-f="0"]'); if (ins.length) ins[ins.length - 1].focus(); }
      else if (k === 'save') saveEdit();
      else if (k === 'pw') { e.preventDefault(); openPw(); }
      else if (k === 'rc') { e.preventDefault(); openAcct('rc'); }
      else if (k === 'delme') { e.preventDefault(); openAcct('del'); }
      else if (k === 'logout') { e.preventDefault(); store.set('pf.tk', null); st.tk = null; st.data = null; closeModal(); }
    };
    sh.querySelectorAll('.er input').forEach((inp) => inp.onchange = () => {
      const r = L[+inp.dataset.i], f = +inp.dataset.f;
      if (f === 0) { r[0] = inp.value.trim().toUpperCase(); r[1] = nm(r[0]) || r[1]; }
      else r[f] = Number(inp.value.replace(/[,\s]/g, '')) || 0;
      drawEdit();
    });
    $('pfAName').onchange = () => {
      const v = $('pfAName').value.trim().slice(0, 20);
      if (!v || v === ed.a) return;
      if (ed.accts[v]) { ed.err = '已經有同名帳戶'; drawEdit(); return; }
      ed.accts[v] = ed.accts[ed.a]; delete ed.accts[ed.a];
      ed.order = ed.order.map((a) => a === ed.a ? v : a); ed.a = v; ed.err = ''; drawEdit();
    };
    $('pfDisc').onchange = () => { ed.set.disc = Number($('pfDisc').value); };
    $('pfMin').onchange = () => { const v = Number($('pfMin').value); if (v >= 0 && v <= 100) ed.set.minFee = v; };
  }

  async function saveEdit() {
    // 清掉空白列；檢查格式
    const bad = [];
    ed.order.forEach((a) => {
      ed.accts[a] = ed.accts[a].filter((r) => r[0] || r[2] || r[3]);
      ed.accts[a].forEach((r) => {
        if (!/^[0-9][0-9A-Z]{3,5}$/.test(r[0]) || !(r[2] > 0) || !(r[3] >= 0)) bad.push(a + ' ' + (r[0] || '（空白代號）'));
        r[2] = Math.round(r[2]);
      });
    });
    if (bad.length) { ed.err = '這幾筆要填代號、股數（大於 0）、總成本：' + bad.join('、'); drawEdit(); return; }
    await saveData(ed.order, ed.accts, ed.set, (msg) => { ed.err = msg; ed.saving = false; drawEdit(); }, () => { ed.saving = true; drawEdit(); });
  }

  async function saveData(order, accts, set, onErr, onStart) {
    if (onStart) onStart();
    try {
      st.data = await post({ a: 'save', tk: st.tk, order: order, accts: accts, set: set });
      closeModal();
      if (window.pfReload) window.pfReload();
      return true;
    } catch (e) { onErr(e.message); return false; }
  }

  /* ---------- 復原碼、刪除帳號（都要再輸入一次密碼）---------- */
  function openAcct(kind, err) {
    ed = null;
    const del = kind === 'del';
    modal(`<div class="bar"><b>${del ? '刪除我的帳號' : '復原碼'}</b><span class="row"><button class="pb" data-q="x">取消</button><button class="pb gold" data-q="ok">${del ? '永久刪除' : '產生'}</button></span></div>
      <div class="note">${del ? '<b>會把你的帳號、所有持股和每日紀錄一起刪掉，不能復原。</b>' : '產生一組新的復原碼，舊的會失效。忘記密碼時用它自己重設。'}</div>
      <label class="lab">請輸入密碼確認<input id="pfCf" type="password" autocomplete="current-password"></label>
      ${err ? `<div class="perr">${esc(err)}</div>` : ''}`);
    $('pfSheet').onclick = async (e) => {
      const b = e.target.closest('[data-q]'); if (!b) return;
      if (b.dataset.q === 'x') { closeModal(); return; }
      b.disabled = true;
      try {
        const j = await post({ a: del ? 'del' : 'rc', tk: st.tk, pw: $('pfCf').value });
        if (del) { store.set('pf.tk', null); store.set('pf.id', null); st.tk = null; st.data = null; closeModal(); }
        else { st.data.hasRc = true; showRc(j.rc, '你的新復原碼'); }
      } catch (er) { openAcct(kind, er.message); }
    };
  }

  /* ---------- 改密碼 ---------- */
  function openPw(err) {
    ed = null;
    modal(`<div class="bar"><b>改密碼</b><span class="row"><button class="pb" data-w="x">取消</button><button class="pb gold" data-w="ok">確定</button></span></div>
      <label class="lab">目前密碼<input id="pfOld" type="password" autocomplete="current-password"></label>
      <label class="lab">新密碼（至少 6 個字）<input id="pfNew" type="password" autocomplete="new-password"></label>
      <label class="lab">再輸入一次新密碼<input id="pfNew2" type="password" autocomplete="new-password"></label>
      ${err ? `<div class="perr">${esc(err)}</div>` : ''}
      <div class="note">新密碼只存加密後的結果，站長在試算表也看不到。改完其他裝置要重新登入。</div>`);
    $('pfSheet').onclick = async (e) => {
      const b = e.target.closest('[data-w]'); if (!b) return;
      if (b.dataset.w === 'x') { closeModal(); return; }
      const o = $('pfOld').value, n1 = $('pfNew').value, n2 = $('pfNew2').value;
      if (n1 !== n2) { openPw('兩次新密碼不一樣'); return; }
      if (n1.length < 6) { openPw('新密碼至少 6 個字'); return; }
      b.disabled = true; b.textContent = '更新中…';
      try {
        const j = await post({ a: 'pw', tk: st.tk, old: o, pw: n1 });
        st.tk = j.tk; store.set('pf.tk', j.tk);
        if (st.data) st.data.needPw = false;
        closeModal();
      } catch (er) { openPw(er.message); }
    };
  }

  /* ---------- 匯入（貼上為主，檔案為輔）---------- */
  let im = null;
  function openImport(newAcct) {
    im = { text: '', grid: null, cols: null, acct: newAcct || !acctNames().length ? '__new' : st.acct !== '全部' ? st.acct : acctNames()[0], newName: '', mode: 'merge', err: '', saving: false, file: '' };
    drawImport();
  }
  function drawImport() {
    const names = acctNames();
    const P = im.grid ? parseGrid() : null;
    const colOpts = (sel) => im.grid ? `<option value="-1">（沒有）</option>` + im.cols.map((c, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>第 ${i + 1} 欄${c.head ? '：' + esc(c.head) : ''}（${esc(c.sample)}）</option>`).join('') : '';
    modal(`<div class="bar"><b>匯入庫存</b><span class="row"><button class="pb" data-i="x">取消</button><button class="pb gold" data-i="ok" ${P && P.rows.length && !im.saving ? '' : 'disabled'}>${im.saving ? '儲存中…' : '確定匯入'}</button></span></div>
      <div class="lab">匯入到（一次匯入一個帳戶，不同券商請分開匯入）</div>
      <div class="row">${names.map((a) => `<button class="pc2 ${a === im.acct ? 'on' : ''}" data-i="acct" data-a="${esc(a)}">${esc(a)}</button>`).join('')}<button class="pc2 ${im.acct === '__new' ? 'on' : ''}" data-i="new">＋ 新帳戶</button></div>
      ${im.acct === '__new' ? `<label class="lab">新帳戶名稱<input id="pfIn" value="${esc(im.newName)}" maxlength="20" placeholder="例：元大"></label>` : ''}
      <div class="note"><b>貼上匯入</b>：在券商網頁或電腦版的「庫存」頁，把整個表格（含表頭）選起來複製，貼到下面。<br>需要的欄位：<b>代號或名稱、股數、總成本（或成本均價）</b>。也可以上傳 Excel／CSV。</div>
      <textarea id="pfPaste" placeholder="把庫存表貼在這裡">${esc(im.text)}</textarea>
      <div class="row"><label class="pb" style="display:inline-flex;align-items:center">選擇檔案（.xlsx / .csv）<input id="pfFile" type="file" accept=".xlsx,.xls,.csv,.txt" hidden></label><span class="lab">${esc(im.file)}</span></div>
      ${im.err ? `<div class="perr">${esc(im.err)}</div>` : ''}
      ${P ? `<div class="grid2">
        <label class="lab">股數在<select id="pfCs">${colOpts(im.cs)}</select></label>
        <label class="lab">股數單位<select id="pfUnit"><option value="1" ${im.unit === 1 ? 'selected' : ''}>股</option><option value="1000" ${im.unit === 1000 ? 'selected' : ''}>張（×1000）</option></select></label>
        <label class="lab">成本在<select id="pfCc">${colOpts(im.cc)}</select></label>
        <label class="lab">成本是<select id="pfCk"><option value="tot" ${im.ck === 'tot' ? 'selected' : ''}>總成本</option><option value="avg" ${im.ck === 'avg' ? 'selected' : ''}>均價（× 股數）</option></select></label></div>
        <div class="lab">預覽：找到 ${P.rows.length} 檔${P.skip ? `，略過 ${P.skip} 列（找不到代號或股數）` : ''}</div>
        <div style="max-height:220px;overflow:auto"><table><thead><tr><th>股票</th><th>股數</th><th>總成本</th><th>均價</th></tr></thead><tbody>
        ${P.rows.map((r) => `<tr><td>${esc(r[0])} ${esc(r[1])}</td><td>${fmt(r[2])}</td><td class="${r[3] > 0 ? '' : 'warn'}">${r[3] > 0 ? fmt(r[3]) : '缺成本'}</td><td>${r[3] > 0 ? fmt(r[3] / r[2], 2) : ''}</td></tr>`).join('')}</tbody></table></div>
        <div style="display:flex;flex-direction:column;gap:4px"><label class="lab"><input type="radio" name="pfMode" value="merge" ${im.mode === 'merge' ? 'checked' : ''} style="width:auto;height:auto"> 合併：同代號以匯入為準，其他保留</label>
        <label class="lab"><input type="radio" name="pfMode" value="over" ${im.mode === 'over' ? 'checked' : ''} style="width:auto;height:auto"> 覆蓋：整個帳戶換成匯入的</label></div>` : ''}`);
    const sh = $('pfSheet');
    sh.onclick = (e) => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      if (b.dataset.i === 'x') { im = null; closeModal(); }
      else if (b.dataset.i === 'ok') doImport(P);
      else if (b.dataset.i === 'acct' || b.dataset.i === 'new') {
        const t = $('pfPaste'); if (t) im.text = t.value;
        im.acct = b.dataset.i === 'new' ? '__new' : b.dataset.a; im.err = ''; drawImport();
        if (im.acct === '__new') { const x = $('pfIn'); if (x) x.focus(); }
      }
    };
    $('pfPaste').oninput = debounce(() => { im.text = $('pfPaste').value; im.file = ''; setGrid(textGrid(im.text)); }, 400);
    $('pfFile').onchange = (e) => readFile(e.target.files[0]);
    const on = (id, f) => { const x = $(id); if (x) x.onchange = () => { f(x.value); drawImport(); }; };
    on('pfCs', (v) => { im.cs = +v; }); on('pfCc', (v) => { im.cc = +v; }); on('pfCk', (v) => { im.ck = v; }); on('pfUnit', (v) => { im.unit = +v; });
    const inN = $('pfIn'); if (inN) inN.oninput = () => { im.newName = inN.value; };
    sh.querySelectorAll('input[name=pfMode]').forEach((r) => r.onchange = () => { im.mode = r.value; });
  }
  function debounce(f, ms) { let t; return () => { clearTimeout(t); t = setTimeout(f, ms); }; }

  function textGrid(t) {
    const lines = String(t || '').split(/\r?\n/).map((l) => l.replace(/ /g, ' ').trim()).filter(Boolean);
    const tab = lines.some((l) => l.indexOf('\t') >= 0);
    return lines.map((l) => (tab ? l.split('\t') : l.split(/\s+/)).map((c) => c.trim()));
  }

  async function readFile(f) {
    if (!f) return;
    im.file = f.name; im.err = '';
    try {
      if (/\.xlsx?$/i.test(f.name)) {
        if (!window.XLSX) await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        setGrid(XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' }).map((r) => r.map((c) => String(c).trim())));
      } else {
        const buf = await f.arrayBuffer();
        let t = new TextDecoder('utf-8').decode(buf);
        if (t.indexOf('�') >= 0) t = new TextDecoder('big5').decode(buf); // 台灣券商 CSV 常用 Big5
        setGrid(csvGrid(t));
      }
    } catch (e) { im.err = '讀檔失敗：' + e.message; drawImport(); }
  }
  function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('載入 Excel 讀取元件失敗')); document.head.appendChild(s); }); }
  function csvGrid(t) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',' || ch === '\t') { row.push(cur.trim()); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cur.trim()); cur = ''; if (row.some(Boolean)) rows.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur.trim()); if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  // 從一格文字找代號：「2330」「2330 台積電」「台積電(2330)」或只有名稱
  const CODE_IN = /(?:^|[^0-9A-Z])((?:00\d{2,4}[A-Z]?)|(?:[1-9]\d{3}))(?![0-9])/;
  const normName = (s) => String(s).replace(/[\s*＊]/g, '').replace(/臺/g, '台').replace(/-?KY$/i, '');
  let nameIdx = null;
  function codeOf(cell) {
    const s = String(cell || '').toUpperCase().trim();
    if (!s) return null;
    const known = st.ref && st.ref.nm;
    const m = s.match(CODE_IN);
    if (m && (!known || known[m[1]] || /[^\d,.\s]/.test(s))) {
      // 純數字（例如股數 1098）要在已知代號裡才算
      if (/^[\d,]+$/.test(s) && known && !known[m[1]]) return null;
      if (/^[\d,]+$/.test(s) && s.indexOf(',') >= 0) return null; // 1,098 這種是數字
      return m[1];
    }
    if (known) {
      if (!nameIdx) { nameIdx = {}; Object.keys(known).forEach((c) => { nameIdx[normName(known[c])] = c; }); }
      return nameIdx[normName(s)] || null;
    }
    return null;
  }
  const numOf = (s) => { const v = parseFloat(String(s || '').replace(/[,\s元股張$]/g, '')); return isFinite(v) ? v : null; };

  function setGrid(g) {
    im.err = '';
    g = (g || []).filter((r) => r.some((c) => c));
    if (!g.length) { im.grid = null; drawImport(); return; }
    const w = Math.max(...g.map((r) => r.length));
    // 代號欄：找得到代號（或名稱）最多的欄，平手取左邊
    const score = Array(w).fill(0);
    g.forEach((r) => r.forEach((c, i) => { if (codeOf(c)) score[i] += /^\d+$/.test(String(c).trim()) ? 1 : 1.2; }));
    let cc = score.indexOf(Math.max(...score));
    // 表頭：代號欄找不到代號、其他欄有中文的那一列
    const hi = g.findIndex((r) => !codeOf(r[cc]) && r.some((c) => /股數|庫存|成本|均價|名稱|代號|商品/.test(c)));
    const head = hi >= 0 ? g[hi] : [];
    const body = g.filter((r, i) => i !== hi && codeOf(r[cc]));
    im.grid = body; im.codeCol = cc;
    im.cols = Array.from({ length: w }, (_, i) => ({ head: (head[i] || '').slice(0, 10), sample: (body[0] && body[0][i] || '').slice(0, 12) }));
    const find = (re, not) => head.findIndex((h, i) => i !== cc && re.test(h) && !(not && not.test(h)));
    im.cs = find(/庫存股數|持有股數|股數|庫存|現股|數量/, /可|賣|買|委託|張/);
    im.unit = 1;
    if (im.cs < 0) { const z = find(/張/, /可|賣|買|委託/); if (z >= 0) { im.cs = z; im.unit = 1000; } }
    im.cc = find(/總成本|持有成本|付出成本|成本總額|買進成本|投資成本|^成本$/, /均|單|率|價/);
    im.ck = 'tot';
    if (im.cc < 0) { im.cc = find(/均價|平均成本|成本均價|成本價|買進均價/, /市|現/); if (im.cc >= 0) im.ck = 'avg'; }
    // 沒有表頭：股數＝代號右邊第一個整數欄，成本＝數值最大的欄
    const numCols = im.cols.map((_, i) => i !== cc && body.every((r) => numOf(r[i]) != null));
    if (im.cs < 0) im.cs = numCols.findIndex((ok, i) => ok && i > cc && body.every((r) => Number.isInteger(numOf(r[i]))));
    if (im.cc < 0) {
      let best = -1, bv = -1;
      numCols.forEach((ok, i) => { if (ok && i !== im.cs) { const v = body.reduce((s, r) => s + Math.abs(numOf(r[i])), 0); if (v > bv) { bv = v; best = i; } } });
      im.cc = best;
    }
    if (!body.length) im.err = '找不到股票代號或名稱。請確認有複製到「代號／名稱」那一欄。';
    drawImport();
  }

  function parseGrid() {
    const m = {}; let skip = 0;
    im.grid.forEach((r) => {
      const c = codeOf(r[im.codeCol]);
      const sh = im.cs >= 0 ? numOf(r[im.cs]) : null;
      if (!c || !(sh > 0)) { skip++; return; }
      const shares = Math.round(sh * im.unit);
      const cv = im.cc >= 0 ? numOf(r[im.cc]) : null;
      const cost = cv == null ? 0 : im.ck === 'avg' ? cv * shares : cv;
      const x = m[c] || (m[c] = [c, nameOf(c, ''), 0, 0]);
      x[2] += shares; x[3] += Math.abs(cost);
    });
    return { rows: Object.values(m).map((x) => [x[0], x[1], x[2], Math.round(x[3] * 100) / 100]), skip: skip };
  }

  async function doImport(P) {
    const names = acctNames();
    let a = im.acct;
    if (a === '__new') {
      a = (im.newName || '').trim().slice(0, 20);
      if (!a) { im.err = '請輸入新帳戶名稱'; drawImport(); return; }
      if (st.data.accts[a]) { im.err = '已經有同名帳戶，請直接選它'; drawImport(); return; }
    }
    const order = st.data.order.slice();
    const accts = JSON.parse(JSON.stringify(st.data.accts));
    if (!accts[a]) { order.push(a); accts[a] = []; }
    if (im.mode === 'over') accts[a] = P.rows.map((r) => r.slice());
    else P.rows.forEach((r) => { const i = accts[a].findIndex((x) => x[0] === r[0]); if (i >= 0) accts[a][i] = r.slice(); else accts[a].push(r.slice()); });
    const miss = P.rows.filter((r) => !(r[3] > 0)).length;
    if (miss && !confirm(`${miss} 檔沒有成本（會記成 0，總損益不準），仍要匯入？之後可在「✎ 持股」補上。`)) return;
    st.acct = a;
    const ok = await saveData(order, accts, null, (msg) => { im.err = msg; im.saving = false; drawImport(); }, () => { im.saving = true; drawImport(); });
    if (ok) im = null;
  }
})();
