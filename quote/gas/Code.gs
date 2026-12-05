/**
 * 台股看盤（彈指神通）GAS 後端 v1
 * - 個股報價：mis.twse 即時報價，只抓目前分頁，5 秒快取共用
 * - 漲跌家數：盤中自算全市場（上市+上櫃股票）每 1 分鐘；收盤後改用證交所/櫃買公布數
 * - 股票清單：Google 試算表「清單」分頁（第一次執行 setup() 自動建立）
 * - v1.1：證交所連不上時 10 秒內不重打（省額度）；回傳 calls＝今天累計抓取次數（每日上限約 2 萬）
 * - v1.1：金融存股改用「近 5 年平均現金股利」（每天 18 點由 updateDiv5 自動更新；第一次請執行 setupDiv5Trigger）
 * - v1.1：自選可由網頁自訂（?tab=自選&codes=2330,0050…，最多 40 檔，存在使用者自己的裝置）
 * 部署：網頁應用程式，執行身分「我」，存取權「所有人」
 */

const TZ = 'Asia/Taipei';
const QUOTE_TTL = 5;       // 盤中報價快取秒數
const IDLE_TTL = 60;       // 非盤中報價快取秒數
const BREADTH_TTL = 60;    // 盤中家數每批更新間隔（秒）
const BREADTH_STEP = 2;    // 每次刷新最多更新幾批家數
const LIST_TTL = 60;       // 清單快取秒數（改試算表後最多 1 分鐘生效）
const MIS_BATCH = 110;     // 每次 mis 查詢檔數（GAS 網址上限 2KB）
const TABS = ['自選', 'AI 族群', '金融存股', 'ETF'];
const DEFAULT_TARGET_YIELD = 5; // 金融存股預設目標殖利率（%）
const FAIL_TTL = 10;       // 報價抓失敗後，幾秒內不再重打證交所
let FETCHES = 0;           // 本次執行的網址抓取次數

/* ---------- 對外入口 ---------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  let out;
  try {
    const tab = TABS.indexOf(p.tab) >= 0 ? p.tab : 'AI 族群';
    const codes = tab === '自選' ? parseCodes_(p.codes) : null;
    out = getTab_(tab, codes && codes.length ? codes : null);
  } catch (err) {
    out = { error: String((err && err.message) || err) };
  }
  out.calls = countCalls_();
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- 分頁資料 ---------- */
// 網頁自訂自選：只收 4～6 碼英數代號，去重，最多 40 檔
function parseCodes_(s) {
  if (!s) return null;
  const out = [];
  String(s).toUpperCase().split(/[^0-9A-Z]+/).forEach(c => { if (/^[0-9][0-9A-Z]{3,5}$/.test(c) && out.indexOf(c) < 0) out.push(c); });
  return out.slice(0, 40);
}

function getTab_(tab, codes) {
  const cache = CacheService.getScriptCache();
  const key = codes
    ? 'c:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, codes.join(',')))
    : 'q:' + tab;
  let data = null;
  const hit = cache.get(key);
  if (hit) data = JSON.parse(hit);

  if (!data) {
    const list = codes ? null : getList_();
    // 自訂代號不知道是上市還是上櫃，兩邊都查，查得到的那邊就是
    const rows = codes
      ? codes.map(c => ({ tab: tab, group: '我的自選', code: c, name: '', ex: '*' }))
      : list.rows.filter(r => r.tab === tab && r.ex);
    const chs = ['tse_t00.tw'];
    const addCh = (ch) => { if (chs.indexOf(ch) < 0) chs.push(ch); };
    rows.forEach(r => { if (r.ex === '*') { addCh('tse_' + r.code + '.tw'); addCh('otc_' + r.code + '.tw'); } else addCh(r.ex + '_' + r.code + '.tw'); });
    // 剛失敗過就先不打，直接用上一份（避免證交所掛掉時每個請求都重試 4 次）
    const msgs = cache.get('fail:' + key) ? {} : misFetch_(chs);
    if (!Object.keys(msgs).length) {
      cache.put('fail:' + key, '1', FAIL_TTL);
      // 證交所暫時連不上：回傳上一份成功的資料，標記 stale
      const good = cache.get('good:' + key);
      if (good) {
        const g = JSON.parse(good);
        g.stale = true;
        g.breadth = getBreadth_(g.open, g.date);
        g.serverTime = Utilities.formatDate(new Date(), TZ, 'HH:mm:ss');
        return g;
      }
      throw new Error('證交所報價暫時連不上');
    }
    const idxMsg = msgs['t00'];
    const idx = idxMsg ? parseQ_(idxMsg) : null;
    const today = ymd_(new Date());
    const open = isOpen_(idx && idx.d);
    const uni = tab === '金融存股' ? getUniverse_() : null;
    const d5 = tab === '金融存股' ? getDiv5_() : null;

    const groups = [];
    const gmap = {};
    const missing = [];
    let lastT = '';
    rows.forEach(r => {
      const m = msgs[r.code];
      if (codes && !m) { missing.push(r.code); return; } // 查無此代號：不顯示，回報給網頁
      const q = m ? parseQ_(m) : null;
      if (!gmap[r.group]) { gmap[r.group] = { name: r.group, items: [] }; groups.push(gmap[r.group]); }
      const it = { c: r.code, n: r.name || (q && q.n) || r.code };
      if (q) {
        if (q.noTrade) { it.p = q.y; it.nt = true; } // 今天還沒成交：顯示參考價
        else { it.p = q.p; it.chg = q.chg; it.pct = q.pct; it.lu = q.lu; it.ld = q.ld; }
        if (q.t && q.t > lastT) lastT = q.t;
      }
      if (tab === '金融存股') {
        // 股利優先序：試算表手動 → 近 5 年平均 → 最近一年（上櫃或查不到 5 年資料時）
        const five = d5 && d5.d[r.code];
        const div = r.div != null ? r.div : five ? five.avg : (uni && uni.div[r.code] != null ? uni.div[r.code] : null);
        it.dsrc = r.div != null ? 'manual' : five ? '5y' : (div != null ? '1y' : null);
        if (five) it.dy = five.y;
        const ty = r.ty != null ? r.ty : list.defaultYield;
        const target = r.tp != null ? r.tp : (div != null && ty > 0 ? div / (ty / 100) : null);
        it.div = div;
        it.yld = (div != null && it.p) ? div / it.p * 100 : null;
        it.target = target;
        it.below = !!(target && it.p && it.p <= target);
      }
      gmap[r.group].items.push(it);
    });
    groups.forEach(g => {
      const v = g.items.filter(x => x.pct != null);
      g.avg = v.length ? v.reduce((a, x) => a + x.pct, 0) / v.length : null;
    });

    data = {
      tab: tab,
      groups: groups,
      idx: idx ? { p: idx.p, chg: idx.chg, pct: idx.pct, t: idx.t, d: idx.d } : null,
      date: (idx && idx.d) || today,
      time: lastT || (idx && idx.t) || '',
      open: open,
      ttl: open ? QUOTE_TTL : IDLE_TTL,
      defaultYield: list ? list.defaultYield : null,
      divYears: tab === '金融存股' && d5 ? d5.years : null,
      custom: !!codes,
      missing: missing
    };
    const s = JSON.stringify(data);
    cache.put(key, s, open ? QUOTE_TTL : IDLE_TTL);
    cache.put('good:' + key, s, 21600);
  }
  data.breadth = getBreadth_(data.open, data.date);
  data.serverTime = Utilities.formatDate(new Date(), TZ, 'HH:mm:ss');
  return data;
}

