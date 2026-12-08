/**
 * 彈指神通・庫存損益 GAS 後端 v1（和 Code.gs 放在同一個專案，另開一個檔案貼上）
 * - 持股、快照放在另一份「私人」試算表（setupPortfolio() 自動建立，只有你看得到）
 * - 網頁用 POST 呼叫（密碼不放在網址上）：login / get / save
 * - 密碼：私人試算表「設定」分頁 B2；改密碼＝改這格，所有裝置要重新登入
 * - 登入後發 30 天通行證（token），密碼一改舊通行證全部失效
 * - 連續打錯 8 次鎖 15 分鐘
 * - 每天收盤記快照：每天 14 點、15 點各跑一次（第二次是補跑；已記過、週末、颱風假會自動跳過）
 * 第一次：在編輯器選 setupPortfolio 執行 → 打開記錄裡的試算表網址 → 在「設定」B2 填密碼 → 部署新版本
 */

const PF_TOKEN_DAYS = 30;
const PF_MAX_FAIL = 8;
const PF_LOCK_SEC = 900;
const PF_HEAD = ['帳戶', '代號', '名稱', '股數', '總成本', '更新時間'];
const PF_SNAP_HEAD = ['日期', '帳戶', '代號', '股數', '收盤', '昨收', '總成本'];
const PF_SET = [ // [項目, 預設值, 說明]
  ['密碼', '', '網頁登入用。改這格＝改密碼，所有裝置要重新登入'],
  ['手續費折扣', 0.6, '例：6 折填 0.6；無折扣填 1'],
  ['最低手續費', 20, '每筆賣出最少收幾元（零股券商常見 1 元）'],
  ['證交稅_股票(%)', 0.3, ''],
  ['證交稅_ETF(%)', 0.1, ''],
  ['證交稅_債券ETF(%)', 0, '代號結尾 B 的債券 ETF 目前停徵'],
  ['上線日', '', '第一次記快照的日期（系統自動填）']
];

/* ---------- 入口 ---------- */
function doPost(e) {
  let out;
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (b.a === 'login') out = pfLogin_(String(b.pw || ''));
    else {
      pfCheckToken_(b.tk);
      if (b.a === 'get') out = pfGet_();
      else if (b.a === 'save') out = pfSave_(b);
      else throw new Error('未知的動作');
    }
  } catch (err) {
    out = { error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- 密碼與通行證 ---------- */
function pfLogin_(pw) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('pf:fail') || 0);
  if (fails >= PF_MAX_FAIL) throw new Error('密碼錯太多次，請 15 分鐘後再試');
  const real = pfSettings_().pw;
  if (!real) throw new Error('還沒設定密碼：請在私人試算表「設定」分頁 B2 填密碼');
  if (pw !== real) {
    cache.put('pf:fail', String(fails + 1), PF_LOCK_SEC);
    throw new Error('密碼錯誤');
  }
  cache.remove('pf:fail');
  const exp = Date.now() + PF_TOKEN_DAYS * 864e5;
  return { tk: exp + '.' + pfSign_(String(exp), real), exp: exp };
}

function pfCheckToken_(tk) {
  const m = String(tk || '').match(/^(\d{13})\.([\w-]+=*)$/);
  if (!m || Number(m[1]) < Date.now()) throw new Error('LOGIN');
  const real = pfSettings_().pw;
  if (!real || pfSign_(m[1], real) !== m[2]) throw new Error('LOGIN');
}

function pfSign_(msg, pw) {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('PF_SECRET');
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('PF_SECRET', secret); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, secret + '|' + pw));
}

/* ---------- 讀寫 ---------- */
function pfSs_() {
  const id = PropertiesService.getScriptProperties().getProperty('PF_SHEET_ID');
  if (!id) throw new Error('尚未建立庫存試算表，請先在編輯器執行 setupPortfolio()');
  return SpreadsheetApp.openById(id);
}

function pfSettings_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('pf:set');
  if (hit) return JSON.parse(hit);
  const sh = pfSs_().getSheetByName('設定');
  const v = sh.getRange(2, 1, PF_SET.length, 2).getValues();
  const get = (name) => { const r = v.find(x => String(x[0]).trim() === name); return r ? r[1] : ''; };
  const n = (name, d) => { const x = Number(get(name)); return get(name) === '' || !isFinite(x) ? d : x; };
  const s = {
    pw: String(get('密碼')).trim(),
    disc: n('手續費折扣', 0.6), minFee: n('最低手續費', 20),
    taxStk: n('證交稅_股票(%)', 0.3), taxEtf: n('證交稅_ETF(%)', 0.1), taxBond: n('證交稅_債券ETF(%)', 0),
    since: pfYmd_(get('上線日'))
  };
  cache.put('pf:set', JSON.stringify(s), 60); // 改試算表後最多 1 分鐘生效
  return s;
}