/* ---------- 漲跌家數 ---------- */
function getBreadth_(open, d) {
  const cache = CacheService.getScriptCache();
  const props = PropertiesService.getScriptProperties();
  const live = JSON.parse(cache.get('breadth:live') || props.getProperty('breadth:live') || 'null');

  if (open) {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(50)) return live; // 別人正在更新，先回上一份
    try {
      const fresh = stepLiveBreadth_(d, BREADTH_STEP);
      if (fresh) {
        const s = JSON.stringify(fresh);
        cache.put('breadth:live', s, 21600);
        if (fresh.cover >= 0.95) props.setProperty('breadth:live', s);
        return fresh;
      }
      return live;
    } finally { lock.releaseLock(); }
  }

  // 非盤中：用官方公布數
  const offKey = 'breadth:off:' + d;
  const off = cache.get(offKey) || props.getProperty(offKey);
  if (off) return JSON.parse(off);
  if (!cache.get('offTry:' + d)) {
    cache.put('offTry:' + d, '1', 300); // 每 5 分鐘最多試一次
    const o = fetchOfficialBreadth_(d);
    if (o) {
      const s = JSON.stringify(o);
      cache.put(offKey, s, 21600);
      props.setProperty(offKey, s);
      cleanupProps_(props);
      return o;
    }
  }
  if (live && live.date === d) { live.src = 'live-final'; return live; }
  return null;
}

// 盤中家數：全市場切成約 18 批，每次有人刷新就輪流更新最舊的幾批（超過 50 秒沒更新的），
// 有人在看的時候約 1 分鐘全部輪一遍；每檔記住最後狀態，抓失敗的沿用上一次
function stepLiveBreadth_(d, maxBatches) {
  const uni = getUniverse_();
  if (!uni || !uni.codes.length) return null;
  const cache = CacheService.getScriptCache();
  let st = JSON.parse(cache.get('bstate') || 'null');
  if (!st || st.d !== d) st = { d: d, s: {}, bt: {} };
  const nb = Math.ceil(uni.codes.length / MIS_BATCH);
  const now = Date.now();
  const due = [];
  for (let i = 0; i < nb; i++) { const t = st.bt[i] || 0; if (now - t >= (BREADTH_TTL - 10) * 1000) due.push([t, i]); }
  due.sort((a, b) => a[0] - b[0]);
  due.slice(0, maxBatches).forEach(x => {
    const i = x[1];
    const codes = uni.codes.slice(i * MIS_BATCH, (i + 1) * MIS_BATCH);
    const out = {};
    if (!misBatch_(codes.map(c => uni.ex[c] + '_' + c + '.tw'), 2, out)) return;
    codes.forEach(c => {
      const m = out[c];
      if (!m) return;
      const q = parseQ_(m);
      st.s[c] = (q.p == null || !q.y) ? 'n' : q.p > q.y ? (q.lu ? 'U' : 'u') : q.p < q.y ? (q.ld ? 'D' : 'd') : 'f';
    });
    st.bt[i] = now;
  });
  cache.put('bstate', JSON.stringify(st), 21600);

  const z = () => ({ up: 0, down: 0, flat: 0, lu: 0, ld: 0, none: 0 });
  const r = { tse: z(), otc: z() };
  let known = 0;
  uni.codes.forEach(c => {
    const b = r[uni.ex[c]], v = st.s[c];
    if (v) known++;
    if (!v || v === 'n') b.none++;
    else if (v === 'u' || v === 'U') { b.up++; if (v === 'U') b.lu++; }
    else if (v === 'd' || v === 'D') { b.down++; if (v === 'D') b.ld++; }
    else b.flat++;
  });
  if (!known) return null;
  let oldest = now;
  for (let i = 0; i < nb; i++) oldest = Math.min(oldest, st.bt[i] || 0);
  const res = finishBreadth_(r, 'live', d);
  res.cover = known / uni.codes.length;
  res.time = oldest ? Utilities.formatDate(new Date(oldest), TZ, 'HH:mm') : res.time;
  return res;
}

function fetchOfficialBreadth_(d) {
  FETCHES += 2;
  try {
    const tw = UrlFetchApp.fetch('https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=' + d + '&type=MS&response=json', { muteHttpExceptions: true });
    const j = JSON.parse(tw.getContentText());
    const t = (j.tables || []).find(x => x.title === '漲跌證券數合計');
    if (!t) return null;
    const col = t.fields.indexOf('股票');
    const get = (label) => {
      const row = t.data.find(x => String(x[0]).indexOf(label) === 0);
      const m = row ? String(row[col]).replace(/,/g, '').match(/(\d+)(?:\((\d+)\))?/) : null;
      return m ? [Number(m[1]), Number(m[2] || 0)] : [0, 0];
    };
    const up = get('上漲'), dn = get('下跌'), fl = get('持平');
    const tse = { up: up[0], lu: up[1], down: dn[0], ld: dn[1], flat: fl[0] };

    const dd = d.slice(0, 4) + '/' + d.slice(4, 6) + '/' + d.slice(6, 8);
    const tp = UrlFetchApp.fetch('https://www.tpex.org.tw/www/zh-tw/afterTrading/highlight?date=' + dd + '&response=json', { muteHttpExceptions: true });
    const k = JSON.parse(tp.getContentText());
    const tb = (k.tables || [])[0];
    if (!tb || !tb.data || !tb.data.length) return null;
    const f = tb.fields, row = tb.data[0];
    const n = (name) => Number(String(row[f.indexOf(name)] || '0').replace(/,/g, ''));
    const otc = { up: n('上漲家數'), lu: n('漲停家數'), down: n('下跌家數'), ld: n('跌停家數'), flat: n('平盤家數') };
    if (!tse.up && !tse.down) return null;
    return finishBreadth_({ tse: tse, otc: otc }, 'official', d);
  } catch (err) {
    return null;
  }
}

function finishBreadth_(r, src, d) {
  const sum = (k) => (r.tse[k] || 0) + (r.otc[k] || 0);
  return {
    src: src, date: d, ts: Date.now(),
    time: Utilities.formatDate(new Date(), TZ, 'HH:mm'),
    up: sum('up'), down: sum('down'), flat: sum('flat'), lu: sum('lu'), ld: sum('ld'),
    tse: r.tse, otc: r.otc
  };
}

function cleanupProps_(props) {
  const all = props.getKeys().filter(k => k.indexOf('breadth:off:') === 0).sort();
  while (all.length > 5) props.deleteProperty(all.shift());
}

/* ---------- 全市場股票清單（含現金股利）---------- */
function getUniverse_() {
  const cache = CacheService.getScriptCache();
  const today = ymd_(new Date());
  const ck = cache.get('uni');
  if (ck) { const u = JSON.parse(ck); if (u.day === today) return u; }

  const ss = openSheet_();
  const sh = ss.getSheetByName('系統') || ss.insertSheet('系統');
  const stamp = String(sh.getRange('A1').getValue());
  let u = null;
  if (stamp === today) {
    u = readUniverse_(sh, today);
  } else if (!cache.get('uniTry')) {
    cache.put('uniTry', '1', 600);
    u = buildUniverse_();
    if (u) {
      const vals = u.codes.map(c => [c, u.ex[c], u.div[c] == null ? '' : u.div[c]]);
      sh.clear();
      sh.getRange('A1:C1').setValues([[today, '（系統自動維護，勿改）', '']]);
      sh.getRange(2, 1, vals.length, 3).setNumberFormat('@').setValues(vals);
      u.day = today;
    }
  }
  if (!u) u = readUniverse_(sh, stamp); // 抓不到就沿用舊的
  if (u && u.codes.length) cache.put('uni', JSON.stringify(u), 21600);
  return u;
}

function readUniverse_(sh, day) {
  const n = sh.getLastRow();
  const u = { day: day, codes: [], ex: {}, div: {} };
  if (n < 2) return u;
  sh.getRange(2, 1, n - 1, 3).getValues().forEach(r => {
    const c = String(r[0]);
    if (!c) return;
    u.codes.push(c); u.ex[c] = r[1];
    if (r[2] !== '' && r[2] != null) u.div[c] = Number(r[2]);
  });
  return u;
}