function pfReadHold_() {
  const sh = pfSs_().getSheetByName('持股');
  const n = sh.getLastRow();
  const accts = {};
  const order = [];
  if (n >= 2) {
    sh.getRange(2, 1, n - 1, 5).getValues().forEach(r => {
      const a = String(r[0]).trim(), c = String(r[1]).trim().toUpperCase(), sh2 = Number(r[3]), cost = Number(r[4]);
      if (!a) return;
      if (!accts[a]) { accts[a] = []; order.push(a); }
      if (c && sh2 > 0) accts[a].push([c, String(r[2]).trim(), sh2, isFinite(cost) ? cost : 0]);
    });
  }
  return { accts: accts, order: order };
}

function pfGet_() {
  const s = pfSettings_();
  const h = pfReadHold_();
  const sh = pfSs_().getSheetByName('快照');
  const n = sh.getLastRow();
  let snaps = [];
  if (n >= 2) {
    const from = Math.max(2, n - 12000); // 最多回傳約 1～2 年
    snaps = sh.getRange(from, 1, n - from + 1, 7).getValues()
      .map(r => [pfYmd_(r[0]), String(r[1]), String(r[2]), Number(r[3]), Number(r[4]), Number(r[5]), Number(r[6])])
      .filter(r => r[0] && r[2]);
  }
  return {
    accts: h.accts, order: h.order, snaps: snaps,
    set: { disc: s.disc, minFee: s.minFee, taxStk: s.taxStk, taxEtf: s.taxEtf, taxBond: s.taxBond, since: s.since },
    sheetUrl: pfSs_().getUrl()
  };
}

// 網頁整份寫回：accts = {帳戶: [[代號, 名稱, 股數, 總成本], ...]}，order = 帳戶順序
function pfSave_(b) {
  const accts = b.accts || {};
  const order = (b.order || Object.keys(accts)).filter(a => accts[a]);
  const rows = [];
  const now = Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm');
  order.forEach(a => {
    const name = String(a).trim().slice(0, 20);
    if (!name) return;
    const list = accts[a] || [];
    if (!list.length) rows.push([name, '', '', '', '', now]); // 空帳戶也要留著
    list.forEach(r => {
      const c = String(r[0] || '').trim().toUpperCase();
      const shs = Math.round(Number(r[2]));
      const cost = Math.round(Number(r[3]) * 100) / 100;
      if (!/^[0-9][0-9A-Z]{3,5}$/.test(c) || !(shs > 0) || !isFinite(cost) || cost < 0) throw new Error('資料格式不對：' + name + ' ' + c);
      rows.push([name, c, String(r[1] || '').slice(0, 30), shs, cost, now]);
    });
  });
  if (rows.length > 500) throw new Error('持股太多（上限 500 筆）');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = pfSs_().getSheetByName('持股');
    const n = sh.getLastRow();
    if (n >= 2) sh.getRange(2, 1, n - 1, PF_HEAD.length).clearContent();
    if (rows.length) {
      sh.getRange(2, 2, rows.length, 1).setNumberFormat('@');
      sh.getRange(2, 1, rows.length, PF_HEAD.length).setValues(rows);
    }
    if (b.set) pfSaveSettings_(b.set);
  } finally { lock.releaseLock(); }
  return pfGet_();
}

function pfSaveSettings_(set) {
  const sh = pfSs_().getSheetByName('設定');
  const v = sh.getRange(2, 1, PF_SET.length, 1).getValues().map(r => String(r[0]).trim());
  const put = (name, val) => { const i = v.indexOf(name); if (i >= 0 && isFinite(Number(val))) sh.getRange(i + 2, 2).setValue(Number(val)); };
  if (set.disc != null && set.disc > 0 && set.disc <= 1) put('手續費折扣', set.disc);
  if (set.minFee != null && set.minFee >= 0 && set.minFee <= 100) put('最低手續費', set.minFee);
  CacheService.getScriptCache().remove('pf:set');
}