function buildUniverse_() {
  const u = { codes: [], ex: {}, div: {} };
  const now = new Date();
  // 上市：BWIBBU_d（殖利率、收盤價）→ 現金股利 = 收盤價 × 殖利率
  for (let i = 0; i < 10; i++) {
    const d = ymd_(new Date(now.getTime() - i * 864e5));
    FETCHES++;
    try {
      const j = JSON.parse(UrlFetchApp.fetch('https://www.twse.com.tw/rwd/zh/afterTrading/BWIBBU_d?date=' + d + '&selectType=ALL&response=json', { muteHttpExceptions: true }).getContentText());
      if (j.stat === 'OK' && j.data && j.data.length) {
        const f = j.fields;
        const iC = f.indexOf('證券代號'), iP = f.indexOf('收盤價'), iY = f.indexOf('殖利率(%)');
        j.data.forEach(r => {
          const c = String(r[iC]).trim();
          if (!/^[1-9]\d{3}$/.test(c)) return;
          u.codes.push(c); u.ex[c] = 'tse';
          const p = parseFloat(String(r[iP]).replace(/,/g, '')), y = parseFloat(r[iY]);
          if (isFinite(p) && isFinite(y)) u.div[c] = Math.round(p * y) / 100;
        });
        break;
      }
    } catch (err) { /* 換前一天 */ }
  }
  // 上櫃：peQryDate（每股股利）
  for (let i = 0; i < 10; i++) {
    const dt = new Date(now.getTime() - i * 864e5);
    const d = Utilities.formatDate(dt, TZ, 'yyyy/MM/dd');
    FETCHES++;
    try {
      const j = JSON.parse(UrlFetchApp.fetch('https://www.tpex.org.tw/www/zh-tw/afterTrading/peQryDate?date=' + d + '&response=json', { muteHttpExceptions: true }).getContentText());
      const t = (j.tables || [])[0];
      if (t && t.data && t.data.length) {
        const f = t.fields;
        const iC = f.indexOf('股票代號'), iD = f.indexOf('每股股利');
        t.data.forEach(r => {
          const c = String(r[iC]).trim();
          if (!/^[1-9]\d{3}$/.test(c) || u.ex[c]) return;
          u.codes.push(c); u.ex[c] = 'otc';
          const v = parseFloat(r[iD]);
          if (isFinite(v)) u.div[c] = v;
        });
        break;
      }
    } catch (err) { /* 換前一天 */ }
  }
  return u.codes.length > 500 ? u : null;
}

/* ---------- 近 5 年平均現金股利（金融存股用）---------- */
// 算法：取最近 5 個年度（9 月以後含今年，之前算到去年），把每年除息發的現金股利加總，÷ 5。
// 沒發的年度算 0；股票股利不算；季配息合成一年；配股公司舊年度不還原。
// 資料：證交所「除權除息計算結果表」TWT49U；「權息」同時發的，再查明細 TWT49UDetail 取現金部分。只支援上市。
function getDiv5_() {
  const s = PropertiesService.getScriptProperties().getProperty('div5');
  return s ? JSON.parse(s) : null;
}

function div5Years_() {
  const now = new Date();
  const y = Number(Utilities.formatDate(now, TZ, 'yyyy')), m = Number(Utilities.formatDate(now, TZ, 'M'));
  const end = m >= 9 ? y : y - 1;
  const ys = [];
  for (let k = end - 4; k <= end; k++) ys.push(k);
  return ys;
}

function twseJson_(path) {
  for (let k = 0; k < 3; k++) {
    FETCHES++;
    try {
      const r = UrlFetchApp.fetch('https://www.twse.com.tw' + path, { muteHttpExceptions: true, headers: { Referer: 'https://www.twse.com.tw/zh/announcement/ex-right/twt49u.html' } });
      if (r.getResponseCode() === 200) {
        const j = JSON.parse(r.getContentText());
        if (/^ok$/i.test(j.stat)) return j;
      }
    } catch (err) { /* 再試 */ }
    Utilities.sleep(3000); // 證交所忙碌時常回「系統忙碌中」，等一下再試
  }
  return null;
}

// 每天跑一次（觸發器），也可在編輯器手動執行
function updateDiv5() {
  CacheService.getScriptCache().remove('list');
  const codes = getList_().rows.filter(r => r.tab === '金融存股' && r.ex === 'tse').map(r => r.code);
  const want = {};
  codes.forEach(c => { want[c] = true; });
  const years = div5Years_();
  const sum = {}; // sum[code][year]
  codes.forEach(c => { sum[c] = {}; years.forEach(y => { sum[c][y] = 0; }); });
  const need = [];
  for (let i = 0; i < years.length; i++) {
    const y = years[i];
    const j = twseJson_('/rwd/zh/exRight/TWT49U?startDate=' + y + '0101&endDate=' + y + '1231&response=json');
    if (!j) throw new Error('證交所除權息資料抓不到（' + y + '），保留舊資料');
    const f = j.fields;
    const iC = f.indexOf('股票代號'), iV = f.indexOf('權值+息值'), iT = f.indexOf('權/息'), iD = f.indexOf('詳細資料');
    (j.data || []).forEach(r => {
      const c = String(r[iC]).trim();
      if (!want[c]) return;
      const t = String(r[iT]).trim();
      if (t === '息') sum[c][y] += parseFloat(r[iV]) || 0;
      else if (t === '權息') need.push([c, y, String(r[iD]).split(',')[1]]);
    });
    Utilities.sleep(1500);
  }
  need.forEach(x => {
    const j = twseJson_('/rwd/zh/exRight/TWT49UDetail?STK_NO=' + x[0] + '&T1=' + x[2] + '&response=json');
    if (!j || !j.data || !j.data[0]) throw new Error('明細抓不到：' + x.join(' ') + '，保留舊資料');
    const iCash = j.fields.findIndex(n => n.indexOf('現金股利') >= 0);
    sum[x[0]][x[1]] += parseFloat(String(j.data[0][iCash]).replace(/,/g, '')) || 0;
    Utilities.sleep(1200);
  });
  const out = { stamp: ymd_(new Date()), years: [years[0], years[years.length - 1]], d: {} };
  codes.forEach(c => {
    const ys = years.map(y => Math.round(sum[c][y] * 10000) / 10000);
    out.d[c] = { avg: Math.round(ys.reduce((a, v) => a + v, 0) / years.length * 10000) / 10000, y: ys };
  });
  PropertiesService.getScriptProperties().setProperty('div5', JSON.stringify(out));
  CacheService.getScriptCache().remove('q:金融存股');
  countCalls_();
  Logger.log(JSON.stringify(out));
  return out;
}

// 安裝每天 18 點自動更新（只需執行一次；重複執行不會裝兩個）
function setupDiv5Trigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'updateDiv5').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('updateDiv5').timeBased().everyDays(1).atHour(18).inTimezone(TZ).create();
  return updateDiv5();
}

/* ---------- 試算表清單 ---------- */
function getList_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('list');
  if (hit) return JSON.parse(hit);
  const ss = openSheet_();
  const sh = ss.getSheetByName('清單');
  const vals = sh.getDataRange().getValues();
  const head = vals[0];
  const col = (name) => head.indexOf(name);
  const C = { tab: col('分頁'), group: col('族群'), code: col('代號'), name: col('名稱'), ty: col('目標殖利率(%)'), tp: col('目標價'), div: col('現金股利(手動)'), chk: col('核對結果'), ex: col('市場'), key: col('核對代號') };
  const numOrNull = (v) => (v === '' || v == null || !isFinite(Number(v))) ? null : Number(v);

  const rows = [];
  const need = [];
  for (let i = 1; i < vals.length; i++) {
    const v = vals[i];
    const code = String(v[C.code]).trim().toUpperCase();
    if (!code || TABS.indexOf(String(v[C.tab]).trim()) < 0) continue;
    const r = {
      i: i + 1, tab: String(v[C.tab]).trim(), group: String(v[C.group]).trim() || '未分組', code: code,
      name: String(v[C.name]).trim(), ty: numOrNull(v[C.ty]), tp: numOrNull(v[C.tp]), div: numOrNull(v[C.div]),
      ex: String(v[C.ex]).trim(), key: String(v[C.key]).trim()
    };
    if (!r.ex || r.key !== code) need.push(r);
    rows.push(r);
  }
  if (need.length) verifyRows_(sh, need, C);

  const setSh = ss.getSheetByName('設定');
  let dy = DEFAULT_TARGET_YIELD;
  if (setSh) { const x = Number(setSh.getRange('B2').getValue()); if (x > 0) dy = x; }
  const list = { rows: rows, defaultYield: dy };
  cache.put('list', JSON.stringify(list), LIST_TTL);
  return list;
}

// 用證交所即時報價核對代號：查上市與上櫃，寫回市場、官方名稱、核對結果
function verifyRows_(sh, rows, C) {
  const chs = [];
  rows.forEach(r => { chs.push('tse_' + r.code + '.tw'); chs.push('otc_' + r.code + '.tw'); });
  const msgs = misFetch_(chs);
  rows.forEach(r => {
    const m = msgs[r.code];
    let chk, ex = '';
    if (!m) {
      chk = '⚠ 查無此代號';
    } else {
      ex = m.ex;
      const off = cleanName_(m.n);
      if (!r.name) { r.name = off; sh.getRange(r.i, C.name + 1).setValue(off); chk = '✓'; }
      else if (sameName_(r.name, off)) chk = '✓';
      else chk = '⚠ 官方名稱：' + off;
    }
    r.ex = ex;
    sh.getRange(r.i, C.ex + 1).setValue(ex);
    sh.getRange(r.i, C.chk + 1).setValue(chk);
    sh.getRange(r.i, C.key + 1).setNumberFormat('@').setValue(ex ? r.code : '');
  });
}

function sameName_(a, b) {
  const s = (x) => String(x).replace(/[-－]?KY|[*＊\s]/g, '').replace(/臺/g, '台');
  a = s(a); b = s(b);
  return a === b || b.indexOf(a) >= 0 || a.indexOf(b) >= 0;
}
function cleanName_(n) { return String(n || '').replace(/[*＊]+$/, '').trim(); }

function openSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('尚未建立清單試算表，請先執行 setup()');
  return SpreadsheetApp.openById(id);
}

/* ---------- mis 即時報價 ---------- */
function misFetch_(chs, tries) {
  tries = tries || 4;
  const out = {};
  for (let i = 0; i < chs.length; i += MIS_BATCH) misBatch_(chs.slice(i, i + MIS_BATCH), tries, out);
  return out;
}

// 抓一批（≤110 檔）。證交所約有一半連線會被直接拒絕，所以失敗就馬上重試
function misBatch_(chs, tries, out) {
  const url = 'https://mis.twse.com.tw/stock/api/getStockInfo.jsp?json=1&delay=0&ex_ch=' + encodeURIComponent(chs.join('|'));
  for (let k = 0; k < tries; k++) {
    FETCHES++;
    try {
      const r = UrlFetchApp.fetch(url + '&_=' + Date.now(), { muteHttpExceptions: true, headers: { Referer: 'https://mis.twse.com.tw/stock/index.jsp' } });
      if (r.getResponseCode() === 200) {
        const j = JSON.parse(r.getContentText());
        if (j.msgArray) { j.msgArray.forEach(m => { if (m && m.c) out[m.c] = m; }); return true; }
      }
    } catch (err) { /* 再試 */ }
  }
  return false;
}