/* ---------- 每日收盤快照 ---------- */
// 用 Code.gs 的 getTab_ 抓收盤價（同一份快取）；今天沒開盤（指數日期不是今天）就不記
function pfSnapshot() {
  const today = ymd_(new Date());
  const hm = Number(Utilities.formatDate(new Date(), TZ, 'HHmm'));
  if (hm < 1335) { Logger.log('還沒收盤'); return; }
  const ss = pfSs_();
  const sh = ss.getSheetByName('快照');
  const n = sh.getLastRow();
  if (n >= 2 && pfYmd_(sh.getRange(n, 1).getValue()) === today) { Logger.log('今天已記過'); return; }
  const h = pfReadHold_();
  const codes = [];
  h.order.forEach(a => h.accts[a].forEach(r => { if (codes.indexOf(r[0]) < 0) codes.push(r[0]); }));
  if (!codes.length) { Logger.log('沒有持股'); return; }
  const px = {};
  let date = '';
  for (let i = 0; i < codes.length; i += 40) {
    const d = getTab_('自選', codes.slice(i, i + 40));
    if (d.stale) throw new Error('報價是舊資料，稍後補跑');
    date = d.date;
    d.groups.forEach(g => g.items.forEach(x => {
      if (x.p == null) return;
      px[x.c] = { p: x.p, y: x.nt ? x.p : Math.round((x.p - (x.chg || 0)) * 100) / 100 };
    }));
  }
  if (date !== today) { Logger.log('今天沒開盤（資料日 ' + date + '）'); return; }
  const rows = [];
  h.order.forEach(a => h.accts[a].forEach(r => {
    const q = px[r[0]];
    if (q) rows.push([today, a, r[0], r[2], q.p, q.y, r[3]]);
  }));
  if (!rows.length) return;
  sh.getRange(n + 1, 1, rows.length, 3).setNumberFormat('@');
  sh.getRange(n + 1, 1, rows.length, PF_SNAP_HEAD.length).setValues(rows);
  const s = pfSettings_();
  if (!s.since) {
    const st = ss.getSheetByName('設定');
    const v = st.getRange(2, 1, PF_SET.length, 1).getValues().map(r => String(r[0]).trim());
    st.getRange(v.indexOf('上線日') + 2, 2).setNumberFormat('@').setValue(today);
    CacheService.getScriptCache().remove('pf:set');
  }
  Logger.log('快照 ' + today + '：' + rows.length + ' 筆');
}

/* ---------- 第一次安裝 ---------- */
function setupPortfolio() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('PF_SHEET_ID');
  let ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else {
    ss = SpreadsheetApp.create('彈指神通・庫存損益（私人）');
    props.setProperty('PF_SHEET_ID', ss.getId());
  }
  const hold = ss.getSheetByName('持股') || ss.getSheets()[0];
  hold.setName('持股');
  if (hold.getLastRow() < 1) hold.getRange(1, 1, 1, PF_HEAD.length).setValues([PF_HEAD]);
  hold.getRange('B:B').setNumberFormat('@');
  const snap = ss.getSheetByName('快照') || ss.insertSheet('快照');
  if (snap.getLastRow() < 1) snap.getRange(1, 1, 1, PF_SNAP_HEAD.length).setValues([PF_SNAP_HEAD]);
  snap.getRange('A:C').setNumberFormat('@');
  let st = ss.getSheetByName('設定');
  if (!st) {
    st = ss.insertSheet('設定');
    st.getRange(1, 1, PF_SET.length + 1, 3).setValues([['項目', '數值', '說明']].concat(PF_SET));
    st.getRange('B2').setNumberFormat('@');
  }
  pfFormat_(ss);
  // 快照排程：每天 14 點、15 點（GAS 只能指定「幾點」，實際在該小時內某分鐘執行）
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'pfSnapshot').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('pfSnapshot').timeBased().everyDays(1).atHour(14).inTimezone(TZ).create();
  ScriptApp.newTrigger('pfSnapshot').timeBased().everyDays(1).atHour(15).inTimezone(TZ).create();
  CacheService.getScriptCache().remove('pf:set');
  Logger.log('庫存試算表：' + ss.getUrl() + '\n請到「設定」分頁 B2 填密碼，再部署新版本');
  return ss.getUrl();
}

function pfFormat_(ss) {
  ss.getSheets().forEach(sh => {
    const r = sh.getDataRange();
    r.setFontFamily('Arial').setFontSize(9);
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold');
    r.setBorder(true, true, true, true, true, true, '#d9d9d9', SpreadsheetApp.BorderStyle.SOLID);
    sh.setFrozenRows(1);
    sh.autoResizeColumns(1, sh.getLastColumn());
  });
}

function pfYmd_(v) {
  if (v instanceof Date) return ymd_(v);
  const s = String(v || '').replace(/\D/g, '');
  return s.length === 8 ? s : '';
}