function parseQ_(m) {
  const num = (s) => { const v = parseFloat(s); return isFinite(v) && v > 0 ? v : null; };
  const y = num(m.y);
  // 最新成交價：z（本次快照有成交）→ trade.z（今天最後一筆成交）；都沒有＝今天未成交
  let p = num(m.z);
  if (p == null && m.trade) p = num(m.trade.z);
  const u = num(m.u), w = num(m.w);
  const chg = (p != null && y) ? p - y : null;
  return {
    c: m.c, ex: m.ex, n: cleanName_(m.n), p: p, y: y, noTrade: p == null,
    chg: chg == null ? null : Math.round(chg * 100) / 100,
    pct: chg == null ? null : chg / y * 100,
    lu: !!(u && p != null && p >= u - 1e-9),
    ld: !!(w && p != null && p <= w + 1e-9),
    t: m.t || m['%'] || '', d: m.d || ''
  };
}

/* ---------- 抓取次數統計（近似值，同時多人刷新可能少算一點）---------- */
function countCalls_() {
  const cache = CacheService.getScriptCache();
  const key = 'calls:' + ymd_(new Date());
  let n = Number(cache.get(key) || 0);
  if (FETCHES) { n += FETCHES; cache.put(key, String(n), 21600); }
  return n;
}

/* ---------- 時間 ---------- */
function ymd_(dt) { return Utilities.formatDate(dt, TZ, 'yyyyMMdd'); }
function isOpen_(dataDate) {
  const now = new Date();
  const dow = Number(Utilities.formatDate(now, TZ, 'u')); // 1=一 … 7=日
  const hm = Number(Utilities.formatDate(now, TZ, 'HHmm'));
  if (dow > 5 || hm < 900 || hm > 1332) return false;
  return !dataDate || dataDate === ymd_(now); // 指數資料日期不是今天＝今天休市
}

/* ---------- 第一次安裝：建立清單試算表 ---------- */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SHEET_ID');
  let ss;
  if (id) { ss = SpreadsheetApp.openById(id); }
  else {
    ss = SpreadsheetApp.create('台股看盤（彈指神通）股票清單');
    props.setProperty('SHEET_ID', ss.getId());
  }
  const head = ['分頁', '族群', '代號', '名稱', '目標殖利率(%)', '目標價', '現金股利(手動)', '核對結果', '市場', '核對代號'];
  const sh = ss.getSheetByName('清單') || ss.getSheets()[0];
  sh.setName('清單');
  sh.getRange('C:C').setNumberFormat('@'); // 代號用文字，0050 才不會變 50
  if (sh.getLastRow() < 2) {
    const rows = [head].concat(DEFAULT_ROWS.map(r => [r[0], r[1], r[2], r[3], '', '', '', '', '', '']));
    sh.getRange(1, 1, rows.length, head.length).setNumberFormat('@').setValues(rows);
    sh.getRange(2, 5, rows.length - 1, 3).setNumberFormat('0.00');
  }
  let st = ss.getSheetByName('設定');
  if (!st) {
    st = ss.insertSheet('設定');
    st.getRange('A1:C3').setValues([
      ['項目', '數值', '說明'],
      ['預設目標殖利率(%)', DEFAULT_TARGET_YIELD, '金融存股：目標價 = 現金股利 ÷ 目標殖利率；個股可在「清單」填自己的目標殖利率或目標價'],
      ['改清單', '', '在「清單」增刪列即可，代號填好後約 1 分鐘生效；名稱留空會自動帶入，核對結果出現 ⚠ 代表名稱和證交所/櫃買不符']
    ]);
  }
  formatSheets_(ss);
  CacheService.getScriptCache().removeAll(['list', 'uni']);
  getList_();      // 核對代號並寫回
  getUniverse_();  // 建全市場清單
  Logger.log('試算表：' + ss.getUrl());
  return ss.getUrl();
}

function formatSheets_(ss) {
  ss.getSheets().forEach(sh => {
    const r = sh.getDataRange();
    r.setFontFamily('Arial').setFontSize(9);
    if (sh.getName() !== '系統') {
      sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold');
      r.setBorder(true, true, true, true, true, true, '#d9d9d9', SpreadsheetApp.BorderStyle.SOLID);
      sh.setFrozenRows(1);
      sh.autoResizeColumns(1, sh.getLastColumn());
    }
  });
}

// 手動測試：在編輯器執行，看記錄
function testAll() {
  ['自選', 'AI 族群', '金融存股', 'ETF'].forEach(t => {
    const d = getTab_(t);
    Logger.log(t + '：' + d.groups.length + ' 組，' + d.groups.reduce((a, g) => a + g.items.length, 0) + ' 檔，open=' + d.open + '，breadth=' + JSON.stringify(d.breadth && { src: d.breadth.src, up: d.breadth.up, down: d.breadth.down, lu: d.breadth.lu, ld: d.breadth.ld }));
  });
  // 模擬盤中：連續更新家數直到全市場都抓過（每次 2 批）
  const t0 = Date.now();
  CacheService.getScriptCache().remove('bstate');
  let b = null, n = 0;
  for (let k = 0; k < 15; k++) { b = stepLiveBreadth_('TEST', BREADTH_STEP); n++; if (b && b.cover >= 0.999) break; }
  Logger.log('全市場自算：' + n + ' 次刷新、耗時 ' + (Date.now() - t0) + 'ms、涵蓋 ' + (b && (b.cover * 100).toFixed(1)) + '%：' + JSON.stringify(b && { tse: b.tse, otc: b.otc }));
  CacheService.getScriptCache().remove('bstate');
}

/* ---------- 預設清單（AI 族群、ETF 照原版；代號已用證交所即時報價核對）---------- */
const DEFAULT_ROWS = [
  ['自選', '自選', '2330', '台積電'], ['自選', '自選', '2317', '鴻海'], ['自選', '自選', '2454', '聯發科'], ['自選', '自選', '2308', '台達電'],
  ['自選', '自選', '2881', '富邦金'], ['自選', '自選', '0050', '元大台灣50'], ['自選', '自選', '0056', '元大高股息'], ['自選', '自選', '00878', '國泰永續高股息'],

  ['AI 族群', 'IC 設計與半導體製造', '2330', '台積電'], ['AI 族群', 'IC 設計與半導體製造', '2454', '聯發科'], ['AI 族群', 'IC 設計與半導體製造', '3661', '世芯'], ['AI 族群', 'IC 設計與半導體製造', '3443', '創意'],
  ['AI 族群', 'IC 設計與半導體製造', '3035', '智原'], ['AI 族群', 'IC 設計與半導體製造', '5274', '信驊'], ['AI 族群', 'IC 設計與半導體製造', '3529', '力旺'], ['AI 族群', 'IC 設計與半導體製造', '6531', '愛普'],
  ['AI 族群', 'AI 伺服器與整機組裝', '2317', '鴻海'], ['AI 族群', 'AI 伺服器與整機組裝', '2382', '廣達'], ['AI 族群', 'AI 伺服器與整機組裝', '3231', '緯創'], ['AI 族群', 'AI 伺服器與整機組裝', '6669', '緯穎'],
  ['AI 族群', 'AI 伺服器與整機組裝', '2356', '英業達'], ['AI 族群', 'AI 伺服器與整機組裝', '2376', '技嘉'], ['AI 族群', 'AI 伺服器與整機組裝', '2357', '華碩'], ['AI 族群', 'AI 伺服器與整機組裝', '2324', '仁寶'],
  ['AI 族群', '散熱與液冷系統', '3017', '奇鋐'], ['AI 族群', '散熱與液冷系統', '3324', '雙鴻'], ['AI 族群', '散熱與液冷系統', '3653', '健策'], ['AI 族群', '散熱與液冷系統', '8996', '高力'],
  ['AI 族群', '散熱與液冷系統', '2421', '建準'], ['AI 族群', '散熱與液冷系統', '6805', '富世達'], ['AI 族群', '散熱與液冷系統', '3483', '力致'], ['AI 族群', '散熱與液冷系統', '3338', '泰碩'],
  ['AI 族群', '電源供應與能源管理', '2308', '台達電'], ['AI 族群', '電源供應與能源管理', '2301', '光寶科'], ['AI 族群', '電源供應與能源管理', '6412', '群電'], ['AI 族群', '電源供應與能源管理', '6282', '康舒'],
  ['AI 族群', '電源供應與能源管理', '3211', '順達'], ['AI 族群', '電源供應與能源管理', '6121', '新普'], ['AI 族群', '電源供應與能源管理', '2327', '國巨'], ['AI 族群', '電源供應與能源管理', '2360', '致茂'],
  ['AI 族群', 'PCB 電路板與 ABF 載板', '2383', '台光電'], ['AI 族群', 'PCB 電路板與 ABF 載板', '6274', '台燿'], ['AI 族群', 'PCB 電路板與 ABF 載板', '6213', '聯茂'], ['AI 族群', 'PCB 電路板與 ABF 載板', '2368', '金像電'],
  ['AI 族群', 'PCB 電路板與 ABF 載板', '4958', '臻鼎'], ['AI 族群', 'PCB 電路板與 ABF 載板', '3037', '欣興'], ['AI 族群', 'PCB 電路板與 ABF 載板', '8046', '南電'], ['AI 族群', 'PCB 電路板與 ABF 載板', '3189', '景碩'],
  ['AI 族群', '光通訊與高速傳輸', '2345', '智邦'], ['AI 族群', '光通訊與高速傳輸', '3665', '貿聯'], ['AI 族群', '光通訊與高速傳輸', '3363', '上詮'], ['AI 族群', '光通訊與高速傳輸', '3163', '波若威'],
  ['AI 族群', '光通訊與高速傳輸', '6442', '光聖'], ['AI 族群', '光通訊與高速傳輸', '3081', '聯亞'], ['AI 族群', '光通訊與高速傳輸', '3450', '聯鈞'], ['AI 族群', '光通訊與高速傳輸', '4979', '華星光'],
  ['AI 族群', '伺服器機構件與連接器', '2059', '川湖'], ['AI 族群', '伺服器機構件與連接器', '8210', '勤誠'], ['AI 族群', '伺服器機構件與連接器', '3693', '營邦'], ['AI 族群', '伺服器機構件與連接器', '3533', '嘉澤'],
  ['AI 族群', '伺服器機構件與連接器', '6290', '良維'], ['AI 族群', '伺服器機構件與連接器', '6584', '南俊'], ['AI 族群', '伺服器機構件與連接器', '2474', '可成'], ['AI 族群', '伺服器機構件與連接器', '3013', '晟銘電'],
  ['AI 族群', '記憶體與資料儲存', '2408', '南亞科'], ['AI 族群', '記憶體與資料儲存', '2344', '華邦電'], ['AI 族群', '記憶體與資料儲存', '2337', '旺宏'], ['AI 族群', '記憶體與資料儲存', '8299', '群聯'],
  ['AI 族群', '記憶體與資料儲存', '3260', '威剛'], ['AI 族群', '記憶體與資料儲存', '5289', '宜鼎'], ['AI 族群', '記憶體與資料儲存', '8271', '宇瞻'], ['AI 族群', '記憶體與資料儲存', '2451', '創見'],
  ['AI 族群', '資料中心、重電與基礎建設', '1519', '華城'], ['AI 族群', '資料中心、重電與基礎建設', '1503', '士電'], ['AI 族群', '資料中心、重電與基礎建設', '1513', '中興電'], ['AI 族群', '資料中心、重電與基礎建設', '1514', '亞力'],
  ['AI 族群', '資料中心、重電與基礎建設', '2404', '漢唐'], ['AI 族群', '資料中心、重電與基礎建設', '6139', '亞翔'], ['AI 族群', '資料中心、重電與基礎建設', '5536', '聖暉'], ['AI 族群', '資料中心、重電與基礎建設', '9933', '中鼎'],
  ['AI 族群', 'AI 終端應用', '2395', '研華'], ['AI 族群', 'AI 終端應用', '6414', '樺漢'], ['AI 族群', 'AI 終端應用', '2359', '所羅門'], ['AI 族群', 'AI 終端應用', '2049', '上銀'],
  ['AI 族群', 'AI 終端應用', '2412', '中華電'], ['AI 族群', 'AI 終端應用', '2357', '華碩'], ['AI 族群', 'AI 終端應用', '2353', '宏碁'], ['AI 族群', 'AI 終端應用', '4938', '和碩'],

  ['金融存股', '金控', '2881', '富邦金'], ['金融存股', '金控', '2882', '國泰金'], ['金融存股', '金控', '2886', '兆豐金'], ['金融存股', '金控', '2891', '中信金'],
  ['金融存股', '金控', '2884', '玉山金'], ['金融存股', '金控', '2892', '第一金'], ['金融存股', '金控', '2880', '華南金'], ['金融存股', '金控', '2885', '元大金'],
  ['金融存股', '金控', '5880', '合庫金'], ['金融存股', '金控', '2887', '台新新光金'], ['金融存股', '金控', '2883', '凱基金'], ['金融存股', '金控', '2890', '永豐金'],
  ['金融存股', '銀行', '2801', '彰銀'], ['金融存股', '銀行', '5876', '上海商銀'], ['金融存股', '銀行', '2834', '臺企銀'],

  ['ETF', '市值型', '0050', '元大台灣50'], ['ETF', '市值型', '006208', '富邦台50'], ['ETF', '市值型', '009816', '凱基台灣TOP50'], ['ETF', '市值型', '00922', '國泰台灣領袖50'],
  ['ETF', '高股息', '0056', '元大高股息'], ['ETF', '高股息', '00878', '國泰永續高股息'], ['ETF', '高股息', '00919', '群益台灣精選高息'], ['ETF', '高股息', '00918', '大華優利高填息30'],
  ['ETF', '高股息', '00713', '元大台灣高息低波'], ['ETF', '高股息', '00929', '復華台灣科技優息'], ['ETF', '高股息', '00940', '元大台灣價值高息'], ['ETF', '高股息', '00939', '統一台灣高息動能'],
  ['ETF', '科技・槓桿', '0052', '富邦科技'], ['ETF', '科技・槓桿', '00881', '國泰台灣科技龍頭'], ['ETF', '科技・槓桿', '00891', '中信關鍵半導體'], ['ETF', '科技・槓桿', '00631L', '元大台灣50正2'],
  ['ETF', '債券', '00937B', '群益ESG投等債20+'], ['ETF', '債券', '00679B', '元大美債20年'], ['ETF', '債券', '00720B', '元大投資級公司債'], ['ETF', '債券', '00772B', '中信高評級公司債'],
  ['ETF', '主動式・台股', '00981A', '主動統一台股增長'], ['ETF', '主動式・台股', '00403A', '主動統一升級50'], ['ETF', '主動式・台股', '00406A', '主動中信台灣收益'], ['ETF', '主動式・台股', '00991A', '主動復華未來50'],
  ['ETF', '主動式・台股', '00982A', '主動群益台灣強棒'], ['ETF', '主動式・台股', '00992A', '主動群益科技創新'], ['ETF', '主動式・台股', '00400A', '主動國泰動能高息'], ['ETF', '主動式・台股', '00985A', '主動野村台灣50'],
  ['ETF', '主動式・海外', '00988A', '主動統一全球創新'], ['ETF', '主動式・海外', '00990A', '主動元大AI新經濟'], ['ETF', '主動式・海外', '00409A', '主動復華全球50'], ['ETF', '主動式・海外', '00997A', '主動群益美國增長']
];
